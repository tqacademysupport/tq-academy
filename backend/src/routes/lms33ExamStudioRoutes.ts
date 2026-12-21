import { randomInt, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { BLOOM_LEVELS } from './lms33QuestionBankRoutes.js';
import { QUESTION_TYPES, type PaperQuestion } from './lms3AssessmentRoutes.js';
import { type Lms3Register, parseJson, round2, text } from './lms3Deps.js';

// ============================================================================
// LMS 3.3 · Wave 2 — Exam Design Studio: ma trận đề, nhiều mã đề, kiểm tra khả thi,
// phiên bản bất biến và thời gian/lượt thi bổ sung cho từng học viên.
// Phần công bố/đóng băng nằm trong lms3AssessmentRoutes.ts (transitionExam) để dùng chung transaction.
// ============================================================================

const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
export const MAX_MATRIX_QUESTIONS = 200;
export const MAX_VARIANTS = 20;
export const MAX_EXTRA_MINUTES = 240;
export const MAX_EXTRA_ATTEMPTS = 10;

export type MatrixRule = {
  label: string; chapterId: string; categoryId: string; topic: string; learningObjective: string;
  bloomLevel: string; difficulty: string; questionType: string; count: number; pointsPerQuestion: number;
};
export type MatrixConfig = {
  variantCount: number; allowOverlapBetweenVariants: boolean; shuffleQuestions: boolean; shuffleOptions: boolean;
  codePrefix: string; rules: MatrixRule[];
};
export type PoolQuestion = {
  id: string; chapterId: string | null; categoryId: string | null; topic: string; learningObjective: string;
  bloomLevel: string; difficulty: string; type: string;
};
export type RuleReport = {
  ruleIndex: number; label: string; requiredPerVariant: number; requiredTotal: number; availableCount: number;
  sufficient: boolean; message: string;
};

// ---------------------------------------------------------------- thuần: khớp tiêu chí + rút câu
export const ruleMatches = (rule: MatrixRule, q: PoolQuestion) =>
  (!rule.chapterId || q.chapterId === rule.chapterId)
  && (!rule.categoryId || q.categoryId === rule.categoryId)
  && (!rule.topic || q.topic === rule.topic)
  && (!rule.learningObjective || q.learningObjective === rule.learningObjective)
  && (!rule.bloomLevel || q.bloomLevel === rule.bloomLevel)
  && (!rule.difficulty || q.difficulty === rule.difficulty)
  && (!rule.questionType || q.type === rule.questionType);

export const shuffleList = <T,>(items: T[]) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/**
 * Ghép "chỗ trống" (mỗi rule × count) với câu hỏi sao cho mỗi câu chỉ dùng 1 lần trong nhóm — đường tăng luồng (Kuhn),
 * nên vẫn tìm được nghiệm khi nhiều rule chồng tiêu chí. Trả danh sách câu cho từng chỗ trống (null = không ghép được).
 */
function matchSlots(slotRules: number[], candidates: string[][]) {
  const slotQuestion: (string | null)[] = slotRules.map(() => null);
  const owner = new Map<string, number>();
  const augment = (slot: number, seen: Set<string>): boolean => {
    const list = candidates[slotRules[slot]];
    for (const qid of list) {
      if (!owner.has(qid)) {
        owner.set(qid, slot);
        slotQuestion[slot] = qid;
        return true;
      }
    }
    for (const qid of list) {
      if (seen.has(qid)) continue;
      seen.add(qid);
      const holder = owner.get(qid) as number;
      if (augment(holder, seen)) {
        owner.set(qid, slot);
        slotQuestion[slot] = qid;
        return true;
      }
    }
    return false;
  };
  for (let slot = 0; slot < slotRules.length; slot += 1) augment(slot, new Set());
  return slotQuestion;
}

export type DrawPlan = {
  /** variants[v][r] = danh sách questionId rút cho rule r của mã đề v (đủ khi feasible). */
  variants: string[][][];
  feasible: boolean;
  availableByRule: number[];
  unmatchedByRule: number[];
};

/** Mô phỏng/rút câu cho toàn bộ mã đề theo ma trận. allowOverlap=false ⇒ các mã đề không trùng câu nào. */
export function planDraw(config: MatrixConfig, pool: PoolQuestion[]): DrawPlan {
  const { rules, variantCount, allowOverlapBetweenVariants } = config;
  const availableByRule = rules.map((r) => pool.filter((q) => ruleMatches(r, q)).length);
  const unmatchedByRule = rules.map(() => 0);
  const variants: string[][][] = Array.from({ length: variantCount }, () => rules.map(() => [] as string[]));
  const groups: number[][] = allowOverlapBetweenVariants
    ? Array.from({ length: variantCount }, (_, v) => [v])
    : [Array.from({ length: variantCount }, (_, v) => v)];
  for (const group of groups) {
    const candidates = rules.map((r) => shuffleList(pool.filter((q) => ruleMatches(r, q)).map((q) => q.id)));
    const slots: { variant: number; rule: number }[] = [];
    for (const variant of group) rules.forEach((r, rule) => { for (let k = 0; k < r.count; k += 1) slots.push({ variant, rule }); });
    const matched = matchSlots(slots.map((s) => s.rule), candidates);
    const misses = rules.map(() => 0);
    slots.forEach((slot, index) => {
      const qid = matched[index];
      if (qid) variants[slot.variant][slot.rule].push(qid);
      else misses[slot.rule] += 1;
    });
    // Với chế độ rút độc lập, lấy mức thiếu lớn nhất trong các mã đề; với chế độ không trùng, mức thiếu của cả nhóm.
    misses.forEach((n, rule) => { unmatchedByRule[rule] = Math.max(unmatchedByRule[rule], n); });
  }
  return { variants, feasible: unmatchedByRule.every((n) => n === 0), availableByRule, unmatchedByRule };
}

export function buildRuleReports(config: MatrixConfig, plan: DrawPlan): RuleReport[] {
  const factor = config.allowOverlapBetweenVariants ? 1 : config.variantCount;
  return config.rules.map((rule, index) => {
    const requiredTotal = rule.count * factor;
    const availableCount = plan.availableByRule[index];
    const directlyShort = availableCount < requiredTotal;
    const sufficient = !directlyShort && plan.unmatchedByRule[index] === 0;
    let message = `Đủ: cần ${requiredTotal}, ngân hàng có ${availableCount} câu phù hợp.`;
    if (directlyShort) {
      message = `Thiếu ${requiredTotal - availableCount} câu: cần ${requiredTotal}${factor > 1 ? ` (${rule.count} × ${factor} mã đề không trùng)` : ''}, ngân hàng chỉ có ${availableCount} câu phù hợp.`;
    } else if (!sufficient) {
      message = `Có ${availableCount} câu phù hợp nhưng bị các rule khác chiếm (tiêu chí chồng nhau): không đủ ${requiredTotal} câu riêng cho rule này.`;
    }
    return { ruleIndex: index, label: rule.label, requiredPerVariant: rule.count, requiredTotal, availableCount, sufficient, message };
  });
}

const bump = (map: Record<string, number>, key: string) => { map[key || 'UNSPECIFIED'] = (map[key || 'UNSPECIFIED'] ?? 0) + 1; };
export function summarizeMatrix(questions: { difficulty: string; bloomLevel: string; topic: string; type: string; chapterId: string | null; learningObjective: string }[]) {
  const summary = {
    byDifficulty: {} as Record<string, number>, byBloom: {} as Record<string, number>, byTopic: {} as Record<string, number>,
    byType: {} as Record<string, number>, byChapter: {} as Record<string, number>, byLearningObjective: {} as Record<string, number>,
  };
  for (const q of questions) {
    bump(summary.byDifficulty, q.difficulty);
    bump(summary.byBloom, q.bloomLevel);
    bump(summary.byTopic, q.topic);
    bump(summary.byType, q.type);
    bump(summary.byChapter, q.chapterId ?? '');
    bump(summary.byLearningObjective, q.learningObjective);
  }
  return summary;
}

export const variantCode = (prefix: string, index: number) => `${prefix}-${String(index + 1).padStart(2, '0')}`;

export const registerLms33ExamStudioRoutes: Lms3Register = (app, getDeps) => {
  const d = () => getDeps();
  const auth = (req: Request, res: Response, next: any) => d().auth(req, res, next);
  const staff = (req: Request, res: Response, next: any) => d().adminOrInstructor(req, res, next);
  const fail = (res: Response, error: unknown) => d().sendError(res, error);
  const bad = (status: number, message: string, details: Record<string, unknown> = {}) => new (d().HttpError)(status, message, details);

  async function loadExam(id: string, locals: { userRole?: string; userId?: string }) {
    const exam = await d().prisma.exam.findUnique({ where: { id } });
    if (!exam) throw bad(404, 'Không tìm thấy đề thi.');
    if (locals.userRole !== 'ADMIN') {
      if (exam.scheduleId) {
        const schedule = await d().prisma.schedule.findUnique({
          where: { id: exam.scheduleId }, select: { teacherId: true, course: { select: { instructorId: true } } },
        });
        if (!schedule) throw bad(404, 'Không tìm thấy lớp học phần của đề thi.');
        d().requireClassAccess(locals, schedule);
      } else {
        await d().assertCourseManageAccess(exam.courseId, locals);
      }
    }
    return exam;
  }

  const isFrozen = (exam: { status: string; snapshotJson: string }) => exam.status === 'PUBLISHED' || Boolean(exam.snapshotJson);

  // ---------------------------------------------------------------- phân tích ma trận
  function parseMatrix(body: any, exam: { matrixConfigJson: string; shuffleQuestions: boolean; shuffleOptions: boolean; variantCount: number }): MatrixConfig {
    const stored = parseJson<Partial<MatrixConfig> | null>(exam.matrixConfigJson, null) ?? {};
    const src = (body && typeof body === 'object' ? body : {}) as Record<string, any>;
    const pick = <K extends keyof MatrixConfig>(key: K, fallback: MatrixConfig[K]) => (src[key] !== undefined ? src[key] : stored[key] !== undefined ? stored[key] : fallback);
    const rawRules = src.rules !== undefined ? src.rules : stored.rules;
    if (!Array.isArray(rawRules) || rawRules.length === 0) throw bad(400, 'Cần ít nhất 1 rule trong ma trận đề.', { code: 'NO_MATRIX_RULES' });
    const variantCount = Number(pick('variantCount', Math.max(1, exam.variantCount)));
    if (!Number.isInteger(variantCount) || variantCount < 1 || variantCount > MAX_VARIANTS) {
      throw bad(400, `Số mã đề phải là số nguyên từ 1 đến ${MAX_VARIANTS}.`, { code: 'INVALID_VARIANT_COUNT' });
    }
    const flag = (key: 'allowOverlapBetweenVariants' | 'shuffleQuestions' | 'shuffleOptions', fallback: boolean) => {
      const value = pick(key, fallback);
      if (typeof value !== 'boolean') throw bad(400, `${key} phải là true hoặc false.`);
      return value;
    };
    const codePrefix = text(pick('codePrefix', 'MA')) || 'MA';
    if (!/^[A-Za-z0-9]{1,8}$/.test(codePrefix)) throw bad(400, 'Tiền tố mã đề chỉ gồm chữ/số, tối đa 8 ký tự.', { code: 'INVALID_CODE_PREFIX' });
    let total = 0;
    const rules = rawRules.map((raw: any, index: number): MatrixRule => {
      const at = `Rule #${index + 1}`;
      const count = Number(raw?.count);
      if (!Number.isInteger(count) || count < 1) throw bad(400, `${at}: số câu phải là số nguyên ≥ 1.`, { code: 'INVALID_RULE_COUNT', ruleIndex: index });
      const points = raw?.pointsPerQuestion === undefined || raw?.pointsPerQuestion === null || raw?.pointsPerQuestion === '' ? 1 : Number(raw.pointsPerQuestion);
      if (!Number.isFinite(points) || points <= 0 || points > 100) throw bad(400, `${at}: điểm mỗi câu phải lớn hơn 0 và không quá 100.`, { code: 'INVALID_RULE_POINTS', ruleIndex: index });
      const bloomLevel = text(raw?.bloomLevel);
      const difficulty = text(raw?.difficulty);
      const questionType = text(raw?.questionType ?? raw?.type);
      if (bloomLevel && !(BLOOM_LEVELS as readonly string[]).includes(bloomLevel)) throw bad(400, `${at}: mức Bloom không hợp lệ.`, { ruleIndex: index });
      if (difficulty && !DIFFICULTIES.includes(difficulty)) throw bad(400, `${at}: độ khó không hợp lệ.`, { ruleIndex: index });
      if (questionType && !(QUESTION_TYPES as readonly string[]).includes(questionType)) throw bad(400, `${at}: dạng câu hỏi không hợp lệ.`, { ruleIndex: index });
      total += count;
      return {
        label: text(raw?.label).slice(0, 120) || at, chapterId: text(raw?.chapterId), categoryId: text(raw?.categoryId),
        topic: text(raw?.topic), learningObjective: text(raw?.learningObjective), bloomLevel, difficulty, questionType, count,
        pointsPerQuestion: points,
      };
    });
    if (total > MAX_MATRIX_QUESTIONS) throw bad(400, `Tổng số câu mỗi mã đề tối đa ${MAX_MATRIX_QUESTIONS} (hiện ${total}).`, { code: 'TOO_MANY_QUESTIONS' });
    return {
      variantCount, allowOverlapBetweenVariants: flag('allowOverlapBetweenVariants', false),
      shuffleQuestions: flag('shuffleQuestions', exam.shuffleQuestions), shuffleOptions: flag('shuffleOptions', exam.shuffleOptions), codePrefix, rules,
    };
  }

  const poolOf = (courseId: string) => d().prisma.question.findMany({
    where: { courseId, status: 'PUBLISHED', archivedAt: null },
    include: { options: { orderBy: { orderNo: 'asc' } } },
  });
  const toPool = (q: { id: string; chapterId: string | null; categoryId: string | null; topic: string; learningObjective: string; bloomLevel: string; difficulty: string; type: string }): PoolQuestion => ({
    id: q.id, chapterId: q.chapterId, categoryId: q.categoryId, topic: q.topic, learningObjective: q.learningObjective,
    bloomLevel: q.bloomLevel, difficulty: q.difficulty, type: q.type,
  });
  const totalPointsOf = (config: MatrixConfig) => round2(config.rules.reduce((s, r) => s + r.count * r.pointsPerQuestion, 0));
  const totalQuestionsOf = (config: MatrixConfig) => config.rules.reduce((s, r) => s + r.count, 0);

  // ---------------------------------------------------------------- tổng quan Studio
  const variantView = (v: any) => ({
    id: v.id, version: v.version, code: v.code, label: v.label, questionCount: v.questionCount, totalPoints: v.totalPoints,
    matrixSummary: parseJson(v.matrixSummaryJson, {}), isActive: v.isActive, createdAt: v.createdAt,
  });
  const accommodationView = (a: any) => ({
    id: a.id, userId: a.userId, userName: a.user?.name ?? '', userEmail: a.user?.email ?? '', studentCode: a.user?.studentCode ?? null,
    extraMinutes: a.extraMinutes, extraAttempts: a.extraAttempts, reason: a.reason, updatedAt: a.updatedAt,
  });
  const listVersions = async (examId: string) => {
    const rows = await d().prisma.examVersion.findMany({
      where: { examId }, orderBy: { version: 'desc' },
      select: {
        id: true, version: true, title: true, durationMinutes: true, passingScore: true, maxAttempts: true, weight: true, variantCount: true,
        totalPoints: true, questionCount: true, changeSummary: true, publishedById: true, createdAt: true,
      },
    });
    const ids = [...new Set(rows.map((r) => r.publishedById).filter(Boolean) as string[])];
    const users = ids.length ? await d().prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
    const names = new Map(users.map((u) => [u.id, u.name]));
    return rows.map((r) => ({ ...r, publishedByName: r.publishedById ? names.get(r.publishedById) ?? '' : '' }));
  };
  const listAccommodations = async (examId: string) => (await d().prisma.examAccommodation.findMany({
    where: { examId }, orderBy: { updatedAt: 'desc' }, include: { user: { select: { name: true, email: true, studentCode: true } } },
  })).map(accommodationView);
  const listEnrolled = async (courseId: string) => (await d().prisma.enrollment.findMany({
    where: { courseId, accessStatus: 'ACTIVE' }, select: { user: { select: { id: true, name: true, email: true, studentCode: true } } },
  })).map((e) => e.user).sort((a, b) => a.name.localeCompare(b.name, 'vi'));

  app.get('/api/admin/exams/:id/studio', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const exam = await loadExam(String(req.params.id), res.locals);
      const [variants, versions, accommodations, enrolledStudents, counts] = await Promise.all([
        prisma.examVariant.findMany({ where: { examId: exam.id }, orderBy: [{ version: 'desc' }, { code: 'asc' }] }),
        listVersions(exam.id), listAccommodations(exam.id), listEnrolled(exam.courseId),
        prisma.exam.findUnique({ where: { id: exam.id }, select: { _count: { select: { questions: true, attempts: true, variants: true, versions: true, accommodations: true } } } }),
      ]);
      const { snapshotJson, matrixConfigJson, drawRule, ...examView } = exam;
      res.json({
        exam: { ...examView, frozen: isFrozen(exam), _count: counts?._count },
        matrixConfig: parseJson<MatrixConfig | null>(matrixConfigJson, null),
        variants: variants.map(variantView), versions, accommodations, enrolledStudents,
      });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- kiểm tra ma trận (không ghi DB)
  app.post('/api/admin/exams/:id/matrix/validate', auth, staff, async (req, res) => {
    try {
      const exam = await loadExam(String(req.params.id), res.locals);
      const config = parseMatrix(req.body, exam);
      const pool = (await poolOf(exam.courseId)).map(toPool);
      const plan = planDraw(config, pool);
      res.json({
        feasible: plan.feasible, totalQuestions: totalQuestionsOf(config), totalPoints: totalPointsOf(config),
        variantCount: config.variantCount, allowOverlapBetweenVariants: config.allowOverlapBetweenVariants,
        ruleReports: buildRuleReports(config, plan),
      });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- sinh nhiều mã đề
  app.post('/api/admin/exams/:id/variants/generate', auth, staff, async (req, res) => {
    try {
      const { prisma, scheduleTransaction } = d();
      const examId = String(req.params.id);
      const exam = await loadExam(examId, res.locals);
      if (isFrozen(exam)) return res.status(409).json({ error: 'Đề đã đóng băng, không thể sinh lại mã đề.', code: 'EXAM_FROZEN' });
      const config = parseMatrix(req.body, exam);
      const questions = await poolOf(exam.courseId);
      const plan = planDraw(config, questions.map(toPool));
      if (!plan.feasible) {
        return res.status(400).json({
          error: 'Ngân hàng không đủ câu hỏi để sinh các mã đề theo ma trận.', code: 'INSUFFICIENT_QUESTIONS',
          feasible: false, ruleReports: buildRuleReports(config, plan),
        });
      }
      const byId = new Map(questions.map((q) => [q.id, q]));
      const built = plan.variants.map((perRule, v) => {
        const picked: { q: (typeof questions)[number]; points: number }[] = [];
        perRule.forEach((ids, r) => ids.forEach((id) => picked.push({ q: byId.get(id) as (typeof questions)[number], points: config.rules[r].pointsPerQuestion })));
        const ordered = config.shuffleQuestions ? shuffleList(picked) : picked;
        const paper: PaperQuestion[] = ordered.map(({ q, points }, index) => {
          const options = config.shuffleOptions && q.type !== 'TRUE_FALSE' ? shuffleList(q.options) : q.options;
          return {
            questionId: q.id, orderNo: index + 1, points, type: q.type, prompt: q.prompt, explanation: q.explanation,
            answerKey: q.answerKey, rubricGuide: q.rubricGuide,
            options: options.map((o, i) => ({ id: o.id, content: o.content, isCorrect: o.isCorrect, orderNo: i + 1 })),
          };
        });
        const code = variantCode(config.codePrefix, v);
        return {
          code, paper, totalPoints: round2(paper.reduce((s, q) => s + q.points, 0)),
          summary: summarizeMatrix(ordered.map(({ q }) => q)),
        };
      });
      const created = await scheduleTransaction(async (tx) => {
        const attempted = await tx.examAttempt.findMany({ where: { examId, variantId: { not: null } }, select: { variantId: true }, distinct: ['variantId'] });
        const usedIds = attempted.map((a) => a.variantId as string);
        await tx.examVariant.deleteMany({ where: { examId, id: { notIn: usedIds } } });
        await tx.examVariant.updateMany({ where: { examId, id: { in: usedIds } }, data: { isActive: false } });
        const kept = await tx.examVariant.findMany({ where: { examId }, select: { version: true } });
        const version = Math.max(exam.publishedVersion + 1, ...kept.map((k) => k.version + 1));
        await tx.exam.update({
          where: { id: examId },
          data: {
            matrixConfigJson: JSON.stringify(config), variantCount: config.variantCount,
            shuffleQuestions: config.shuffleQuestions, shuffleOptions: config.shuffleOptions,
          },
        });
        const rows = [];
        for (const item of built) {
          rows.push(await tx.examVariant.create({
            data: {
              id: randomUUID(), examId, version, code: item.code, label: `Mã đề ${item.code}`, questionCount: item.paper.length,
              totalPoints: item.totalPoints, snapshotJson: JSON.stringify({ version, variantCode: item.code, questions: item.paper }),
              matrixSummaryJson: JSON.stringify(item.summary), isActive: true, createdById: res.locals.userId,
            },
          }));
        }
        // Đồng bộ ExamQuestion theo mã đề đầu tiên để các luồng cũ (đếm câu, đóng băng chung) vẫn đúng.
        await tx.examQuestion.deleteMany({ where: { examId } });
        await tx.examQuestion.createMany({
          data: built[0].paper.map((q, index) => ({ examId, questionId: q.questionId, orderNo: index + 1, points: q.points })),
        });
        return rows;
      });
      const freshExam = await prisma.exam.findUniqueOrThrow({ where: { id: examId } });
      const { snapshotJson, matrixConfigJson, drawRule, ...examView } = freshExam;
      res.json({
        success: true, exam: examView, variants: created.map(variantView),
        totalQuestions: totalQuestionsOf(config), totalPoints: totalPointsOf(config),
      });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- lịch sử phiên bản
  app.get('/api/admin/exams/:id/versions', auth, staff, async (req, res) => {
    try {
      const exam = await loadExam(String(req.params.id), res.locals);
      res.json({
        exam: {
          id: exam.id, title: exam.title, status: exam.status, publishedVersion: exam.publishedVersion, frozenAt: exam.frozenAt,
          weight: exam.weight, variantCount: exam.variantCount, frozen: isFrozen(exam),
        },
        versions: await listVersions(exam.id),
      });
    } catch (error) {
      fail(res, error);
    }
  });

  // ---------------------------------------------------------------- thời gian / lượt thi bổ sung
  app.get('/api/admin/exams/:id/accommodations', auth, staff, async (req, res) => {
    try {
      const exam = await loadExam(String(req.params.id), res.locals);
      const [accommodations, enrolledStudents] = await Promise.all([listAccommodations(exam.id), listEnrolled(exam.courseId)]);
      res.json({ accommodations, enrolledStudents });
    } catch (error) {
      fail(res, error);
    }
  });

  app.put('/api/admin/exams/:id/accommodations/:userId', auth, staff, async (req, res) => {
    try {
      const { prisma } = d();
      const exam = await loadExam(String(req.params.id), res.locals);
      const userId = String(req.params.userId);
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
      if (!user) return res.status(404).json({ error: 'Không tìm thấy học viên.' });
      const existing = await prisma.examAccommodation.findUnique({ where: { examId_userId: { examId: exam.id, userId } } });
      const num = (value: unknown, fallback: number, label: string, max: number) => {
        if (value === undefined) return fallback;
        const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
        if (!Number.isInteger(n) || n < 0 || n > max) throw bad(400, `${label} phải là số nguyên từ 0 đến ${max}.`, { code: 'INVALID_ACCOMMODATION' });
        return n;
      };
      const extraMinutes = num(req.body?.extraMinutes, existing?.extraMinutes ?? 0, 'Số phút bổ sung', MAX_EXTRA_MINUTES);
      const extraAttempts = num(req.body?.extraAttempts, existing?.extraAttempts ?? 0, 'Số lượt bổ sung', MAX_EXTRA_ATTEMPTS);
      const reason = req.body?.reason === undefined ? existing?.reason ?? '' : text(req.body.reason).slice(0, 500);
      const row = await prisma.examAccommodation.upsert({
        where: { examId_userId: { examId: exam.id, userId } },
        create: { examId: exam.id, userId, extraMinutes, extraAttempts, reason, createdById: res.locals.userId },
        update: { extraMinutes, extraAttempts, reason },
        include: { user: { select: { name: true, email: true, studentCode: true } } },
      });
      res.json({ success: true, accommodation: accommodationView(row) });
    } catch (error) {
      fail(res, error);
    }
  });

  app.delete('/api/admin/exams/:id/accommodations/:userId', auth, staff, async (req, res) => {
    try {
      const exam = await loadExam(String(req.params.id), res.locals);
      const removed = await d().prisma.examAccommodation.deleteMany({ where: { examId: exam.id, userId: String(req.params.userId) } });
      res.json({ success: true, removed: removed.count });
    } catch (error) {
      fail(res, error);
    }
  });
};
