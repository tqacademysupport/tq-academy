import { createHash, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import {
  MAX_IMPORT_ROWS, SpreadsheetError, readSpreadsheet, writeCsv, writeXlsx,
} from '../utils/questionBankSpreadsheets.js';
import { QUESTION_TYPES, normalizeAnswer } from './lms3AssessmentRoutes.js';
import { type Lms3Register, parseJson, text } from './lms3Deps.js';

// ============================================================================
// LMS 3.3 · Wave 1 — Ngân hàng câu hỏi nâng cao: taxonomy, lọc + thống kê thật, quy trình duyệt,
// phiên bản, phát hiện trùng, nhập hàng loạt .csv/.xlsx. Đề đã công bố dùng Exam.snapshotJson nên
// sửa/khôi phục câu hỏi ở đây KHÔNG làm đổi đề đã đóng băng.
// ============================================================================

export const BLOOM_LEVELS = ['REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE', 'EVALUATE', 'CREATE'] as const;
export const QUESTION_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED'] as const;
const EDITABLE_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED'];
const IMPORT_STATUSES = ['DRAFT', 'IN_REVIEW', 'PUBLISHED'];
const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
const CHOICE_TYPES = new Set(['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE']);
const DEFAULT_DUPLICATE_THRESHOLD = 0.68;
const IMPORT_DUPLICATE_THRESHOLD = 0.85;
const MAX_SCAN_QUESTIONS = 2000;
const MAX_SCAN_PAIRS = 100;

export const TEMPLATE_HEADERS = [
  'prompt', 'questionType', 'difficulty', 'bloomLevel', 'points', 'categoryName', 'topic', 'learningObjective', 'tags',
  'optionA', 'optionB', 'optionC', 'optionD', 'correctOptions', 'answerKey', 'rubricGuide', 'explanation', 'status',
];
const row = (v: Record<string, string>) => TEMPLATE_HEADERS.map((h) => v[h] ?? '');
export const TEMPLATE_ROWS: string[][] = [
  row({ prompt: 'Thủ đô của Việt Nam là gì?', questionType: 'SINGLE_CHOICE', difficulty: 'EASY', bloomLevel: 'REMEMBER', points: '1', categoryName: 'Địa lý', topic: 'Địa lý Việt Nam', learningObjective: 'Nhớ tên thủ đô', tags: 'địa lý,cơ bản', optionA: 'Hà Nội', optionB: 'Huế', optionC: 'Đà Nẵng', optionD: 'Cần Thơ', correctOptions: 'A', explanation: 'Hà Nội là thủ đô.', status: 'DRAFT' }),
  row({ prompt: 'Chọn các số nguyên tố.', questionType: 'MULTI_CHOICE', difficulty: 'MEDIUM', bloomLevel: 'APPLY', points: '2', categoryName: 'Toán', topic: 'Số học', learningObjective: 'Nhận biết số nguyên tố', tags: 'toán', optionA: '2', optionB: '3', optionC: '4', optionD: '6', correctOptions: 'A,B', status: 'DRAFT' }),
  row({ prompt: 'Trái đất quay quanh Mặt trời.', questionType: 'TRUE_FALSE', difficulty: 'EASY', bloomLevel: 'UNDERSTAND', points: '1', categoryName: 'Khoa học', topic: 'Thiên văn', tags: 'khoa học', answerKey: 'true', status: 'DRAFT' }),
  row({ prompt: 'Từ trái nghĩa với "lạnh" là gì?', questionType: 'SHORT_ANSWER', difficulty: 'EASY', bloomLevel: 'REMEMBER', points: '1', categoryName: 'Từ vựng', topic: 'Trái nghĩa', answerKey: 'nóng|nong', status: 'DRAFT' }),
  row({ prompt: 'Viết đoạn văn 100 từ giới thiệu bản thân.', questionType: 'ESSAY', difficulty: 'MEDIUM', bloomLevel: 'CREATE', points: '5', categoryName: 'Viết', topic: 'Tự giới thiệu', rubricGuide: 'Bố cục 2đ; ý 2đ; ngữ pháp 1đ', status: 'DRAFT' }),
  row({ prompt: 'Nộp sản phẩm demo theo yêu cầu bài thực hành.', questionType: 'PRACTICAL', difficulty: 'HARD', bloomLevel: 'APPLY', points: '10', categoryName: 'Thực hành', topic: 'Dự án', rubricGuide: 'Chạy đúng; đủ chức năng; có tài liệu', status: 'DRAFT' }),
];

// ---------------------------------------------------------------- thuần: chuẩn hóa / trùng lặp
/** Chuẩn hóa nội dung để so trùng: chữ thường, bỏ dấu tiếng Việt, bỏ ký tự đặc biệt, gộp khoảng trắng. */
export const normalizePromptText = (value: string) => String(value ?? '')
  .normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase()
  .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
export const promptHash = (prompt: string) => createHash('sha256').update(normalizePromptText(prompt)).digest('hex');
const tokenSet = (normalized: string) => new Set(normalized.split(' ').filter(Boolean));
export function jaccard(a: Set<string>, b: Set<string>) {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  return inter / (a.size + b.size - inter);
}
const round3 = (n: number) => Math.round(n * 1000) / 1000;

type PromptRef = { id: string; prompt: string; hash: string; tokens: Set<string> };
const promptRef = (q: { id: string; prompt: string; normalizedPromptHash: string }): PromptRef => {
  const norm = normalizePromptText(q.prompt);
  return { id: q.id, prompt: q.prompt, hash: q.normalizedPromptHash || createHash('sha256').update(norm).digest('hex'), tokens: tokenSet(norm) };
};

type OptionInput = { id?: string; content: string; isCorrect: boolean; orderNo: number };
type QuestionInput = {
  courseId: string | null; chapterId: string | null; categoryId: string | null; type: string; prompt: string;
  explanation: string | null; difficulty: string; bloomLevel: string; topic: string; learningObjective: string;
  defaultPoints: number; tags: string[]; answerKey: string; rubricGuide: string; status: string; options: OptionInput[];
};

const questionInclude = {
  options: { orderBy: { orderNo: 'asc' as const } },
  category: { select: { id: true, name: true } },
  chapter: { select: { id: true, title: true, orderNo: true } },
};
type QuestionRow = Prisma.QuestionGetPayload<{ include: typeof questionInclude }>;

type Agg = { usage: number; attempts: number; correct: number; wrong: number; options: Map<string, number> };
const emptyAgg = (): Agg => ({ usage: 0, attempts: 0, correct: 0, wrong: 0, options: new Map() });
const rateOf = (agg: Agg) => {
  const graded = agg.correct + agg.wrong;
  return graded > 0 ? { correctRate: Math.round((agg.correct / graded) * 10000) / 10000, errorRate: Math.round((agg.wrong / graded) * 10000) / 10000 } : { correctRate: null, errorRate: null };
};
const chunks = <T,>(items: T[], size = 500) => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

export const registerLms33QuestionBankRoutes: Lms3Register = (app, getDeps) => {
  const d = () => getDeps();
  const auth = (req: Request, res: Response, next: any) => d().auth(req, res, next);
  const staff = (req: Request, res: Response, next: any) => d().adminOrInstructor(req, res, next);
  const fail = (res: Response, error: unknown) => d().sendError(res, error);
  const bad = (status: number, message: string, details: Record<string, unknown> = {}) => new (d().HttpError)(status, message, details);
  const isAdmin = (locals: { userRole?: string }) => locals.userRole === 'ADMIN';

  // ---------------------------------------------------------------- phạm vi quyền
  async function assertQuestionScope(courseId: string | null, createdById: string | null, locals: { userRole?: string; userId?: string }) {
    if (isAdmin(locals)) return;
    if (!courseId) {
      if (createdById === locals.userId) return;
      throw bad(403, 'Giảng viên cần chọn khóa học mình phụ trách cho câu hỏi.');
    }
    const scope = await d().instructorScope(locals.userId as string);
    if (!scope.courseIds.has(courseId)) throw bad(403, 'Bạn chỉ quản lý được câu hỏi của khóa học mình phụ trách.');
  }

  /** Điều kiện where theo phạm vi: ADMIN thấy hết; giảng viên chỉ thấy khóa mình phụ trách + câu hỏi không gắn khóa do mình tạo. */
  async function scopeWhere(locals: { userRole?: string; userId?: string }): Promise<Prisma.QuestionWhereInput> {
    if (isAdmin(locals)) return {};
    const scope = await d().instructorScope(locals.userId as string);
    return { OR: [{ courseId: { in: [...scope.courseIds] } }, { courseId: null, createdById: locals.userId }] };
  }

  async function scopedCourseIds(locals: { userRole?: string; userId?: string }): Promise<string[] | null> {
    if (isAdmin(locals)) return null;
    return [...(await d().instructorScope(locals.userId as string)).courseIds];
  }

  async function assertCourse(courseId: string, locals: { userRole?: string; userId?: string }) {
    const course = await d().prisma.course.findUnique({ where: { id: courseId }, select: { id: true, title: true } });
    if (!course) throw bad(404, 'Không tìm thấy khóa học.');
    if (!isAdmin(locals) && !(await d().instructorScope(locals.userId as string)).courseIds.has(courseId)) {
      throw bad(403, 'Bạn chỉ quản lý được câu hỏi của khóa học mình phụ trách.');
    }
    return course;
  }

  // ---------------------------------------------------------------- kiểm tra đầu vào
  function parseInput(raw: any): QuestionInput {
    const type = text(raw?.type ?? raw?.questionType).toUpperCase();
    if (!(QUESTION_TYPES as readonly string[]).includes(type)) throw bad(400, 'Dạng câu hỏi không hợp lệ.', { code: 'INVALID_QUESTION_TYPE' });
    const prompt = text(raw?.prompt);
    if (!prompt || prompt.length > 4000) throw bad(400, 'Vui lòng nhập nội dung câu hỏi (tối đa 4.000 ký tự).');
    const difficulty = (text(raw?.difficulty) || 'MEDIUM').toUpperCase();
    if (!DIFFICULTIES.includes(difficulty)) throw bad(400, 'Độ khó phải là EASY, MEDIUM hoặc HARD.');
    const bloomLevel = (text(raw?.bloomLevel) || 'UNDERSTAND').toUpperCase();
    if (!(BLOOM_LEVELS as readonly string[]).includes(bloomLevel)) throw bad(400, `Mức Bloom phải là một trong: ${BLOOM_LEVELS.join(', ')}.`, { code: 'INVALID_BLOOM' });
    const pointsRaw = raw?.defaultPoints ?? raw?.points;
    const defaultPoints = pointsRaw === undefined || pointsRaw === null || pointsRaw === '' ? 1 : Number(String(pointsRaw).replace(',', '.'));
    if (!Number.isFinite(defaultPoints) || defaultPoints <= 0 || defaultPoints > 100) throw bad(400, 'Điểm mặc định phải lớn hơn 0 và tối đa 100.', { code: 'INVALID_POINTS' });
    const status = (text(raw?.status) || 'PUBLISHED').toUpperCase();
    if (!EDITABLE_STATUSES.includes(status)) throw bad(400, 'Trạng thái chỉ được là DRAFT, IN_REVIEW, APPROVED hoặc PUBLISHED (dùng workflow ARCHIVE để lưu trữ).');
    const tagSource = Array.isArray(raw?.tags) ? raw.tags : typeof raw?.tags === 'string' ? parseTags(raw.tags) : [];
    const tags = [...new Set(tagSource.map((t: unknown) => text(t).slice(0, 60)).filter(Boolean))].slice(0, 20) as string[];
    let answerKey = text(raw?.answerKey).slice(0, 1000);
    const rubricGuide = text(raw?.rubricGuide).slice(0, 4000);
    let options: OptionInput[] = [];

    if (type === 'TRUE_FALSE') {
      const key = normalizeAnswer(answerKey);
      let truth: boolean | null = key === 'true' || key === 'đúng' ? true : key === 'false' || key === 'sai' ? false : null;
      if (truth === null && Array.isArray(raw?.options) && raw.options.length === 2) {
        const flags = raw.options.map((o: any) => Boolean(o?.isCorrect));
        if (flags.filter(Boolean).length === 1) truth = flags[0];
      }
      if (truth === null) throw bad(400, 'Câu Đúng/Sai cần đáp án đúng (answerKey là true/false).', { code: 'MISSING_ANSWER' });
      options = [{ content: 'Đúng', isCorrect: truth, orderNo: 1 }, { content: 'Sai', isCorrect: !truth, orderNo: 2 }];
      answerKey = truth ? 'true' : 'false';
    } else if (CHOICE_TYPES.has(type)) {
      const list = Array.isArray(raw?.options) ? raw.options : [];
      options = list.map((o: any) => ({ id: text(o?.id) || undefined, content: text(o?.content).slice(0, 1000), isCorrect: Boolean(o?.isCorrect), orderNo: 0 }))
        .filter((o: OptionInput) => o.content.length > 0).map((o: OptionInput, i: number) => ({ ...o, orderNo: i + 1 }));
      if (options.length < 2) throw bad(400, 'Câu hỏi trắc nghiệm cần ít nhất 2 lựa chọn.', { code: 'INVALID_OPTIONS' });
      const correct = options.filter((o) => o.isCorrect).length;
      if (type === 'SINGLE_CHOICE' && correct !== 1) throw bad(400, 'Câu hỏi một đáp án phải có đúng 1 đáp án đúng.', { code: 'MISSING_ANSWER' });
      if (type === 'MULTI_CHOICE' && correct < 1) throw bad(400, 'Câu hỏi nhiều đáp án phải có ít nhất 1 đáp án đúng.', { code: 'MISSING_ANSWER' });
    } else if (type === 'SHORT_ANSWER' && !answerKey) {
      throw bad(400, 'Câu điền ngắn bắt buộc có đáp án đúng (answerKey).', { code: 'MISSING_ANSWER' });
    }
    return {
      courseId: text(raw?.courseId) || null, chapterId: text(raw?.chapterId) || null, categoryId: text(raw?.categoryId) || null,
      type, prompt, explanation: text(raw?.explanation).slice(0, 4000) || null, difficulty, bloomLevel,
      topic: text(raw?.topic).slice(0, 200), learningObjective: text(raw?.learningObjective).slice(0, 500),
      defaultPoints, tags, answerKey, rubricGuide, status, options,
    };
  }

  const parseTags = (value: string) => value.split(/[,;|]/).map((t) => t.trim()).filter(Boolean);

  async function assertChapterInCourse(client: Prisma.TransactionClient | PrismaClient, chapterId: string | null, courseId: string | null) {
    if (!chapterId) return;
    if (!courseId) throw bad(400, 'Cần chọn khóa học trước khi chọn chương.', { code: 'CHAPTER_COURSE_MISMATCH' });
    const chapter = await client.chapter.findUnique({ where: { id: chapterId }, select: { courseId: true } });
    if (!chapter || chapter.courseId !== courseId) throw bad(400, 'Chương không thuộc khóa học đã chọn.', { code: 'CHAPTER_COURSE_MISMATCH' });
  }

  // ---------------------------------------------------------------- phiên bản + audit
  const optionsSnapshot = (options: { id: string; content: string; isCorrect: boolean; orderNo: number }[]) =>
    JSON.stringify(options.map((o) => ({ id: o.id, content: o.content, isCorrect: o.isCorrect, orderNo: o.orderNo })));

  async function actorName(tx: Prisma.TransactionClient, userId?: string) {
    if (!userId) return '';
    return (await tx.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? '';
  }

  async function recordAudit(tx: Prisma.TransactionClient, questionId: string, userId: string | undefined, action: string, fromStatus: string | null, toStatus: string | null, note = '') {
    await tx.questionAuditLog.create({
      data: { questionId, actorId: userId ?? null, actorName: await actorName(tx, userId), action, fromStatus, toStatus, note: note.slice(0, 1000) },
    });
  }

  async function recordVersion(tx: Prisma.TransactionClient, q: QuestionRow, userId: string | undefined, changeSummary: string) {
    await tx.questionVersion.create({
      data: {
        questionId: q.id, version: q.version, prompt: q.prompt, type: q.type, difficulty: q.difficulty, bloomLevel: q.bloomLevel,
        topic: q.topic, learningObjective: q.learningObjective, defaultPoints: q.defaultPoints, explanation: q.explanation,
        answerKey: q.answerKey, rubricGuide: q.rubricGuide, optionsJson: optionsSnapshot(q.options), tagsJson: q.tags,
        status: q.status, changeSummary: changeSummary.slice(0, 500), changedById: userId ?? null,
      },
    });
  }

  async function createQuestionTx(tx: Prisma.TransactionClient, input: QuestionInput, userId: string, action = 'CREATE', source = 'MANUAL', note = '') {
    const created = await tx.question.create({
      data: {
        bankKey: `Q-${randomUUID()}`, type: input.type, prompt: input.prompt, explanation: input.explanation, difficulty: input.difficulty,
        status: input.status, categoryId: input.categoryId, courseId: input.courseId, chapterId: input.chapterId, topic: input.topic,
        learningObjective: input.learningObjective, bloomLevel: input.bloomLevel, defaultPoints: input.defaultPoints,
        normalizedPromptHash: promptHash(input.prompt), tags: JSON.stringify(input.tags), answerKey: input.answerKey,
        rubricGuide: input.rubricGuide, createdById: userId, source,
        options: { create: input.options.map(({ id: _id, ...o }) => o) },
      },
      include: questionInclude,
    });
    await recordVersion(tx, created, userId, note || (action === 'IMPORT' ? 'Nhập hàng loạt' : 'Tạo câu hỏi'));
    await recordAudit(tx, created.id, userId, action, null, created.status, note);
    return created;
  }

  /** Thay toàn bộ lựa chọn nhưng giữ id của lựa chọn còn tồn tại (đáp án đã chọn của học viên vẫn trỏ đúng). */
  async function replaceOptions(tx: Prisma.TransactionClient, questionId: string, current: { id: string }[], next: OptionInput[]) {
    const keepIds = new Set(next.filter((o) => o.id && current.some((c) => c.id === o.id)).map((o) => o.id as string));
    const removed = current.filter((o) => !keepIds.has(o.id));
    if (removed.length) await tx.questionOption.deleteMany({ where: { id: { in: removed.map((o) => o.id) } } });
    const kept = next.filter((o) => o.id && keepIds.has(o.id));
    for (const [i, o] of kept.entries()) await tx.questionOption.update({ where: { id: o.id as string }, data: { orderNo: -(i + 1) } });
    for (const o of next) {
      const { id: optionId, ...fields } = o;
      if (optionId && keepIds.has(optionId)) await tx.questionOption.update({ where: { id: optionId }, data: fields });
      else await tx.questionOption.create({ data: { ...fields, questionId } });
    }
  }

  // ---------------------------------------------------------------- thống kê thật
  async function aggregate(ids: string[]): Promise<Map<string, Agg>> {
    const { prisma } = d();
    const map = new Map<string, Agg>(ids.map((id) => [id, emptyAgg()]));
    for (const part of chunks(ids)) {
      const usage = await prisma.examQuestion.groupBy({ by: ['questionId'], where: { questionId: { in: part } }, _count: { _all: true } });
      for (const u of usage) map.get(u.questionId)!.usage = u._count._all;
      const answers = await prisma.attemptAnswer.findMany({
        where: { questionId: { in: part }, attempt: { status: 'SUBMITTED' } },
        select: { questionId: true, isCorrect: true, selectedOptionId: true, selectedOptionIds: true },
      });
      for (const a of answers) {
        const agg = map.get(a.questionId)!;
        if (a.isCorrect === true) { agg.correct += 1; agg.attempts += 1; } else if (a.isCorrect === false) { agg.wrong += 1; agg.attempts += 1; }
        const picked = new Set<string>(parseJson<string[]>(a.selectedOptionIds, []));
        if (a.selectedOptionId) picked.add(a.selectedOptionId);
        for (const optionId of picked) agg.options.set(optionId, (agg.options.get(optionId) ?? 0) + 1);
      }
    }
    return map;
  }

  /** Bảng thống kê cho một câu: không bịa số — chưa có lượt chấm thì tỉ lệ là null. */
  function buildStats(q: { options: { id: string; content: string; isCorrect: boolean; orderNo: number }[] }, agg: Agg) {
    const rates = rateOf(agg);
    return {
      usageCount: agg.usage, attemptCount: agg.attempts, correctCount: agg.correct, wrongCount: agg.wrong, ...rates,
      optionDistribution: q.options.map((o, i) => {
        const count = agg.options.get(o.id) ?? 0;
        return { optionId: o.id, label: String.fromCharCode(65 + i), content: o.content, isCorrect: o.isCorrect, count, rate: agg.attempts > 0 ? round3(count / agg.attempts) : null };
      }),
    };
  }

  async function authorNames(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter(Boolean) as string[])];
    if (!unique.length) return new Map<string, string>();
    const users = await d().prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } });
    return new Map(users.map((u) => [u.id, u.name]));
  }

  const view = (q: QuestionRow, authors: Map<string, string>, agg?: Agg) => ({
    ...q, questionType: q.type, points: q.defaultPoints, tagsList: parseJson<string[]>(q.tags, []),
    authorName: (q.createdById && authors.get(q.createdById)) || '',
    ...(agg ? { stats: buildStats(q, agg) } : {}),
  });

  async function viewOne(q: QuestionRow) {
    const [authors, agg] = await Promise.all([authorNames([q.createdById]), aggregate([q.id])]);
    return view(q, authors, agg.get(q.id));
  }

  // ---------------------------------------------------------------- taxonomy
  app.get('/api/admin/question-bank/taxonomy', auth, staff, async (req, res) => {
    try {
      const { prisma, query } = d();
      const courseId = query(req.query.courseId);
      const allowed = await scopedCourseIds(res.locals);
      if (courseId && courseId !== 'ALL') await assertCourse(courseId, res.locals);
      const courseFilter: Prisma.CourseWhereInput = courseId && courseId !== 'ALL' ? { id: courseId } : allowed ? { id: { in: allowed } } : {};
      const courses = await prisma.course.findMany({ where: courseFilter, select: { id: true, title: true }, orderBy: { title: 'asc' } });
      const visibleCourseIds = courses.map((c) => c.id);
      const chapters = await prisma.chapter.findMany({
        where: { courseId: { in: visibleCourseIds } }, select: { id: true, courseId: true, title: true, orderNo: true },
        orderBy: [{ courseId: 'asc' }, { orderNo: 'asc' }],
      });
      const and: Prisma.QuestionWhereInput[] = [await scopeWhere(res.locals)];
      if (courseId && courseId !== 'ALL') and.push({ courseId });
      const questions = await prisma.question.findMany({
        where: { AND: and }, select: { categoryId: true, topic: true, tags: true, bloomLevel: true, status: true, createdById: true },
      });
      const categoryRows = await prisma.questionCategory.findMany({
        where: courseId && courseId !== 'ALL' ? { OR: [{ courseId }, { courseId: null }] } : allowed ? { OR: [{ courseId: { in: allowed } }, { courseId: null }] } : {},
        orderBy: { name: 'asc' },
      });
      const perCategory = new Map<string, number>();
      const topics = new Map<string, number>();
      const tags = new Map<string, number>();
      const bloomCounts: Record<string, number> = Object.fromEntries(BLOOM_LEVELS.map((b) => [b, 0]));
      const statusCounts: Record<string, number> = Object.fromEntries(QUESTION_STATUSES.map((s) => [s, 0]));
      for (const q of questions) {
        if (q.categoryId) perCategory.set(q.categoryId, (perCategory.get(q.categoryId) ?? 0) + 1);
        if (q.topic) topics.set(q.topic, (topics.get(q.topic) ?? 0) + 1);
        for (const tag of parseJson<string[]>(q.tags, [])) if (tag) tags.set(tag, (tags.get(tag) ?? 0) + 1);
        if (q.bloomLevel in bloomCounts) bloomCounts[q.bloomLevel] += 1;
        if (q.status in statusCounts) statusCounts[q.status] += 1;
      }
      const authorNameMap = await authorNames(questions.map((q) => q.createdById));
      const byCount = (m: Map<string, number>) => [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      res.json({
        courses, chapters,
        categories: categoryRows.map((c) => ({ id: c.id, name: c.name, courseId: c.courseId, parentId: c.parentId, questionCount: perCategory.get(c.id) ?? 0 })),
        topics: byCount(topics), tags: byCount(tags), bloomCounts, statusCounts,
        authors: [...authorNameMap].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.post('/api/admin/question-categories', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const name = text(req.body?.name);
      if (!name || name.length > 120) return res.status(400).json({ error: 'Vui lòng nhập tên chủ đề (tối đa 120 ký tự).' });
      const courseId = text(req.body?.courseId) || null;
      const parentId = text(req.body?.parentId) || null;
      if (courseId) await assertCourse(courseId, res.locals);
      else if (!isAdmin(res.locals)) await scopedCourseIds(res.locals); // GV tạo chủ đề dùng chung: vẫn cho phép như LMS 3.0
      if (parentId) {
        const parent = await prisma.questionCategory.findUnique({ where: { id: parentId } });
        if (!parent) return res.status(404).json({ error: 'Không tìm thấy chủ đề cha.' });
        if (courseId && parent.courseId && parent.courseId !== courseId) return res.status(400).json({ error: 'Chủ đề cha thuộc khóa học khác.' });
      }
      const existing = await prisma.questionCategory.findUnique({ where: { name } });
      if (existing) return res.status(409).json({ error: 'Chủ đề đã tồn tại.', code: 'CATEGORY_EXISTS', category: existing });
      const category = await prisma.questionCategory.create({ data: { name, description: text(req.body?.description) || null, courseId, parentId } });
      res.status(201).json({ success: true, category });
    } catch (error) {
      fail(res, error);
    }
  });

  app.delete('/api/admin/question-categories/:id', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const id = String(req.params.id);
      const category = await prisma.questionCategory.findUnique({ where: { id }, include: { _count: { select: { questions: true } } } });
      if (!category) return res.status(404).json({ error: 'Không tìm thấy chủ đề.' });
      if (!isAdmin(res.locals)) {
        if (!category.courseId) return res.status(403).json({ error: 'Chỉ quản trị viên được xóa chủ đề dùng chung.' });
        await assertCourse(category.courseId, res.locals);
      }
      // onDelete: SetNull → câu hỏi và chủ đề con không bị xóa, chỉ mất liên kết chủ đề.
      await prisma.questionCategory.delete({ where: { id } });
      res.json({ success: true, id, detachedQuestions: category._count.questions });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- danh sách + lọc
  app.get('/api/admin/question-bank', auth, staff, async (req, res) => {
    try {
      const { prisma, query } = d();
      const and: Prisma.QuestionWhereInput[] = [await scopeWhere(res.locals)];
      const courseId = query(req.query.courseId);
      const questionType = query(req.query.questionType) || query(req.query.type);
      const q = query(req.query.q);
      const status = query(req.query.status);
      const tag = query(req.query.tag);
      if (courseId && courseId !== 'ALL') and.push({ courseId });
      for (const key of ['categoryId', 'chapterId', 'difficulty', 'authorId'] as const) {
        const value = query(req.query[key]);
        if (value) and.push(key === 'authorId' ? { createdById: value } : { [key]: value });
      }
      if (questionType) and.push({ type: questionType });
      const topic = query(req.query.topic);
      if (topic) and.push({ topic });
      const learningObjective = query(req.query.learningObjective);
      if (learningObjective) and.push({ learningObjective: { contains: learningObjective } });
      const bloomLevel = query(req.query.bloomLevel);
      if (bloomLevel) and.push({ bloomLevel });
      if (tag) and.push({ tags: { contains: JSON.stringify(tag) } });
      if (q) and.push({ OR: [{ prompt: { contains: q } }, { topic: { contains: q } }, { learningObjective: { contains: q } }, { tags: { contains: q } }, { bankKey: { contains: q } }] });
      if (status && status !== 'ALL') and.push({ status });
      else if (!status) and.push({ status: { not: 'ARCHIVED' } });
      const take = Math.min(Math.max(Number.parseInt(query(req.query.limit) || '100', 10) || 100, 1), 200);
      const page = Math.max(Number.parseInt(query(req.query.page) || '1', 10) || 1, 1);
      const where: Prisma.QuestionWhereInput = { AND: and };
      const sort = query(req.query.sort) || 'newest';
      const total = await prisma.question.count({ where });

      let rows: QuestionRow[];
      let aggs: Map<string, Agg>;
      if (sort === 'usage' || sort === 'accuracy_asc' || sort === 'accuracy_desc') {
        const ids = (await prisma.question.findMany({ where, select: { id: true, createdAt: true }, orderBy: { createdAt: 'desc' } })).map((r) => r.id);
        const all = await aggregate(ids);
        const accuracy = (id: string) => rateOf(all.get(id)!).correctRate;
        const ordered = [...ids].sort((a, b) => {
          if (sort === 'usage') return all.get(b)!.usage - all.get(a)!.usage;
          const ra = accuracy(a); const rb = accuracy(b);
          if (ra === null && rb === null) return 0;
          if (ra === null) return 1;
          if (rb === null) return -1;
          return sort === 'accuracy_asc' ? ra - rb : rb - ra;
        });
        const pageIds = ordered.slice((page - 1) * take, page * take);
        const found = await prisma.question.findMany({ where: { id: { in: pageIds } }, include: questionInclude });
        rows = pageIds.map((id) => found.find((r) => r.id === id)).filter(Boolean) as QuestionRow[];
        aggs = all;
      } else {
        rows = await prisma.question.findMany({
          where, include: questionInclude, orderBy: { createdAt: sort === 'oldest' ? 'asc' : 'desc' }, take, skip: (page - 1) * take,
        });
        aggs = await aggregate(rows.map((r) => r.id));
      }
      const authors = await authorNames(rows.map((r) => r.createdById));
      const questions = rows.map((r) => view(r, authors, aggs.get(r.id)));
      res.json({ questions, items: questions, total, page, limit: take });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- tạo / sửa
  app.post('/api/admin/question-bank', auth, staff, async (req, res) => {
    try {
      const { prisma, scheduleTransaction } = d();
      const input = parseInput({ ...req.body, status: req.body?.status ?? 'PUBLISHED' });
      await assertQuestionScope(input.courseId, res.locals.userId, res.locals);
      if (input.courseId && !(await prisma.course.findUnique({ where: { id: input.courseId }, select: { id: true } }))) {
        return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
      }
      await assertChapterInCourse(prisma, input.chapterId, input.courseId);
      const note = text(req.body?.changeSummary);
      const created = await scheduleTransaction((tx) => createQuestionTx(tx, input, res.locals.userId, 'CREATE', 'MANUAL', note));
      res.status(201).json({ success: true, question: await viewOne(created) });
    } catch (error) {
      fail(res, error);
    }
  });

  app.put('/api/admin/question-bank/:id', auth, staff, async (req, res) => {
    try {
      const { scheduleTransaction } = d();
      const id = String(req.params.id);
      const body = req.body ?? {};
      const updated = await scheduleTransaction(async (tx) => {
        const current = await tx.question.findUnique({ where: { id }, include: questionInclude });
        if (!current) throw bad(404, 'Không tìm thấy câu hỏi.');
        await assertQuestionScope(current.courseId, current.createdById, res.locals);
        const merged: Record<string, unknown> = {
          courseId: current.courseId, chapterId: current.chapterId, categoryId: current.categoryId, type: current.type, prompt: current.prompt,
          explanation: current.explanation ?? '', difficulty: current.difficulty, bloomLevel: current.bloomLevel, topic: current.topic,
          learningObjective: current.learningObjective, defaultPoints: current.defaultPoints, tags: parseJson<string[]>(current.tags, []),
          answerKey: current.answerKey, rubricGuide: current.rubricGuide, status: current.status === 'ARCHIVED' ? 'PUBLISHED' : current.status,
          options: current.options,
        };
        for (const key of ['courseId', 'chapterId', 'categoryId', 'prompt', 'explanation', 'difficulty', 'bloomLevel', 'topic', 'learningObjective', 'tags', 'answerKey', 'rubricGuide', 'status', 'options', 'defaultPoints']) {
          if (body[key] !== undefined) merged[key] = body[key];
        }
        if (body.questionType !== undefined || body.type !== undefined) merged.type = body.type ?? body.questionType;
        if (body.points !== undefined && body.defaultPoints === undefined) merged.defaultPoints = body.points;
        if (body.courseId !== undefined && body.chapterId === undefined && (text(body.courseId) || null) !== current.courseId) merged.chapterId = null;
        const input = parseInput(merged);
        if (input.courseId !== current.courseId) {
          await assertQuestionScope(input.courseId, current.createdById, res.locals);
          if (input.courseId && !(await tx.course.findUnique({ where: { id: input.courseId }, select: { id: true } }))) throw bad(404, 'Không tìm thấy khóa học.');
        }
        await assertChapterInCourse(tx, input.chapterId, input.courseId);
        const status = current.status === 'ARCHIVED' ? 'ARCHIVED' : input.status;
        await tx.question.update({
          where: { id },
          data: {
            type: input.type, prompt: input.prompt, explanation: input.explanation, difficulty: input.difficulty, status,
            categoryId: input.categoryId, courseId: input.courseId, chapterId: input.chapterId, topic: input.topic,
            learningObjective: input.learningObjective, bloomLevel: input.bloomLevel, defaultPoints: input.defaultPoints,
            normalizedPromptHash: promptHash(input.prompt), tags: JSON.stringify(input.tags), answerKey: input.answerKey,
            rubricGuide: input.rubricGuide, version: { increment: 1 },
          },
        });
        // Lượt thi dùng snapshot nên đổi lựa chọn trong ngân hàng không làm lệch đề đã công bố.
        await replaceOptions(tx, id, current.options, input.options);
        const next = await tx.question.findUniqueOrThrow({ where: { id }, include: questionInclude });
        const summary = text(body.changeSummary) || 'Cập nhật câu hỏi';
        await recordVersion(tx, next, res.locals.userId, summary);
        await recordAudit(tx, id, res.locals.userId, 'UPDATE', current.status, next.status, summary);
        return next;
      });
      res.json({ success: true, question: await viewOne(updated) });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- quy trình duyệt
  const TRANSITIONS: Record<string, { from: string[]; to: (target?: string) => string; audit: string }> = {
    SUBMIT_REVIEW: { from: ['DRAFT'], to: () => 'IN_REVIEW', audit: 'SUBMIT_REVIEW' },
    APPROVE: { from: ['IN_REVIEW'], to: () => 'APPROVED', audit: 'APPROVE' },
    REJECT: { from: ['IN_REVIEW'], to: () => 'DRAFT', audit: 'REJECT' },
    PUBLISH: { from: ['DRAFT', 'IN_REVIEW', 'APPROVED'], to: () => 'PUBLISHED', audit: 'PUBLISH' },
    ARCHIVE: { from: ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED'], to: () => 'ARCHIVED', audit: 'ARCHIVE' },
    RESTORE: { from: ['ARCHIVED'], to: (target) => (target === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT'), audit: 'RESTORE' },
  };

  async function applyWorkflow(id: string, action: string, note: string, targetStatus: string | undefined, locals: { userRole?: string; userId?: string }) {
    const rule = TRANSITIONS[action];
    if (!rule) throw bad(400, `action phải là một trong: ${Object.keys(TRANSITIONS).join(', ')}.`, { code: 'INVALID_ACTION' });
    return d().scheduleTransaction(async (tx) => {
      const current = await tx.question.findUnique({ where: { id }, include: questionInclude });
      if (!current) throw bad(404, 'Không tìm thấy câu hỏi.');
      await assertQuestionScope(current.courseId, current.createdById, locals);
      if (action === 'APPROVE' && !isAdmin(locals)) {
        const scope = await d().instructorScope(locals.userId as string, tx);
        if (!current.courseId || !scope.courseIds.has(current.courseId)) throw bad(403, 'Chỉ quản trị viên hoặc giảng viên phụ trách khóa học được duyệt câu hỏi.');
      }
      if (!rule.from.includes(current.status)) {
        throw bad(400, `Không thể ${action} khi câu hỏi đang ở trạng thái ${current.status}.`, { code: 'INVALID_TRANSITION', from: current.status, action });
      }
      const to = rule.to(targetStatus);
      const data: Prisma.QuestionUpdateInput = { status: to };
      if (action === 'APPROVE' || action === 'REJECT') {
        data.reviewedById = locals.userId; data.reviewedAt = new Date(); data.reviewNote = note.slice(0, 1000);
      }
      if (action === 'ARCHIVE') data.archivedAt = new Date();
      if (action === 'RESTORE') data.archivedAt = null;
      await tx.question.update({ where: { id }, data });
      await recordAudit(tx, id, locals.userId, rule.audit, current.status, to, note);
      return tx.question.findUniqueOrThrow({ where: { id }, include: questionInclude });
    });
  }

  app.patch('/api/admin/question-bank/:id/workflow', auth, staff, async (req, res) => {
    try {
      const targetStatus = text(req.body?.targetStatus).toUpperCase() || undefined;
      if (targetStatus && !['DRAFT', 'PUBLISHED'].includes(targetStatus)) return res.status(400).json({ error: 'targetStatus chỉ được là DRAFT hoặc PUBLISHED.' });
      const question = await applyWorkflow(String(req.params.id), text(req.body?.action).toUpperCase(), text(req.body?.note), targetStatus, res.locals);
      res.json({ success: true, question: await viewOne(question) });
    } catch (error) {
      fail(res, error);
    }
  });

  // Tương thích LMS 3.0: archive/restore cũ (restore → PUBLISHED) nhưng nay có ghi audit.
  app.patch('/api/admin/question-bank/:id/archive', auth, staff, async (req, res) => {
    try {
      const restore = req.body?.restore === true;
      const id = String(req.params.id);
      const current = await d().prisma.question.findUnique({ where: { id }, select: { status: true } });
      if (current && !restore && current.status === 'ARCHIVED') {
        const again = await d().prisma.question.findUniqueOrThrow({ where: { id }, include: questionInclude });
        await assertQuestionScope(again.courseId, again.createdById, res.locals);
        return res.json({ success: true, question: await viewOne(again) });
      }
      const question = await applyWorkflow(id, restore ? 'RESTORE' : 'ARCHIVE', text(req.body?.note), restore ? 'PUBLISHED' : undefined, res.locals);
      res.json({ success: true, question: await viewOne(question) });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- phiên bản
  app.get('/api/admin/question-bank/:id/versions', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const id = String(req.params.id);
      const question = await prisma.question.findUnique({ where: { id }, include: questionInclude });
      if (!question) return res.status(404).json({ error: 'Không tìm thấy câu hỏi.' });
      await assertQuestionScope(question.courseId, question.createdById, res.locals);
      const [versions, auditLogs] = await Promise.all([
        prisma.questionVersion.findMany({ where: { questionId: id }, orderBy: { version: 'desc' } }),
        prisma.questionAuditLog.findMany({ where: { questionId: id }, orderBy: { createdAt: 'desc' }, take: 200 }),
      ]);
      const names = await authorNames(versions.map((v) => v.changedById));
      res.json({
        question: await viewOne(question),
        versions: versions.map((v) => ({
          ...v, questionType: v.type, points: v.defaultPoints, options: parseJson(v.optionsJson, []), tagsList: parseJson<string[]>(v.tagsJson, []),
          changedByName: (v.changedById && names.get(v.changedById)) || '',
        })),
        auditLogs,
        stats: (await viewOne(question)).stats,
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.post('/api/admin/question-bank/:id/versions/:version/restore', auth, staff, async (req, res) => {
    try {
      const id = String(req.params.id);
      const version = Number.parseInt(String(req.params.version), 10);
      if (!Number.isInteger(version) || version < 1) return res.status(400).json({ error: 'Số phiên bản không hợp lệ.' });
      const restored = await d().scheduleTransaction(async (tx) => {
        const current = await tx.question.findUnique({ where: { id }, include: questionInclude });
        if (!current) throw bad(404, 'Không tìm thấy câu hỏi.');
        await assertQuestionScope(current.courseId, current.createdById, res.locals);
        const snap = await tx.questionVersion.findUnique({ where: { questionId_version: { questionId: id, version } } });
        if (!snap) throw bad(404, 'Không tìm thấy phiên bản này.');
        const input = parseInput({
          courseId: current.courseId, chapterId: current.chapterId, categoryId: current.categoryId, type: snap.type, prompt: snap.prompt,
          explanation: snap.explanation ?? '', difficulty: snap.difficulty, bloomLevel: snap.bloomLevel, topic: snap.topic,
          learningObjective: snap.learningObjective, defaultPoints: snap.defaultPoints, tags: parseJson<string[]>(snap.tagsJson, []),
          answerKey: snap.answerKey, rubricGuide: snap.rubricGuide, status: current.status === 'ARCHIVED' ? 'PUBLISHED' : current.status,
          options: parseJson<unknown[]>(snap.optionsJson, []),
        });
        await tx.question.update({
          where: { id },
          data: {
            type: input.type, prompt: input.prompt, explanation: input.explanation, difficulty: input.difficulty, bloomLevel: input.bloomLevel,
            topic: input.topic, learningObjective: input.learningObjective, defaultPoints: input.defaultPoints,
            normalizedPromptHash: promptHash(input.prompt), tags: JSON.stringify(input.tags), answerKey: input.answerKey,
            rubricGuide: input.rubricGuide, version: { increment: 1 },
          },
        });
        await replaceOptions(tx, id, current.options, input.options);
        const next = await tx.question.findUniqueOrThrow({ where: { id }, include: questionInclude });
        const summary = `Khôi phục từ phiên bản ${version}`;
        await recordVersion(tx, next, res.locals.userId, summary);
        await recordAudit(tx, id, res.locals.userId, 'RESTORE_VERSION', current.status, next.status, summary);
        return next;
      });
      res.json({ success: true, question: await viewOne(restored) });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- phát hiện trùng
  const thresholdOf = (value: unknown, fallback = DEFAULT_DUPLICATE_THRESHOLD) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 && n <= 1 ? n : fallback;
  };

  app.post('/api/admin/question-bank/duplicates/check', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const courseId = text(req.body?.courseId) || null;
      const threshold = thresholdOf(req.body?.threshold);
      if (courseId) await assertCourse(courseId, res.locals);
      const and: Prisma.QuestionWhereInput[] = [await scopeWhere(res.locals), { status: { not: 'ARCHIVED' } }];
      if (courseId) and.push({ courseId });

      if (text(req.body?.mode).toUpperCase() === 'SCAN') {
        const rows = await prisma.question.findMany({
          where: { AND: and }, select: { id: true, prompt: true, normalizedPromptHash: true, type: true, difficulty: true, bloomLevel: true, status: true, courseId: true },
          orderBy: { createdAt: 'asc' }, take: MAX_SCAN_QUESTIONS,
        });
        const refs = rows.map(promptRef);
        const pairs: { a: any; b: any; similarity: number; exactMatch: boolean }[] = [];
        const brief = (i: number) => ({ id: rows[i].id, prompt: rows[i].prompt, type: rows[i].type, difficulty: rows[i].difficulty, bloomLevel: rows[i].bloomLevel, status: rows[i].status, courseId: rows[i].courseId });
        for (let i = 0; i < refs.length; i += 1) {
          for (let j = i + 1; j < refs.length; j += 1) {
            const exact = refs[i].hash === refs[j].hash && refs[i].tokens.size > 0;
            const sim = exact ? 1 : jaccard(refs[i].tokens, refs[j].tokens);
            if (sim >= threshold) pairs.push({ a: brief(i), b: brief(j), similarity: round3(sim), exactMatch: exact });
          }
        }
        pairs.sort((x, y) => y.similarity - x.similarity);
        return res.json({ scannedCount: refs.length, pairs: pairs.slice(0, MAX_SCAN_PAIRS) });
      }

      const prompt = text(req.body?.prompt);
      if (!prompt) return res.status(400).json({ error: 'Vui lòng nhập nội dung câu hỏi cần kiểm tra.' });
      const exclude = text(req.body?.excludeQuestionId);
      if (exclude) and.push({ id: { not: exclude } });
      const candidates = await prisma.question.findMany({
        where: { AND: and },
        select: { id: true, prompt: true, normalizedPromptHash: true, type: true, difficulty: true, bloomLevel: true, status: true, courseId: true },
        take: 5000,
      });
      const target = promptRef({ id: 'draft', prompt, normalizedPromptHash: '' });
      const matches = candidates.map((c) => {
        const ref = promptRef(c);
        const exact = ref.hash === target.hash;
        const sim = exact ? 1 : jaccard(target.tokens, ref.tokens);
        return { id: c.id, prompt: c.prompt, type: c.type, difficulty: c.difficulty, bloomLevel: c.bloomLevel, status: c.status, courseId: c.courseId, similarity: round3(sim), exactMatch: exact };
      }).filter((m) => m.similarity >= threshold).sort((a, b) => b.similarity - a.similarity).slice(0, 20);
      res.json({ matches });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- nhập hàng loạt
  app.get('/api/admin/question-bank/import/template', auth, staff, (req, res) => {
    try {
      const format = d().query(req.query.format).toLowerCase() === 'xlsx' ? 'xlsx' : 'csv';
      const file = format === 'xlsx' ? writeXlsx(TEMPLATE_HEADERS, TEMPLATE_ROWS, 'Questions') : writeCsv(TEMPLATE_HEADERS, TEMPLATE_ROWS);
      res.setHeader('Content-Type', format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="question-bank-template.${format}"`);
      res.send(file);
    } catch (error) {
      fail(res, error);
    }
  });

  const HEADER_ALIASES: Record<string, string> = Object.fromEntries(TEMPLATE_HEADERS.map((h) => [h.toLowerCase(), h]).concat([['type', 'questionType'], ['defaultpoints', 'defaultPoints']]));
  type RawRow = { rowNumber: number; raw: Record<string, any> };

  function loadRows(body: any): RawRow[] {
    const format = text(body?.format).toLowerCase() || (Array.isArray(body?.questions) ? 'json' : body?.fileBase64 ? 'xlsx' : 'csv');
    if (format === 'json' || (!body?.content && !body?.fileBase64 && Array.isArray(body?.questions))) {
      const list = body?.questions ?? body?.rows;
      if (!Array.isArray(list) || list.length === 0) throw bad(400, 'Cần gửi mảng questions không rỗng.');
      if (list.length > MAX_IMPORT_ROWS) throw bad(400, `Mỗi lần nhập tối đa ${MAX_IMPORT_ROWS} dòng.`);
      return list.map((raw: any, i: number) => ({ rowNumber: i + 1, raw: raw && typeof raw === 'object' ? raw : {} }));
    }
    if (format !== 'csv' && format !== 'xlsx') throw bad(400, 'format phải là csv, xlsx hoặc json.');
    let data: Buffer;
    if (typeof body?.fileBase64 === 'string' && body.fileBase64) data = Buffer.from(body.fileBase64.replace(/^data:[^,]*,/, ''), 'base64');
    else if (typeof body?.content === 'string' && body.content && format === 'csv') data = Buffer.from(body.content, 'utf8');
    else throw bad(400, format === 'xlsx' ? 'Cần gửi tệp .xlsx trong fileBase64.' : 'Cần gửi nội dung CSV (content) hoặc fileBase64.');
    try {
      const table = readSpreadsheet(format, data);
      const missing = ['prompt'].filter((h) => !table.headers.some((x) => HEADER_ALIASES[x.toLowerCase()] === h));
      if (missing.length) throw bad(400, `Thiếu cột bắt buộc: ${missing.join(', ')}.`, { code: 'MISSING_COLUMNS' });
      return table.rows.map((r) => {
        const raw: Record<string, string> = {};
        for (const [header, value] of Object.entries(r.cells)) raw[HEADER_ALIASES[header.toLowerCase()] ?? header] = value;
        return { rowNumber: r.rowNumber, raw };
      });
    } catch (error) {
      if (error instanceof SpreadsheetError) throw bad(400, error.message, { code: 'INVALID_SPREADSHEET' });
      if ((error as { code?: string })?.code === 'Z_DATA_ERROR' || (error as { code?: string })?.code?.startsWith?.('ERR_')) throw bad(400, 'Tệp không đọc được hoặc bị hỏng.', { code: 'INVALID_SPREADSHEET' });
      throw error;
    }
  }

  /** Chuẩn hóa một dòng (kiểu bảng tính hoặc JSON) thành dạng `parsed` thống nhất + lỗi (nếu có). */
  function normalizeRow(rawRow: Record<string, any>, ctx: { courseId: string; chapterId: string | null }) {
    const errors: string[] = [];
    let options: { content: string; isCorrect: boolean }[] = [];
    const typeText = text(rawRow.questionType ?? rawRow.type).toUpperCase();
    if (Array.isArray(rawRow.options)) {
      options = rawRow.options.map((o: any) => ({ content: text(o?.content), isCorrect: Boolean(o?.isCorrect) })).filter((o: any) => o.content);
    } else {
      const letters = new Set(text(rawRow.correctOptions).toUpperCase().split(/[\s,;|]+/).filter(Boolean).map((l) => (/^[1-4]$/.test(l) ? String.fromCharCode(64 + Number(l)) : l)));
      const valid = new Set(['A', 'B', 'C', 'D']);
      for (const l of letters) if (!valid.has(l)) errors.push(`Đáp án đúng "${l}" không hợp lệ (dùng A, B, C hoặc D).`);
      for (const letter of ['A', 'B', 'C', 'D']) {
        const content = text(rawRow[`option${letter}`]);
        if (content) options.push({ content, isCorrect: letters.has(letter) });
        else if (letters.has(letter) && valid.has(letter)) errors.push(`Đáp án đúng ${letter} nhưng option${letter} đang trống.`);
      }
    }
    const status = (text(rawRow.status) || 'DRAFT').toUpperCase();
    if (!IMPORT_STATUSES.includes(status)) errors.push('status chỉ được là DRAFT, IN_REVIEW hoặc PUBLISHED.');
    const categoryName = text(rawRow.categoryName).slice(0, 120);
    const parsedRaw = {
      courseId: ctx.courseId, chapterId: ctx.chapterId, questionType: typeText, prompt: text(rawRow.prompt), difficulty: text(rawRow.difficulty), bloomLevel: text(rawRow.bloomLevel),
      points: rawRow.points ?? rawRow.defaultPoints, topic: text(rawRow.topic), learningObjective: text(rawRow.learningObjective),
      tags: Array.isArray(rawRow.tags) ? rawRow.tags : typeof rawRow.tags === 'string' ? parseTags(rawRow.tags) : [],
      options, answerKey: text(rawRow.answerKey), rubricGuide: text(rawRow.rubricGuide), explanation: text(rawRow.explanation), status: IMPORT_STATUSES.includes(status) ? status : 'DRAFT',
    };
    let input: QuestionInput | null = null;
    try { input = parseInput(parsedRaw); } catch (error) { errors.push((error as Error).message); }
    const parsed = {
      prompt: input?.prompt ?? parsedRaw.prompt, questionType: input?.type ?? typeText, difficulty: input?.difficulty ?? (parsedRaw.difficulty || 'MEDIUM'),
      bloomLevel: input?.bloomLevel ?? (parsedRaw.bloomLevel || 'UNDERSTAND'), points: input?.defaultPoints ?? Number(parsedRaw.points ?? 1),
      categoryName, topic: input?.topic ?? parsedRaw.topic, learningObjective: input?.learningObjective ?? parsedRaw.learningObjective,
      tags: input?.tags ?? parsedRaw.tags, options: (input?.options ?? options).map((o) => ({ content: o.content, isCorrect: o.isCorrect })),
      answerKey: input?.answerKey ?? parsedRaw.answerKey, rubricGuide: parsedRaw.rubricGuide, explanation: parsedRaw.explanation, status: parsedRaw.status,
    };
    return { errors, input: errors.length ? null : input, parsed, categoryName, status: parsedRaw.status };
  }

  async function analyzeRows(body: any, locals: { userRole?: string; userId?: string }) {
    const { prisma } = d();
    const courseId = text(body?.courseId);
    if (!courseId) throw bad(400, 'Vui lòng chọn khóa học để nhập câu hỏi.');
    await assertCourse(courseId, locals);
    const chapterId = text(body?.chapterId) || null;
    await assertChapterInCourse(prisma, chapterId, courseId);
    const rows = Array.isArray(body?.rows) && body.rows.length && !body?.content && !body?.fileBase64
      ? body.rows.slice(0, MAX_IMPORT_ROWS + 1).map((raw: any, i: number) => ({ rowNumber: i + 1, raw: raw && typeof raw === 'object' ? raw : {} })) as RawRow[]
      : loadRows(body);
    if (rows.length === 0) throw bad(400, 'Tệp không có dòng câu hỏi nào.');
    if (rows.length > MAX_IMPORT_ROWS) throw bad(400, `Mỗi lần nhập tối đa ${MAX_IMPORT_ROWS} dòng.`);
    const candidates = (await prisma.question.findMany({
      where: { courseId, status: { not: 'ARCHIVED' } }, select: { id: true, prompt: true, normalizedPromptHash: true }, take: 5000,
    })).map(promptRef);
    const seen: { rowNumber: number; ref: PromptRef }[] = [];
    const analyzed = rows.map((r) => {
      const n = normalizeRow(r.raw, { courseId, chapterId });
      let duplicateOf: null | { source: 'BANK' | 'FILE'; questionId?: string; rowNumber?: number; prompt: string; similarity: number; exactMatch: boolean } = null;
      if (n.parsed.prompt) {
        const ref = promptRef({ id: `row-${r.rowNumber}`, prompt: n.parsed.prompt, normalizedPromptHash: '' });
        let best = 0;
        for (const c of candidates) {
          const exact = c.hash === ref.hash;
          const sim = exact ? 1 : jaccard(ref.tokens, c.tokens);
          if (sim >= IMPORT_DUPLICATE_THRESHOLD && sim > best) { best = sim; duplicateOf = { source: 'BANK', questionId: c.id, prompt: c.prompt, similarity: round3(sim), exactMatch: exact }; }
        }
        if (!duplicateOf) {
          for (const s of seen) {
            const exact = s.ref.hash === ref.hash;
            const sim = exact ? 1 : jaccard(ref.tokens, s.ref.tokens);
            if (sim >= IMPORT_DUPLICATE_THRESHOLD) { duplicateOf = { source: 'FILE', rowNumber: s.rowNumber, prompt: s.ref.prompt, similarity: round3(sim), exactMatch: exact }; break; }
          }
        }
        if (n.errors.length === 0) seen.push({ rowNumber: r.rowNumber, ref });
      }
      return { rowNumber: r.rowNumber, valid: n.errors.length === 0, errors: n.errors, duplicateOf, parsed: n.parsed, input: n.input, categoryName: n.categoryName, status: n.status };
    });
    return { courseId, chapterId, analyzed };
  }

  app.post('/api/admin/question-bank/import/preview', auth, staff, async (req, res) => {
    try {
      const { analyzed } = await analyzeRows(req.body, res.locals);
      const rows = analyzed.map(({ rowNumber, valid, errors, duplicateOf, parsed }) => ({ rowNumber, valid, errors, duplicateOf, parsed }));
      res.json({
        totalRows: rows.length, validCount: rows.filter((r) => r.valid).length, errorCount: rows.filter((r) => !r.valid).length,
        duplicateCount: rows.filter((r) => r.duplicateOf).length, rows,
      });
    } catch (error) {
      fail(res, error);
    }
  });

  app.post('/api/admin/question-bank/import/commit', auth, staff, async (req, res) => {
    try {
      const { prisma, scheduleTransaction } = d();
      const initialStatus = text(req.body?.initialStatus).toUpperCase();
      if (initialStatus && !IMPORT_STATUSES.includes(initialStatus)) return res.status(400).json({ error: 'initialStatus chỉ được là DRAFT, IN_REVIEW hoặc PUBLISHED.' });
      const skipDuplicates = req.body?.skipDuplicates === true;
      const { courseId, analyzed } = await analyzeRows(req.body, res.locals);
      const errors: { row: number; rowNumber: number; error: string; errors: string[] }[] = [];
      const questionIds: string[] = [];
      let skippedDuplicates = 0;
      const categoryCache = new Map<string, string>();
      for (const item of analyzed) {
        if (!item.valid || !item.input) {
          errors.push({ row: item.rowNumber, rowNumber: item.rowNumber, error: item.errors.join(' '), errors: item.errors });
          continue;
        }
        if (skipDuplicates && item.duplicateOf) { skippedDuplicates += 1; continue; }
        try {
          const input = { ...item.input, status: initialStatus || item.status };
          if (item.categoryName) {
            let categoryId = categoryCache.get(item.categoryName);
            if (!categoryId) {
              categoryId = (await prisma.questionCategory.upsert({ where: { name: item.categoryName }, create: { name: item.categoryName, courseId }, update: {} })).id;
              categoryCache.set(item.categoryName, categoryId);
            }
            input.categoryId = categoryId;
          }
          const created = await scheduleTransaction((tx) => createQuestionTx(tx, input, res.locals.userId, 'IMPORT', 'IMPORT', `Nhập hàng loạt (dòng ${item.rowNumber})`));
          questionIds.push(created.id);
        } catch (error) {
          const e = error as { status?: number; message?: string };
          if (!e?.status) throw error;
          errors.push({ row: item.rowNumber, rowNumber: item.rowNumber, error: e.message || 'Dòng không hợp lệ.', errors: [e.message || 'Dòng không hợp lệ.'] });
        }
      }
      res.json({ success: questionIds.length > 0 || errors.length === 0, importedCount: questionIds.length, skippedDuplicates, errors, questionIds });
    } catch (error) {
      fail(res, error);
    }
  });
};
