import { randomUUID } from 'node:crypto';
import type { Express, Response } from 'express';
import { matchesSearch } from '../utils/searchText.js';
import { parseJson, round2, type Lms3Deps, type Lms3Register } from './lms3Deps.js';

// LMS 3.2 — Wave 3: Live Teaching Cockpit (TC01–TC05).
// Điểm danh luôn thủ công (không tự suy ra từ Google Meet) và mọi thay đổi đều ghi AttendanceAuditLog.

export const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'EXCUSED', 'ABSENT'] as const;
export const POLL_TYPES = ['QUICK_QUESTION', 'POLL', 'KNOWLEDGE_CHECK', 'FEEDBACK'] as const;
type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
type PollType = (typeof POLL_TYPES)[number];
type PollOption = { id: string; label: string };

export const STARTER_RUBRIC_COMMENTS = [
  { tag: 'Điểm mạnh', content: 'Bài làm đầy đủ, trình bày rõ ràng và đúng yêu cầu của đề bài.' },
  { tag: 'Cần cải thiện', content: 'Cần bổ sung ví dụ minh họa và giải thích chi tiết hơn ở các ý chính.' },
  { tag: 'Ngữ pháp', content: 'Chú ý lỗi ngữ pháp và chính tả; hãy đọc lại bài trước khi nộp.' },
  { tag: 'Nộp muộn', content: 'Bài nộp muộn so với hạn; em cần sắp xếp thời gian để nộp đúng hạn ở bài sau.' },
  { tag: 'Khích lệ', content: 'Em đã tiến bộ rõ rệt so với bài trước, hãy tiếp tục phát huy.' },
];

const cleanText = (value: unknown, max = 10000) => (typeof value === 'string'
  ? value.replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '').replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max)
  : '');

export const todayVn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
export const isIsoDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** Chuẩn hóa lựa chọn của poll: id duy nhất, nhãn đã làm sạch, 2–10 lựa chọn (hoặc rỗng). */
export function normalizePollOptions(raw: unknown): { options: PollOption[]; error?: string } {
  if (raw === undefined || raw === null) return { options: [] };
  if (!Array.isArray(raw) || raw.length > 10) return { options: [], error: 'Tối đa 10 lựa chọn.' };
  const seen = new Set<string>();
  const options: PollOption[] = [];
  for (const [index, item] of raw.entries()) {
    const label = cleanText(typeof item === 'string' ? item : item?.label, 200);
    if (!label) return { options: [], error: 'Mỗi lựa chọn cần có nội dung.' };
    let id = cleanText(typeof item === 'object' ? item?.id : '', 40);
    if (!id || seen.has(id)) id = `opt-${index + 1}`;
    while (seen.has(id)) id = `opt-${randomUUID().slice(0, 6)}`;
    seen.add(id);
    options.push({ id, label });
  }
  return { options };
}

export function validatePollInput(body: any): { data?: { type: PollType; prompt: string; options: PollOption[]; correctOptionIds: string[]; allowMultiple: boolean }; error?: string } {
  const type = body?.type;
  if (!POLL_TYPES.includes(type)) return { error: 'type phải là QUICK_QUESTION, POLL, KNOWLEDGE_CHECK hoặc FEEDBACK.' };
  const prompt = cleanText(body?.prompt, 500);
  if (!prompt) return { error: 'Cần nhập nội dung câu hỏi.' };
  const { options, error } = normalizePollOptions(body?.options);
  if (error) return { error };
  if ((type === 'POLL' || type === 'KNOWLEDGE_CHECK') && options.length < 2) return { error: 'Cần ít nhất 2 lựa chọn.' };
  if (options.length === 1) return { error: 'Cần ít nhất 2 lựa chọn (hoặc không có lựa chọn nào cho câu hỏi tự luận).' };
  if (body?.allowMultiple !== undefined && typeof body.allowMultiple !== 'boolean') return { error: 'allowMultiple phải là boolean.' };
  let correctOptionIds: string[] = [];
  if (type === 'KNOWLEDGE_CHECK') {
    if (!Array.isArray(body?.correctOptionIds)) return { error: 'Cần ít nhất 1 đáp án đúng.' };
    const ids = new Set(options.map((option) => option.id));
    correctOptionIds = [...new Set(body.correctOptionIds.map((id: unknown) => String(id)))] as string[];
    if (!correctOptionIds.length || correctOptionIds.some((id) => !ids.has(id))) return { error: 'Đáp án đúng phải nằm trong danh sách lựa chọn.' };
  }
  const allowMultiple = body?.allowMultiple === true || (type === 'KNOWLEDGE_CHECK' && correctOptionIds.length > 1);
  return { data: { type, prompt, options, correctOptionIds, allowMultiple } };
}

export function gradeKnowledgeCheck(correctOptionIds: string[], selected: string[]): boolean {
  const a = new Set(correctOptionIds);
  const b = new Set(selected);
  return a.size === b.size && [...a].every((id) => b.has(id));
}

export const registerLms32TeachingCockpitRoutes: Lms3Register = (app: Express, depsFn: () => Lms3Deps) => {
  const deps = () => depsFn();
  const fail = (res: Response, status: number, error: string, extra: Record<string, unknown> = {}) => res.status(status).json({ ...extra, error });
  const requireDate = (value: unknown, res: Response): string | null => {
    const date = value === undefined || value === '' ? todayVn() : value;
    if (!isIsoDate(date)) { fail(res, 400, 'sessionDate phải theo định dạng YYYY-MM-DD.'); return null; }
    return date;
  };

  /** Lớp mà người gọi quản lý (ADMIN hoặc giảng viên phụ trách đúng lớp). Sai quyền → 403 qua getManagedSchedule. */
  const managed = (id: string, res: Response) => deps().getManagedSchedule(deps().prisma as any, id, res.locals);
  const actorName = async (userId: string) => (await deps().prisma.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? '';

  const rosterOf = async (schedule: any) => {
    const { prisma, parseScheduleIds } = deps();
    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: schedule.courseId, accessStatus: 'ACTIVE' },
      include: { user: { select: { id: true, name: true, email: true, studentCode: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return enrollments.filter((e) => parseScheduleIds(e).includes(schedule.id));
  };

  const summarize = (statuses: Array<AttendanceStatus | 'UNMARKED'>) => {
    const count = (s: string) => statuses.filter((x) => x === s).length;
    const present = count('PRESENT'); const late = count('LATE'); const excused = count('EXCUSED'); const absent = count('ABSENT');
    const marked = present + late + excused + absent;
    return {
      total: statuses.length, present, late, excused, absent, unmarked: count('UNMARKED'),
      attendanceRate: marked ? Math.round(((present + late) / marked) * 1000) / 10 : 0,
    };
  };

  const auditLogsOf = async (scheduleId: string, sessionDate: string) => {
    const { prisma } = deps();
    const logs = await prisma.attendanceAuditLog.findMany({
      where: { scheduleId, sessionDate }, orderBy: { createdAt: 'desc' }, take: 30,
      include: { student: { select: { name: true } } },
    });
    return logs.map((l) => ({
      id: l.id, userId: l.userId, studentName: l.student?.name ?? '', previousStatus: l.previousStatus, newStatus: l.newStatus,
      previousNote: l.previousNote, newNote: l.newNote, changedByName: l.changedByName, createdAt: l.createdAt,
    }));
  };

  const sessionNoteShape = (note: any, scheduleId: string, sessionDate: string) => ({
    id: note?.id ?? null, scheduleId, sessionDate,
    lessonPlanNotes: note?.lessonPlanNotes ?? '', teachingNotes: note?.teachingNotes ?? '', summaryNotes: note?.summaryNotes ?? '',
    completedTopicIds: parseJson<string[]>(note?.completedTopicIdsJson, []),
    sharedWithStudents: note?.sharedWithStudents ?? false, archivedAt: note?.archivedAt ?? null, updatedAt: note?.updatedAt ?? null,
  });

  const pollBase = (poll: any) => ({
    id: poll.id, scheduleId: poll.scheduleId, sessionDate: poll.sessionDate, type: poll.type, prompt: poll.prompt,
    options: parseJson<PollOption[]>(poll.optionsJson, []), allowMultiple: poll.allowMultiple, status: poll.status,
    createdAt: poll.createdAt, closedAt: poll.closedAt, createdById: poll.createdById,
  });

  /** Thống kê gộp; textResponses (có danh tính) chỉ dành cho giảng viên. */
  const pollStats = (poll: any, rosterSize: number, withIdentity: boolean) => {
    const options = parseJson<PollOption[]>(poll.optionsJson, []);
    const responses: any[] = poll.responses ?? [];
    const optionCounts: Record<string, number> = Object.fromEntries(options.map((o) => [o.id, 0]));
    for (const r of responses) for (const id of parseJson<string[]>(r.selectedJson, [])) if (id in optionCounts) optionCounts[id] += 1;
    return {
      totalResponses: responses.length,
      responseRate: rosterSize ? Math.round((responses.length / rosterSize) * 1000) / 10 : 0,
      correctCount: responses.filter((r) => r.isCorrect === true).length,
      optionCounts,
      ...(withIdentity ? {
        textResponses: responses.filter((r) => r.textResponse).map((r) => ({ userId: r.userId, studentName: r.user?.name ?? '', textResponse: r.textResponse, submittedAt: r.submittedAt })),
      } : {}),
    };
  };

  const teacherPolls = async (scheduleId: string, sessionDate: string, rosterSize: number) => {
    const polls = await deps().prisma.liveSessionPoll.findMany({
      where: { scheduleId, sessionDate }, orderBy: { createdAt: 'desc' },
      include: { responses: { include: { user: { select: { name: true } } } } },
    });
    return polls.map((p) => ({ ...pollBase(p), correctOptionIds: parseJson<string[]>(p.correctOptionIdsJson, []), stats: pollStats(p, rosterSize, true) }));
  };

  const assignmentsOf = async (scheduleId: string) => {
    const rows = await deps().prisma.classAssignment.findMany({
      where: { scheduleId }, orderBy: { dueAt: 'asc' }, include: { submissions: { select: { status: true, isDraftGrade: true } } },
    });
    return rows.map((a) => {
      const graded = a.submissions.filter((s) => s.status === 'GRADED' && !s.isDraftGrade).length;
      return {
        id: a.id, title: a.title, dueAt: a.dueAt, status: a.status, isPublished: a.isPublished, rubricId: a.rubricId, maxScore: a.maxScore,
        submittedCount: a.submissions.length, gradedCount: graded, pendingCount: a.submissions.length - graded,
      };
    });
  };

  const buildRoster = async (schedule: any, sessionDate: string) => {
    const { prisma } = deps();
    const enrollments = await rosterOf(schedule);
    const userIds = enrollments.map((e) => e.userId);
    const [attendances, assignments, submissions] = await Promise.all([
      prisma.sessionAttendance.findMany({ where: { scheduleId: schedule.id, userId: { in: userIds } } }),
      prisma.classAssignment.findMany({ where: { scheduleId: schedule.id, isPublished: true, status: { not: 'DRAFT' } }, select: { id: true, maxScore: true } }),
      prisma.assignmentSubmission.findMany({ where: { scheduleId: schedule.id, userId: { in: userIds } }, select: { userId: true, assignmentId: true, status: true, isDraftGrade: true, score: true, maxScore: true } }),
    ]);
    const assignmentIds = new Set(assignments.map((a) => a.id));
    return enrollments.map((e) => {
      const mine = attendances.filter((a) => a.userId === e.userId);
      const today = mine.find((a) => a.sessionDate === sessionDate);
      const rateSummary = summarize(mine.map((a) => a.status as AttendanceStatus));
      const absentCount = rateSummary.absent;
      const subs = submissions.filter((s) => s.userId === e.userId && assignmentIds.has(s.assignmentId));
      const pendingAssignments = assignments.length - subs.length;
      const scored = subs.filter((s) => s.status === 'GRADED' && !s.isDraftGrade && s.score !== null && (s.maxScore ?? 0) > 0);
      const avgScore = scored.length ? round2(scored.reduce((sum, s) => sum + ((s.score as number) / (s.maxScore as number)) * 10, 0) / scored.length) : null;
      const attendanceRate = mine.length ? rateSummary.attendanceRate : 0;
      const atRiskReasons: string[] = [];
      if (mine.length >= 1 && attendanceRate < 75) atRiskReasons.push(`Chuyên cần thấp (${attendanceRate}%)`);
      if (absentCount >= 2) atRiskReasons.push(`Vắng ${absentCount} buổi`);
      if (pendingAssignments >= 2) atRiskReasons.push(`Còn ${pendingAssignments} bài tập chưa nộp`);
      if (avgScore !== null && avgScore < 5) atRiskReasons.push(`Điểm trung bình thấp (${avgScore}/10)`);
      return {
        userId: e.userId, name: e.user.name, email: e.user.email, studentCode: e.user.studentCode ?? '', enrollmentId: e.id,
        attendance: { status: (today?.status ?? 'UNMARKED') as AttendanceStatus | 'UNMARKED', note: today?.note ?? '', updatedAt: today?.updatedAt ?? null },
        attendanceRate, absentCount, pendingAssignments, avgScore, atRisk: atRiskReasons.length > 0, atRiskReasons,
      };
    });
  };

  const scheduleShape = (s: any) => ({
    id: s.id, courseId: s.courseId, courseTitle: s.course?.title ?? '', name: s.name, code: s.code, days: s.days, time: s.time, room: s.room,
    meetLink: s.meetLink, instructorName: s.instructorName || s.course?.instructor || '', teacherId: s.teacherId, status: s.status,
    isPublished: s.isPublished, startDate: s.startDate, endDate: s.endDate, maxStudents: s.maxStudents,
  });

  const lessonPlanOf = async (courseId: string) => {
    const lessons = await deps().prisma.lesson.findMany({ where: { courseId }, include: { chapter: { select: { title: true, orderNo: true } } } });
    return lessons
      .sort((a, b) => (a.chapter?.orderNo ?? 1e9) - (b.chapter?.orderNo ?? 1e9) || a.orderNo - b.orderNo)
      .map((l) => ({ id: l.id, chapterTitle: l.chapter?.title ?? '', title: l.title, orderNo: l.orderNo, durationMinutes: l.durationMinutes, status: l.status }));
  };

  const summaryAttendance = (roster: Awaited<ReturnType<typeof buildRoster>>) => summarize(roster.map((r) => r.attendance.status));

  // ---------- TC01: Cockpit tổng hợp ----------
  app.get('/api/instructor/cockpit/:scheduleId', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const sessionDate = requireDate(req.query.sessionDate, res);
      if (!sessionDate) return;
      const schedule = await managed(String(req.params.scheduleId), res);
      const roster = await buildRoster(schedule, sessionDate);
      const [auditLogs, lessonPlanTopics, note, polls, assignments, queue] = await Promise.all([
        auditLogsOf(schedule.id, sessionDate),
        lessonPlanOf(schedule.courseId),
        prisma.liveSessionNote.findUnique({ where: { scheduleId_sessionDate: { scheduleId: schedule.id, sessionDate } } }),
        teacherPolls(schedule.id, sessionDate, roster.length),
        assignmentsOf(schedule.id),
        prisma.assignmentSubmission.findMany({
          where: { scheduleId: schedule.id, OR: [{ status: { not: 'GRADED' } }, { isDraftGrade: true }] },
          orderBy: { submittedAt: 'asc' }, take: 100,
          include: { user: { select: { name: true, email: true } }, assignment: { select: { title: true, maxScore: true, rubricId: true } } },
        }),
      ]);
      const sessions = (schedule.sessions ?? []) as any[];
      const sessionInfo = sessions.find((s) => s.sessionDate === sessionDate) ?? null;
      const gradingQueue = queue
        .map((s) => ({
          submissionId: s.id, assignmentId: s.assignmentId, assignmentTitle: s.assignment.title, maxScore: s.assignment.maxScore, rubricId: s.assignment.rubricId,
          userId: s.userId, studentName: s.user.name, studentEmail: s.user.email, status: s.status, isDraftGrade: s.isDraftGrade,
          score: s.score, feedback: s.feedback, version: s.version, submittedAt: s.submittedAt,
        }))
        .sort((a, b) => Number(a.isDraftGrade) - Number(b.isDraftGrade));
      res.json({
        schedule: scheduleShape(schedule), sessionDate, sessionInfo,
        availableSessionDates: sessions.map((s) => ({ sessionDate: s.sessionDate, sessionNumber: s.sessionNumber, title: s.title, status: s.status })),
        roster, attendanceSummary: summaryAttendance(roster), attendanceAuditLogs: auditLogs,
        lessonPlanTopics, sessionNote: sessionNoteShape(note, schedule.id, sessionDate), polls, assignments, gradingQueue,
        atRiskStudents: roster.filter((r) => r.atRisk).map((r) => ({ userId: r.userId, name: r.name, email: r.email, studentCode: r.studentCode, attendanceRate: r.attendanceRate, absentCount: r.absentCount, pendingAssignments: r.pendingAssignments, avgScore: r.avgScore, reasons: r.atRiskReasons })),
      });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---------- TC02: Điểm danh thủ công ----------
  app.put('/api/instructor/cockpit/:scheduleId/attendance', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma, scheduleTransaction } = deps();
      const schedule = await managed(String(req.params.scheduleId), res);
      const sessionDate = req.body?.sessionDate;
      if (!isIsoDate(sessionDate)) return fail(res, 400, 'sessionDate phải theo định dạng YYYY-MM-DD.');
      const entries = req.body?.entries;
      if (!Array.isArray(entries) || !entries.length || entries.length > 500) return fail(res, 400, 'entries phải là danh sách 1–500 học viên.');
      const byUser = new Map<string, { status: AttendanceStatus; note: string | undefined }>();
      for (const entry of entries) {
        if (!entry || typeof entry.userId !== 'string' || !entry.userId) return fail(res, 400, 'Mỗi dòng điểm danh cần userId.');
        if (!ATTENDANCE_STATUSES.includes(entry.status)) return fail(res, 400, 'status phải là PRESENT, LATE, EXCUSED hoặc ABSENT.');
        if (entry.note !== undefined && typeof entry.note !== 'string') return fail(res, 400, 'note phải là chuỗi.');
        byUser.set(entry.userId, { status: entry.status, note: entry.note === undefined ? undefined : cleanText(entry.note, 500) });
      }
      const roster = new Set((await rosterOf(schedule)).map((e) => e.userId));
      for (const userId of byUser.keys()) if (!roster.has(userId)) return fail(res, 400, 'Có học viên không thuộc lớp này (hoặc đã bị thu hồi quyền học).', { userId });
      const changedByName = await actorName(res.locals.userId);
      const updatedCount = await scheduleTransaction(async (tx) => {
        let changed = 0;
        for (const [userId, entry] of byUser) {
          const current = await tx.sessionAttendance.findUnique({ where: { scheduleId_sessionDate_userId: { scheduleId: schedule.id, sessionDate, userId } } });
          const note = entry.note ?? current?.note ?? '';
          if (current && current.status === entry.status && current.note === note) continue;
          await tx.sessionAttendance.upsert({
            where: { scheduleId_sessionDate_userId: { scheduleId: schedule.id, sessionDate, userId } },
            create: { scheduleId: schedule.id, sessionDate, userId, status: entry.status, note, markedById: res.locals.userId },
            update: { status: entry.status, note, markedById: res.locals.userId },
          });
          await tx.attendanceAuditLog.create({
            data: {
              scheduleId: schedule.id, sessionDate, userId, previousStatus: current?.status ?? '', newStatus: entry.status,
              previousNote: current?.note ?? '', newNote: note, changedById: res.locals.userId, changedByName,
            },
          });
          changed += 1;
        }
        return changed;
      });
      const roster2 = await buildRoster(schedule, sessionDate);
      res.json({ success: true, updatedCount, attendanceSummary: summaryAttendance(roster2), attendanceAuditLogs: await auditLogsOf(schedule.id, sessionDate) });
      void prisma;
    } catch (error) { deps().sendError(res, error); }
  });

  // ---------- Ghi chú buổi dạy ----------
  app.put('/api/instructor/cockpit/:scheduleId/notes', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const schedule = await managed(String(req.params.scheduleId), res);
      const body = req.body ?? {};
      if (!isIsoDate(body.sessionDate)) return fail(res, 400, 'sessionDate phải theo định dạng YYYY-MM-DD.');
      const data: Record<string, unknown> = { teacherId: res.locals.userId };
      for (const field of ['lessonPlanNotes', 'teachingNotes', 'summaryNotes']) {
        if (body[field] === undefined) continue;
        if (typeof body[field] !== 'string') return fail(res, 400, `${field} phải là chuỗi.`);
        data[field] = cleanText(body[field], 10000);
      }
      if (body.completedTopicIds !== undefined) {
        if (!Array.isArray(body.completedTopicIds) || body.completedTopicIds.length > 500) return fail(res, 400, 'completedTopicIds phải là danh sách id bài học.');
        const ids = [...new Set(body.completedTopicIds.map((id: unknown) => String(id)))] as string[];
        const valid = await prisma.lesson.count({ where: { courseId: schedule.courseId, id: { in: ids } } });
        if (valid !== ids.length) return fail(res, 400, 'Có chủ đề không thuộc khóa học của lớp này.');
        data.completedTopicIdsJson = JSON.stringify(ids);
      }
      if (body.sharedWithStudents !== undefined) {
        if (typeof body.sharedWithStudents !== 'boolean') return fail(res, 400, 'sharedWithStudents phải là boolean.');
        data.sharedWithStudents = body.sharedWithStudents;
      }
      if (body.archive !== undefined) {
        if (typeof body.archive !== 'boolean') return fail(res, 400, 'archive phải là boolean.');
        data.archivedAt = body.archive ? new Date() : null;
      }
      const note = await prisma.liveSessionNote.upsert({
        where: { scheduleId_sessionDate: { scheduleId: schedule.id, sessionDate: body.sessionDate } },
        create: { scheduleId: schedule.id, sessionDate: body.sessionDate, ...data } as any,
        update: data as any,
      });
      res.json({ success: true, sessionNote: sessionNoteShape(note, schedule.id, body.sessionDate) });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---------- TC03: Poll / câu hỏi nhanh ----------
  app.post('/api/instructor/cockpit/:scheduleId/polls', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const schedule = await managed(String(req.params.scheduleId), res);
      if (!isIsoDate(req.body?.sessionDate)) return fail(res, 400, 'sessionDate phải theo định dạng YYYY-MM-DD.');
      const { data, error } = validatePollInput(req.body);
      if (!data) return fail(res, 400, error!);
      const poll = await prisma.liveSessionPoll.create({
        data: {
          scheduleId: schedule.id, sessionDate: req.body.sessionDate, createdById: res.locals.userId, type: data.type, prompt: data.prompt,
          optionsJson: JSON.stringify(data.options), correctOptionIdsJson: JSON.stringify(data.correctOptionIds), allowMultiple: data.allowMultiple,
        },
        include: { responses: true },
      });
      res.status(201).json({ poll: { ...pollBase(poll), correctOptionIds: data.correctOptionIds, stats: pollStats(poll, (await rosterOf(schedule)).length, true) } });
    } catch (error) { deps().sendError(res, error); }
  });

  app.patch('/api/instructor/cockpit/polls/:pollId/status', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const found = await prisma.liveSessionPoll.findUnique({ where: { id: String(req.params.pollId) } });
      if (!found) return fail(res, 404, 'Không tìm thấy câu hỏi.');
      const schedule = await managed(found.scheduleId, res);
      const status = req.body?.status;
      if (status !== 'OPEN' && status !== 'CLOSED') return fail(res, 400, 'status phải là OPEN hoặc CLOSED.');
      const poll = await prisma.liveSessionPoll.update({
        where: { id: found.id }, data: { status, closedAt: status === 'CLOSED' ? new Date() : null },
        include: { responses: { include: { user: { select: { name: true } } } } },
      });
      res.json({ poll: { ...pollBase(poll), correctOptionIds: parseJson<string[]>(poll.correctOptionIdsJson, []), stats: pollStats(poll, (await rosterOf(schedule)).length, true) } });
    } catch (error) { deps().sendError(res, error); }
  });

  /** Học viên ACTIVE của đúng lớp này (đăng ký/được trung tâm xếp). Khác → 403 LMS_ACCESS_REQUIRED. */
  const requireStudentOfSchedule = async (res: Response, scheduleId: string) => {
    const { prisma, parseScheduleIds } = deps();
    const schedule = await prisma.schedule.findUnique({ where: { id: scheduleId }, include: { course: { select: { id: true, title: true, instructor: true } }, sessions: { orderBy: { sessionNumber: 'asc' } } } });
    if (!schedule) { fail(res, 404, 'Không tìm thấy lớp học phần.'); return null; }
    const enrollment = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId: schedule.courseId, userId: res.locals.userId } } });
    if (!enrollment || enrollment.accessStatus !== 'ACTIVE' || !parseScheduleIds(enrollment).includes(schedule.id)) {
      fail(res, 403, 'Bạn cần có quyền học lớp này.', { code: 'LMS_ACCESS_REQUIRED' });
      return null;
    }
    return schedule;
  };

  const learnerPollView = (poll: any, userId: string, rosterSize: number) => {
    const mine = (poll.responses ?? []).find((r: any) => r.userId === userId) ?? null;
    const stats = pollStats(poll, rosterSize, false);
    const correct = parseJson<string[]>(poll.correctOptionIdsJson, []);
    const hide = poll.type === 'KNOWLEDGE_CHECK' && poll.status === 'OPEN' && !mine;
    return {
      ...pollBase(poll),
      correctOptionIds: poll.type === 'KNOWLEDGE_CHECK' && !hide ? correct : [],
      myResponse: mine ? { selectedOptionIds: parseJson<string[]>(mine.selectedJson, []), textResponse: mine.textResponse, isCorrect: mine.isCorrect, submittedAt: mine.submittedAt } : null,
      stats: { totalResponses: stats.totalResponses, responseRate: stats.responseRate, optionCounts: stats.optionCounts },
    };
  };

  app.get('/api/learn/schedules/:scheduleId/polls', deps().auth, async (req, res) => {
    try {
      const { prisma } = deps();
      const sessionDate = requireDate(req.query.sessionDate, res);
      if (!sessionDate) return;
      const schedule = await requireStudentOfSchedule(res, String(req.params.scheduleId));
      if (!schedule) return;
      const [polls, size] = await Promise.all([
        prisma.liveSessionPoll.findMany({ where: { scheduleId: schedule.id, sessionDate }, orderBy: { createdAt: 'desc' }, include: { responses: true } }),
        rosterOf(schedule).then((r) => r.length),
      ]);
      res.json({ polls: polls.map((p) => learnerPollView(p, res.locals.userId, size)) });
    } catch (error) { deps().sendError(res, error); }
  });

  app.post('/api/learn/polls/:pollId/respond', deps().auth, async (req, res) => {
    try {
      const { prisma } = deps();
      const found = await prisma.liveSessionPoll.findUnique({ where: { id: String(req.params.pollId) } });
      if (!found) return fail(res, 404, 'Không tìm thấy câu hỏi.');
      const schedule = await requireStudentOfSchedule(res, found.scheduleId);
      if (!schedule) return;
      if (found.status !== 'OPEN') return fail(res, 409, 'Câu hỏi đã đóng.', { code: 'POLL_CLOSED' });
      const options = parseJson<PollOption[]>(found.optionsJson, []);
      const selectedRaw = req.body?.selectedOptionIds;
      if (selectedRaw !== undefined && !Array.isArray(selectedRaw)) return fail(res, 400, 'selectedOptionIds phải là danh sách.');
      const selected = [...new Set((selectedRaw ?? []).map((id: unknown) => String(id)))] as string[];
      const textResponse = cleanText(req.body?.textResponse, 1000);
      const ids = new Set(options.map((o) => o.id));
      if (selected.some((id) => !ids.has(id))) return fail(res, 400, 'Lựa chọn không hợp lệ.');
      if (selected.length > 1 && !found.allowMultiple) return fail(res, 400, 'Câu hỏi này chỉ được chọn một đáp án.');
      if (!selected.length && !textResponse) return fail(res, 400, 'Cần chọn đáp án hoặc nhập câu trả lời.');
      if (options.length && !selected.length && found.type !== 'FEEDBACK') return fail(res, 400, 'Cần chọn ít nhất một đáp án.');
      const isCorrect = found.type === 'KNOWLEDGE_CHECK' ? gradeKnowledgeCheck(parseJson<string[]>(found.correctOptionIdsJson, []), selected) : null;
      const response = await prisma.liveSessionPollResponse.upsert({
        where: { pollId_userId: { pollId: found.id, userId: res.locals.userId } },
        create: { pollId: found.id, userId: res.locals.userId, selectedJson: JSON.stringify(selected), textResponse, isCorrect },
        update: { selectedJson: JSON.stringify(selected), textResponse, isCorrect, submittedAt: new Date() },
      });
      const full = await prisma.liveSessionPoll.findUniqueOrThrow({ where: { id: found.id }, include: { responses: true } });
      const view = learnerPollView(full, res.locals.userId, (await rosterOf(schedule)).length);
      res.json({
        response: { id: response.id, selectedOptionIds: selected, textResponse: response.textResponse, isCorrect: response.isCorrect, submittedAt: response.submittedAt },
        isCorrect, stats: view.stats,
      });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---------- TC04: Kho nhận xét mẫu Rubric ----------
  const commentShape = (c: any) => ({ id: c.id, courseId: c.courseId, createdById: c.createdById, tag: c.tag, content: c.content, usageCount: c.usageCount, createdAt: c.createdAt, updatedAt: c.updatedAt });
  const visibleCommentWhere = async (locals: any) => {
    if (locals.userRole === 'ADMIN') return {};
    const scope = await deps().instructorScope(locals.userId);
    return { OR: [{ courseId: null }, { createdById: locals.userId }, { courseId: { in: [...scope.courseIds] } }] };
  };

  app.get('/api/admin/rubric-comments', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma, query, assertCourseManageAccess } = deps();
      const courseId = query(req.query.courseId).trim();
      const q = query(req.query.q).trim();
      if (courseId) await assertCourseManageAccess(courseId, res.locals);
      const rows = await prisma.rubricCommentBank.findMany({
        where: { AND: [await visibleCommentWhere(res.locals), courseId ? { OR: [{ courseId }, { courseId: null }] } : {}] },
        orderBy: [{ usageCount: 'desc' }, { updatedAt: 'desc' }],
      });
      const comments = rows.filter((c) => !q || matchesSearch(q, [c.tag, c.content])).map(commentShape);
      res.json({ comments, starterComments: STARTER_RUBRIC_COMMENTS });
    } catch (error) { deps().sendError(res, error); }
  });

  app.post('/api/admin/rubric-comments', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma, assertCourseManageAccess } = deps();
      const content = cleanText(req.body?.content, 1000);
      const tag = cleanText(req.body?.tag, 40) || 'Chung';
      if (!content) return fail(res, 400, 'Cần nhập nội dung nhận xét.');
      let courseId: string | null = null;
      if (req.body?.courseId !== undefined && req.body.courseId !== null && req.body.courseId !== '') {
        if (typeof req.body.courseId !== 'string') return fail(res, 400, 'courseId không hợp lệ.');
        await assertCourseManageAccess(req.body.courseId, res.locals);
        courseId = req.body.courseId;
      }
      const comment = await prisma.rubricCommentBank.create({ data: { courseId, createdById: res.locals.userId, tag, content } });
      res.status(201).json({ comment: commentShape(comment) });
    } catch (error) { deps().sendError(res, error); }
  });

  app.delete('/api/admin/rubric-comments/:id', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const found = await prisma.rubricCommentBank.findUnique({ where: { id: String(req.params.id) } });
      if (!found) return fail(res, 404, 'Không tìm thấy nhận xét mẫu.');
      if (res.locals.userRole !== 'ADMIN' && found.createdById !== res.locals.userId) return fail(res, 403, 'Chỉ người tạo hoặc quản trị viên mới được xóa nhận xét mẫu.');
      await prisma.rubricCommentBank.delete({ where: { id: found.id } });
      res.json({ success: true });
    } catch (error) { deps().sendError(res, error); }
  });

  app.post('/api/admin/rubric-comments/:id/use', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const found = await prisma.rubricCommentBank.findFirst({ where: { AND: [{ id: String(req.params.id) }, await visibleCommentWhere(res.locals)] } });
      if (!found) {
        const exists = await prisma.rubricCommentBank.findUnique({ where: { id: String(req.params.id) }, select: { id: true } });
        return fail(res, exists ? 403 : 404, exists ? 'Không có quyền dùng nhận xét mẫu này.' : 'Không tìm thấy nhận xét mẫu.');
      }
      const comment = await prisma.rubricCommentBank.update({ where: { id: found.id }, data: { usageCount: { increment: 1 } } });
      res.json({ comment: commentShape(comment) });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---------- TC05: Báo cáo tổng kết buổi giảng ----------
  app.get('/api/instructor/cockpit/:scheduleId/report', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const sessionDate = requireDate(req.query.sessionDate, res);
      if (!sessionDate) return;
      const schedule = await managed(String(req.params.scheduleId), res);
      const roster = await buildRoster(schedule, sessionDate);
      const [note, topics, polls, assignments] = await Promise.all([
        prisma.liveSessionNote.findUnique({ where: { scheduleId_sessionDate: { scheduleId: schedule.id, sessionDate } } }),
        lessonPlanOf(schedule.courseId),
        teacherPolls(schedule.id, sessionDate, roster.length),
        assignmentsOf(schedule.id),
      ]);
      const sessionNote = sessionNoteShape(note, schedule.id, sessionDate);
      const done = new Set(sessionNote.completedTopicIds);
      const completedTopics = topics.filter((t) => done.has(t.id));
      const totalResponses = polls.reduce((sum, p) => sum + p.stats.totalResponses, 0);
      res.json({
        schedule: scheduleShape(schedule), sessionDate, generatedAt: new Date().toISOString(),
        attendanceSummary: summaryAttendance(roster),
        rosterAttendance: roster.map((r) => ({ userId: r.userId, name: r.name, studentCode: r.studentCode, status: r.attendance.status, note: r.attendance.note })),
        contentCompletion: { completedCount: completedTopics.length, totalCount: topics.length, percent: topics.length ? Math.round((completedTopics.length / topics.length) * 1000) / 10 : 0, completedTopics },
        interactionSummary: {
          totalPolls: polls.length, totalResponses,
          avgParticipationRate: polls.length ? Math.round((polls.reduce((sum, p) => sum + p.stats.responseRate, 0) / polls.length) * 10) / 10 : 0,
          polls,
        },
        atRiskStudents: roster.filter((r) => r.atRisk).map((r) => ({ userId: r.userId, name: r.name, reasons: r.atRiskReasons })),
        assignments, sessionNote,
      });
    } catch (error) { deps().sendError(res, error); }
  });

  app.get('/api/learn/schedules/:scheduleId/session-report', deps().auth, async (req, res) => {
    try {
      const { prisma } = deps();
      const sessionDate = requireDate(req.query.sessionDate, res);
      if (!sessionDate) return;
      const schedule = await requireStudentOfSchedule(res, String(req.params.scheduleId));
      if (!schedule) return;
      const note = await prisma.liveSessionNote.findUnique({ where: { scheduleId_sessionDate: { scheduleId: schedule.id, sessionDate } } });
      if (!note || !note.sharedWithStudents) return fail(res, 404, 'Báo cáo buổi học chưa được giảng viên chia sẻ');
      const [topics, assignments, mine] = await Promise.all([
        lessonPlanOf(schedule.courseId),
        prisma.classAssignment.findMany({ where: { scheduleId: schedule.id, isPublished: true, status: { not: 'DRAFT' } }, orderBy: { dueAt: 'asc' }, select: { id: true, title: true, dueAt: true, maxScore: true } }),
        prisma.sessionAttendance.findUnique({ where: { scheduleId_sessionDate_userId: { scheduleId: schedule.id, sessionDate, userId: res.locals.userId } } }),
      ]);
      const done = new Set(parseJson<string[]>(note.completedTopicIdsJson, []));
      const session = schedule.sessions.find((s) => s.sessionDate === sessionDate);
      res.json({
        schedule: { id: schedule.id, courseTitle: schedule.course.title, name: schedule.name, code: schedule.code, room: schedule.room, time: schedule.time },
        sessionDate,
        sessionInfo: session ? { sessionNumber: session.sessionNumber, title: session.title, startTime: session.startTime, endTime: session.endTime, status: session.status } : null,
        completedTopics: topics.filter((t) => done.has(t.id)).map((t) => ({ id: t.id, chapterTitle: t.chapterTitle, title: t.title })),
        summaryNotes: note.summaryNotes,
        assignments,
        myAttendance: { status: mine?.status ?? 'UNMARKED', note: mine?.note ?? '' },
      });
    } catch (error) { deps().sendError(res, error); }
  });
};
