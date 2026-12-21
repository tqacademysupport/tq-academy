import type { Request, Response } from 'express';
import { MAX_ATTEMPT_EVENTS, attemptDeadline, examRoomBridge, logAttemptEvent } from './lms3AssessmentRoutes.js';
import { type Lms3Register, text } from './lms3Deps.js';

// ============================================================================
// LMS 3.3 · Wave 3 — Phòng thi chuyên nghiệp: tiếp quản phiên, heartbeat đồng bộ đồng hồ,
// nhật ký sự kiện kỹ thuật KHÁCH QUAN. Không webcam, không thu âm, không tự kết luận gian lận.
// ============================================================================

export const OBJECTIVE_EVENT_TYPES = ['OFFLINE_DETECTED', 'RECONNECTED', 'VISIBILITY_HIDDEN', 'VISIBILITY_VISIBLE'] as const;
export const EVENT_LOG_NOTE = 'Nhật ký sự kiện khách quan phục vụ giảng viên xem xét; hệ thống không ghi hình webcam, không thu âm và không tự kết luận gian lận.';

export const registerLms33ExamRoomRoutes: Lms3Register = (app, getDeps) => {
  const d = () => getDeps();
  const auth = (req: Request, res: Response, next: any) => d().auth(req, res, next);
  const staff = (req: Request, res: Response, next: any) => d().adminOrInstructor(req, res, next);
  const lms = (req: Request, res: Response, next: any) => d().lmsAccess(req, res, next);
  const fail = (res: Response, error: unknown) => d().sendError(res, error);
  const bad = (status: number, message: string, details: Record<string, unknown> = {}) => new (d().HttpError)(status, message, details);
  const tx = <T,>(op: Parameters<NonNullable<typeof examRoomBridge.scheduleTransaction>>[0]) =>
    (examRoomBridge.scheduleTransaction as NonNullable<typeof examRoomBridge.scheduleTransaction>)(op as any, true) as Promise<T>;

  const loadOwned = async (client: any, attemptId: string, res: Response) => {
    const attempt = await client.examAttempt.findUnique({ where: { id: attemptId }, include: { exam: true } });
    if (!attempt) throw bad(404, 'Không tìm thấy lượt thi.');
    if (attempt.userId !== res.locals.userId) throw bad(403, 'Không có quyền thao tác lượt thi này.');
    await (examRoomBridge.assertActiveLearner as any)(client, res.locals.userId, res.locals.userRole, attempt.exam.courseId);
    return attempt;
  };

  app.post('/api/exam-attempts/:id/claim-session', auth, lms, async (req, res) => {
    try {
      const attemptId = String(req.params.id);
      const sessionId = text(req.body?.sessionId);
      if (sessionId.length < 1 || sessionId.length > 128) return res.status(400).json({ error: 'sessionId bắt buộc, 1–128 ký tự.' });
      const outcome = await tx<any>(async (t: any) => {
        const attempt = await loadOwned(t, attemptId, res);
        if (attempt.status !== 'IN_PROGRESS') throw bad(409, 'Lượt thi đã nộp.', { code: 'ATTEMPT_SUBMITTED' });
        if (Date.now() > attemptDeadline(attempt, attempt.exam).getTime()) {
          await (examRoomBridge.finalizeAttempt as any)(t, attemptId, { reason: 'AUTO_EXPIRED', sessionId });
          return { expired: true };
        }
        const now = new Date();
        const updated = await t.examAttempt.update({
          where: { id: attemptId },
          data: { activeSessionId: sessionId, sessionHeartbeatAt: now, sessionClaimCount: { increment: 1 } },
        });
        await logAttemptEvent(t, attemptId, 'SESSION_TAKEN_OVER', sessionId, { previousSessionId: attempt.activeSessionId, via: 'claim-session' });
        return { expired: false, sessionClaimCount: updated.sessionClaimCount, expiresAt: attemptDeadline(attempt, attempt.exam), now };
      });
      const shaped = await (examRoomBridge.shapeAttempt as any)(attemptId);
      if (outcome.expired) {
        return res.status(409).json({ error: 'Đã hết thời gian làm bài, bài đã được chốt.', code: 'ATTEMPT_EXPIRED', attempt: shaped });
      }
      res.json({
        success: true, activeSessionId: sessionId, sessionClaimCount: outcome.sessionClaimCount,
        serverNow: new Date(), expiresAt: outcome.expiresAt, attempt: shaped,
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.post('/api/exam-attempts/:id/heartbeat', auth, lms, async (req, res) => {
    try {
      const attemptId = String(req.params.id);
      const sessionId = text(req.body?.sessionId).slice(0, 128);
      const outcome = await tx<any>(async (t: any) => {
        const attempt = await loadOwned(t, attemptId, res);
        const expiresAt = attemptDeadline(attempt, attempt.exam);
        const nowMs = Date.now();
        if (attempt.status === 'IN_PROGRESS' && nowMs > expiresAt.getTime()) {
          await (examRoomBridge.finalizeAttempt as any)(t, attemptId, { reason: 'AUTO_EXPIRED', sessionId });
          return { expired: true };
        }
        const remainingMs = attempt.status === 'IN_PROGRESS' ? Math.max(0, expiresAt.getTime() - nowMs) : 0;
        if (attempt.status === 'IN_PROGRESS' && sessionId && attempt.activeSessionId && attempt.activeSessionId !== sessionId) {
          return { superseded: true, expiresAt, remainingMs, revision: attempt.revision, status: attempt.status };
        }
        if (attempt.status === 'IN_PROGRESS') {
          await t.examAttempt.update({
            where: { id: attemptId },
            data: { sessionHeartbeatAt: new Date(), ...(sessionId && !attempt.activeSessionId ? { activeSessionId: sessionId } : {}) },
          });
        }
        return { superseded: false, expiresAt, remainingMs, revision: attempt.revision, status: attempt.status };
      });
      if (outcome.expired) {
        return res.json({
          status: 'SUBMITTED', expired: true, serverNow: new Date(), remainingMs: 0,
          attempt: await (examRoomBridge.shapeAttempt as any)(attemptId),
        });
      }
      res.json({
        status: outcome.status, sessionSuperseded: outcome.superseded, serverNow: new Date(),
        expiresAt: outcome.expiresAt, remainingMs: outcome.remainingMs, revision: outcome.revision,
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.post('/api/exam-attempts/:id/events', auth, lms, async (req, res) => {
    try {
      const attemptId = String(req.params.id);
      const eventType = text(req.body?.eventType);
      if (!(OBJECTIVE_EVENT_TYPES as readonly string[]).includes(eventType)) {
        return res.status(400).json({ error: `eventType phải thuộc: ${OBJECTIVE_EVENT_TYPES.join(', ')}.`, code: 'EVENT_TYPE_NOT_ALLOWED' });
      }
      const sessionId = text(req.body?.sessionId).slice(0, 128);
      const detail = req.body?.detail && typeof req.body.detail === 'object' && !Array.isArray(req.body.detail) ? req.body.detail : {};
      const outcome = await tx<any>(async (t: any) => {
        await loadOwned(t, attemptId, res);
        const count = await t.examAttemptEvent.count({ where: { attemptId } });
        if (count >= MAX_ATTEMPT_EVENTS) return { capped: true };
        return { event: await logAttemptEvent(t, attemptId, eventType, sessionId, detail) };
      });
      if (outcome.capped) return res.json({ success: true, capped: true });
      res.json({ success: true, event: outcome.event });
    } catch (error) {
      fail(res, error);
    }
  });

  app.get('/api/admin/exam-attempts/:id/events', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const attempt = await prisma.examAttempt.findUnique({
        where: { id: String(req.params.id) },
        include: { exam: true, events: { orderBy: { createdAt: 'asc' } } },
      });
      if (!attempt) return res.status(404).json({ error: 'Không tìm thấy lượt thi.' });
      await (examRoomBridge.assertExamStaffAccess as any)(attempt.exam, res.locals);
      res.json({
        attemptId: attempt.id, status: attempt.status, variantCode: attempt.variantCode, extraMinutesApplied: attempt.extraMinutesApplied,
        submitReason: attempt.submitReason, sessionClaimCount: attempt.sessionClaimCount,
        events: attempt.events.map((e) => ({ ...e, detail: (() => { try { return JSON.parse(e.detailJson); } catch { return {}; } })() })),
        note: EVENT_LOG_NOTE,
      });
    } catch (error) {
      fail(res, error);
    }
  });
};
