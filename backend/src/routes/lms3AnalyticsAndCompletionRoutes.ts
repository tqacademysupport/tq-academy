import type { Request, Response } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { type Lms3Register, parseJson, round2, text } from './lms3Deps.js';
import { csvCell } from './lms3RubricRoutes.js';
import { isAttemptReleased } from './lms3AssessmentRoutes.js';

// ============================================================================
// LMS 3.0 · G8 — Điều kiện hoàn thành khóa & chứng chỉ
//             G9 — Learning Analytics 3 vai trò + xuất CSV
// ============================================================================

export type CompletionRule = {
  minLessonPercent: number | null;
  minAttendancePercent: number | null;
  minAverageScore: number | null;
  requiredExamIds: string[];
};

const EMPTY_RULE: CompletionRule = { minLessonPercent: null, minAttendancePercent: null, minAverageScore: null, requiredExamIds: [] };

const numOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

export function parseCompletionRule(raw: string | null | undefined): CompletionRule {
  const data = parseJson<Record<string, unknown>>(raw, {});
  const ids = Array.isArray(data.requiredExamIds) ? data.requiredExamIds.map((x) => String(x)).filter(Boolean) : [];
  return {
    minLessonPercent: numOrNull(data.minLessonPercent),
    minAttendancePercent: numOrNull(data.minAttendancePercent),
    minAverageScore: numOrNull(data.minAverageScore),
    requiredExamIds: [...new Set(ids)],
  };
}

export const isRuleConfigured = (rule: CompletionRule) =>
  rule.minLessonPercent !== null || rule.minAttendancePercent !== null || rule.minAverageScore !== null || rule.requiredExamIds.length > 0;

/** Tính % an toàn: mẫu số 0 -> null; tử số 0 mà mẫu số > 0 -> 0 thật. */
const pct = (num: number, den: number): number | null => (den > 0 ? round2((num / den) * 100) : null);
const ratio = pct;

const ATTENDED = new Set(['PRESENT', 'LATE']);
const COUNTED_ATT = new Set(['PRESENT', 'LATE', 'ABSENT']); // EXCUSED (vắng có phép) không tính vào mẫu số

const scoreOf10 = (
  s: { score: number | null; maxScore: number | null },
  a: { maxScore: number | null },
): number | null => {
  if (s.score === null || s.score === undefined) return null;
  const max = s.maxScore ?? a.maxScore ?? 10;
  return max > 0 ? (s.score / max) * 10 : null;
};

const isPublishedGrade = (s: { status: string; score: number | null; isDraftGrade?: boolean }) =>
  s.status === 'GRADED' && !s.isDraftGrade && s.score !== null && s.score !== undefined;

export type LegacyCompletion = (enrollment: { id: string; courseId: string; userId: string; completedCurriculumIndexes?: string | null }) => Promise<{
  totalCount: number; completedCount: number; percent: number; eligible: boolean;
}>;

export type CompletionEvaluation = {
  courseId: string;
  courseTitle: string;
  configured: boolean;
  eligible: boolean;
  rule: CompletionRule;
  metrics: {
    lessonPercent: number | null; completedLessons: number; totalLessons: number;
    attendancePercent: number | null; attendedSessions: number; totalSessions: number;
    averageScore10: number | null; gradedAssignmentsCount: number;
    passedExamIds: string[]; requiredExamsPassedCount: number; requiredExamsTotalCount: number;
  };
  criteria: Array<{ key: string; label: string; required: string | number; actual: string | number | null; passed: boolean }>;
  missingReasons: string[];
  legacy: { totalCount: number; completedCount: number; percent: number; eligible: boolean } | null;
};

/**
 * Bộ đánh giá hoàn thành dùng chung cho GET /api/my/completion và POST /api/my/certificates/issue.
 * Khóa chưa cấu hình -> quy tắc Step 8 hiện hành (hàm legacy), tuyệt đối không đổi hành vi cũ.
 */
export async function evaluateCourseCompletion(
  prisma: PrismaClient,
  input: { courseId: string; userId: string; legacy?: LegacyCompletion },
): Promise<CompletionEvaluation | null> {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId }, select: { id: true, title: true, completionRule: true },
  });
  if (!course) return null;
  const rule = parseCompletionRule(course.completionRule);
  const configured = isRuleConfigured(rule);
  const rawEnrollment = await prisma.enrollment.findUnique({
    where: { courseId_userId: { courseId: course.id, userId: input.userId } },
  });
  // Quyền học đã bị thu hồi (về Khách) không được tính hoàn thành/cấp chứng chỉ.
  const enrollment = rawEnrollment && rawEnrollment.accessStatus === 'ACTIVE' ? rawEnrollment : null;

  const lessons = await prisma.lesson.findMany({ where: { courseId: course.id, status: 'PUBLISHED' }, select: { id: true } });
  const completedLessons = enrollment && lessons.length
    ? await prisma.lessonProgress.count({
      where: { enrollmentId: enrollment.id, status: 'COMPLETED', lessonId: { in: lessons.map((l) => l.id) } },
    })
    : 0;

  const schedules = await prisma.schedule.findMany({ where: { courseId: course.id }, select: { id: true } });
  const scheduleIds = schedules.map((s) => s.id);
  const attendance = scheduleIds.length
    ? await prisma.sessionAttendance.findMany({
      where: { userId: input.userId, scheduleId: { in: scheduleIds } }, select: { status: true },
    })
    : [];
  const counted = attendance.filter((a) => COUNTED_ATT.has(a.status));
  const attendedSessions = counted.filter((a) => ATTENDED.has(a.status)).length;

  const submissions = await prisma.assignmentSubmission.findMany({
    where: { userId: input.userId, assignment: { courseId: course.id } },
    include: { assignment: { select: { maxScore: true } } },
  });
  const scores = submissions.filter(isPublishedGrade).map((s) => scoreOf10(s, s.assignment)).filter((x): x is number => x !== null);
  const averageScore10 = scores.length ? round2(scores.reduce((a, b) => a + b, 0) / scores.length) : null;

  let passedExamIds: string[] = [];
  if (rule.requiredExamIds.length) {
    const attempts = await prisma.examAttempt.findMany({
      where: { userId: input.userId, examId: { in: rule.requiredExamIds }, passed: true, status: 'SUBMITTED' },
      include: { exam: { select: { releasePolicy: true } } },
    });
    passedExamIds = [...new Set(attempts.filter((a) => isAttemptReleased(a, a.exam)).map((a) => a.examId))];
  }

  const lessonPercent = pct(completedLessons, lessons.length);
  const attendancePercent = pct(attendedSessions, counted.length);
  const metrics = {
    lessonPercent, completedLessons, totalLessons: lessons.length,
    attendancePercent, attendedSessions, totalSessions: counted.length,
    averageScore10, gradedAssignmentsCount: scores.length,
    passedExamIds, requiredExamsPassedCount: passedExamIds.length, requiredExamsTotalCount: rule.requiredExamIds.length,
  };

  const criteria: CompletionEvaluation['criteria'] = [];
  const missingReasons: string[] = [];
  let legacy: CompletionEvaluation['legacy'] = null;
  let eligible: boolean;

  if (!configured) {
    if (enrollment && input.legacy) {
      legacy = await input.legacy(enrollment);
    } else {
      legacy = { totalCount: lessons.length, completedCount: completedLessons, percent: Math.round(((lessonPercent ?? 0))), eligible: lessons.length > 0 && completedLessons >= lessons.length };
    }
    eligible = Boolean(enrollment) && legacy.eligible;
    criteria.push({ key: 'LESSONS_ALL', label: 'Hoàn thành 100% bài học', required: 100, actual: legacy.percent, passed: eligible });
    if (!eligible) missingReasons.push(`Bạn cần hoàn thành 100% khóa học (hiện tại: ${legacy.percent}%).`);
  } else {
    if (rule.minLessonPercent !== null) {
      const ok = lessonPercent !== null && lessonPercent >= rule.minLessonPercent;
      criteria.push({ key: 'LESSON_PERCENT', label: 'Tiến độ bài học tối thiểu (%)', required: rule.minLessonPercent, actual: lessonPercent, passed: ok });
      if (!ok) missingReasons.push(`Tiến độ bài học cần đạt tối thiểu ${rule.minLessonPercent}% (hiện tại: ${lessonPercent ?? 0}%).`);
    }
    if (rule.minAttendancePercent !== null) {
      const ok = attendancePercent !== null && attendancePercent >= rule.minAttendancePercent;
      criteria.push({ key: 'ATTENDANCE_PERCENT', label: 'Chuyên cần tối thiểu (%)', required: rule.minAttendancePercent, actual: attendancePercent, passed: ok });
      if (!ok) missingReasons.push(`Chuyên cần cần đạt tối thiểu ${rule.minAttendancePercent}% (hiện tại: ${attendancePercent ?? 0}%).`);
    }
    if (rule.minAverageScore !== null) {
      const ok = averageScore10 !== null && averageScore10 >= rule.minAverageScore;
      criteria.push({ key: 'AVERAGE_SCORE', label: 'Điểm trung bình bài tập tối thiểu (thang 10)', required: rule.minAverageScore, actual: averageScore10, passed: ok });
      if (!ok) {
        missingReasons.push(averageScore10 === null
          ? `Chưa có bài tập nào được công bố điểm (cần điểm trung bình tối thiểu ${rule.minAverageScore}).`
          : `Điểm trung bình cần đạt tối thiểu ${rule.minAverageScore} (hiện tại: ${averageScore10}).`);
      }
    }
    if (rule.requiredExamIds.length) {
      const ok = passedExamIds.length >= rule.requiredExamIds.length;
      criteria.push({
        key: 'REQUIRED_EXAMS', label: 'Đạt các đề thi bắt buộc', required: rule.requiredExamIds.length,
        actual: passedExamIds.length, passed: ok,
      });
      if (!ok) missingReasons.push(`Cần đạt ${rule.requiredExamIds.length} đề thi bắt buộc (đã đạt: ${passedExamIds.length}).`);
    }
    eligible = Boolean(enrollment) && criteria.every((c) => c.passed);
  }
  if (!enrollment) missingReasons.unshift('Bạn chưa ghi danh khóa học này.');

  return { courseId: course.id, courseTitle: course.title, configured, eligible, rule, metrics, criteria, missingReasons, legacy };
}

// ----------------------------------------------------------------------------
// Analytics
// ----------------------------------------------------------------------------
const VN_OFFSET_MS = 7 * 3600_000;
const vnDate = (date: Date) => new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

let legacyCompletion: LegacyCompletion | undefined;
/** server.ts tiêm bộ đánh giá Step 8 hiện hành để khóa chưa cấu hình rule giữ nguyên hành vi cũ. */
export const setLegacyCompletion = (fn: LegacyCompletion) => { legacyCompletion = fn; };

export const registerLms3AnalyticsAndCompletionRoutes: Lms3Register = (app, getDeps) => {
  const d = () => getDeps();
  const auth = (req: Request, res: Response, next: any) => d().auth(req, res, next);
  const staff = (req: Request, res: Response, next: any) => d().adminOrInstructor(req, res, next);
  const lms = (req: Request, res: Response, next: any) => d().lmsAccess(req, res, next);
  const fail = (res: Response, error: unknown) => d().sendError(res, error);
  const bad = (status: number, message: string, details: Record<string, unknown> = {}) =>
    new (d().HttpError)(status, message, details);

  // ------------------------------------------------------------ G8 · rule
  const shapeRule = (courseId: string, raw: string) => {
    const rule = parseCompletionRule(raw);
    return { courseId, configured: isRuleConfigured(rule), rule };
  };

  app.get('/api/admin/courses/:id/completion-rule', auth, staff, async (req, res) => {
    try {
      const { prisma, assertCourseManageAccess } = d();
      const course = await assertCourseManageAccess(String(req.params.id), res.locals);
      const row = await prisma.course.findUnique({ where: { id: course.id }, select: { completionRule: true } });
      res.json(shapeRule(course.id, row?.completionRule ?? ''));
    } catch (error) {
      fail(res, error);
    }
  });

  app.put('/api/admin/courses/:id/completion-rule', auth, staff, async (req, res) => {
    try {
      const { prisma, assertCourseManageAccess } = d();
      const course = await assertCourseManageAccess(String(req.params.id), res.locals);
      const body = (req.body || {}) as Record<string, unknown>;
      const field = (name: string, max: number, label: string) => {
        const raw = body[name];
        if (raw === null || raw === undefined || raw === '') return null;
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0 || n > max) throw bad(400, `${label} phải nằm trong khoảng 0..${max}.`);
        return n;
      };
      const minLessonPercent = field('minLessonPercent', 100, 'Tiến độ bài học tối thiểu');
      const minAttendancePercent = field('minAttendancePercent', 100, 'Chuyên cần tối thiểu');
      const minAverageScore = field('minAverageScore', 10, 'Điểm trung bình tối thiểu');
      const rawIds = body.requiredExamIds;
      if (rawIds !== undefined && rawIds !== null && !Array.isArray(rawIds)) throw bad(400, 'requiredExamIds phải là mảng.');
      const requiredExamIds = [...new Set(((rawIds as unknown[]) || []).map((x) => text(x)).filter(Boolean))];
      if (requiredExamIds.length > 50) throw bad(400, 'Tối đa 50 đề thi bắt buộc.');
      if (requiredExamIds.length) {
        const found = await prisma.exam.count({ where: { id: { in: requiredExamIds }, courseId: course.id } });
        if (found !== requiredExamIds.length) throw bad(400, 'Có đề thi không thuộc khóa học này.');
      }
      const rule: CompletionRule = { minLessonPercent, minAttendancePercent, minAverageScore, requiredExamIds };
      const configured = isRuleConfigured(rule);
      await prisma.course.update({ where: { id: course.id }, data: { completionRule: configured ? JSON.stringify(rule) : '' } });
      res.json({ success: true, courseId: course.id, configured, rule: configured ? rule : EMPTY_RULE });
    } catch (error) {
      fail(res, error);
    }
  });

  app.get('/api/my/completion/:courseId', auth, lms, async (req, res) => {
    try {
      const { prisma } = d();
      const courseId = String(req.params.courseId);
      const userId = String(res.locals.userId);
      const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, instructorId: true } });
      if (!course) throw bad(404, 'Không tìm thấy khóa học.');
      const enrollment = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } }, select: { id: true, accessStatus: true } });
      const role = res.locals.userRole;
      const canPreview = role === 'ADMIN' || (role === 'INSTRUCTOR' && course.instructorId === userId);
      if ((!enrollment || enrollment.accessStatus !== 'ACTIVE') && !canPreview) throw bad(403, 'Bạn chưa ghi danh khóa học này.');
      const ev = (await evaluateCourseCompletion(prisma, { courseId, userId, legacy: legacyCompletion }))!;
      const certificate = await prisma.courseCertificate.findUnique({ where: { courseId_userId: { courseId, userId } } });
      const { legacy: _legacy, ...rest } = ev;
      res.json({
        ...rest,
        certificate: certificate
          ? { id: certificate.id, code: certificate.code, issuedAt: certificate.issuedAt, status: certificate.status }
          : null,
      });
    } catch (error) {
      fail(res, error);
    }
  });

  // ------------------------------------------------------------ G9 · analytics
  type Filters = { days: number; courseId: string; scheduleId: string };

  function parseFilters(req: Request): Filters {
    const q = d().query;
    const rawDays = q(req.query.days);
    let days = rawDays ? Number(rawDays) : 30;
    if (!Number.isFinite(days)) days = 30;
    days = Math.min(365, Math.max(1, Math.floor(days)));
    return { days, courseId: q(req.query.courseId), scheduleId: q(req.query.scheduleId) };
  }

  async function computeAnalytics(role: string, userId: string, filters: Filters) {
    const { prisma, instructorScope, parseScheduleIds, isGradedSubmission } = d();
    const isStudent = role !== 'ADMIN' && role !== 'INSTRUCTOR';
    const now = new Date();
    const cutoff = new Date(now.getTime() - filters.days * 86400_000);
    const cutoffDate = vnDate(cutoff);

    // ---- phạm vi
    type Sch = { id: string; code: string; name: string; courseId: string };
    let scopedSchedules: Sch[] = [];
    let scopedEnrollments: Array<Awaited<ReturnType<typeof prisma.enrollment.findMany>>[number]> = [];
    const selectSch = { id: true, code: true, name: true, courseId: true } as const;
    let availableCourseIds: Set<string>;

    if (role === 'ADMIN') {
      scopedSchedules = await prisma.schedule.findMany({ select: selectSch, orderBy: { code: 'asc' } });
      scopedEnrollments = await prisma.enrollment.findMany({ where: { accessStatus: 'ACTIVE' } });
      availableCourseIds = new Set((await prisma.course.findMany({ select: { id: true } })).map((c) => c.id));
    } else if (role === 'INSTRUCTOR') {
      const scope = (await instructorScope(userId)) as any;
      const all = await prisma.schedule.findMany({
        where: { courseId: { in: [...scope.courseIds] } }, select: selectSch, orderBy: { code: 'asc' },
      });
      scopedSchedules = all.filter((s: Sch) => scope.taught.has(s.id) || (scope.owned.has(s.courseId) && !scope.foreign.has(s.id)));
      availableCourseIds = new Set<string>(scope.courseIds);
      const enrollments = await prisma.enrollment.findMany({ where: { courseId: { in: [...scope.courseIds] }, accessStatus: 'ACTIVE' } });
      scopedEnrollments = enrollments.filter((e: any) => scope.sees(e));
    } else {
      scopedEnrollments = await prisma.enrollment.findMany({ where: { userId, accessStatus: 'ACTIVE' } });
      const ids = new Set(scopedEnrollments.flatMap((e) => parseScheduleIds(e)));
      scopedSchedules = ids.size
        ? await prisma.schedule.findMany({ where: { id: { in: [...ids] } }, select: selectSch, orderBy: { code: 'asc' } })
        : [];
      availableCourseIds = new Set(scopedEnrollments.map((e) => e.courseId));
    }

    if (filters.courseId && !availableCourseIds.has(filters.courseId)) throw bad(403, 'Bạn không có quyền xem khóa học này.');
    if (filters.scheduleId && !scopedSchedules.some((s) => s.id === filters.scheduleId)) {
      throw bad(403, 'Bạn không có quyền xem lớp học này.');
    }
    if (filters.scheduleId && filters.courseId) {
      const sch = scopedSchedules.find((s) => s.id === filters.scheduleId)!;
      if (sch.courseId !== filters.courseId) throw bad(400, 'Lớp học không thuộc khóa học đã chọn.');
    }

    const courseTitles = new Map((await prisma.course.findMany({
      where: { id: { in: [...availableCourseIds] } }, select: { id: true, title: true },
    })).map((c) => [c.id, c.title]));
    const availableCourses = [...availableCourseIds].map((id) => ({ id, title: courseTitles.get(id) || '' }))
      .sort((a, b) => a.title.localeCompare(b.title, 'vi'));
    const availableSchedules = scopedSchedules.map((s) => ({ id: s.id, code: s.code, name: s.name, courseId: s.courseId }));

    // ---- lọc
    let schedules = scopedSchedules;
    if (filters.courseId) schedules = schedules.filter((s) => s.courseId === filters.courseId);
    if (filters.scheduleId) schedules = schedules.filter((s) => s.id === filters.scheduleId);
    const scheduleIdSet = new Set(schedules.map((s) => s.id));
    const scheduleCourse = new Map(scopedSchedules.map((s) => [s.id, s.courseId]));

    let enrollments = scopedEnrollments;
    if (filters.courseId) enrollments = enrollments.filter((e) => e.courseId === filters.courseId);
    if (filters.scheduleId) enrollments = enrollments.filter((e) => parseScheduleIds(e).includes(filters.scheduleId));
    const learnerIds = new Set(enrollments.map((e) => e.userId));
    const courseIdSet = new Set(enrollments.map((e) => e.courseId));
    if (filters.scheduleId || filters.courseId) for (const s of schedules) courseIdSet.add(s.courseId);
    const scheduleList = [...scheduleIdSet];
    const learnerList = [...learnerIds];

    // ---- điểm danh
    const attendanceRows = scheduleList.length && learnerList.length
      ? await prisma.sessionAttendance.findMany({
        where: { scheduleId: { in: scheduleList }, userId: { in: learnerList }, sessionDate: { gte: cutoffDate }, status: { in: [...COUNTED_ATT] } },
        select: { scheduleId: true, userId: true, status: true, sessionDate: true },
      })
      : [];

    // ---- bài tập
    const submissionRows = scheduleList.length && learnerList.length
      ? await prisma.assignmentSubmission.findMany({
        where: {
          scheduleId: { in: scheduleList }, userId: { in: learnerList }, submittedAt: { gte: cutoff },
          assignment: { status: { not: 'DRAFT' } },
        },
        include: { assignment: { select: { dueAt: true, maxScore: true, courseId: true } } },
      })
      : [];
    const gradedOf = (rows: typeof submissionRows) => rows
      .filter((s) => isGradedSubmission(s) && isPublishedGrade(s))
      .map((s) => scoreOf10(s, s.assignment)).filter((x): x is number => x !== null);
    const avg = (xs: number[]) => (xs.length ? round2(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

    // ---- bài học
    const courseIdsForLessons = [...new Set(enrollments.map((e) => e.courseId))];
    const lessonRows = courseIdsForLessons.length
      ? await prisma.lesson.findMany({ where: { courseId: { in: courseIdsForLessons }, status: 'PUBLISHED' }, select: { id: true, courseId: true } })
      : [];
    const lessonsByCourse = new Map<string, Set<string>>();
    for (const l of lessonRows) {
      if (!lessonsByCourse.has(l.courseId)) lessonsByCourse.set(l.courseId, new Set());
      lessonsByCourse.get(l.courseId)!.add(l.id);
    }
    const progressRows = enrollments.length
      ? await prisma.lessonProgress.findMany({
        where: { enrollmentId: { in: enrollments.map((e) => e.id) }, status: { not: 'NOT_STARTED' } },
        select: { enrollmentId: true, lessonId: true, status: true, updatedAt: true, completedAt: true },
      })
      : [];
    const enrollmentById = new Map(enrollments.map((e) => [e.id, e]));
    const completedByEnrollment = new Map<string, number>();
    const activeFromProgress = new Set<string>();
    for (const p of progressRows) {
      const e = enrollmentById.get(p.enrollmentId);
      if (!e) continue;
      if (p.updatedAt >= cutoff) activeFromProgress.add(e.userId);
      if (p.status === 'COMPLETED' && lessonsByCourse.get(e.courseId)?.has(p.lessonId)) {
        completedByEnrollment.set(e.id, (completedByEnrollment.get(e.id) || 0) + 1);
      }
    }
    const expectedByCourse = new Map<string, { expected: number; completed: number }>();
    let totalExpectedLessons = 0;
    let completedLessons = 0;
    for (const e of enrollments) {
      const expected = lessonsByCourse.get(e.courseId)?.size || 0;
      const done = completedByEnrollment.get(e.id) || 0;
      totalExpectedLessons += expected;
      completedLessons += done;
      const cur = expectedByCourse.get(e.courseId) || { expected: 0, completed: 0 };
      cur.expected += expected;
      cur.completed += done;
      expectedByCourse.set(e.courseId, cur);
    }

    // ---- thi
    const attemptRows = courseIdSet.size && learnerList.length
      ? await prisma.examAttempt.findMany({
        where: {
          userId: { in: learnerList }, status: 'SUBMITTED', submittedAt: { gte: cutoff },
          exam: {
            courseId: { in: [...courseIdSet] },
            ...(filters.scheduleId ? { OR: [{ scheduleId: null }, { scheduleId: filters.scheduleId }] } : {}),
          },
        },
        include: { exam: { select: { id: true, title: true, courseId: true, releasePolicy: true } } },
      })
      : [];
    const releasedAttempts = attemptRows.filter((a) => isAttemptReleased(a, a.exam));
    const passedAttempts = releasedAttempts.filter((a) => a.passed === true);

    let hardestQuestions: Array<{ questionId: string; prompt: string; examTitle: string; correctRate: number | null; attempts: number }> = [];
    if (!isStudent && releasedAttempts.length) {
      const answers = await prisma.attemptAnswer.findMany({
        where: { attemptId: { in: releasedAttempts.map((a) => a.id) }, isCorrect: { not: null } },
        select: { attemptId: true, questionId: true, isCorrect: true, question: { select: { prompt: true } } },
      });
      const examOfAttempt = new Map(releasedAttempts.map((a) => [a.id, a.exam.title]));
      const stats = new Map<string, { prompt: string; examTitle: string; ok: number; total: number }>();
      for (const a of answers) {
        const cur = stats.get(a.questionId) || { prompt: a.question.prompt, examTitle: examOfAttempt.get(a.attemptId) || '', ok: 0, total: 0 };
        cur.total += 1;
        if (a.isCorrect) cur.ok += 1;
        stats.set(a.questionId, cur);
      }
      hardestQuestions = [...stats.entries()]
        .map(([questionId, v]) => ({ questionId, prompt: v.prompt, examTitle: v.examTitle, correctRate: pct(v.ok, v.total), attempts: v.total }))
        .sort((a, b) => (a.correctRate ?? 0) - (b.correctRate ?? 0) || b.attempts - a.attempts || a.prompt.localeCompare(b.prompt))
        .slice(0, 8);
    }

    // ---- KPI
    const attended = attendanceRows.filter((r) => ATTENDED.has(r.status)).length;
    const onTime = submissionRows.filter((s) => s.submittedAt <= s.assignment.dueAt).length;
    const gradedScores = gradedOf(submissionRows);
    const gradedCount = gradedScores.length;
    const active = new Set<string>(activeFromProgress);
    for (const r of attendanceRows) active.add(r.userId);
    for (const s of submissionRows) active.add(s.userId);
    for (const a of attemptRows) active.add(a.userId);

    const kpis = {
      activeLearners: active.size,
      attendanceRate: ratio(attended, attendanceRows.length),
      attendedCount: attended,
      totalAttendanceRecords: attendanceRows.length,
      onTimeSubmissionRate: ratio(onTime, submissionRows.length),
      onTimeSubmissions: onTime,
      totalSubmissions: submissionRows.length,
      lessonCompletionRate: ratio(completedLessons, totalExpectedLessons),
      completedLessons,
      totalExpectedLessons,
      averageScore10: avg(gradedScores),
      gradedSubmissionsCount: gradedCount,
      ungradedSubmissionsCount: submissionRows.length - gradedCount,
      examPassRate: ratio(passedAttempts.length, releasedAttempts.length),
      passedExamAttempts: passedAttempts.length,
      releasedExamAttempts: releasedAttempts.length,
    };

    // ---- theo khóa
    const courses = [...courseIdSet].sort().map((courseId) => {
      const enrs = enrollments.filter((e) => e.courseId === courseId);
      const att = attendanceRows.filter((r) => scheduleCourse.get(r.scheduleId) === courseId);
      const sc = gradedOf(submissionRows.filter((s) => s.assignment.courseId === courseId));
      const comp = expectedByCourse.get(courseId) || { expected: 0, completed: 0 };
      return {
        courseId, courseTitle: courseTitles.get(courseId) || '', learners: enrs.length,
        attendanceRate: ratio(att.filter((r) => ATTENDED.has(r.status)).length, att.length),
        averageScore10: avg(sc), completionRate: ratio(comp.completed, comp.expected),
      };
    }).sort((a, b) => a.courseTitle.localeCompare(b.courseTitle, 'vi'));

    // ---- học viên cần hỗ trợ
    let atRiskLearners: Array<Record<string, unknown>> = [];
    if (!isStudent && enrollments.length) {
      const users = await prisma.user.findMany({ where: { id: { in: learnerList } }, select: { id: true, name: true, studentCode: true } });
      const userById = new Map(users.map((u) => [u.id, u]));
      const overdueAssignments = scheduleList.length
        ? await prisma.classAssignment.findMany({
          where: { scheduleId: { in: scheduleList }, dueAt: { lt: now }, status: { not: 'DRAFT' } },
          select: { id: true, scheduleId: true },
        })
        : [];
      const subs = overdueAssignments.length
        ? await prisma.assignmentSubmission.findMany({
          where: { assignmentId: { in: overdueAssignments.map((a) => a.id) }, userId: { in: learnerList } },
          select: { assignmentId: true, userId: true },
        })
        : [];
      const submitted = new Set(subs.map((s) => `${s.assignmentId}:${s.userId}`));
      for (const e of enrollments) {
        const user = userById.get(e.userId);
        if (!user) continue;
        const mySchedules = new Set(parseScheduleIds(e).filter((id) => scheduleIdSet.has(id)));
        const att = attendanceRows.filter((r) => r.userId === e.userId && scheduleCourse.get(r.scheduleId) === e.courseId);
        const attRate = ratio(att.filter((r) => ATTENDED.has(r.status)).length, att.length);
        const sc = avg(gradedOf(submissionRows.filter((s) => s.userId === e.userId && s.assignment.courseId === e.courseId)));
        const overdueCount = overdueAssignments.filter((a) => mySchedules.has(a.scheduleId) && !submitted.has(`${a.id}:${e.userId}`)).length;
        const reasons: string[] = [];
        if (attRate !== null && attRate < 70) reasons.push(`Chuyên cần thấp (${attRate}%)`);
        if (sc !== null && sc < 5) reasons.push(`Điểm trung bình thấp (${sc})`);
        if (overdueCount >= 2) reasons.push(`${overdueCount} bài quá hạn chưa nộp`);
        if (reasons.length) {
          atRiskLearners.push({
            userId: e.userId, name: user.name, studentCode: user.studentCode || '', courseId: e.courseId,
            courseTitle: courseTitles.get(e.courseId) || '', reasons, attendanceRate: attRate, averageScore10: sc, overdueCount,
          });
        }
      }
      atRiskLearners.sort((a: any, b: any) => b.reasons.length - a.reasons.length || String(a.name).localeCompare(String(b.name), 'vi'));
      atRiskLearners = atRiskLearners.slice(0, 100);
    }

    // ---- xu hướng theo thời gian (giờ UTC+7): theo ngày khi days <= 14, gom 7–10 mốc đều khi days > 14
    const dayMs = 86400_000;
    const todayVn = vnDate(now);
    const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / dayMs);
    const isoOfDay = (n: number) => new Date(n * dayMs).toISOString().slice(0, 10);
    const labelOf = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
    const lastDay = dayNumber(todayVn);
    const firstDay = lastDay - filters.days + 1;
    const bucketCount = filters.days <= 14 ? filters.days : Math.min(10, Math.max(7, Math.round(filters.days / 7)));
    const bucketOfDay = (n: number) => {
      if (n < firstDay || n > lastDay) return -1;
      return filters.days <= 14 ? n - firstDay : Math.min(bucketCount - 1, Math.floor(((n - firstDay) * bucketCount) / filters.days));
    };
    const trendBuckets = Array.from({ length: bucketCount }, () => ({ attended: 0, counted: 0, submissionsCount: 0, completedLessons: 0, startDay: Infinity }));
    for (let n = firstDay; n <= lastDay; n += 1) {
      const idx = bucketOfDay(n);
      if (idx >= 0 && n < trendBuckets[idx].startDay) trendBuckets[idx].startDay = n;
    }
    for (const r of attendanceRows) {
      const idx = bucketOfDay(dayNumber(r.sessionDate));
      if (idx < 0) continue;
      trendBuckets[idx].counted += 1;
      if (ATTENDED.has(r.status)) trendBuckets[idx].attended += 1;
    }
    for (const sub of submissionRows) {
      const idx = bucketOfDay(dayNumber(vnDate(sub.submittedAt)));
      if (idx >= 0) trendBuckets[idx].submissionsCount += 1;
    }
    for (const p of progressRows) {
      if (p.status !== 'COMPLETED') continue;
      const idx = bucketOfDay(dayNumber(vnDate(p.completedAt ?? p.updatedAt)));
      if (idx >= 0) trendBuckets[idx].completedLessons += 1;
    }
    const trends = trendBuckets.map((b) => {
      const date = isoOfDay(b.startDay);
      return {
        date, label: labelOf(date), attendanceRate: ratio(b.attended, b.counted),
        submissionsCount: b.submissionsCount, completedLessons: b.completedLessons,
      };
    });

    return {
      role, computedAt: now.toISOString(),
      filters: { days: filters.days, courseId: filters.courseId || null, scheduleId: filters.scheduleId || null },
      kpis, courses, hardestQuestions, atRiskLearners, availableCourses, availableSchedules, trends,
    };
  }

  app.get('/api/analytics/overview', auth, lms, async (req, res) => {
    try {
      res.json(await computeAnalytics(String(res.locals.userRole), String(res.locals.userId), parseFilters(req)));
    } catch (error) {
      fail(res, error);
    }
  });

  app.get('/api/analytics/export', auth, staff, async (req, res) => {
    try {
      const filters = parseFilters(req);
      const data = await computeAnalytics(String(res.locals.userRole), String(res.locals.userId), filters);
      const line = (...cells: unknown[]) => cells.map(csvCell).join(',');
      const k = data.kpis;
      const lines: string[] = [
        line('Báo cáo Learning Analytics', data.computedAt),
        line('Khoảng ngày', filters.days, 'Khóa học', filters.courseId || 'Tất cả', 'Lớp', filters.scheduleId || 'Tất cả'),
        '',
        line('Chỉ số', 'Giá trị', 'Tử số', 'Mẫu số'),
        line('Học viên hoạt động', k.activeLearners),
        line('Tỷ lệ chuyên cần (%)', k.attendanceRate, k.attendedCount, k.totalAttendanceRecords),
        line('Tỷ lệ nộp đúng hạn (%)', k.onTimeSubmissionRate, k.onTimeSubmissions, k.totalSubmissions),
        line('Tỷ lệ hoàn thành bài học (%)', k.lessonCompletionRate, k.completedLessons, k.totalExpectedLessons),
        line('Điểm trung bình (thang 10)', k.averageScore10, '', k.gradedSubmissionsCount),
        line('Bài chưa công bố điểm', k.ungradedSubmissionsCount),
        line('Tỷ lệ đạt đề thi (%)', k.examPassRate, k.passedExamAttempts, k.releasedExamAttempts),
        '',
        line('Khóa học', 'Học viên', 'Chuyên cần (%)', 'Điểm TB', 'Hoàn thành (%)'),
        ...data.courses.map((c) => line(c.courseTitle, c.learners, c.attendanceRate, c.averageScore10, c.completionRate)),
        '',
        line('Học viên cần hỗ trợ', 'Mã HV', 'Khóa học', 'Chuyên cần (%)', 'Điểm TB', 'Quá hạn', 'Lý do'),
        ...(data.atRiskLearners as any[]).map((r) => line(r.name, r.studentCode, r.courseTitle, r.attendanceRate, r.averageScore10, r.overdueCount, (r.reasons as string[]).join('; '))),
        '',
        line('Câu hỏi khó nhất', 'Đề thi', 'Tỷ lệ đúng (%)', 'Số lượt'),
        ...data.hardestQuestions.map((q) => line(q.prompt, q.examTitle, q.correctRate, q.attempts)),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="learning-analytics-${vnDate(new Date())}.csv"`);
      res.send('\uFEFF' + lines.join('\r\n') + '\r\n');
    } catch (error) {
      fail(res, error);
    }
  });
};
