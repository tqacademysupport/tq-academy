import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { attemptDeadline } from '../src/routes/lms3AssessmentRoutes.js';
import { planDraw, ruleMatches, summarizeMatrix, variantCode, type MatrixConfig, type MatrixRule, type PoolQuestion } from '../src/routes/lms33ExamStudioRoutes.js';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms33:w2 (bản sao tạm của dev.db, không đụng DB thật)

const rule = (over: Partial<MatrixRule>): MatrixRule => ({
  label: 'r', chapterId: '', categoryId: '', topic: '', learningObjective: '', bloomLevel: '', difficulty: '', questionType: '', count: 1, pointsPerQuestion: 1, ...over,
});
const cfg = (over: Partial<MatrixConfig>): MatrixConfig => ({
  variantCount: 1, allowOverlapBetweenVariants: false, shuffleQuestions: false, shuffleOptions: false, codePrefix: 'MA', rules: [], ...over,
});

// 0. Unit thuần: khớp tiêu chí, hạn chót, rút câu bằng đường tăng luồng
{
  const mk = (id: string, over: Partial<PoolQuestion> = {}): PoolQuestion => ({
    id, chapterId: null, categoryId: null, topic: 'T', learningObjective: '', bloomLevel: 'APPLY', difficulty: 'EASY', type: 'SINGLE_CHOICE', ...over,
  });
  assert.ok(ruleMatches(rule({ difficulty: 'EASY' }), mk('a')));
  assert.ok(!ruleMatches(rule({ difficulty: 'HARD' }), mk('a')));
  assert.ok(!ruleMatches(rule({ topic: 'X' }), mk('a')));
  assert.equal(variantCode('MA', 0), 'MA-01');
  assert.equal(variantCode('DE', 11), 'DE-12');
  const start = new Date('2026-01-01T00:00:00Z');
  assert.equal(attemptDeadline({ startedAt: start }, { durationMinutes: 30, availableUntil: null }).toISOString(), '2026-01-01T00:30:00.000Z');
  assert.equal(attemptDeadline({ startedAt: start, extraMinutesApplied: 20 }, { durationMinutes: 30, availableUntil: null }).toISOString(), '2026-01-01T00:50:00.000Z');
  const until = new Date('2026-01-01T00:10:00Z');
  assert.equal(attemptDeadline({ startedAt: start }, { durationMinutes: 30, availableUntil: until }).toISOString(), '2026-01-01T00:10:00.000Z');
  assert.equal(attemptDeadline({ startedAt: start, extraMinutesApplied: 20 }, { durationMinutes: 30, availableUntil: until }).toISOString(), '2026-01-01T00:30:00.000Z');
  // Rule rộng (mọi câu) đứng trước rule hẹp: vẫn phải ghép được nhờ hoán đổi.
  const pool = [mk('e1'), mk('e2'), mk('h1', { difficulty: 'HARD' }), mk('h2', { difficulty: 'HARD' })];
  for (let i = 0; i < 30; i += 1) {
    const plan = planDraw(cfg({ rules: [rule({ count: 2 }), rule({ difficulty: 'HARD', count: 2 })] }), pool);
    assert.ok(plan.feasible);
    assert.deepEqual([...plan.variants[0][1]].sort(), ['h1', 'h2']);
    assert.deepEqual([...plan.variants[0][0]].sort(), ['e1', 'e2']);
  }
  assert.ok(!planDraw(cfg({ rules: [rule({ count: 3 }), rule({ difficulty: 'HARD', count: 2 })] }), pool).feasible);
  assert.ok(!planDraw(cfg({ variantCount: 3, rules: [rule({ difficulty: 'HARD', count: 1 })] }), pool).feasible); // 3 mã đề × 1 > 2 câu khó
  assert.ok(planDraw(cfg({ variantCount: 3, allowOverlapBetweenVariants: true, rules: [rule({ difficulty: 'HARD', count: 2 })] }), pool).feasible);
  const sum = summarizeMatrix([{ difficulty: 'EASY', bloomLevel: 'APPLY', topic: '', type: 'ESSAY', chapterId: null, learningObjective: '' }]);
  assert.equal(sum.byTopic.UNSPECIFIED, 1);
  process.stdout.write('PASS Unit: khớp tiêu chí, hạn chót + thời gian bổ sung, rút câu có hoán đổi (rule chồng tiêu chí), không trùng giữa mã đề\n');
}

const t = await bootLms3('lms33w2');
const { db, call, raw, actor, pass } = t;
const FORBIDDEN = ['isCorrect', 'answerKey', 'explanation', 'rubricGuide', 'correctOptionIds'];
const assertNoLeak = (value: unknown, label: string) => {
  const json = JSON.stringify(value).replaceAll('"explanation":null', ''); // khóa rỗng (null) không lộ gì
  for (const key of FORBIDDEN) assert.ok(!json.includes(`"${key}"`), `${label} lộ "${key}"`);
};

try {
  const [admin, teacher, otherTeacher, student, student2, student3] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN'), actor('HOC_VIEN'),
  ]);
  const mkCourse = (title: string, instructor: typeof teacher) => db.course.create({
    data: { title, instructor: instructor.name, instructorId: instructor.id, type: 'single', deliveryMode: 'BLENDED', tag: 'w2', tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]' },
  });
  const course = await mkCourse('Studio W2', teacher);
  const otherCourse = await mkCourse('Khóa khác W2', otherTeacher);
  const enr = (userId: string, courseId: string) => db.enrollment.create({ data: { courseId, userId, completedCurriculumIndexes: '[]' } });
  await enr(student.id, course.id);
  await enr(student2.id, course.id);
  const ch = await db.chapter.create({ data: { courseId: course.id, title: 'Chương W2', orderNo: 1 } });
  const cat = await db.questionCategory.create({ data: { name: `Cat W2 ${randomUUID()}` } });

  // Ngân hàng: 12 dễ (ROAS/REMEMBER/LO1), 8 vừa (ROAS/APPLY/LO2), 6 khó (CPA/ANALYZE/LO3), 3 nháp (không được rút), 1 khóa khác
  let seq = 0;
  const mkQ = async (over: Record<string, unknown>, courseId = course.id) => {
    seq += 1;
    return db.question.create({
      data: {
        bankKey: `Q-W2-${randomUUID()}`, type: 'SINGLE_CHOICE', prompt: `Câu W2 số ${seq}`, explanation: `Giải thích bí mật ${seq}`, difficulty: 'EASY', status: 'PUBLISHED',
        courseId, chapterId: ch.id, categoryId: cat.id, topic: 'ROAS', learningObjective: 'LO1', bloomLevel: 'REMEMBER', answerKey: '',
        rubricGuide: `Rubric bí mật ${seq}`,
        options: { create: [{ content: `A${seq}`, isCorrect: true, orderNo: 1 }, { content: `B${seq}`, isCorrect: false, orderNo: 2 }, { content: `C${seq}`, isCorrect: false, orderNo: 3 }, { content: `D${seq}`, isCorrect: false, orderNo: 4 }] },
        ...over,
      },
    });
  };
  for (let i = 0; i < 12; i += 1) await mkQ({});
  for (let i = 0; i < 8; i += 1) await mkQ({ difficulty: 'MEDIUM', learningObjective: 'LO2', bloomLevel: 'APPLY' });
  for (let i = 0; i < 6; i += 1) await mkQ({ difficulty: 'HARD', topic: 'CPA', learningObjective: 'LO3', bloomLevel: 'ANALYZE' });
  for (let i = 0; i < 3; i += 1) await mkQ({ status: 'DRAFT' });
  await mkQ({}, otherCourse.id);

  const mkExam = (body: Record<string, unknown> = {}, user = teacher, expect = 201) =>
    call('POST', '/api/admin/exams', user, { courseId: course.id, title: 'Đề W2', status: 'DRAFT', durationMinutes: 30, ...body }, expect);
  const examBase = (id: string) => `/api/admin/exams/${id}`;

  // 1. Cấu hình đề: weight, lịch mở/đóng
  await mkExam({ weight: 0 }, teacher, 400);
  await mkExam({ weight: 11 }, teacher, 400);
  await mkExam({ weight: 'abc' }, teacher, 400);
  await mkExam({ availableFrom: '2030-01-02T00:00:00Z', availableUntil: '2030-01-01T00:00:00Z' }, teacher, 400);
  await mkExam({ availableFrom: '2030-01-01T00:00:00Z', availableUntil: '2030-01-01T00:00:00Z' }, teacher, 400);
  const created = (await mkExam({ weight: 2.5, availableFrom: '2030-01-01T00:00:00Z', availableUntil: '2030-02-01T00:00:00Z', shuffleQuestions: true })).exam;
  assert.equal(created.weight, 2.5);
  assert.equal(created.publishedVersion, 0);
  assert.equal(created.frozenAt, null);
  assert.equal(new Date(created.availableFrom).toISOString(), '2030-01-01T00:00:00.000Z');
  const defaultExam = (await mkExam({ title: 'Mặc định' })).exam;
  assert.equal(defaultExam.weight, 1);
  await call('PUT', examBase(created.id), teacher, { weight: 11 }, 400);
  await call('PUT', examBase(created.id), teacher, { availableUntil: '2029-01-01T00:00:00Z' }, 400);
  const updated = (await call('PUT', examBase(created.id), teacher, { weight: 3, availableUntil: '2030-03-01T00:00:00Z' })).exam;
  assert.equal(updated.weight, 3);
  assert.equal(new Date(updated.availableUntil).toISOString(), '2030-03-01T00:00:00.000Z');
  const listed = (await call('GET', '/api/admin/exams?courseId=' + course.id, teacher)).find((e: any) => e.id === created.id);
  assert.equal(listed.weight, 3);
  assert.equal(listed.publishedVersion, 0);
  assert.equal(listed.variantCount, 1);
  assert.equal(listed.frozenAt, null);
  assert.ok(listed.availableFrom && listed.availableUntil);
  assert.deepEqual(listed._count, { questions: 0, attempts: 0, variants: 0, versions: 0, accommodations: 0 });
  pass('Cấu hình đề: weight (0<w≤10), availableFrom<availableUntil, danh sách có weight/publishedVersion/variantCount/frozenAt/_count');

  // 2. RBAC
  const forbidden = async (user: any, expect: number) => {
    const id = created.id;
    const rawStatus = async (method: string, path: string, body?: unknown) => (await raw(method, path, user, body)).status;
    assert.equal(await rawStatus('GET', `${examBase(id)}/studio`), expect);
    assert.equal(await rawStatus('POST', `${examBase(id)}/matrix/validate`, { rules: [{ count: 1 }] }), expect);
    assert.equal(await rawStatus('POST', `${examBase(id)}/variants/generate`, { rules: [{ count: 1 }] }), expect);
    assert.equal(await rawStatus('GET', `${examBase(id)}/versions`), expect);
    assert.equal(await rawStatus('GET', `${examBase(id)}/preview`), expect);
    assert.equal(await rawStatus('GET', `${examBase(id)}/accommodations`), expect);
    assert.equal(await rawStatus('PUT', `${examBase(id)}/accommodations/${student.id}`, { extraMinutes: 5 }), expect);
    assert.equal(await rawStatus('DELETE', `${examBase(id)}/accommodations/${student.id}`), expect);
  };
  await forbidden(student, 403);
  await forbidden(otherTeacher, 403);
  await forbidden(null, 401);
  assert.equal(await db.examAccommodation.count({ where: { examId: created.id } }), 0);
  assert.equal(await db.examVariant.count({ where: { examId: created.id } }), 0);
  pass('RBAC: học viên 403, giảng viên khóa khác 403, chưa đăng nhập 401 trên studio/matrix/variants/versions/preview/accommodations; không ghi DB');

  // 3. Validate ma trận (đủ & thiếu), không ghi DB
  const baseRules = [
    rule({ label: 'Dễ ROAS', difficulty: 'EASY', topic: 'ROAS', bloomLevel: 'REMEMBER', learningObjective: 'LO1', count: 3, pointsPerQuestion: 1 }),
    rule({ label: 'Vừa ROAS', difficulty: 'MEDIUM', topic: 'ROAS', bloomLevel: 'APPLY', learningObjective: 'LO2', count: 2, pointsPerQuestion: 2.5 }),
    rule({ label: 'Khó CPA', difficulty: 'HARD', topic: 'CPA', bloomLevel: 'ANALYZE', learningObjective: 'LO3', count: 2, pointsPerQuestion: 3 }),
  ];
  const versionsBefore = await db.examVariant.count();
  const ok = await call('POST', `${examBase(created.id)}/matrix/validate`, teacher, { variantCount: 3, allowOverlapBetweenVariants: false, codePrefix: 'MA', rules: baseRules });
  assert.equal(ok.feasible, true);
  assert.equal(ok.totalQuestions, 7);
  assert.equal(ok.totalPoints, 14);
  assert.equal(ok.variantCount, 3);
  assert.equal(ok.allowOverlapBetweenVariants, false);
  assert.deepEqual(ok.ruleReports.map((r: any) => [r.requiredPerVariant, r.requiredTotal, r.availableCount, r.sufficient]), [[3, 9, 12, true], [2, 6, 8, true], [2, 6, 6, true]]);
  const short = await call('POST', `${examBase(created.id)}/matrix/validate`, teacher, {
    variantCount: 3, allowOverlapBetweenVariants: false, rules: [baseRules[0], { ...baseRules[2], label: 'Khó thiếu', count: 3 }],
  });
  assert.equal(short.feasible, false);
  assert.equal(short.ruleReports[0].sufficient, true);
  assert.equal(short.ruleReports[1].sufficient, false);
  assert.equal(short.ruleReports[1].requiredTotal, 9);
  assert.equal(short.ruleReports[1].availableCount, 6);
  assert.match(short.ruleReports[1].message, /Thiếu 3 câu/);
  // Cùng rule nhưng cho phép trùng giữa mã đề → đủ (chỉ cần 3 câu khó / mã đề)
  const overlapOk = await call('POST', `${examBase(created.id)}/matrix/validate`, teacher, { variantCount: 3, allowOverlapBetweenVariants: true, rules: [{ ...baseRules[2], count: 3 }] });
  assert.equal(overlapOk.feasible, true);
  assert.equal(overlapOk.ruleReports[0].requiredTotal, 3);
  // Rule chồng tiêu chí: mỗi rule riêng lẻ đủ nhưng tổng thì không (EASY ⊂ ROAS = 20 câu; cần 18 + 6 = 24)
  const overlapRules = await call('POST', `${examBase(created.id)}/matrix/validate`, teacher, {
    variantCount: 1, rules: [rule({ label: 'ROAS rộng', topic: 'ROAS', count: 18 }), rule({ label: 'Dễ', difficulty: 'EASY', count: 6 })],
  });
  assert.equal(overlapRules.feasible, false);
  assert.ok(overlapRules.ruleReports.some((r: any) => !r.sufficient && r.availableCount >= r.requiredTotal && /rule khác/.test(r.message)));
  const tricky = await call('POST', `${examBase(created.id)}/matrix/validate`, teacher, {
    variantCount: 1, rules: [rule({ topic: 'ROAS', count: 14 }), rule({ difficulty: 'EASY', count: 6 })], // 14 + 6 = 20 = đúng tổng câu ROAS: phải hoán đổi mới ghép được
  });
  assert.equal(tricky.feasible, true);
  // Câu nháp / khóa khác không được tính
  const all = await call('POST', `${examBase(created.id)}/matrix/validate`, teacher, { variantCount: 1, rules: [rule({ count: 26 })] });
  assert.equal(all.ruleReports[0].availableCount, 26);
  assert.equal(all.feasible, true);
  assert.equal((await call('POST', `${examBase(created.id)}/matrix/validate`, teacher, { variantCount: 1, rules: [rule({ count: 27 })] })).feasible, false);
  // Kiểm tra đầu vào
  const v = (body: unknown) => call('POST', `${examBase(created.id)}/matrix/validate`, teacher, body, 400);
  await v({ variantCount: 1, rules: [] });
  await v({ variantCount: 0, rules: [rule({})] });
  await v({ variantCount: 21, rules: [rule({})] });
  await v({ variantCount: 1, rules: [rule({ count: 0 })] });
  await v({ variantCount: 1, rules: [rule({ count: 1.5 })] });
  await v({ variantCount: 1, rules: [rule({ pointsPerQuestion: 0 })] });
  await v({ variantCount: 1, rules: [rule({ pointsPerQuestion: 101 })] });
  await v({ variantCount: 1, rules: [rule({ count: 150 }), rule({ count: 51 })] });
  await v({ variantCount: 1, rules: [rule({ difficulty: 'IMPOSSIBLE' })] });
  await v({ variantCount: 1, rules: [rule({ bloomLevel: 'GENIUS' })] });
  await v({ variantCount: 1, codePrefix: 'bad prefix!', rules: [rule({})] });
  assert.equal(await db.examVariant.count(), versionsBefore);
  assert.equal((await db.exam.findUniqueOrThrow({ where: { id: created.id } })).matrixConfigJson, '');
  pass('Validate ma trận: đủ/thiếu báo từng rule, rule chồng tiêu chí (hoán đổi), chỉ tính câu PUBLISHED của khóa, kiểm tra đầu vào, KHÔNG ghi DB');

  // 4. Sinh 3 mã đề, không trùng giữa các mã đề
  const bankOf = async () => new Map((await db.question.findMany({ where: { courseId: course.id }, include: { options: true } })).map((q) => [q.id, q]));
  const bank = await bankOf();
  const gen = await call('POST', `${examBase(created.id)}/variants/generate`, teacher, { variantCount: 3, allowOverlapBetweenVariants: false, shuffleQuestions: false, shuffleOptions: false, codePrefix: 'MA', rules: baseRules });
  assert.equal(gen.success, true);
  assert.equal(gen.totalQuestions, 7);
  assert.equal(gen.totalPoints, 14);
  assert.deepEqual(gen.variants.map((x: any) => x.code), ['MA-01', 'MA-02', 'MA-03']);
  assertNoLeak(gen.variants, 'generate.variants');
  const rows = await db.examVariant.findMany({ where: { examId: created.id }, orderBy: { code: 'asc' } });
  assert.equal(rows.length, 3);
  const seenAll = new Set<string>();
  for (const row of rows) {
    const snap = JSON.parse(row.snapshotJson);
    assert.equal(row.questionCount, 7);
    assert.equal(row.totalPoints, 14);
    assert.equal(snap.questions.length, 7);
    const ids: string[] = snap.questions.map((q: any) => q.questionId);
    assert.equal(new Set(ids).size, 7, 'không trùng trong mã đề');
    for (const id of ids) {
      assert.ok(!seenAll.has(id), 'không trùng giữa các mã đề');
      seenAll.add(id);
      assert.equal(bank.get(id)!.status, 'PUBLISHED');
    }
    const qs = ids.map((id) => bank.get(id)!);
    assert.deepEqual(qs.reduce((m: any, q) => ({ ...m, [q.difficulty]: (m[q.difficulty] ?? 0) + 1 }), {}), { EASY: 3, MEDIUM: 2, HARD: 2 });
    assert.deepEqual(JSON.parse(row.matrixSummaryJson), summarizeMatrix(qs));
    const summary = JSON.parse(row.matrixSummaryJson);
    assert.deepEqual(summary.byDifficulty, { EASY: 3, MEDIUM: 2, HARD: 2 });
    assert.deepEqual(summary.byBloom, { REMEMBER: 3, APPLY: 2, ANALYZE: 2 });
    assert.deepEqual(summary.byTopic, { ROAS: 5, CPA: 2 });
    assert.deepEqual(summary.byLearningObjective, { LO1: 3, LO2: 2, LO3: 2 });
    assert.deepEqual(summary.byType, { SINGLE_CHOICE: 7 });
    assert.equal(snap.questions.reduce((s: number, q: any) => s + q.points, 0), 14);
  }
  assert.equal(seenAll.size, 21);
  const examAfter = await db.exam.findUniqueOrThrow({ where: { id: created.id } });
  assert.equal(examAfter.variantCount, 3);
  assert.deepEqual(JSON.parse(examAfter.matrixConfigJson).rules.length, 3);
  const linked = await db.examQuestion.findMany({ where: { examId: created.id }, orderBy: { orderNo: 'asc' } });
  assert.deepEqual(linked.map((l) => l.questionId), JSON.parse(rows[0].snapshotJson).questions.map((q: any) => q.questionId)); // đồng bộ mã đề đầu
  // Sinh lại: thay thế mã đề nháp, không tích lũy
  const regen = await call('POST', `${examBase(created.id)}/variants/generate`, teacher, { rules: baseRules });
  assert.equal(regen.variants.length, 3); // dùng lại cấu hình đã lưu (variantCount=3) khi không truyền
  assert.equal(await db.examVariant.count({ where: { examId: created.id } }), 3);
  // Thiếu câu → 400 INSUFFICIENT_QUESTIONS + báo từng rule, không đổi dữ liệu đang có
  const beforeIds = (await db.examVariant.findMany({ where: { examId: created.id } })).map((x) => x.id).sort();
  const lack = await call('POST', `${examBase(created.id)}/variants/generate`, teacher, { variantCount: 3, allowOverlapBetweenVariants: false, rules: [{ ...baseRules[2], count: 3 }] }, 400);
  assert.equal(lack.code, 'INSUFFICIENT_QUESTIONS');
  assert.equal(lack.ruleReports[0].sufficient, false);
  assert.deepEqual((await db.examVariant.findMany({ where: { examId: created.id } })).map((x) => x.id).sort(), beforeIds);
  await call('POST', `${examBase(created.id)}/variants/generate`, teacher, { variantCount: 2, rules: [] }, 400);
  pass('Sinh 3 mã đề không trùng: đủ 7 câu/14 điểm, 0 câu trùng trong mã đề & giữa 3 mã đề (21 câu riêng), đúng độ khó/Bloom/chủ đề/LO, đồng bộ ExamQuestion, thiếu câu → INSUFFICIENT_QUESTIONS');

  // 5. Cho phép trùng + xáo câu + xáo đáp án
  const exam5 = (await mkExam({ title: 'Đề xáo' })).exam;
  const g5 = await call('POST', `${examBase(exam5.id)}/variants/generate`, teacher, { variantCount: 3, allowOverlapBetweenVariants: true, shuffleQuestions: true, shuffleOptions: true, codePrefix: 'XB', rules: baseRules });
  assert.deepEqual(g5.variants.map((x: any) => x.code), ['XB-01', 'XB-02', 'XB-03']);
  const rows5 = await db.examVariant.findMany({ where: { examId: exam5.id } });
  let outOfRuleOrder = false;
  let optionsShuffled = false;
  const rank: Record<string, number> = { EASY: 0, MEDIUM: 1, HARD: 2 };
  for (const row of rows5) {
    const snap = JSON.parse(row.snapshotJson);
    const ids: string[] = snap.questions.map((q: any) => q.questionId);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.length, 7);
    assert.equal(row.totalPoints, 14);
    assert.deepEqual(snap.questions.map((q: any) => q.orderNo), [1, 2, 3, 4, 5, 6, 7]);
    const diffs = ids.map((id) => rank[bank.get(id)!.difficulty]);
    if (diffs.some((x, i) => i > 0 && x < diffs[i - 1])) outOfRuleOrder = true;
    for (const q of snap.questions) {
      const original = bank.get(q.questionId)!.options.sort((a, b) => a.orderNo - b.orderNo).map((o) => o.id);
      assert.deepEqual([...q.options.map((o: any) => o.id)].sort(), [...original].sort());
      assert.equal(q.options.filter((o: any) => o.isCorrect).length, 1);
      if (q.options.map((o: any) => o.id).join() !== original.join()) optionsShuffled = true;
    }
  }
  assert.ok(outOfRuleOrder, 'thứ tự câu phải được xáo');
  assert.ok(optionsShuffled, 'thứ tự đáp án phải được xáo');
  const exam5Row = await db.exam.findUniqueOrThrow({ where: { id: exam5.id } });
  assert.equal(exam5Row.shuffleQuestions, true);
  assert.equal(exam5Row.shuffleOptions, true);
  // 4 mã đề cần 3 câu khó mỗi mã: trùng được vì cho phép
  const g5b = await call('POST', `${examBase(exam5.id)}/variants/generate`, teacher, { variantCount: 4, allowOverlapBetweenVariants: true, rules: [{ ...baseRules[2], count: 5 }] });
  assert.equal(g5b.variants.length, 4);
  for (const row of await db.examVariant.findMany({ where: { examId: exam5.id } })) {
    const ids = JSON.parse(row.snapshotJson).questions.map((q: any) => q.questionId);
    assert.equal(new Set(ids).size, 5);
  }
  pass('Cho phép trùng giữa mã đề + xáo câu + xáo đáp án: không trùng trong mã đề, thứ tự câu/đáp án thực sự đổi, đáp án đúng giữ nguyên');

  // 6. Preview mã đề không lộ đáp án
  const variantA = (await db.examVariant.findMany({ where: { examId: created.id }, orderBy: { code: 'asc' } }))[0];
  const pv = await call('GET', `${examBase(created.id)}/preview?variantId=${variantA.id}`, teacher);
  assert.equal(pv.questionCount, 7);
  assert.equal(pv.totalPoints, 14);
  assert.equal(pv.variant.id, variantA.id);
  assert.equal(pv.variant.code, 'MA-01');
  assert.deepEqual(pv.variant.matrixSummary.byDifficulty, { EASY: 3, MEDIUM: 2, HARD: 2 });
  assert.equal(pv.weight, 3);
  assert.equal(pv.publishedVersion, 0);
  assert.equal(pv.frozen, false);
  assert.equal(pv.questions.length, 7);
  assertNoLeak(pv, 'preview');
  const pvPlain = await call('GET', `${examBase(created.id)}/preview`, teacher);
  assert.equal(pvPlain.variant, null);
  assertNoLeak(pvPlain, 'preview không variant');
  const foreignVariant = await db.examVariant.findFirstOrThrow({ where: { examId: exam5.id } });
  await call('GET', `${examBase(created.id)}/preview?variantId=${foreignVariant.id}`, teacher, undefined, 404); // mã đề của đề khác
  await call('GET', `${examBase(created.id)}/preview?variantId=khong-ton-tai`, teacher, undefined, 404);
  pass('Preview ?variantId: đúng số câu/tổng điểm/ma trận, không lộ isCorrect/answerKey/explanation/rubricGuide, mã đề đề khác → 404');

  // 7. Studio tổng quan
  const studio = await call('GET', `${examBase(created.id)}/studio`, teacher);
  assert.equal(studio.exam.id, created.id);
  assert.equal(studio.matrixConfig.variantCount, 3);
  assert.equal(studio.matrixConfig.rules.length, 3);
  assert.equal(studio.variants.length, 3);
  assert.ok(studio.variants.every((x: any) => x.matrixSummary.byDifficulty && !('snapshotJson' in x)));
  assertNoLeak(studio.variants, 'studio.variants');
  assert.deepEqual(studio.versions, []);
  assert.deepEqual(studio.accommodations, []);
  assert.deepEqual(studio.enrolledStudents.map((s: any) => s.id).sort(), [student.id, student2.id].sort());
  assert.ok('studentCode' in studio.enrolledStudents[0] && studio.enrolledStudents[0].email);
  assert.equal((await call('GET', `${examBase(exam5.id)}/studio`, teacher)).matrixConfig.codePrefix, 'XB');
  assert.equal((await call('GET', `${examBase(defaultExam.id)}/studio`, admin)).matrixConfig, null);
  pass('Studio: matrixConfig, variants (không đáp án), versions, accommodations, học viên ACTIVE của khóa');

  // 8. Công bố → đóng băng, ExamVersion v1 bất biến
  const published = await call('PATCH', `${examBase(created.id)}/status`, teacher, { status: 'PUBLISHED', changeSummary: 'Bản đầu tiên' });
  assert.equal(published.exam.status, 'PUBLISHED');
  assert.equal(published.exam.publishedVersion, 1);
  assert.ok(published.exam.frozenAt);
  assert.equal(published.frozen, true);
  const activeVariants = await db.examVariant.findMany({ where: { examId: created.id, isActive: true } });
  assert.ok(activeVariants.length === 3 && activeVariants.every((x) => x.version === 1));
  const v1 = await db.examVersion.findFirstOrThrow({ where: { examId: created.id, version: 1 } });
  assert.equal(v1.changeSummary, 'Bản đầu tiên');
  assert.equal(v1.publishedById, teacher.id);
  assert.equal(v1.variantCount, 3);
  assert.equal(v1.questionCount, 7);
  assert.equal(v1.totalPoints, 14);
  assert.equal(v1.weight, 3);
  assert.equal(JSON.parse(v1.snapshotJson).variants.length, 3);
  const versions = await call('GET', `${examBase(created.id)}/versions`, teacher);
  assert.equal(versions.exam.publishedVersion, 1);
  assert.deepEqual(versions.versions.map((x: any) => x.version), [1]);
  assert.equal(versions.versions[0].publishedByName, teacher.name);
  assert.ok(!('snapshotJson' in versions.versions[0]));
  const frozenStudio = await call('GET', `${examBase(created.id)}/studio`, teacher);
  assert.equal(frozenStudio.versions.length, 1);
  assert.equal(frozenStudio.exam.frozen, true);
  // Chặn mọi thay đổi nội dung đề
  const frozen409 = async (method: string, path: string, body: unknown) => {
    const res = await raw(method, path, teacher, body);
    const payload: any = await res.json();
    assert.equal(res.status, 409, path);
    assert.equal(payload.code, 'EXAM_FROZEN', path);
  };
  await frozen409('POST', `${examBase(created.id)}/variants/generate`, { rules: baseRules });
  await frozen409('PUT', `${examBase(created.id)}/bank-questions`, { questions: [{ questionId: [...bank.keys()][0], points: 1 }] });
  await frozen409('POST', `${examBase(created.id)}/draw-questions`, { rules: [{ count: 1 }] });
  await call('PUT', examBase(created.id), teacher, { durationMinutes: 30 }); // chưa có lượt thi nên sửa metadata vẫn được
  assert.equal(await db.examVariant.count({ where: { examId: created.id } }), 3);
  // Về nháp (chưa có lượt thi) → mở bản mới → công bố lại = v2, v1 giữ nguyên bất biến
  const v1Snapshot = v1.snapshotJson;
  const draft = await call('PATCH', `${examBase(created.id)}/status`, teacher, { status: 'DRAFT' });
  assert.equal(draft.exam.frozenAt, null);
  assert.equal(draft.frozen, false);
  const regen2 = await call('POST', `${examBase(created.id)}/variants/generate`, teacher, { rules: baseRules });
  assert.equal(regen2.variants.length, 3);
  assert.ok(regen2.variants.every((x: any) => x.version === 2));
  const second = await call('PATCH', `${examBase(created.id)}/status`, teacher, { status: 'PUBLISHED', changeSummary: 'Sinh lại mã đề' });
  assert.equal(second.exam.publishedVersion, 2);
  const again = await db.examVersion.findMany({ where: { examId: created.id }, orderBy: { version: 'asc' } });
  assert.deepEqual(again.map((x) => x.version), [1, 2]);
  assert.equal(again[0].snapshotJson, v1Snapshot);
  assert.equal(again[0].createdAt.getTime(), v1.createdAt.getTime());
  assert.equal(again[1].changeSummary, 'Sinh lại mã đề');
  // Đóng đề rồi mở lại không tạo phiên bản mới
  await call('PATCH', `${examBase(created.id)}/status`, teacher, { status: 'CLOSED' });
  assert.equal((await call('PATCH', `${examBase(created.id)}/status`, teacher, { status: 'PUBLISHED' })).exam.publishedVersion, 2);
  assert.equal(await db.examVersion.count({ where: { examId: created.id } }), 2);
  pass('Công bố: publishedVersion+1, frozenAt, ExamVersion v1 bất biến (kể cả khi có v2), mã đề gắn version; EXAM_FROZEN chặn generate/bank-questions/draw-questions');

  // 9. Thời gian + lượt thi bổ sung, mã đề thật trong phòng thi
  const examB = (await mkExam({ title: 'Đề có mã đề', durationMinutes: 30, maxAttempts: 1, passingScore: 3, releasePolicy: 'MANUAL', showExplanation: 'AFTER_RELEASE' })).exam;
  const rulesB = [rule({ label: 'Dễ', difficulty: 'EASY', count: 2, pointsPerQuestion: 2 }), rule({ label: 'Vừa', difficulty: 'MEDIUM', count: 1, pointsPerQuestion: 3 })];
  await call('POST', `${examBase(examB.id)}/variants/generate`, teacher, { variantCount: 2, allowOverlapBetweenVariants: false, codePrefix: 'TB', rules: rulesB });
  const accPath = (uid: string) => `${examBase(examB.id)}/accommodations/${uid}`;
  await call('PUT', accPath(student.id), teacher, { extraMinutes: -1 }, 400);
  await call('PUT', accPath(student.id), teacher, { extraMinutes: 241 }, 400);
  await call('PUT', accPath(student.id), teacher, { extraAttempts: 11 }, 400);
  await call('PUT', accPath(student.id), teacher, { extraAttempts: -2 }, 400);
  await call('PUT', accPath(student.id), teacher, { extraMinutes: 1.5 }, 400);
  await call('PUT', accPath('khong-co-user'), teacher, { extraMinutes: 5 }, 404);
  const acc = (await call('PUT', accPath(student.id), teacher, { extraMinutes: 20, extraAttempts: 1, reason: 'Hỗ trợ đặc biệt' })).accommodation;
  assert.deepEqual([acc.userId, acc.extraMinutes, acc.extraAttempts, acc.reason, acc.userName], [student.id, 20, 1, 'Hỗ trợ đặc biệt', student.name]);
  await call('PUT', accPath(student.id), teacher, { extraMinutes: 20, extraAttempts: 1, reason: 'Hỗ trợ đặc biệt' }); // upsert
  const accList = await call('GET', `${examBase(examB.id)}/accommodations`, teacher);
  assert.equal(accList.accommodations.length, 1);
  assert.equal(accList.accommodations[0].userEmail, student.email);
  assert.equal(accList.enrolledStudents.length, 2);
  // chưa công bố → học viên chưa vào thi được
  await call('POST', `/api/exams/${examB.id}/attempts`, student, {}, 404);
  await call('PATCH', `${examBase(examB.id)}/status`, teacher, { status: 'PUBLISHED' });
  const variantsB = await db.examVariant.findMany({ where: { examId: examB.id }, orderBy: { code: 'asc' } });
  assert.deepEqual(variantsB.map((x) => x.code), ['TB-01', 'TB-02']);

  const s1 = (await call('POST', `/api/exams/${examB.id}/attempts`, student, {}, 201)).attempt;
  assert.equal(s1.variantCode, 'TB-01');
  assert.equal(s1.extraMinutesApplied, 20);
  assert.equal(s1.examVersion, 1);
  assert.equal(new Date(s1.expiresAt).getTime() - new Date(s1.startedAt).getTime(), 50 * 60_000);
  assertNoLeak(s1, 'attempt đang thi');
  const startedBy2 = (await call('POST', `/api/exams/${examB.id}/attempts`, student2, {}, 201)).attempt;
  assert.equal(startedBy2.variantCode, 'TB-02'); // xoay vòng
  assert.equal(startedBy2.extraMinutesApplied, 0);
  assert.equal(new Date(startedBy2.expiresAt).getTime() - new Date(startedBy2.startedAt).getTime(), 30 * 60_000);
  const reuse = await call('POST', `/api/exams/${examB.id}/attempts`, student, {}, 200);
  assert.equal(reuse.reused, true);
  assert.equal(reuse.attempt.variantCode, 'TB-01');

  // đề của học viên đúng bằng mã đề đã gán
  const snapOf = (code: string) => JSON.parse(variantsB.find((x) => x.code === code)!.snapshotJson).questions as any[];
  const ids1 = snapOf('TB-01').map((q) => q.questionId).sort();
  const ids2 = snapOf('TB-02').map((q) => q.questionId).sort();
  assert.deepEqual(s1.questions.map((q: any) => q.questionId).sort(), ids1);
  assert.deepEqual(startedBy2.questions.map((q: any) => q.questionId).sort(), ids2);
  assert.ok(ids1.every((id) => !ids2.includes(id)));
  const answersFor = (code: string) => snapOf(code).map((q) => ({ questionId: q.questionId, selectedOptionId: q.options.find((o: any) => o.isCorrect).id }));
  const submit1 = (await call('POST', `/api/exam-attempts/${s1.id}/submit`, student, { answers: answersFor('TB-01') })).attempt;
  assert.equal(submit1.status, 'SUBMITTED');
  assert.equal(submit1.released, false);
  assert.equal(submit1.score, null);
  assert.equal(submit1.totalPoints, 7);
  assertNoLeak(submit1, 'attempt đã nộp chưa công bố');
  assert.ok(submit1.questions.every((q: any) => q.explanation === null));
  const submit2 = (await call('POST', `/api/exam-attempts/${startedBy2.id}/submit`, student2, { answers: answersFor('TB-02') })).attempt;
  assertNoLeak(submit2, 'attempt 2 chưa công bố');
  const graded1 = await db.examAttempt.findUniqueOrThrow({ where: { id: s1.id } });
  const graded2 = await db.examAttempt.findUniqueOrThrow({ where: { id: startedBy2.id } });
  assert.equal(graded1.score, 7); // chấm theo snapshot mã đề (ExamQuestion chỉ chứa mã đề đầu)
  assert.equal(graded2.score, 7); // mã đề thứ hai: sẽ 0 điểm nếu chấm nhầm theo đề chung
  assert.equal(graded1.variantCode, 'TB-01');
  assert.equal(graded2.variantCode, 'TB-02');
  const detail = await call('GET', `/api/admin/exam-attempts/${startedBy2.id}`, teacher);
  assert.deepEqual(detail.attempt.questions.map((q: any) => q.questionId).sort(), ids2);
  assert.equal(detail.attempt.totalPoints, 7);
  await call('POST', `/api/admin/exam-attempts/${s1.id}/release`, teacher, {});
  const released = (await call('GET', `/api/exam-attempts/${s1.id}`, student)).attempt;
  assert.equal(released.released, true);
  assert.equal(released.score, 7);
  assert.ok(released.questions.every((q: any) => q.correctOptionIds.length === 1));
  // lượt bổ sung: học viên có +1 lượt, học viên khác hết lượt
  await call('POST', `/api/exams/${examB.id}/attempts`, student2, {}, 409);
  const extra = (await call('POST', `/api/exams/${examB.id}/attempts`, student, {}, 201)).attempt;
  assert.equal(extra.attemptNo, 2);
  assert.equal(extra.variantCode, 'TB-01'); // 3 lượt thi trước đó: 2 % 2 = 0
  assert.equal(extra.extraMinutesApplied, 20);
  await call('POST', `/api/exam-attempts/${extra.id}/submit`, student, { answers: [] });
  await call('POST', `/api/exams/${examB.id}/attempts`, student, {}, 409);
  // bỏ cấu hình bổ sung → không ảnh hưởng lượt đã làm; sau xóa lượt mới = mặc định
  await call('DELETE', accPath(student.id), teacher);
  assert.equal(await db.examAccommodation.count({ where: { examId: examB.id } }), 0);
  assert.equal((await db.examAttempt.findUniqueOrThrow({ where: { id: s1.id } })).extraMinutesApplied, 20);
  pass('Accommodation +20 phút/+1 lượt: mã đề xoay vòng (variantCode), expiresAt +20 phút, chấm theo snapshot mã đề, không lộ đáp án trước khi công bố, lượt bổ sung đúng, DELETE');

  // 10. Lịch mở/đóng kết hợp thời gian bổ sung (không dùng mã đề → vẫn tương thích đề cũ)
  const soon = new Date(Date.now() + 10 * 60_000);
  const examC = (await mkExam({ title: 'Đề lịch đóng', durationMinutes: 60, availableUntil: soon.toISOString() })).exam;
  const [qa, qb] = [...bank.values()].filter((q) => q.status === 'PUBLISHED').slice(0, 2);
  await call('PUT', `${examBase(examC.id)}/bank-questions`, teacher, { questions: [{ questionId: qa.id, points: 1 }, { questionId: qb.id, points: 1 }] });
  await call('PATCH', `${examBase(examC.id)}/status`, teacher, { status: 'PUBLISHED' });
  await call('PUT', `${examBase(examC.id)}/accommodations/${student.id}`, teacher, { extraMinutes: 20 });
  const cs = (await call('POST', `/api/exams/${examC.id}/attempts`, student, {}, 201)).attempt;
  assert.equal(cs.variantCode, '');
  assert.equal(new Date(cs.expiresAt).getTime(), soon.getTime() + 20 * 60_000); // kéo dài theo giờ đóng đề
  const cs2 = (await call('POST', `/api/exams/${examC.id}/attempts`, student2, {}, 201)).attempt;
  assert.equal(new Date(cs2.expiresAt).getTime(), soon.getTime()); // không bổ sung: bị cắt đúng giờ đóng
  assert.equal(cs2.extraMinutesApplied, 0);
  assert.equal(cs2.examVersion, 1);
  const notOpen = (await mkExam({ title: 'Đề chưa mở', status: 'PUBLISHED', availableFrom: new Date(Date.now() + 86_400_000).toISOString() })).exam;
  const closedRes = await call('POST', `/api/exams/${notOpen.id}/attempts`, student, {}, 403);
  assert.equal(closedRes.code, 'EXAM_NOT_OPEN');
  const closedExam = (await mkExam({ title: 'Đề đã đóng', status: 'PUBLISHED', availableFrom: new Date(Date.now() - 2 * 86_400_000).toISOString(), availableUntil: new Date(Date.now() - 86_400_000).toISOString() })).exam;
  assert.equal((await call('POST', `/api/exams/${closedExam.id}/attempts`, student, {}, 403)).code, 'EXAM_CLOSED');
  // alias /start
  const alias = await call('POST', `/api/exams/${examC.id}/start`, student, {}, 200);
  assert.equal(alias.reused, true);
  pass('Lịch mở/đóng: expiresAt = min(bắt đầu + thời lượng + bổ sung, giờ đóng + bổ sung), chưa mở/đã đóng bị chặn, đề không mã đề vẫn chạy, alias /start');

  // 11. Giảng viên khóa khác không tác động được (đã công bố vẫn 403), admin được
  assert.equal((await raw('PATCH', `${examBase(created.id)}/status`, otherTeacher, { status: 'CLOSED' })).status, 403);
  assert.equal((await raw('PUT', accPath(student.id), otherTeacher, { extraMinutes: 5 })).status, 403);
  await call('GET', `${examBase(created.id)}/studio`, admin);
  await call('PUT', accPath(student.id), admin, { extraMinutes: 10 });
  assert.equal((await call('GET', `${examBase(examB.id)}/accommodations`, admin)).accommodations[0].extraMinutes, 10);
  pass('RBAC: Admin & giảng viên đúng khóa thành công, giảng viên khóa khác 403');
  void student3;
} finally {
  await t.close();
}
