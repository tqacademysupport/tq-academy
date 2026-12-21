import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { type Lms3Deps, type Lms3Register, parseJson, round2, text } from './lms3Deps.js';

// ============================================================================
// LMS 3.0 · G5 — Rubric, chấm bài, lịch sử sửa điểm, sổ điểm & xuất CSV
// ============================================================================

type CriterionInput = {
  id?: string; title: string; description: string; maxPoints: number; weight: number; orderNo: number; levels: string;
};

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));

/** Chống CSV formula injection: ô bắt đầu bằng = + - @ tab CR được thêm dấu nháy đơn. */
export function csvCell(value: unknown): string {
  let cell = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(cell)) cell = "'" + cell;
  return /[",\r\n]/.test(cell) ? '"' + cell.replaceAll('"', '""') + '"' : cell;
}

const assignmentInclude = {
  schedule: {
    select: { id: true, code: true, name: true, status: true, teacherId: true, course: { select: { title: true, instructorId: true } } },
  },
} as const;

export const registerLms3RubricRoutes: Lms3Register = (app, getDeps) => {
  const d = () => getDeps();
  const auth = (req: Request, res: Response, next: any) => d().auth(req, res, next);
  const staff = (req: Request, res: Response, next: any) => d().adminOrInstructor(req, res, next);
  const lms = (req: Request, res: Response, next: any) => d().lmsAccess(req, res, next);
  const fail = (res: Response, error: unknown) => d().sendError(res, error);
  const bad = (status: number, message: string, details: Record<string, unknown> = {}) =>
    new (d().HttpError)(status, message, details);

  // ------------------------------------------------------------ Rubric helpers
  function parseCriteria(raw: unknown): CriterionInput[] {
    if (!Array.isArray(raw) || raw.length === 0) throw bad(400, 'Rubric cần ít nhất một tiêu chí chấm.');
    if (raw.length > 30) throw bad(400, 'Rubric tối đa 30 tiêu chí.');
    const seen = new Set<number>();
    return raw.map((item: any, index) => {
      const title = text(item?.title);
      const maxPoints = Number(item?.maxPoints);
      const weight = item?.weight === undefined || item?.weight === null || item?.weight === '' ? 1 : Number(item.weight);
      const orderNo = item?.orderNo === undefined || item?.orderNo === null ? index + 1 : Number(item.orderNo);
      if (!title || title.length > 200) throw bad(400, `Tiêu chí #${index + 1} cần tên (tối đa 200 ký tự).`);
      if (!Number.isFinite(maxPoints) || maxPoints <= 0 || maxPoints > 1000) {
        throw bad(400, `Điểm tối đa của tiêu chí "${title}" phải lớn hơn 0.`);
      }
      if (!Number.isFinite(weight) || weight < 0 || weight > 1000) throw bad(400, `Trọng số của tiêu chí "${title}" không hợp lệ.`);
      if (!Number.isInteger(orderNo) || orderNo < 1 || seen.has(orderNo)) throw bad(400, 'Thứ tự tiêu chí không hợp lệ hoặc bị trùng.');
      seen.add(orderNo);
      const levels = item?.levels === undefined ? [] : item.levels;
      if (!Array.isArray(levels)) throw bad(400, `Mức đạt của tiêu chí "${title}" phải là mảng.`);
      return {
        id: text(item?.id) || undefined, title, description: text(item?.description).slice(0, 2000),
        maxPoints, weight, orderNo, levels: JSON.stringify(levels),
      };
    });
  }

  const criteriaTotal = (criteria: { maxPoints: number }[]) => round2(criteria.reduce((sum, c) => sum + c.maxPoints, 0));

  async function canManageRubric(
    tx: Prisma.TransactionClient, rubric: { courseId: string | null; createdById: string | null }, locals: { userRole?: string; userId?: string },
  ) {
    if (locals.userRole === 'ADMIN') return true;
    if (rubric.createdById === locals.userId) return true;
    if (!rubric.courseId) return false;
    const course = await tx.course.findUnique({ where: { id: rubric.courseId }, select: { instructorId: true } });
    return course?.instructorId === locals.userId;
  }

  const rubricInclude = {
    criteria: { orderBy: { orderNo: 'asc' as const } },
    _count: { select: { assignments: true } },
  };

  const shapeRubric = <T extends { criteria: Array<{ levels: string } & Record<string, any>> }>(rubric: T) => ({
    ...rubric,
    criteria: rubric.criteria.map((c) => ({
      ...c,
      levels: parseJson<unknown[]>(c.levels, []),
    })),
  });

  // ------------------------------------------------------------ Rubric CRUD
  app.get('/api/admin/rubrics', auth, staff, async (req, res) => {
    try {
      const { prisma, instructorScope, query } = d();
      const courseId = query(req.query.courseId);
      const includeArchived = query(req.query.includeArchived) === 'true';
      const and: Prisma.RubricWhereInput[] = [];
      if (!includeArchived) and.push({ isArchived: false });
      if (courseId && courseId !== 'ALL') and.push({ OR: [{ courseId }, { courseId: null }] });
      if (res.locals.userRole === 'INSTRUCTOR') {
        const scope = await instructorScope(res.locals.userId);
        and.push({ OR: [{ courseId: { in: [...scope.courseIds] } }, { courseId: null }, { createdById: res.locals.userId }] });
      }
      const rows = await prisma.rubric.findMany({ where: { AND: and }, include: rubricInclude, orderBy: { createdAt: 'desc' } });
      const rubrics = rows.map(shapeRubric);
      res.json({ rubrics, items: rubrics });
    } catch (error) {
      fail(res, error);
    }
  });

  app.post('/api/admin/rubrics', auth, staff, async (req, res) => {
    try {
      const { prisma, assertCourseManageAccess } = d();
      const title = text(req.body?.title);
      if (!title || title.length > 250) return res.status(400).json({ error: 'Vui lòng nhập tên rubric (tối đa 250 ký tự).' });
      const courseId = text(req.body?.courseId) || null;
      if (courseId) await assertCourseManageAccess(courseId, res.locals);
      const criteria = parseCriteria(req.body?.criteria);
      const total = criteriaTotal(criteria);
      if (total <= 0) return res.status(400).json({ error: 'Tổng điểm tối đa của rubric phải lớn hơn 0.' });
      const rubric = await prisma.rubric.create({
        data: {
          title, courseId, description: text(req.body?.description).slice(0, 4000), maxPoints: total,
          createdById: res.locals.userId,
          criteria: { create: criteria.map(({ id: _id, ...c }) => c) },
        },
        include: rubricInclude,
      });
      res.status(201).json({ success: true, rubric: shapeRubric(rubric) });
    } catch (error) {
      fail(res, error);
    }
  });

  app.put('/api/admin/rubrics/:id', auth, staff, async (req, res) => {
    try {
      const { scheduleTransaction, assertCourseManageAccess } = d();
      const id = String(req.params.id);
      const updated = await scheduleTransaction(async (tx) => {
        const rubric = await tx.rubric.findUnique({ where: { id }, include: { criteria: true } });
        if (!rubric) throw bad(404, 'Không tìm thấy rubric.');
        if (!(await canManageRubric(tx, rubric, res.locals))) throw bad(403, 'Bạn không có quyền sửa rubric này.');
        const body = req.body || {};
        const title = body.title === undefined ? rubric.title : text(body.title);
        if (!title || title.length > 250) throw bad(400, 'Vui lòng nhập tên rubric (tối đa 250 ký tự).');
        let courseId = rubric.courseId;
        if (body.courseId !== undefined) {
          courseId = text(body.courseId) || null;
          if (courseId && courseId !== rubric.courseId) await assertCourseManageAccess(courseId, res.locals);
        }
        const data: Prisma.RubricUncheckedUpdateInput = {
          title, courseId,
          description: body.description === undefined ? rubric.description : text(body.description).slice(0, 4000),
        };
        if (typeof body.isArchived === 'boolean') data.isArchived = body.isArchived;

        if (body.criteria !== undefined) {
          const criteria = parseCriteria(body.criteria);
          const existing = new Map(rubric.criteria.map((c) => [c.id, c]));
          for (const c of criteria) {
            if (c.id && !existing.has(c.id)) throw bad(400, 'Tiêu chí không thuộc rubric này.');
          }
          const keepIds = new Set(criteria.filter((c) => c.id).map((c) => c.id as string));
          const removed = rubric.criteria.filter((c) => !keepIds.has(c.id));
          const scored = await tx.submissionRubricScore.groupBy({
            by: ['criterionId'], where: { criterionId: { in: rubric.criteria.map((c) => c.id) } }, _max: { points: true },
          });
          const maxScored = new Map(scored.map((row) => [row.criterionId, row._max.points ?? 0]));
          const inUse = (criterionId: string) => maxScored.has(criterionId);
          const blocked = removed.filter((c) => inUse(c.id));
          if (blocked.length > 0) {
            throw bad(409, `Không thể xóa tiêu chí đã có điểm chấm (${blocked.map((c) => c.title).join(', ')}). Hãy nhân bản rubric để chỉnh sửa.`,
              { code: 'RUBRIC_IN_USE', criterionIds: blocked.map((c) => c.id) });
          }
          for (const c of criteria) {
            if (c.id && inUse(c.id) && (maxScored.get(c.id) ?? 0) > c.maxPoints) {
              throw bad(409, `Điểm tối đa mới của "${c.title}" thấp hơn điểm đã chấm. Hãy nhân bản rubric để chỉnh sửa.`,
                { code: 'RUBRIC_IN_USE', criterionIds: [c.id] });
            }
          }
          if (removed.length > 0) await tx.rubricCriterion.deleteMany({ where: { id: { in: removed.map((c) => c.id) } } });
          // Đẩy thứ tự cũ ra khỏi vùng dương trước để không đụng ràng buộc unique(rubricId, orderNo).
          const kept = criteria.filter((c) => c.id);
          for (const [index, c] of kept.entries()) {
            await tx.rubricCriterion.update({ where: { id: c.id as string }, data: { orderNo: -(index + 1) } });
          }
          for (const c of criteria) {
            const { id: criterionId, ...fields } = c;
            if (criterionId) await tx.rubricCriterion.update({ where: { id: criterionId }, data: fields });
            else await tx.rubricCriterion.create({ data: { ...fields, rubricId: rubric.id } });
          }
          const total = criteriaTotal(criteria);
          if (total <= 0) throw bad(400, 'Tổng điểm tối đa của rubric phải lớn hơn 0.');
          data.maxPoints = total;
        }
        return tx.rubric.update({ where: { id }, data, include: rubricInclude });
      });
      res.json({ success: true, rubric: shapeRubric(updated) });
    } catch (error) {
      fail(res, error);
    }
  });

  app.delete('/api/admin/rubrics/:id', auth, staff, async (req, res) => {
    try {
      const { scheduleTransaction } = d();
      const id = String(req.params.id);
      const result = await scheduleTransaction(async (tx) => {
        const rubric = await tx.rubric.findUnique({ where: { id }, include: { criteria: { select: { id: true } } } });
        if (!rubric) throw bad(404, 'Không tìm thấy rubric.');
        if (!(await canManageRubric(tx, rubric, res.locals))) throw bad(403, 'Bạn không có quyền xóa rubric này.');
        const [assignments, scores] = await Promise.all([
          tx.classAssignment.count({ where: { rubricId: id } }),
          tx.submissionRubricScore.count({ where: { criterionId: { in: rubric.criteria.map((c) => c.id) } } }),
        ]);
        if (assignments > 0 || scores > 0) {
          await tx.rubric.update({ where: { id }, data: { isArchived: true } });
          return { archived: true, deleted: false, assignments, scores };
        }
        await tx.rubric.delete({ where: { id } });
        return { archived: false, deleted: true, assignments, scores };
      });
      res.json({ success: true, ...result });
    } catch (error) {
      fail(res, error);
    }
  });

  // ------------------------------------------------------------ Chấm bài
  const formatScoreLabel = (score: number, maxScore: number) => `${fmt(score)}/${fmt(maxScore)}`;

  app.put('/api/admin/submissions/:id/grade', auth, staff, async (req, res) => {
    try {
      const { scheduleTransaction, requireClassAccess, isGradedSubmission, enqueueNotificationOutbox } = d();
      const id = String(req.params.id);
      const body = req.body || {};
      const feedback = text(body.feedback);
      if (feedback.length > 2000) return res.status(400).json({ error: 'Nhận xét giảng viên không được vượt quá 2.000 ký tự.' });
      const publish = body.publish ?? true;
      if (typeof publish !== 'boolean') return res.status(400).json({ error: 'Trường publish phải là true hoặc false.' });
      const reason = text(body.reason);
      if (reason.length > 500) return res.status(400).json({ error: 'Lý do không được vượt quá 500 ký tự.' });
      const rawGrade = typeof body.grade === 'string' ? body.grade.trim() : '';
      if (body.rubricScores !== undefined && !Array.isArray(body.rubricScores)) {
        return res.status(400).json({ error: 'rubricScores phải là một mảng.' });
      }
      const rubricInput: { criterionId: string; points: number; comment: string }[] = (body.rubricScores ?? []).map((row: any) => ({
        criterionId: text(row?.criterionId), points: Number(row?.points), comment: text(row?.comment).slice(0, 1000),
      }));
      const hasRubric = rubricInput.length > 0;
      if (new Set(rubricInput.map((r) => r.criterionId)).size !== rubricInput.length) {
        return res.status(400).json({ error: 'Mỗi tiêu chí chỉ được chấm một lần trong cùng yêu cầu.' });
      }
      let score = Number(body.score);
      const rawMax = body.maxScore;
      let explicitMax: number | null = null;
      if (rawMax !== undefined && rawMax !== null && rawMax !== '') {
        explicitMax = Number(rawMax);
        if (!Number.isFinite(explicitMax) || explicitMax <= 0 || explicitMax > 1000) {
          return res.status(400).json({ error: 'Thang điểm tối đa không hợp lệ (lớn hơn 0 và tối đa 1000).' });
        }
      }
      if (!hasRubric) {
        const maxCheck = explicitMax ?? 10;
        if (body.score === undefined || body.score === null || body.score === '' || !Number.isFinite(score) || score < 0 || score > maxCheck) {
          return res.status(400).json({ error: `Điểm số phải nằm trong khoảng từ 0 đến ${maxCheck}.` });
        }
      }

      const result = await scheduleTransaction(async (tx) => {
        const submission = await tx.assignmentSubmission.findUnique({
          where: { id },
          include: { assignment: { include: { ...assignmentInclude, rubric: { include: { criteria: true } } } } },
        });
        if (!submission) throw bad(404, 'Không tìm thấy bài nộp.');
        requireClassAccess(res.locals, submission.assignment.schedule);
        const wasPublished = isGradedSubmission(submission);
        if (!publish && wasPublished) throw bad(409, 'Điểm đã công bố nên không thể chuyển về bản nháp.', { code: 'ALREADY_PUBLISHED' });

        let maxScore: number;
        let rubricRows: Awaited<ReturnType<typeof tx.submissionRubricScore.findMany>> = [];
        if (hasRubric) {
          const rubric = submission.assignment.rubric;
          if (!rubric) throw bad(400, 'Bài tập chưa gắn rubric nên không thể chấm theo tiêu chí.', { code: 'NO_RUBRIC' });
          const byId = new Map(rubric.criteria.map((c) => [c.id, c]));
          for (const row of rubricInput) {
            const criterion = byId.get(row.criterionId);
            if (!criterion) throw bad(400, 'Tiêu chí không thuộc rubric của bài tập.');
            if (!Number.isFinite(row.points) || row.points < 0 || row.points > criterion.maxPoints) {
              throw bad(400, `Điểm tiêu chí "${criterion.title}" phải nằm trong khoảng từ 0 đến ${fmt(criterion.maxPoints)}.`);
            }
          }
          for (const row of rubricInput) {
            await tx.submissionRubricScore.upsert({
              where: { submissionId_criterionId: { submissionId: submission.id, criterionId: row.criterionId } },
              create: { submissionId: submission.id, criterionId: row.criterionId, points: row.points, comment: row.comment, gradedById: res.locals.userId },
              update: { points: row.points, comment: row.comment, gradedById: res.locals.userId },
            });
          }
          rubricRows = await tx.submissionRubricScore.findMany({ where: { submissionId: submission.id } });
          if (publish && rubric.criteria.some((c) => !rubricRows.some((r) => r.criterionId === c.id))) {
            throw bad(400, 'Cần chấm đủ mọi tiêu chí của rubric trước khi công bố điểm.', { code: 'RUBRIC_INCOMPLETE' });
          }
          score = round2(rubricRows.reduce((sum, r) => sum + r.points, 0));
          maxScore = round2(rubric.criteria.reduce((sum, c) => sum + c.maxPoints, 0));
        } else {
          maxScore = explicitMax ?? submission.assignment.maxScore ?? 10;
          if (score > maxScore) throw bad(400, `Điểm số phải nằm trong khoảng từ 0 đến ${maxScore}.`);
        }
        const gradeLabel = rawGrade || formatScoreLabel(score, maxScore);
        if (gradeLabel.length > 80) throw bad(400, 'Nhãn điểm không được vượt quá 80 ký tự.');

        const gradedAt = publish ? new Date() : null;
        const saved = await tx.assignmentSubmission.update({
          where: { id: submission.id },
          data: {
            score, maxScore, grade: gradeLabel, feedback, gradedById: res.locals.userId, gradedAt,
            isDraftGrade: !publish, ...(publish ? { status: 'GRADED' } : {}),
          },
        });

        const changed = submission.score !== score || submission.maxScore !== maxScore
          || submission.status !== saved.status || submission.isDraftGrade !== saved.isDraftGrade || submission.feedback !== feedback;
        if (changed) {
          const actor = await tx.user.findUnique({ where: { id: res.locals.userId }, select: { name: true } });
          await tx.gradeHistory.create({
            data: {
              submissionId: submission.id, previousScore: submission.score, newScore: score, maxScore,
              previousStatus: wasPublished ? 'GRADED' : submission.isDraftGrade ? 'DRAFT' : submission.status,
              newStatus: publish ? 'GRADED' : 'DRAFT',
              reason: reason || (wasPublished ? 'Sửa điểm đã công bố (không nêu lý do)' : publish ? 'Công bố điểm' : 'Lưu điểm nháp'),
              changedById: res.locals.userId, changedByName: actor?.name ?? '',
            },
          });
        }

        if (publish && gradedAt) {
          const student = await tx.user.findUnique({ where: { id: submission.userId }, select: { email: true } });
          const content = `${submission.assignment.title} · Điểm: ${gradeLabel}${feedback ? ` · ${feedback.slice(0, 120)}` : ''}`;
          await tx.notification.create({
            data: { type: 'ASSIGNMENT_GRADED', title: 'Bài tập đã có điểm', content, recipients: { create: { userId: submission.userId } } },
          });
          await enqueueNotificationOutbox(tx, {
            dedupeKey: `grade:${submission.id}:${gradedAt.getTime()}`, eventType: 'ASSIGNMENT_GRADED',
            recipientId: submission.userId, toEmail: student?.email ?? null,
            subject: `[TQ Academy] Kết quả chấm bài: ${submission.assignment.title}`,
            title: 'Bài tập đã có điểm', content, courseId: submission.assignment.courseId,
          });
        }
        return { saved, rubricRows };
      });
      d().clearNotificationsCache();
      res.json({ success: true, submission: result.saved, rubricScores: result.rubricRows });
    } catch (error) {
      fail(res, error);
    }
  });

  app.get('/api/admin/submissions/:id', auth, staff, async (req, res) => {
    try {
      const { prisma, requireClassAccess } = d();
      const submission = await prisma.assignmentSubmission.findUnique({
        where: { id: String(req.params.id) },
        include: {
          assignment: { include: assignmentInclude },
          rubricScores: { select: { criterionId: true, points: true, comment: true } },
        },
      });
      if (!submission) return res.status(404).json({ error: 'Không tìm thấy bài nộp.' });
      requireClassAccess(res.locals, submission.assignment.schedule);
      const past = parseJson<Array<{ version: number; submittedAt: string | null; contentText?: string; submissionUrl?: string }>>(submission.submissionHistory, []);
      const versions = [
        ...past,
        {
          version: submission.version,
          submittedAt: submission.submittedAt ? submission.submittedAt.toISOString() : null,
          contentText: submission.contentText,
          submissionUrl: submission.submissionUrl,
        },
      ];
      res.json({
        submission: {
          id: submission.id,
          assignmentId: submission.assignmentId,
          userId: submission.userId,
          status: submission.status,
          score: submission.score,
          maxScore: submission.maxScore,
          grade: submission.grade,
          feedback: submission.feedback,
          contentText: submission.contentText,
          submissionUrl: submission.submissionUrl,
          submittedAt: submission.submittedAt,
          gradedAt: submission.gradedAt,
          isDraftGrade: submission.isDraftGrade,
          version: submission.version,
          submissionHistory: versions,
          rubricScores: submission.rubricScores,
        },
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.get('/api/admin/submissions/:id/history', auth, staff, async (req, res) => {
    try {
      const { prisma, requireClassAccess } = d();
      const submission = await prisma.assignmentSubmission.findUnique({
        where: { id: String(req.params.id) },
        select: { id: true, userId: true, version: true, assignment: { include: assignmentInclude } },
      });
      if (!submission) return res.status(404).json({ error: 'Không tìm thấy bài nộp.' });
      requireClassAccess(res.locals, submission.assignment.schedule);
      const rows = await prisma.gradeHistory.findMany({ where: { submissionId: submission.id }, orderBy: { createdAt: 'desc' } });
      const history = rows.map((h) => ({ ...h, actorName: h.changedByName || null }));
      res.json({ submissionId: submission.id, version: submission.version, history, items: history });
    } catch (error) {
      fail(res, error);
    }
  });

  // ------------------------------------------------------------ Sổ điểm
  async function loadGradebook(scheduleId: string, locals: { userRole?: string; userId?: string }) {
    const { prisma, getManagedSchedule, parseScheduleIds, isGradedSubmission } = d();
    const schedule = await getManagedSchedule(prisma, scheduleId, locals);
    const [assignments, enrollments] = await Promise.all([
      prisma.classAssignment.findMany({
        where: { scheduleId: schedule.id }, orderBy: { dueAt: 'asc' },
        include: {
          rubric: { select: { id: true, title: true, maxPoints: true, criteria: { orderBy: { orderNo: 'asc' }, select: { id: true, title: true, maxPoints: true, weight: true, orderNo: true } } } },
          submissions: {
            select: {
              id: true, userId: true, status: true, score: true, maxScore: true, grade: true, feedback: true, submittedAt: true,
              gradedAt: true, submissionUrl: true, isDraftGrade: true, version: true,
              rubricScores: { select: { criterionId: true, points: true, comment: true } },
            },
          },
        },
      }),
      prisma.enrollment.findMany({
        where: { courseId: schedule.courseId, accessStatus: 'ACTIVE' },
        include: { user: { select: { id: true, name: true, email: true, studentCode: true } } },
        orderBy: { user: { name: 'asc' } },
      }),
    ]);
    const classStudents = enrollments.filter((row) => parseScheduleIds(row).includes(schedule.id)).map((row) => row.user);
    const students = classStudents.map((student) => {
      let weighted = 0;
      let weightSum = 0;
      let gradedCount = 0;
      let draftCount = 0;
      const items = assignments.map((asg) => {
        const sub = asg.submissions.find((s) => s.userId === student.id) || null;
        const graded = isGradedSubmission(sub);
        if (sub?.isDraftGrade && !graded) draftCount += 1;
        // Chưa chấm/nháp => không tham gia điểm TB (null), khác hẳn điểm 0 đã chấm.
        if (graded && sub && typeof sub.score === 'number' && typeof sub.maxScore === 'number' && sub.maxScore > 0) {
          weighted += (sub.score / sub.maxScore) * 10 * asg.weight;
          weightSum += asg.weight;
          gradedCount += 1;
        }
        return {
          assignmentId: asg.id, submissionId: sub?.id ?? null,
          status: graded ? 'GRADED' : sub ? (sub.status === 'LATE' ? 'LATE' : 'SUBMITTED') : (Date.now() > asg.dueAt.getTime() ? 'OVERDUE' : 'NOT_SUBMITTED'),
          score: sub?.score ?? null, maxScore: sub?.maxScore ?? null, grade: sub?.grade ?? '', feedback: sub?.feedback ?? '',
          submittedAt: sub?.submittedAt ?? null, gradedAt: sub?.gradedAt ?? null, submissionUrl: sub?.submissionUrl ?? '',
          isDraftGrade: Boolean(sub?.isDraftGrade && !graded), version: sub?.version ?? null,
          weight: asg.weight, rubricScores: sub?.rubricScores ?? [],
        };
      });
      const average = weightSum > 0 ? round2(weighted / weightSum) : null;
      return {
        ...student, gradedCount, draftCount, ungradedCount: assignments.length - gradedCount,
        averageScore10: average, weightedAverage10: average, weightedTotal: average, items,
      };
    });
    return { schedule, assignments, students };
  }

  app.get('/api/admin/schedules/:id/gradebook', auth, staff, async (req, res) => {
    try {
      const { schedule, assignments, students } = await loadGradebook(String(req.params.id), res.locals);
      res.json({
        schedule: { id: schedule.id, code: schedule.code, name: schedule.name, courseId: schedule.courseId, courseTitle: schedule.course.title },
        assignments: assignments.map((a) => ({
          id: a.id, title: a.title, dueAt: a.dueAt, isPublished: a.isPublished, status: a.status,
          weight: a.weight, maxScore: a.maxScore, maxAttempts: a.maxAttempts, rubricId: a.rubricId, rubric: a.rubric,
        })),
        students,
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.get('/api/admin/schedules/:id/gradebook/export', auth, staff, async (req, res) => {
    try {
      const { schedule, assignments, students } = await loadGradebook(String(req.params.id), res.locals);
      const header = ['Mã học viên', 'Họ tên', 'Email',
        ...assignments.map((a) => `${a.title} (tối đa ${fmt(a.maxScore)}, trọng số ${fmt(a.weight)})`), 'Điểm TB có trọng số (thang 10)'];
      const rows = students.map((s) => [
        s.studentCode ?? '', s.name, s.email,
        ...s.items.map((item) => (item.isDraftGrade ? 'Nháp' : item.status === 'GRADED' && item.score !== null ? item.score : '')),
        s.averageScore10 ?? '',
      ]);
      const csv = '\uFEFF' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
      const safeName = String(schedule.code || schedule.id).replace(/[^A-Za-z0-9_-]/g, '_');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="gradebook-${safeName}.csv"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(csv);
    } catch (error) {
      fail(res, error);
    }
  });

  // ------------------------------------------------------------ Bảng điểm học viên
  app.get('/api/my/grades', auth, lms, async (_req, res) => {
    try {
      const { prisma, isGradedSubmission } = d();
      const userId = res.locals.userId as string;
      const activeCourses = await prisma.enrollment.findMany({ where: { userId, accessStatus: 'ACTIVE' }, select: { courseId: true } });
      const submissions = await prisma.assignmentSubmission.findMany({
        where: { userId, assignment: { courseId: { in: activeCourses.map((row) => row.courseId) } } },
        include: {
          assignment: { include: { ...assignmentInclude, rubric: { select: { id: true, title: true } } } },
          gradedBy: { select: { id: true, name: true } },
          rubricScores: { include: { criterion: { select: { title: true, maxPoints: true, orderNo: true } } } },
        },
        orderBy: [{ gradedAt: 'desc' }, { submittedAt: 'desc' }],
      });
      let weighted = 0;
      let weightSum = 0;
      let gradedCount = 0;
      const items = submissions.map((sub) => {
        const graded = isGradedSubmission(sub);
        if (graded) gradedCount += 1;
        if (graded && typeof sub.score === 'number' && typeof sub.maxScore === 'number' && sub.maxScore > 0) {
          weighted += (sub.score / sub.maxScore) * 10 * sub.assignment.weight;
          weightSum += sub.assignment.weight;
        }
        return {
          submissionId: sub.id, assignmentId: sub.assignmentId, assignmentTitle: sub.assignment.title,
          dueAt: sub.assignment.dueAt, courseId: sub.assignment.courseId, courseTitle: sub.assignment.schedule.course.title,
          scheduleId: sub.scheduleId, scheduleCode: sub.assignment.schedule.code, scheduleName: sub.assignment.schedule.name,
          status: graded ? 'GRADED' : sub.status,
          // Điểm nháp tuyệt đối không lộ: chỉ GRADED mới có điểm/nhận xét/rubric.
          score: graded ? sub.score : null, maxScore: graded ? sub.maxScore : null,
          grade: graded ? sub.grade : '', feedback: graded ? sub.feedback : '',
          gradedByName: graded ? sub.gradedBy?.name ?? null : null, gradedAt: graded ? sub.gradedAt : null,
          submittedAt: sub.submittedAt, weight: sub.assignment.weight, assignmentMaxScore: sub.assignment.maxScore,
          version: sub.version, rubricTitle: graded ? sub.assignment.rubric?.title ?? null : null,
          rubricScores: graded
            ? [...sub.rubricScores].sort((a, b) => a.criterion.orderNo - b.criterion.orderNo).map((r) => ({
              criterionId: r.criterionId, criterionTitle: r.criterion.title, points: r.points, maxPoints: r.criterion.maxPoints, comment: r.comment,
            }))
            : [],
        };
      });
      res.json({
        items,
        summary: {
          totalSubmissions: items.length, gradedCount, pendingCount: items.length - gradedCount,
          averageScore10: weightSum > 0 ? round2(weighted / weightSum) : null,
        },
      });
    } catch (error) {
      fail(res, error);
    }
  });
};

export { parseJson };
