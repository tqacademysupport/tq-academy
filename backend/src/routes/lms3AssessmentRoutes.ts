import { randomInt, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { type Lms3Deps, type Lms3Register, parseJson, round2, text } from './lms3Deps.js';

// ============================================================================
// LMS 3.0 · G6 (Ngân hàng câu hỏi, Đề thi) & G7 (Phòng thi, Chấm thi, Công bố)
// ============================================================================

export const QUESTION_TYPES = ['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE', 'SHORT_ANSWER', 'ESSAY', 'PRACTICAL'] as const;
const CHOICE_TYPES = new Set(['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE']);
const MANUAL_TYPES = new Set(['ESSAY', 'PRACTICAL']);
const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
const EXAM_STATUSES = ['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED'];
const PURPOSES = ['PLACEMENT', 'PRACTICE', 'MIDTERM', 'FINAL'];
const EXPLANATION_MODES = ['NEVER', 'AFTER_SUBMIT', 'AFTER_RELEASE'];
const RELEASE_POLICIES = ['IMMEDIATE', 'MANUAL'];
const TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['CLOSED', 'DRAFT', 'ARCHIVED'],
  CLOSED: ['PUBLISHED', 'ARCHIVED'],
  ARCHIVED: ['DRAFT'],
};
const LEGACY_GRACE_MS = 30_000;

type PaperOption = { id: string; content: string; isCorrect: boolean; orderNo: number };
export type PaperQuestion = {
  questionId: string; orderNo: number; points: number; type: string; prompt: string;
  explanation: string | null; answerKey: string; rubricGuide: string; options: PaperOption[];
};
type DrawRule = { categoryId?: string; difficulty?: string; questionType?: string; count: number; points?: number };

const shuffled = <T,>(items: T[]) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/** So khớp đáp án ngắn: trim + lowercase + gộp khoảng trắng; nhiều đáp án chấp nhận ngăn bởi dấu "|". */
export const normalizeAnswer = (value: string) => value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
export const shortAnswerMatches = (answer: string, answerKey: string) => {
  const given = normalizeAnswer(answer);
  if (!given) return false;
  return answerKey.split('|').map(normalizeAnswer).filter(Boolean).includes(given);
};

/** Kết quả đã được công bố cho học viên? (lượt cũ 2.0 mặc định AUTO_GRADED + IMMEDIATE được coi là đã công bố). */
export const isAttemptReleased = (
  attempt: { status: string; gradingStatus: string }, exam: { releasePolicy: string },
) => attempt.status === 'SUBMITTED' && (attempt.gradingStatus === 'RELEASED'
  || (attempt.gradingStatus === 'AUTO_GRADED' && exam.releasePolicy === 'IMMEDIATE'));

/** Hạn chót làm bài. Thời gian bổ sung (ExamAccommodation) kéo dài cả thời lượng lẫn giờ đóng đề của riêng học viên đó. */
export function attemptDeadline(
  attempt: { startedAt: Date; extraMinutesApplied?: number | null },
  exam: { durationMinutes: number; availableUntil: Date | null },
) {
  const extra = Math.max(0, Number(attempt.extraMinutesApplied) || 0) * 60_000;
  const end = attempt.startedAt.getTime() + exam.durationMinutes * 60_000 + extra;
  return new Date(exam.availableUntil ? Math.min(end, exam.availableUntil.getTime() + extra) : end);
}

/** Cầu nối nội bộ cho lms33ExamRoomRoutes (các hàm dùng chung transaction/ chốt bài nằm trong register). */
export const examRoomBridge: {
  finalizeAttempt?: (tx: Prisma.TransactionClient, attemptId: string, opts?: { reason?: string; sessionId?: string }) => Promise<any>;
  shapeAttempt?: (attemptId: string) => Promise<any>;
  assertActiveLearner?: (client: any, userId: string, role: unknown, courseId: string) => Promise<void>;
  assertExamStaffAccess?: (exam: { courseId: string; scheduleId: string | null }, locals: { userRole?: string; userId?: string }) => Promise<void>;
  scheduleTransaction?: Lms3Deps['scheduleTransaction'];
} = {};

/** Phiên khác được coi là còn sống nếu heartbeat trong 45 giây gần nhất. */
export const SESSION_LIVE_MS = 45_000;
export const MAX_ATTEMPT_EVENTS = 300;

export async function logAttemptEvent(
  tx: Prisma.TransactionClient, attemptId: string, eventType: string, sessionId = '', detail: Record<string, unknown> = {},
) {
  return tx.examAttemptEvent.create({
    data: { attemptId, eventType, sessionId: String(sessionId || '').slice(0, 128), detailJson: JSON.stringify(detail).slice(0, 4000) },
  });
}

export const registerLms3AssessmentRoutes: Lms3Register = (app, getDeps) => {
  const d = () => getDeps();
  const auth = (req: Request, res: Response, next: any) => d().auth(req, res, next);
  const staff = (req: Request, res: Response, next: any) => d().adminOrInstructor(req, res, next);
  const lms = (req: Request, res: Response, next: any) => d().lmsAccess(req, res, next);
  const fail = (res: Response, error: unknown) => d().sendError(res, error);
  // Giới hạn số transaction phòng thi chạy song song: SQLite chỉ có 1 kết nối ghi nên hàng đợi phải nằm ở đây
  // (không tính vào thời gian chờ của Prisma); Postgres cho phép song song hơn. Ghi đè bằng EXAM_TX_CONCURRENCY.
  const maxParallel = () => Number(process.env.EXAM_TX_CONCURRENCY)
    || (/^postgres/i.test(process.env.DATABASE_URL || '') ? 6 : 1);
  let running = 0;
  const waiting: (() => void)[] = [];
  const scheduleTransaction: Lms3Deps['scheduleTransaction'] = async (operation, retryUnique) => {
    while (running >= maxParallel()) await new Promise<void>((resolve) => waiting.push(resolve));
    running += 1;
    try {
      return await d().scheduleTransaction(operation, retryUnique);
    } finally {
      running -= 1;
      waiting.shift()?.();
    }
  };
  const bad = (status: number, message: string, details: Record<string, unknown> = {}) =>
    new (d().HttpError)(status, message, details);

  // Học viên đã bị thu hồi quyền học (hạ về Khách) không được mở/nộp lượt thi cũ qua URL trực tiếp.
  const assertActiveLearner = async (client: any, userId: string, role: unknown, courseId: string) => {
    if (role === 'ADMIN' || role === 'INSTRUCTOR') return;
    const enrolled = await client.enrollment.findUnique({
      where: { courseId_userId: { courseId, userId } }, select: { accessStatus: true },
    });
    if (!enrolled || enrolled.accessStatus !== 'ACTIVE') {
      throw bad(403, 'Quyền học khóa này đã bị thu hồi hoặc chưa được cấp.', { code: 'LMS_ACCESS_REQUIRED' });
    }
  };

  // ---------------------------------------------------------------- Câu hỏi
  type QuestionInput = {
    courseId: string | null; categoryId: string | null; type: string; prompt: string; explanation: string | null;
    difficulty: string; tags: string[]; answerKey: string; rubricGuide: string; status: string;
    options: { id?: string; content: string; isCorrect: boolean; orderNo: number }[];
  };

  function parseQuestion(raw: any, existing?: { type: string }): QuestionInput {
    const type = text(raw?.type ?? raw?.questionType) || existing?.type || '';
    if (!(QUESTION_TYPES as readonly string[]).includes(type)) throw bad(400, 'Dạng câu hỏi không hợp lệ.', { code: 'INVALID_QUESTION_TYPE' });
    const prompt = text(raw?.prompt);
    if (!prompt || prompt.length > 4000) throw bad(400, 'Vui lòng nhập nội dung câu hỏi (tối đa 4.000 ký tự).');
    const difficulty = text(raw?.difficulty) || 'MEDIUM';
    if (!DIFFICULTIES.includes(difficulty)) throw bad(400, 'Độ khó phải là EASY, MEDIUM hoặc HARD.');
    const status = text(raw?.status) || 'PUBLISHED';
    if (!['DRAFT', 'PUBLISHED'].includes(status)) throw bad(400, 'Trạng thái câu hỏi chỉ được là DRAFT hoặc PUBLISHED (dùng archive để lưu trữ).');
    const tags = Array.isArray(raw?.tags) ? raw.tags.map(text).filter(Boolean).slice(0, 20) : [];
    let answerKey = text(raw?.answerKey).slice(0, 1000);
    const rubricGuide = text(raw?.rubricGuide).slice(0, 4000);
    let options: QuestionInput['options'] = [];

    if (type === 'TRUE_FALSE') {
      const key = normalizeAnswer(answerKey);
      let truth: boolean | null = key === 'true' || key === 'đúng' ? true : key === 'false' || key === 'sai' ? false : null;
      if (truth === null && Array.isArray(raw?.options) && raw.options.length === 2) {
        const flags = raw.options.map((o: any) => Boolean(o?.isCorrect));
        if (flags.filter(Boolean).length === 1) truth = flags[0];
      }
      if (truth === null) throw bad(400, 'Câu Đúng/Sai cần đáp án đúng (answerKey là true/false).', { code: 'MISSING_ANSWER' });
      options = [
        { content: 'Đúng', isCorrect: truth, orderNo: 1 },
        { content: 'Sai', isCorrect: !truth, orderNo: 2 },
      ];
      answerKey = truth ? 'true' : 'false';
    } else if (CHOICE_TYPES.has(type)) {
      const list = Array.isArray(raw?.options) ? raw.options : [];
      options = list.map((o: any, index: number) => ({
        id: text(o?.id) || undefined, content: text(o?.content).slice(0, 1000), isCorrect: Boolean(o?.isCorrect), orderNo: index + 1,
      })).filter((o: { content: string }) => o.content.length > 0).map((o: any, index: number) => ({ ...o, orderNo: index + 1 }));
      if (options.length < 2) throw bad(400, 'Câu hỏi trắc nghiệm cần ít nhất 2 lựa chọn.', { code: 'INVALID_OPTIONS' });
      const correct = options.filter((o) => o.isCorrect).length;
      if (type === 'SINGLE_CHOICE' && correct !== 1) throw bad(400, 'Câu hỏi một đáp án phải có đúng 1 đáp án đúng.', { code: 'MISSING_ANSWER' });
      if (type === 'MULTI_CHOICE' && correct < 1) throw bad(400, 'Câu hỏi nhiều đáp án phải có ít nhất 1 đáp án đúng.', { code: 'MISSING_ANSWER' });
    } else if (type === 'SHORT_ANSWER') {
      if (!answerKey) throw bad(400, 'Câu điền ngắn bắt buộc có đáp án đúng (answerKey).', { code: 'MISSING_ANSWER' });
    }
    return {
      courseId: text(raw?.courseId) || null, categoryId: text(raw?.categoryId) || null, type, prompt,
      explanation: text(raw?.explanation).slice(0, 4000) || null, difficulty, tags, answerKey, rubricGuide, status, options,
    };
  }

  async function assertQuestionScope(courseId: string | null, createdById: string | null, locals: { userRole?: string; userId?: string }) {
    if (locals.userRole === 'ADMIN') return;
    if (!courseId) {
      if (createdById === locals.userId) return;
      throw bad(403, 'Giảng viên cần chọn khóa học mình phụ trách cho câu hỏi.');
    }
    const scope = await d().instructorScope(locals.userId as string);
    if (!scope.courseIds.has(courseId)) throw bad(403, 'Bạn chỉ quản lý được câu hỏi của khóa học mình phụ trách.');
  }

  const questionInclude = { options: { orderBy: { orderNo: 'asc' as const } }, category: { select: { id: true, name: true } } };

  async function createQuestion(tx: Prisma.TransactionClient, input: QuestionInput, userId: string, source = 'MANUAL') {
    return tx.question.create({
      data: {
        bankKey: `Q-${randomUUID()}`, type: input.type, prompt: input.prompt, explanation: input.explanation,
        difficulty: input.difficulty, status: input.status, categoryId: input.categoryId, courseId: input.courseId,
        tags: JSON.stringify(input.tags), answerKey: input.answerKey, rubricGuide: input.rubricGuide, createdById: userId, source,
        options: { create: input.options.map(({ id: _id, ...o }) => o) },
      },
      include: questionInclude,
    });
  }

  app.get('/api/admin/question-categories', auth, staff, async (_req, res) => {
    try {
      const categories = await d().prisma.questionCategory.findMany({
        orderBy: { name: 'asc' }, include: { _count: { select: { questions: true } } },
      });
      res.json({ categories, items: categories });
    } catch (error) {
      fail(res, error);
    }
  });

  // LMS 3.3 W1: POST/DELETE chủ đề và GET/POST/PUT/PATCH ngân hàng câu hỏi nằm trong lms33QuestionBankRoutes.ts.

  app.post('/api/admin/question-bank/import', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const rows = req.body?.questions;
      if (!Array.isArray(rows) || rows.length === 0) return res.status(400).json({ error: 'Cần gửi mảng questions không rỗng.' });
      if (rows.length > 500) return res.status(400).json({ error: 'Mỗi lần nhập tối đa 500 câu hỏi.' });
      const errors: { row: number; error: string; code?: string }[] = [];
      const categoryCache = new Map<string, string>();
      let importedCount = 0;
      const imported: string[] = [];
      for (const [index, row] of rows.entries()) {
        try {
          const input = parseQuestion({ courseId: req.body?.courseId, categoryId: req.body?.categoryId, ...row });
          const categoryName = text(row?.categoryName);
          if (categoryName && !input.categoryId) {
            let id = categoryCache.get(categoryName);
            if (!id) {
              id = (await prisma.questionCategory.upsert({ where: { name: categoryName }, create: { name: categoryName }, update: {} })).id;
              categoryCache.set(categoryName, id);
            }
            input.categoryId = id;
          }
          await assertQuestionScope(input.courseId, res.locals.userId, res.locals);
          const created = await scheduleTransaction((tx) => createQuestion(tx, input, res.locals.userId));
          imported.push(created.id);
          importedCount += 1;
        } catch (error) {
          const e = error as { status?: number; message?: string; details?: { code?: string } };
          if (!e?.status) throw error;
          errors.push({ row: index + 1, error: e.message || 'Dòng không hợp lệ.', code: e.details?.code });
        }
      }
      res.json({ success: errors.length === 0, importedCount, errors, questionIds: imported });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- Đề thi
  type ExamRow = Prisma.ExamGetPayload<{}>;

  async function assertExamStaffAccess(exam: Pick<ExamRow, 'courseId' | 'scheduleId'>, locals: { userRole?: string; userId?: string }) {
    if (locals.userRole === 'ADMIN') return;
    if (exam.scheduleId) {
      const schedule = await d().prisma.schedule.findUnique({
        where: { id: exam.scheduleId }, select: { teacherId: true, course: { select: { instructorId: true } } },
      });
      if (!schedule) throw bad(404, 'Không tìm thấy lớp học phần của đề thi.');
      d().requireClassAccess(locals, schedule);
      return;
    }
    await d().assertCourseManageAccess(exam.courseId, locals);
  }

  function parseDrawRule(raw: unknown): DrawRule[] {
    if (raw === undefined || raw === null || raw === '') return [];
    const value = typeof raw === 'string' ? parseJson<unknown>(raw, null) : raw;
    if (!Array.isArray(value)) throw bad(400, 'drawRule phải là mảng cấu hình rút câu.');
    return value.map((item: any, index) => {
      const count = Number(item?.count);
      if (!Number.isInteger(count) || count < 1 || count > 200) throw bad(400, `Quy tắc rút #${index + 1}: count phải từ 1 đến 200.`);
      const difficulty = text(item?.difficulty) || undefined;
      const questionType = text(item?.questionType ?? item?.type) || undefined;
      if (difficulty && !DIFFICULTIES.includes(difficulty)) throw bad(400, `Quy tắc rút #${index + 1}: độ khó không hợp lệ.`);
      if (questionType && !(QUESTION_TYPES as readonly string[]).includes(questionType)) throw bad(400, `Quy tắc rút #${index + 1}: dạng câu hỏi không hợp lệ.`);
      const points = item?.points === undefined ? undefined : Number(item.points);
      if (points !== undefined && (!Number.isFinite(points) || points <= 0 || points > 100)) throw bad(400, `Quy tắc rút #${index + 1}: điểm câu không hợp lệ.`);
      return { categoryId: text(item?.categoryId) || undefined, difficulty, questionType, count, points };
    });
  }

  async function parseExamBody(body: any, existing?: ExamRow) {
    const { prisma } = d();
    const title = body.title === undefined ? existing?.title ?? '' : text(body.title);
    const durationMinutes = Number(body.durationMinutes ?? existing?.durationMinutes ?? 30);
    const maxAttempts = Number(body.maxAttempts ?? existing?.maxAttempts ?? 1);
    const passingScore = Number(body.passingScore ?? existing?.passingScore ?? 5);
    if (!title || title.length > 250) throw bad(400, 'Vui lòng chọn khóa học và nhập tên đề thi (tối đa 250 ký tự).');
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 360) throw bad(400, 'Thời lượng thi phải từ 1 đến 360 phút.');
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) throw bad(400, 'Số lần làm tối đa phải từ 1 đến 20.');
    if (!Number.isFinite(passingScore) || passingScore < 0) throw bad(400, 'Điểm đạt không hợp lệ.');
    const pick = (value: unknown, allowed: string[], fallback: string, label: string) => {
      if (value === undefined) return fallback;
      if (typeof value !== 'string' || !allowed.includes(value)) throw bad(400, `${label} không hợp lệ.`);
      return value;
    };
    const flag = (value: unknown, fallback: boolean, label: string) => {
      if (value === undefined) return fallback;
      if (typeof value !== 'boolean') throw bad(400, `${label} phải là true hoặc false.`);
      return value;
    };
    const date = (value: unknown, fallback: Date | null, label: string) => {
      if (value === undefined) return fallback;
      if (value === null || value === '') return null;
      const parsed = new Date(String(value));
      if (!Number.isFinite(parsed.getTime())) throw bad(400, `${label} không hợp lệ.`);
      return parsed;
    };
    const weight = body.weight === undefined ? existing?.weight ?? 1 : Number(body.weight);
    if (typeof body.weight === 'boolean' || body.weight === null || body.weight === '' || !Number.isFinite(weight) || weight <= 0 || weight > 10) {
      throw bad(400, 'Trọng số đề thi phải lớn hơn 0 và không quá 10.', { code: 'INVALID_WEIGHT' });
    }
    const availableFrom = date(body.availableFrom, existing?.availableFrom ?? null, 'Thời điểm mở đề');
    const availableUntil = date(body.availableUntil, existing?.availableUntil ?? null, 'Thời điểm đóng đề');
    if (availableFrom && availableUntil && availableFrom >= availableUntil) throw bad(400, 'Thời điểm đóng đề phải sau thời điểm mở đề.');
    const courseId = existing?.courseId ?? text(body.courseId);
    let scheduleId = existing?.scheduleId ?? null;
    if (body.scheduleId !== undefined) scheduleId = text(body.scheduleId) || null;
    if (scheduleId) {
      const schedule = await prisma.schedule.findUnique({ where: { id: scheduleId }, select: { courseId: true } });
      if (!schedule || schedule.courseId !== courseId) throw bad(400, 'Lớp học phần không thuộc khóa học của đề thi.');
    }
    const drawRule = body.drawRule === undefined ? existing?.drawRule ?? '' : JSON.stringify(parseDrawRule(body.drawRule));
    return {
      title, durationMinutes, maxAttempts, passingScore, weight, availableFrom, availableUntil, scheduleId,
      description: body.description === undefined ? existing?.description ?? null : text(body.description) || null,
      purpose: pick(body.purpose, PURPOSES, existing?.purpose ?? 'PRACTICE', 'Mục đích đề thi'),
      showExplanation: pick(body.showExplanation, EXPLANATION_MODES, existing?.showExplanation ?? 'AFTER_SUBMIT', 'Chế độ hiện lời giải'),
      releasePolicy: pick(body.releasePolicy, RELEASE_POLICIES, existing?.releasePolicy ?? 'IMMEDIATE', 'Chính sách công bố'),
      shuffleQuestions: flag(body.shuffleQuestions, existing?.shuffleQuestions ?? false, 'shuffleQuestions'),
      shuffleOptions: flag(body.shuffleOptions, existing?.shuffleOptions ?? false, 'shuffleOptions'),
      drawRule,
    };
  }

  /** Dựng đề (có đáp án) từ snapshot; đề cũ chưa đóng băng thì dựng từ câu hỏi hiện hành. */
  async function loadPaper(tx: Prisma.TransactionClient | Lms3Deps['prisma'], exam: { id: string; snapshotJson: string }): Promise<PaperQuestion[]> {
    if (exam.snapshotJson) {
      const snap = parseJson<{ questions?: PaperQuestion[] } | null>(exam.snapshotJson, null);
      if (snap && Array.isArray(snap.questions)) return snap.questions;
    }
    const rows = await tx.examQuestion.findMany({
      where: { examId: exam.id }, orderBy: { orderNo: 'asc' },
      include: { question: { include: { options: { orderBy: { orderNo: 'asc' } } } } },
    });
    return rows.map((row) => ({
      questionId: row.questionId, orderNo: row.orderNo, points: row.points, type: row.question.type, prompt: row.question.prompt,
      explanation: row.question.explanation, answerKey: row.question.answerKey, rubricGuide: row.question.rubricGuide,
      options: row.question.options.map((o) => ({ id: o.id, content: o.content, isCorrect: o.isCorrect, orderNo: o.orderNo })),
    }));
  }

  const examView = (exam: any) => exam;

  /** Đề (có đáp án) của một lượt thi: ưu tiên mã đề đã gán cho lượt đó, nếu không thì đề chung. */
  async function paperForAttempt(
    tx: Prisma.TransactionClient | Lms3Deps['prisma'],
    attempt: { variantId?: string | null; exam: { id: string; snapshotJson: string } },
  ): Promise<PaperQuestion[]> {
    if (attempt.variantId) {
      const variant = await tx.examVariant.findUnique({ where: { id: attempt.variantId }, select: { snapshotJson: true } });
      const snap = parseJson<{ questions?: PaperQuestion[] } | null>(variant?.snapshotJson, null);
      if (snap && Array.isArray(snap.questions)) return snap.questions;
    }
    return loadPaper(tx, attempt.exam);
  }

  /** Đề đã đóng băng: không được sửa câu hỏi / sinh lại mã đề. */
  const isExamFrozen = (exam: { status: string; snapshotJson: string }) => exam.status === 'PUBLISHED' || Boolean(exam.snapshotJson);
  const frozenResponse = (res: Response, message: string) => res.status(409).json({ error: message, code: 'EXAM_FROZEN' });

  app.post('/api/admin/exams', auth, staff, async (req, res) => {
    try {
      const { prisma, assertCourseManageAccess } = d();
      const courseId = text(req.body?.courseId);
      if (!courseId) return res.status(400).json({ error: 'Vui lòng chọn khóa học và nhập tên đề thi (tối đa 250 ký tự).' });
      const status = req.body?.status === undefined ? 'PUBLISHED' : req.body.status;
      if (!EXAM_STATUSES.includes(status)) return res.status(400).json({ error: 'Trạng thái đề thi không hợp lệ.' });
      const data = await parseExamBody(req.body || {}, { courseId, scheduleId: null } as ExamRow);
      await assertCourseManageAccess(courseId, res.locals);
      if (data.scheduleId) await assertExamStaffAccess({ courseId, scheduleId: data.scheduleId }, res.locals);
      const exam = await prisma.exam.create({ data: { ...data, courseId, status } });
      res.status(201).json({ success: true, exam: examView(exam) });
    } catch (error) {
      fail(res, error);
    }
  });

  app.put('/api/admin/exams/:id', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const id = String(req.params.id);
      const exam = await prisma.exam.findUnique({ where: { id } });
      if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
      await assertExamStaffAccess(exam, res.locals);
      const data = await parseExamBody(req.body || {}, exam);
      if (data.scheduleId && data.scheduleId !== exam.scheduleId) await assertExamStaffAccess({ courseId: exam.courseId, scheduleId: data.scheduleId }, res.locals);
      const wantsStatus = req.body?.status;
      if (wantsStatus !== undefined && !EXAM_STATUSES.includes(wantsStatus)) return res.status(400).json({ error: 'Trạng thái đề thi không hợp lệ.' });
      if (exam.snapshotJson && (await prisma.examAttempt.count({ where: { examId: id } })) > 0
        && Number(req.body?.durationMinutes ?? exam.durationMinutes) !== exam.durationMinutes) {
        return res.status(409).json({ error: 'Đề đã có lượt thi nên không thể đổi thời lượng.', code: 'EXAM_FROZEN' });
      }
      await prisma.exam.update({ where: { id }, data });
      let current = await prisma.exam.findUniqueOrThrow({ where: { id } });
      if (wantsStatus !== undefined && wantsStatus !== exam.status) {
        current = await scheduleTransaction((tx) => transitionExam(tx, id, wantsStatus, { userId: res.locals.userId, changeSummary: text(req.body?.changeSummary) }));
      }
      res.json({ success: true, exam: examView(current) });
    } catch (error) {
      fail(res, error);
    }
  });

  /** Gắn câu hỏi từ ngân hàng vào đề nháp (thay toàn bộ danh sách). */
  app.put('/api/admin/exams/:id/bank-questions', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const id = String(req.params.id);
      const exam = await prisma.exam.findUnique({ where: { id } });
      if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
      await assertExamStaffAccess(exam, res.locals);
      if (isExamFrozen(exam)) return frozenResponse(res, 'Đề đã đóng băng, hãy gỡ công bố khi chưa có lượt thi để sửa.');
      const list = Array.isArray(req.body?.questions) ? req.body.questions : [];
      const picked = list.map((item: any) => ({ questionId: text(item?.questionId), points: Number(item?.points ?? 1) }));
      if (new Set(picked.map((p: any) => p.questionId)).size !== picked.length || picked.some((p: any) => !p.questionId || !Number.isFinite(p.points) || p.points <= 0 || p.points > 100)) {
        return res.status(400).json({ error: 'Danh sách câu hỏi không hợp lệ (trùng câu hoặc điểm sai).' });
      }
      const questions = await prisma.question.findMany({ where: { id: { in: picked.map((p: any) => p.questionId) } }, select: { id: true, courseId: true, status: true } });
      if (questions.length !== picked.length || questions.some((q) => q.status === 'ARCHIVED' || (q.courseId && q.courseId !== exam.courseId))) {
        return res.status(400).json({ error: 'Có câu hỏi không tồn tại, đã lưu trữ hoặc thuộc khóa học khác.' });
      }
      await scheduleTransaction(async (tx) => {
        await discardUnusedVariants(tx, id); // đề ghép tay thay thế các mã đề đã sinh
        await tx.examQuestion.deleteMany({ where: { examId: id } });
        await tx.examQuestion.createMany({ data: picked.map((p: any, index: number) => ({ examId: id, questionId: p.questionId, orderNo: index + 1, points: p.points })) });
      });
      res.json({ success: true, questionCount: picked.length });
    } catch (error) {
      fail(res, error);
    }
  });

  /** Xóa các mã đề chưa có lượt thi (đề nháp); mã đề đã có lượt thi chỉ bị vô hiệu hóa. */
  async function discardUnusedVariants(tx: Prisma.TransactionClient, examId: string) {
    const used = await tx.examAttempt.findMany({ where: { examId, variantId: { not: null } }, select: { variantId: true }, distinct: ['variantId'] });
    const usedIds = used.map((u) => u.variantId as string);
    await tx.examVariant.deleteMany({ where: { examId, id: { notIn: usedIds } } });
    await tx.examVariant.updateMany({ where: { examId, id: { in: usedIds } }, data: { isActive: false } });
  }

  async function drawQuestions(tx: Prisma.TransactionClient, exam: ExamRow, rules: DrawRule[]) {
    if (rules.length === 0) throw bad(400, 'Chưa có quy tắc rút câu (drawRule).', { code: 'NO_DRAW_RULE' });
    const chosen: { questionId: string; points: number }[] = [];
    const used = new Set<string>();
    for (const [index, rule] of rules.entries()) {
      const pool = await tx.question.findMany({
        where: {
          status: 'PUBLISHED', archivedAt: null, OR: [{ courseId: exam.courseId }, { courseId: null }],
          ...(rule.categoryId ? { categoryId: rule.categoryId } : {}), ...(rule.difficulty ? { difficulty: rule.difficulty } : {}),
          ...(rule.questionType ? { type: rule.questionType } : {}), id: { notIn: [...used] },
        },
        select: { id: true },
      });
      if (pool.length < rule.count) {
        throw bad(400, `Ngân hàng không đủ câu hỏi cho quy tắc #${index + 1}: cần ${rule.count}, hiện có ${pool.length}.`,
          { code: 'INSUFFICIENT_QUESTIONS', rule: index + 1, needed: rule.count, available: pool.length });
      }
      for (const q of shuffled(pool).slice(0, rule.count)) {
        used.add(q.id);
        chosen.push({ questionId: q.id, points: rule.points ?? 1 });
      }
    }
    await tx.examQuestion.deleteMany({ where: { examId: exam.id } });
    await tx.examQuestion.createMany({ data: chosen.map((c, i) => ({ examId: exam.id, questionId: c.questionId, orderNo: i + 1, points: c.points })) });
    return chosen;
  }

  app.post('/api/admin/exams/:id/draw-questions', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const id = String(req.params.id);
      const exam = await prisma.exam.findUnique({ where: { id } });
      if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
      await assertExamStaffAccess(exam, res.locals);
      if (isExamFrozen(exam)) return frozenResponse(res, 'Đề đã đóng băng, không thể rút lại câu hỏi.');
      const rules = req.body?.rules !== undefined || req.body?.drawRule !== undefined
        ? parseDrawRule(req.body.rules ?? req.body.drawRule) : parseDrawRule(exam.drawRule);
      const chosen = await scheduleTransaction(async (tx) => {
        await discardUnusedVariants(tx, id);
        const picked = await drawQuestions(tx, exam, rules);
        if (req.body?.rules !== undefined || req.body?.drawRule !== undefined) {
          await tx.exam.update({ where: { id }, data: { drawRule: JSON.stringify(rules) } });
        }
        return picked;
      });
      res.json({ success: true, drawn: chosen.length, questionIds: chosen.map((c) => c.questionId) });
    } catch (error) {
      fail(res, error);
    }
  });

  const studentSafeQuestion = (q: PaperQuestion, position: number, optionOrder?: string[]) => {
    const byId = new Map(q.options.map((o) => [o.id, o]));
    const ordered = optionOrder && optionOrder.length === q.options.length && optionOrder.every((oid) => byId.has(oid))
      ? optionOrder.map((oid) => byId.get(oid) as PaperOption) : q.options;
    return {
      questionId: q.questionId, orderNo: position, points: q.points, type: q.type, questionType: q.type, prompt: q.prompt,
      options: ordered.map((o, index) => ({ id: o.id, orderNo: index + 1, content: o.content })),
    };
  };

  app.get('/api/admin/exams/:id/preview', auth, staff, async (req, res) => {
    try {
      const { prisma, query } = d();
      const exam = await prisma.exam.findUnique({ where: { id: String(req.params.id) }, include: { course: { select: { id: true, title: true } } } });
      if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
      await assertExamStaffAccess(exam, res.locals);
      const variantId = query(req.query.variantId);
      let variant: { id: string; code: string; label: string; version: number; matrixSummary: unknown } | null = null;
      let paper: PaperQuestion[];
      if (variantId) {
        const row = await prisma.examVariant.findFirst({ where: { id: variantId, examId: exam.id } });
        if (!row) return res.status(404).json({ error: 'Không tìm thấy mã đề của đề thi này.' });
        const snap = parseJson<{ questions?: PaperQuestion[] } | null>(row.snapshotJson, null);
        paper = snap && Array.isArray(snap.questions) ? snap.questions : [];
        variant = { id: row.id, code: row.code, label: row.label, version: row.version, matrixSummary: parseJson(row.matrixSummaryJson, {}) };
      } else {
        paper = await loadPaper(prisma, exam);
      }
      const totalPoints = round2(paper.reduce((s, q) => s + q.points, 0));
      res.json({
        preview: true,
        exam: {
          id: exam.id, title: exam.title, description: exam.description, courseId: exam.courseId, courseTitle: exam.course.title,
          durationMinutes: exam.durationMinutes, maxAttempts: exam.maxAttempts, passingScore: exam.passingScore, purpose: exam.purpose,
          status: exam.status, scheduleId: exam.scheduleId, availableFrom: exam.availableFrom, availableUntil: exam.availableUntil,
          shuffleQuestions: exam.shuffleQuestions, shuffleOptions: exam.shuffleOptions, releasePolicy: exam.releasePolicy,
          showExplanation: exam.showExplanation, frozen: Boolean(exam.snapshotJson), weight: exam.weight, publishedVersion: exam.publishedVersion,
        },
        variant,
        questionCount: paper.length,
        totalPoints,
        passingScore: exam.passingScore,
        weight: exam.weight,
        publishedVersion: exam.publishedVersion,
        frozen: Boolean(exam.snapshotJson),
        questions: paper.map((q, i) => studentSafeQuestion(q, i + 1)),
      });
    } catch (error) {
      fail(res, error);
    }
  });

  async function freezeExam(tx: Prisma.TransactionClient, exam: ExamRow) {
    let links = await tx.examQuestion.count({ where: { examId: exam.id } });
    if (links === 0) {
      const rules = parseDrawRule(exam.drawRule);
      if (rules.length > 0) {
        await drawQuestions(tx, exam, rules);
        links = rules.reduce((s, r) => s + r.count, 0);
      }
    }
    if (links === 0) throw bad(400, 'Đề thi chưa có câu hỏi nên chưa thể công bố.', { code: 'EMPTY_EXAM' });
    const paper = await loadPaper(tx, { id: exam.id, snapshotJson: '' });
    const manualOnly = paper.some((q) => CHOICE_TYPES.has(q.type) && q.options.filter((o) => o.isCorrect).length < 1);
    if (manualOnly || paper.some((q) => q.type === 'SHORT_ANSWER' && !q.answerKey)) {
      throw bad(400, 'Có câu hỏi thiếu đáp án đúng nên chưa thể công bố đề.', { code: 'MISSING_ANSWER' });
    }
    return JSON.stringify({ version: 1, frozenAt: new Date().toISOString(), questions: paper });
  }

  type TransitionContext = { userId?: string; changeSummary?: string };

  /** Bản ghi bất biến ExamVersion được tạo khi công bố; chứa cả đề chung lẫn các mã đề đang dùng. */
  async function recordExamVersion(
    tx: Prisma.TransactionClient, exam: ExamRow, version: number, snapshotJson: string, ctx: TransitionContext,
  ) {
    const paper = parseJson<{ questions?: PaperQuestion[] }>(snapshotJson, {}).questions ?? [];
    const variants = await tx.examVariant.findMany({ where: { examId: exam.id, isActive: true }, orderBy: { code: 'asc' } });
    const history = JSON.stringify({
      ...parseJson<Record<string, unknown>>(snapshotJson, {}),
      publishedVersion: version,
      variants: variants.map((v) => ({
        id: v.id, code: v.code, label: v.label, questionCount: v.questionCount, totalPoints: v.totalPoints,
        matrixSummary: parseJson(v.matrixSummaryJson, {}), questions: parseJson<{ questions?: unknown[] }>(v.snapshotJson, {}).questions ?? [],
      })),
    });
    await tx.examVersion.create({
      data: {
        examId: exam.id, version, title: exam.title, durationMinutes: exam.durationMinutes, passingScore: exam.passingScore,
        maxAttempts: exam.maxAttempts, weight: exam.weight, shuffleQuestions: exam.shuffleQuestions, shuffleOptions: exam.shuffleOptions,
        availableFrom: exam.availableFrom, availableUntil: exam.availableUntil, matrixConfigJson: exam.matrixConfigJson,
        snapshotJson: history, variantCount: variants.length, totalPoints: round2(paper.reduce((s, q) => s + q.points, 0)),
        questionCount: paper.length, changeSummary: (ctx.changeSummary ?? '').slice(0, 1000), publishedById: ctx.userId ?? null,
      },
    });
  }

  async function transitionExam(tx: Prisma.TransactionClient, id: string, target: string, ctx: TransitionContext = {}) {
    const exam = await tx.exam.findUnique({ where: { id } });
    if (!exam) throw bad(404, 'Không tìm thấy đề thi.');
    if (exam.status === target) return exam;
    if (!TRANSITIONS[exam.status]?.includes(target)) {
      throw bad(409, `Không thể chuyển đề thi từ ${exam.status} sang ${target}.`, { code: 'INVALID_TRANSITION' });
    }
    const attempts = await tx.examAttempt.count({ where: { examId: id } });
    const data: Prisma.ExamUncheckedUpdateInput = { status: target };
    if (target === 'PUBLISHED') {
      if (!exam.snapshotJson || attempts === 0) data.snapshotJson = await freezeExam(tx, exam);
      if (!exam.snapshotJson) {
        // Đóng băng lần đầu của phiên bản này: tăng phiên bản, ghi lịch sử bất biến, gắn phiên bản cho mã đề đang dùng.
        const nextVersion = exam.publishedVersion + 1;
        const variants = await tx.examVariant.findMany({ where: { examId: id, isActive: true } });
        for (const variant of variants) {
          const paper = parseJson<{ questions?: PaperQuestion[] }>(variant.snapshotJson, {}).questions ?? [];
          if (paper.length === 0 || paper.some((q) => (CHOICE_TYPES.has(q.type) && q.options.filter((o) => o.isCorrect).length < 1)
            || (q.type === 'SHORT_ANSWER' && !q.answerKey))) {
            throw bad(400, `Mã đề ${variant.code} thiếu câu hoặc đáp án nên chưa thể công bố đề.`, { code: 'MISSING_ANSWER' });
          }
        }
        await tx.examVariant.updateMany({ where: { examId: id, isActive: true }, data: { version: nextVersion } });
        data.publishedVersion = nextVersion;
        data.frozenAt = new Date();
        await recordExamVersion(tx, exam, nextVersion, data.snapshotJson as string, ctx);
      }
    } else if (target === 'DRAFT') {
      const active = await tx.examAttempt.count({ where: { examId: id, status: 'IN_PROGRESS' } });
      if (active > 0) throw bad(409, 'Đang có học viên làm bài nên không thể gỡ công bố.', { code: 'HAS_ACTIVE_ATTEMPTS', active });
      if (attempts === 0) {
        data.snapshotJson = '';
        data.frozenAt = null;
      }
    }
    return tx.exam.update({ where: { id }, data });
  }

  app.patch('/api/admin/exams/:id/status', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const id = String(req.params.id);
      const target = text(req.body?.status);
      if (!EXAM_STATUSES.includes(target)) return res.status(400).json({ error: 'Trạng thái phải là DRAFT, PUBLISHED, CLOSED hoặc ARCHIVED.' });
      const exam = await prisma.exam.findUnique({ where: { id } });
      if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
      await assertExamStaffAccess(exam, res.locals);
      const updated = await scheduleTransaction((tx) => transitionExam(tx, id, target, { userId: res.locals.userId, changeSummary: text(req.body?.changeSummary) }));
      res.json({ success: true, exam: examView(updated), frozen: Boolean(updated.snapshotJson) });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- Phòng thi (học viên)
  type AttemptWithExam = Prisma.ExamAttemptGetPayload<{ include: { exam: true; answers: true } }>;

  /** Chốt bài (idempotent) — chấm tự động từ đề đóng băng. Gọi trong transaction. */
  async function finalizeAttempt(tx: Prisma.TransactionClient, attemptId: string, opts: { reason?: string; sessionId?: string } = {}) {
    const attempt = await tx.examAttempt.findUnique({ where: { id: attemptId }, include: { exam: true, answers: true } });
    if (!attempt) throw bad(404, 'Không tìm thấy lượt thi.');
    if (attempt.status !== 'IN_PROGRESS') return { attempt, duplicate: true };
    const paper = await paperForAttempt(tx, attempt);
    const byQuestion = new Map(attempt.answers.map((a) => [a.questionId, a]));
    let total = 0;
    let hasManual = false;
    for (const q of paper) {
      const ans = byQuestion.get(q.questionId);
      if (MANUAL_TYPES.has(q.type)) {
        hasManual = true;
        continue;
      }
      if (!ans) continue;
      let correct = false;
      if (q.type === 'MULTI_CHOICE') {
        const chosen = new Set(parseJson<string[]>(ans.selectedOptionIds, []).concat(ans.selectedOptionId ? [ans.selectedOptionId] : []));
        const right = q.options.filter((o) => o.isCorrect).map((o) => o.id);
        correct = right.length > 0 && chosen.size === right.length && right.every((id) => chosen.has(id));
      } else if (q.type === 'SHORT_ANSWER') {
        correct = shortAnswerMatches(ans.textAnswer ?? '', q.answerKey);
      } else {
        const ids = [ans.selectedOptionId, ...parseJson<string[]>(ans.selectedOptionIds, [])].filter(Boolean) as string[];
        const right = q.options.find((o) => o.isCorrect);
        correct = Boolean(right && ids.length > 0 && ids[0] === right.id);
      }
      const earned = correct ? q.points : 0;
      total += earned;
      await tx.attemptAnswer.update({ where: { id: ans.id }, data: { isCorrect: correct, score: earned } });
    }
    const score = round2(total);
    const gradingStatus = hasManual ? 'PENDING_MANUAL' : attempt.exam.releasePolicy === 'IMMEDIATE' ? 'RELEASED' : 'AUTO_GRADED';
    const updated = await tx.examAttempt.update({
      where: { id: attemptId },
      data: {
        status: 'SUBMITTED', submittedAt: new Date(), score, passed: hasManual ? null : score >= attempt.exam.passingScore, gradingStatus,
        submitReason: opts.reason === 'AUTO_EXPIRED' ? 'AUTO_EXPIRED' : 'MANUAL',
      },
      include: { exam: true, answers: true },
    });
    await logAttemptEvent(tx, attemptId, opts.reason === 'AUTO_EXPIRED' ? 'AUTO_SUBMIT_EXPIRED' : 'MANUAL_SUBMIT', opts.sessionId || '', { score });
    return { attempt: updated, duplicate: false };
  }

  /** Dạng JSON an toàn cho học viên: không lộ đáp án khi chưa được công bố. */
  async function shapeAttempt(attemptId: string) {
    const { prisma } = d();
    const attempt = await prisma.examAttempt.findUniqueOrThrow({
      where: { id: attemptId }, include: { exam: { include: { course: { select: { id: true, title: true } } } }, answers: true },
    });
    const paper = await paperForAttempt(prisma, attempt);
    const released = isAttemptReleased(attempt, attempt.exam);
    const submitted = attempt.status === 'SUBMITTED';
    const orderIds = parseJson<string[]>(attempt.questionOrder, []);
    const optionOrders = parseJson<Record<string, string[]>>(attempt.optionOrders, {});
    const byId = new Map(paper.map((q) => [q.questionId, q]));
    const ordered = [...orderIds.filter((id) => byId.has(id)), ...paper.map((q) => q.questionId).filter((id) => !orderIds.includes(id))]
      .map((id) => byId.get(id) as PaperQuestion);
    const answerByQ = new Map(attempt.answers.map((a) => [a.questionId, a]));
    const expiresAt = attemptDeadline(attempt, attempt.exam);
    const totalPoints = round2(paper.reduce((s, q) => s + q.points, 0));
    const showExplanation = released && attempt.exam.showExplanation !== 'NEVER';
    return {
      id: attempt.id, examId: attempt.examId, attemptNo: attempt.attemptNo, status: attempt.status, gradingStatus: attempt.gradingStatus,
      released, variantCode: attempt.variantCode, extraMinutesApplied: attempt.extraMinutesApplied, examVersion: attempt.examVersion,
      startedAt: attempt.startedAt, expiresAt, submittedAt: attempt.submittedAt, serverNow: new Date(),
      activeSessionId: attempt.activeSessionId, sessionClaimCount: attempt.sessionClaimCount, submitReason: attempt.submitReason,
      revision: attempt.revision, flaggedQuestionIds: parseJson<string[]>(attempt.flaggedQuestionIds, []),
      score: released ? attempt.score : null, totalPoints, passingScore: attempt.exam.passingScore, passed: released ? attempt.passed : null,
      exam: {
        id: attempt.exam.id, title: attempt.exam.title, description: attempt.exam.description, courseId: attempt.exam.courseId,
        courseTitle: attempt.exam.course.title, durationMinutes: attempt.exam.durationMinutes, purpose: attempt.exam.purpose,
        releasePolicy: attempt.exam.releasePolicy,
      },
      questions: ordered.map((q, index) => {
        const ans = answerByQ.get(q.questionId) || null;
        const safe = studentSafeQuestion(q, index + 1, optionOrders[q.questionId]);
        const correctIds = new Set(q.options.filter((o) => o.isCorrect).map((o) => o.id));
        return {
          ...safe,
          explanation: showExplanation ? q.explanation : null,
          selectedOptionId: ans?.selectedOptionId ?? null,
          selectedOptionIds: parseJson<string[]>(ans?.selectedOptionIds, []),
          textAnswer: ans?.textAnswer ?? null,
          ...(released ? {
            isCorrect: MANUAL_TYPES.has(q.type) ? null : ans?.isCorrect ?? false,
            earnedScore: ans?.manualScore ?? ans?.score ?? 0,
            manualFeedback: ans?.manualFeedback ?? '',
            correctOptionIds: [...correctIds], answerKey: q.type === 'SHORT_ANSWER' ? q.answerKey : undefined,
          } : {}),
          options: safe.options.map((opt) => (released ? { ...opt, isCorrect: correctIds.has(opt.id) } : opt)),
        };
      }),
      submitted,
    };
  }

  async function applyAnswers(tx: Prisma.TransactionClient, attempt: AttemptWithExam, paper: PaperQuestion[], rawAnswers: unknown[], strict: boolean) {
    const byId = new Map(paper.map((q) => [q.questionId, q]));
    for (const item of rawAnswers as any[]) {
      const questionId = text(item?.questionId);
      const question = byId.get(questionId);
      if (!question) continue;
      const optionIds = new Set(question.options.map((o) => o.id));
      const single = text(item?.selectedOptionId) || null;
      const multi: string[] = Array.isArray(item?.selectedOptionIds) ? [...new Set<string>(item.selectedOptionIds.map(text).filter(Boolean))] : [];
      if ((single && !optionIds.has(single)) || multi.some((id) => !optionIds.has(id))) {
        if (strict) throw bad(400, 'Lựa chọn không thuộc câu hỏi tương ứng.');
        continue;
      }
      const textAnswer = item?.textAnswer !== undefined && item?.textAnswer !== null ? String(item.textAnswer).slice(0, 8000) : null;
      const selectedOptionId = single ?? (multi.length === 1 ? multi[0] : null);
      const selectedOptionIds = JSON.stringify(question.type === 'MULTI_CHOICE' ? multi : multi.length ? multi : single ? [single] : []);
      await tx.attemptAnswer.upsert({
        where: { attemptId_questionId: { attemptId: attempt.id, questionId } },
        create: { attemptId: attempt.id, questionId, selectedOptionId: question.type === 'MULTI_CHOICE' ? null : selectedOptionId, selectedOptionIds, textAnswer },
        update: { selectedOptionId: question.type === 'MULTI_CHOICE' ? null : selectedOptionId, selectedOptionIds, textAnswer, answeredAt: new Date() },
      });
    }
  }

  app.post(['/api/exams/:id/attempts', '/api/exams/:id/start'], auth, lms, async (req, res) => {
    try {
      const { parseScheduleIds } = d();
      const examId = String(req.params.id);
      const userId = res.locals.userId as string;
      const sessionId = text(req.body?.sessionId).slice(0, 128);
      const takeOver = req.body?.takeOver === true;
      const { attemptId, created, flags } = await scheduleTransaction(async (tx) => {
        const exam = await tx.exam.findUnique({ where: { id: examId } });
        if (!exam || exam.status !== 'PUBLISHED') throw bad(404, 'Không tìm thấy đề thi đang mở.');
        const enrolled = await tx.enrollment.findUnique({ where: { courseId_userId: { courseId: exam.courseId, userId } } });
        if (!enrolled || enrolled.accessStatus !== 'ACTIVE') throw bad(403, 'Bạn cần ghi danh khóa học để làm bài thi thử này.');
        if (exam.scheduleId && !parseScheduleIds(enrolled).includes(exam.scheduleId)) {
          throw bad(403, 'Đề thi này chỉ dành cho học viên của lớp được chỉ định.', { code: 'EXAM_CLASS_ONLY' });
        }
        const existing = await tx.examAttempt.findMany({ where: { examId, userId }, orderBy: { attemptNo: 'desc' } });
        const inProgress = existing.find((a) => a.status === 'IN_PROGRESS');
        const now = new Date();
        if (inProgress) {
          if (now.getTime() <= attemptDeadline(inProgress, exam).getTime()) {
            const held = inProgress.activeSessionId;
            const heartbeatAge = inProgress.sessionHeartbeatAt ? now.getTime() - inProgress.sessionHeartbeatAt.getTime() : Infinity;
            if (sessionId && held && held !== sessionId) {
              if (takeOver || heartbeatAge > SESSION_LIVE_MS) {
                await tx.examAttempt.update({
                  where: { id: inProgress.id },
                  data: { activeSessionId: sessionId, sessionHeartbeatAt: now, sessionClaimCount: { increment: 1 } },
                });
                await logAttemptEvent(tx, inProgress.id, 'SESSION_TAKEN_OVER', sessionId, { previousSessionId: held, takeOver });
                return { attemptId: inProgress.id, created: false, flags: { sessionConflict: false, takenOver: true } };
              }
              await logAttemptEvent(tx, inProgress.id, 'SESSION_CONFLICT', sessionId, { heldBy: held });
              return { attemptId: inProgress.id, created: false, flags: { sessionConflict: true, activeSessionHeldElsewhere: true } };
            }
            await tx.examAttempt.update({
              where: { id: inProgress.id },
              data: { sessionHeartbeatAt: now, ...(sessionId && !held ? { activeSessionId: sessionId } : {}) },
            });
            await logAttemptEvent(tx, inProgress.id, 'ATTEMPT_RESUMED', sessionId);
            return { attemptId: inProgress.id, created: false, flags: { sessionConflict: false } };
          }
          await finalizeAttempt(tx, inProgress.id, { reason: 'AUTO_EXPIRED', sessionId }); // hết hạn: chốt an toàn rồi xét lượt mới
        }
        if (exam.availableFrom && now < exam.availableFrom) throw bad(403, 'Đề thi chưa mở.', { code: 'EXAM_NOT_OPEN', availableFrom: exam.availableFrom });
        if (exam.availableUntil && now > exam.availableUntil) throw bad(403, 'Đề thi đã đóng.', { code: 'EXAM_CLOSED' });
        const accommodation = await tx.examAccommodation.findUnique({ where: { examId_userId: { examId, userId } } });
        if (existing.length >= exam.maxAttempts + (accommodation?.extraAttempts ?? 0)) {
          throw bad(409, 'Bạn đã dùng hết số lượt làm bài cho đề thi này.', { code: 'MAX_ATTEMPTS_REACHED' });
        }
        // Mã đề: xoay vòng theo tổng số lượt thi của đề (ổn định, cân bằng, không để học viên tự chọn).
        const variants = await tx.examVariant.findMany({ where: { examId, isActive: true }, orderBy: { code: 'asc' } });
        let variant: (typeof variants)[number] | null = null;
        if (variants.length > 0) variant = variants[(await tx.examAttempt.count({ where: { examId } })) % variants.length];
        const paper = variant
          ? await paperForAttempt(tx, { variantId: variant.id, exam })
          : await loadPaper(tx, exam);
        if (paper.length === 0) throw bad(400, 'Đề thi chưa có câu hỏi.');
        const ids = paper.map((q) => q.questionId);
        const questionOrder = exam.shuffleQuestions ? shuffled(ids) : ids;
        const optionOrders: Record<string, string[]> = {};
        for (const q of paper) {
          const optionIds = q.options.map((o) => o.id);
          optionOrders[q.questionId] = exam.shuffleOptions && q.type !== 'TRUE_FALSE' ? shuffled(optionIds) : optionIds;
        }
        const row = await tx.examAttempt.create({
          data: {
            examId, userId, attemptNo: (existing[0]?.attemptNo ?? 0) + 1, status: 'IN_PROGRESS',
            questionOrder: JSON.stringify(questionOrder), optionOrders: JSON.stringify(optionOrders),
            variantId: variant?.id ?? null, variantCode: variant?.code ?? '', examVersion: exam.publishedVersion,
            extraMinutesApplied: accommodation?.extraMinutes ?? 0,
            activeSessionId: sessionId, sessionHeartbeatAt: now, sessionClaimCount: 1,
          },
        });
        await logAttemptEvent(tx, row.id, 'ATTEMPT_STARTED', sessionId, { variantCode: variant?.code ?? '', examVersion: exam.publishedVersion });
        return { attemptId: row.id, created: true, flags: { sessionConflict: false } as Record<string, boolean> };
      }, true);
      res.status(created ? 201 : 200).json({ success: true, reused: !created, ...flags, attempt: await shapeAttempt(attemptId) });
    } catch (error) {
      fail(res, error);
    }
  });

  app.get('/api/exam-attempts/:id', auth, lms, async (req, res) => {
    try {
      const { prisma } = d();
      const id = String(req.params.id);
      const attempt = await prisma.examAttempt.findUnique({ where: { id }, include: { exam: true } });
      if (!attempt) return res.status(404).json({ error: 'Không tìm thấy lượt thi.' });
      if (attempt.userId !== res.locals.userId) return res.status(403).json({ error: 'Không có quyền xem lượt thi này.' });
      await assertActiveLearner(prisma, res.locals.userId, res.locals.userRole, attempt.exam.courseId);
      if (attempt.status === 'IN_PROGRESS' && Date.now() > attemptDeadline(attempt, attempt.exam).getTime()) {
        await scheduleTransaction((tx) => finalizeAttempt(tx, id, { reason: 'AUTO_EXPIRED' }), true);
      }
      res.json({ attempt: await shapeAttempt(id) });
    } catch (error) {
      fail(res, error);
    }
  });

  app.put('/api/exam-attempts/:id/answers', auth, lms, async (req, res) => {
    try {
      
      const attemptId = String(req.params.id);
      const userId = res.locals.userId as string;
      const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
      const clientRevision = req.body?.revision === undefined || req.body?.revision === null ? null : Number(req.body.revision);
      if (clientRevision !== null && (!Number.isInteger(clientRevision) || clientRevision < 0)) {
        return res.status(400).json({ error: 'revision phải là số nguyên không âm.' });
      }
      const sessionId = text(req.body?.sessionId).slice(0, 128);
      const outcome = await scheduleTransaction(async (tx) => {
        const attempt = await tx.examAttempt.findUnique({ where: { id: attemptId }, include: { exam: true, answers: true } });
        if (!attempt) throw bad(404, 'Không tìm thấy lượt thi.');
        if (attempt.userId !== userId) throw bad(403, 'Không có quyền thao tác lượt thi này.');
        await assertActiveLearner(tx, userId, res.locals.userRole, attempt.exam.courseId);
        if (attempt.status !== 'IN_PROGRESS') throw bad(409, 'Lượt thi đã nộp, không thể sửa đáp án.', { code: 'ATTEMPT_SUBMITTED' });
        const legacy = !attempt.exam.snapshotJson;
        const deadline = attemptDeadline(attempt, attempt.exam).getTime() + (legacy ? LEGACY_GRACE_MS : 0);
        if (Date.now() > deadline) {
          await finalizeAttempt(tx, attemptId, { reason: 'AUTO_EXPIRED', sessionId });
          return { expired: true as const, legacy };
        }
        if (sessionId && attempt.activeSessionId && attempt.activeSessionId !== sessionId) {
          return { superseded: true as const };
        }
        if (clientRevision !== null && clientRevision < attempt.revision) {
          return { conflict: true as const, currentRevision: attempt.revision };
        }
        const paper = await paperForAttempt(tx, attempt);
        await applyAnswers(tx, attempt as AttemptWithExam, paper, rawAnswers, true);
        const validIds = new Set(paper.map((q) => q.questionId));
        const data: Prisma.ExamAttemptUpdateInput = { revision: { increment: 1 }, sessionHeartbeatAt: new Date() };
        if (Array.isArray(req.body?.flaggedQuestionIds)) {
          data.flaggedQuestionIds = JSON.stringify([...new Set<string>(req.body.flaggedQuestionIds.map(text))].filter((id) => validIds.has(id)));
        }
        if (req.body?.clientEvent !== undefined && req.body?.clientEvent !== null) {
          const events = parseJson<unknown[]>(attempt.clientEvents, []);
          const ev = req.body.clientEvent;
          const entry = typeof ev === 'object' ? { ...ev } : { type: String(ev) };
          events.push({ ...entry, serverAt: new Date().toISOString() });
          data.clientEvents = JSON.stringify(events.slice(-200)).slice(0, 60_000);
        }
        const saved = await tx.examAttempt.update({ where: { id: attemptId }, data, select: { revision: true } });
        return { savedAt: new Date(), revision: saved.revision };
      }, true);
      if ('expired' in outcome) {
        return res.status(409).json({ error: 'Đã hết thời gian làm bài, bài đã được chốt.', code: outcome.legacy ? 'EXAM_TIME_EXPIRED' : 'ATTEMPT_EXPIRED' });
      }
      if ('superseded' in outcome) {
        return res.status(409).json({
          error: 'Phiên thi đang mở ở tab hoặc thiết bị khác. Hãy bấm "Tiếp tục trên tab này" để đồng bộ.', code: 'SESSION_SUPERSEDED',
        });
      }
      if ('conflict' in outcome) {
        return res.status(409).json({ error: 'Bản lưu của bạn cũ hơn bản trên máy chủ.', code: 'REVISION_CONFLICT', currentRevision: outcome.currentRevision });
      }
      res.json({ success: true, savedAt: outcome.savedAt, revision: outcome.revision });
    } catch (error) {
      fail(res, error);
    }
  });

  app.post('/api/exam-attempts/:id/submit', auth, lms, async (req, res) => {
    try {
      
      const attemptId = String(req.params.id);
      const userId = res.locals.userId as string;
      const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
      const submissionKey = text(req.body?.submissionKey).slice(0, 128);
      const sessionId = text(req.body?.sessionId).slice(0, 128);
      const clientReason = req.body?.submitReason === 'AUTO_EXPIRED' ? 'AUTO_EXPIRED' : 'MANUAL';
      const outcome = await scheduleTransaction(async (tx) => {
        const attempt = await tx.examAttempt.findUnique({ where: { id: attemptId }, include: { exam: true, answers: true } });
        if (!attempt) throw bad(404, 'Không tìm thấy lượt thi.');
        if (attempt.userId !== userId) throw bad(403, 'Không có quyền nộp lượt thi này.');
        await assertActiveLearner(tx, userId, res.locals.userRole, attempt.exam.courseId);
        if (attempt.status !== 'IN_PROGRESS') return { duplicate: true };
        const legacy = !attempt.exam.snapshotJson;
        const deadline = attemptDeadline(attempt, attempt.exam).getTime() + (legacy ? LEGACY_GRACE_MS : 0);
        // Quá hạn: chỉ chấm các đáp án đã lưu trước đó, bỏ qua đáp án gửi kèm.
        if (Date.now() <= deadline && rawAnswers.length > 0) {
          const paper = await paperForAttempt(tx, attempt);
          await applyAnswers(tx, attempt as AttemptWithExam, paper, rawAnswers, false);
        }
        const expired = Date.now() > attemptDeadline(attempt, attempt.exam).getTime();
        if (submissionKey && !attempt.submissionKey) {
          const taken = await tx.examAttempt.findUnique({ where: { submissionKey }, select: { id: true } });
          if (!taken) await tx.examAttempt.update({ where: { id: attemptId }, data: { submissionKey } });
        }
        const result = await finalizeAttempt(tx, attemptId, { reason: expired || clientReason === 'AUTO_EXPIRED' ? 'AUTO_EXPIRED' : 'MANUAL', sessionId });
        return { duplicate: result.duplicate };
      }, true);
      res.json({ success: true, duplicate: outcome.duplicate, attempt: await shapeAttempt(attemptId) });
    } catch (error) {
      fail(res, error);
    }
  });

  examRoomBridge.finalizeAttempt = finalizeAttempt;
  examRoomBridge.shapeAttempt = shapeAttempt;
  examRoomBridge.assertActiveLearner = assertActiveLearner;
  examRoomBridge.assertExamStaffAccess = assertExamStaffAccess;
  examRoomBridge.scheduleTransaction = scheduleTransaction;

  // ---------------------------------------------------------------- Chấm thi (Admin/Giảng viên)
  app.get('/api/admin/exams/:id/attempts', auth, staff, async (req, res) => {
    try {
      const { prisma, query } = d();
      const exam = await prisma.exam.findUnique({ where: { id: String(req.params.id) } });
      if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
      await assertExamStaffAccess(exam, res.locals);
      const gradingStatus = query(req.query.gradingStatus);
      const paper = await loadPaper(prisma, exam);
      const totalPoints = round2(paper.reduce((s, q) => s + q.points, 0));
      const manualIds = new Set(paper.filter((q) => MANUAL_TYPES.has(q.type)).map((q) => q.questionId));
      const attempts = await prisma.examAttempt.findMany({
        where: { examId: exam.id, ...(gradingStatus && gradingStatus !== 'ALL' ? { gradingStatus } : {}) },
        include: { user: { select: { id: true, name: true, email: true, studentCode: true } }, answers: { select: { questionId: true, manualScore: true } } },
        orderBy: [{ submittedAt: 'desc' }, { startedAt: 'desc' }],
      });
      res.json({
        exam: { id: exam.id, title: exam.title, status: exam.status, passingScore: exam.passingScore, releasePolicy: exam.releasePolicy, totalPoints },
        attempts: attempts.map(({ answers, user, ...a }) => ({
          id: a.id, attemptNo: a.attemptNo, status: a.status, gradingStatus: a.gradingStatus, score: a.score, totalPoints, passed: a.passed,
          startedAt: a.startedAt, submittedAt: a.submittedAt, revision: a.revision, user, student: user,
          pendingManualCount: a.status === 'SUBMITTED'
            ? [...manualIds].filter((qid) => answers.find((x) => x.questionId === qid)?.manualScore == null).length : 0,
          clientEventCount: parseJson<unknown[]>(a.clientEvents, []).length,
        })),
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.get('/api/admin/exam-attempts/:id', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const attempt = await prisma.examAttempt.findUnique({
        where: { id: String(req.params.id) },
        include: { exam: true, answers: true, user: { select: { id: true, name: true, email: true, studentCode: true } }, auditLogs: { orderBy: { createdAt: 'desc' } } },
      });
      if (!attempt) return res.status(404).json({ error: 'Không tìm thấy lượt thi.' });
      await assertExamStaffAccess(attempt.exam, res.locals);
      const paper = await paperForAttempt(prisma, attempt);
      const answers = new Map(attempt.answers.map((a) => [a.questionId, a]));
      const totalPoints = round2(paper.reduce((s, q) => s + q.points, 0));
      res.json({
        attempt: {
          id: attempt.id, examId: attempt.examId, status: attempt.status, gradingStatus: attempt.gradingStatus, score: attempt.score, totalPoints,
          passed: attempt.passed, startedAt: attempt.startedAt, submittedAt: attempt.submittedAt, user: attempt.user, student: attempt.user,
          variantCode: attempt.variantCode, extraMinutesApplied: attempt.extraMinutesApplied, submitReason: attempt.submitReason,
          sessionClaimCount: attempt.sessionClaimCount, eventsCount: await prisma.examAttemptEvent.count({ where: { attemptId: attempt.id } }),
          clientEvents: parseJson<unknown[]>(attempt.clientEvents, []), auditLogs: attempt.auditLogs,
          questions: paper.map((q) => ({ ...q, questionType: q.type, answer: answers.get(q.questionId) ?? null })),
        },
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.put('/api/admin/exam-attempts/:id/grade', auth, staff, async (req, res) => {
    try {
      const { clearNotificationsCache } = d();
      const id = String(req.params.id);
      const grades = req.body?.grades;
      if (!Array.isArray(grades) || grades.length === 0) return res.status(400).json({ error: 'Cần gửi danh sách điểm grades.' });
      const reason = text(req.body?.reason).slice(0, 500);
      const publish = req.body?.publish === true;
      const outcome = await scheduleTransaction(async (tx) => {
        const attempt = await tx.examAttempt.findUnique({ where: { id }, include: { exam: true, answers: true } });
        if (!attempt) throw bad(404, 'Không tìm thấy lượt thi.');
        await assertExamStaffAccess(attempt.exam, res.locals);
        if (attempt.status !== 'SUBMITTED') throw bad(409, 'Lượt thi chưa nộp nên chưa thể chấm.', { code: 'ATTEMPT_NOT_SUBMITTED' });
        const paper = await paperForAttempt(tx, attempt);
        const byId = new Map(paper.map((q) => [q.questionId, q]));
        const wasReleased = isAttemptReleased(attempt, attempt.exam);
        for (const g of grades) {
          const q = byId.get(text(g?.questionId));
          if (!q) throw bad(400, 'Câu hỏi không thuộc đề thi của lượt này.');
          const manualScore = Number(g?.manualScore);
          if (g?.manualScore === undefined || g?.manualScore === null || g?.manualScore === '' || !Number.isFinite(manualScore) || manualScore < 0 || manualScore > q.points) {
            throw bad(400, `Điểm câu hỏi phải nằm trong khoảng từ 0 đến ${q.points}.`);
          }
          if (!MANUAL_TYPES.has(q.type) && !reason) throw bad(400, 'Phúc khảo câu tự động cần nêu lý do.', { code: 'REASON_REQUIRED' });
          const feedback = text(g?.manualFeedback).slice(0, 2000);
          await tx.attemptAnswer.upsert({
            where: { attemptId_questionId: { attemptId: id, questionId: q.questionId } },
            create: { attemptId: id, questionId: q.questionId, manualScore, manualFeedback: feedback, score: manualScore, gradedById: res.locals.userId, gradedAt: new Date() },
            update: { manualScore, manualFeedback: feedback, score: manualScore, gradedById: res.locals.userId, gradedAt: new Date() },
          });
        }
        if (wasReleased && !reason) throw bad(400, 'Sửa điểm đã công bố cần nêu lý do.', { code: 'REASON_REQUIRED' });
        const fresh = await tx.attemptAnswer.findMany({ where: { attemptId: id } });
        const freshBy = new Map(fresh.map((a) => [a.questionId, a]));
        const pending = paper.filter((q) => MANUAL_TYPES.has(q.type) && freshBy.get(q.questionId)?.manualScore == null);
        const total = round2(paper.reduce((sum, q) => {
          const a = freshBy.get(q.questionId);
          return sum + (a?.manualScore ?? (MANUAL_TYPES.has(q.type) ? 0 : a?.score ?? 0));
        }, 0));
        if (publish && pending.length > 0) throw bad(409, 'Còn câu tự luận chưa chấm nên chưa thể công bố.', { code: 'PENDING_MANUAL', pending: pending.length });
        const gradingStatus = pending.length > 0 ? 'PENDING_MANUAL' : publish || wasReleased ? 'RELEASED' : 'GRADED';
        const before = { score: attempt.score, gradingStatus: attempt.gradingStatus, passed: attempt.passed };
        const passed = pending.length > 0 ? null : total >= attempt.exam.passingScore;
        await tx.examAttempt.update({ where: { id }, data: { score: total, passed, gradingStatus } });
        await tx.assessmentAuditLog.create({
          data: {
            attemptId: id, actorId: res.locals.userId, action: wasReleased ? 'REGRADE' : 'GRADE',
            beforeValue: JSON.stringify(before), afterValue: JSON.stringify({ score: total, gradingStatus, passed, grades: grades.length }),
            reason: reason || null,
          },
        });
        if (publish && !wasReleased) {
          await tx.notification.create({
            data: { type: 'EXAM_RESULT_RELEASED', title: 'Kết quả bài thi đã được công bố', content: attempt.exam.title, recipients: { create: { userId: attempt.userId } } },
          });
        }
        return { score: total, gradingStatus, passed, pending: pending.length };
      });
      clearNotificationsCache();
      res.json({ success: true, ...outcome });
    } catch (error) {
      fail(res, error);
    }
  });

  app.post('/api/admin/exam-attempts/:id/release', auth, staff, async (req, res) => {
    try {
      const { clearNotificationsCache } = d();
      const id = String(req.params.id);
      const outcome = await scheduleTransaction(async (tx) => {
        const attempt = await tx.examAttempt.findUnique({ where: { id }, include: { exam: true, answers: true } });
        if (!attempt) throw bad(404, 'Không tìm thấy lượt thi.');
        await assertExamStaffAccess(attempt.exam, res.locals);
        if (attempt.status !== 'SUBMITTED') throw bad(409, 'Lượt thi chưa nộp nên chưa thể công bố.', { code: 'ATTEMPT_NOT_SUBMITTED' });
        if (attempt.gradingStatus === 'PENDING_MANUAL') throw bad(409, 'Còn câu tự luận chưa chấm nên chưa thể công bố.', { code: 'PENDING_MANUAL' });
        if (attempt.gradingStatus === 'RELEASED') return { score: attempt.score, passed: attempt.passed, gradingStatus: 'RELEASED', alreadyReleased: true };
        await tx.examAttempt.update({ where: { id }, data: { gradingStatus: 'RELEASED' } });
        await tx.assessmentAuditLog.create({
          data: {
            attemptId: id, actorId: res.locals.userId, action: 'RELEASE', beforeValue: JSON.stringify({ gradingStatus: attempt.gradingStatus }),
            afterValue: JSON.stringify({ gradingStatus: 'RELEASED', score: attempt.score }), reason: text(req.body?.reason).slice(0, 500) || null,
          },
        });
        await tx.notification.create({
          data: { type: 'EXAM_RESULT_RELEASED', title: 'Kết quả bài thi đã được công bố', content: attempt.exam.title, recipients: { create: { userId: attempt.userId } } },
        });
        return { score: attempt.score, passed: attempt.passed, gradingStatus: 'RELEASED', alreadyReleased: false };
      });
      clearNotificationsCache();
      res.json({ success: true, ...outcome });
    } catch (error) {
      fail(res, error);
    }
  });
};
