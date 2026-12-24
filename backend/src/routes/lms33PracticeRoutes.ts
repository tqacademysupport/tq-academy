import { randomInt } from 'node:crypto';
import type { Lms3Register } from './lms3Deps.js';
import { parseJson, round2, text } from './lms3Deps.js';
import { isAttemptReleased, shortAnswerMatches } from './lms3AssessmentRoutes.js';

const NOTE = 'Kết quả luyện tập hoàn toàn tách biệt với điểm thi và sổ điểm chính thức.';
const auto = (q: any) => !['ESSAY', 'PRACTICAL'].includes(q.type);
const percent = (correct: number, total: number) => total ? round2(correct / total * 100) : null;
const shuffle = (items: any[]) => { const a = [...items]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const feedback = (q: any, a: any) => ({ isCorrect: a?.isCorrect ?? null, correctOptionIds: q.options.filter((o: any) => o.isCorrect).map((o: any) => o.id), answerKey: q.answerKey, explanation: q.explanation });
export const registerLms33PracticeRoutes: Lms3Register = (app, getDeps) => {
  const d = getDeps;
  const auth: any = (req: any, res: any, next: any) => d().auth(req, res, next);
  const lms: any = (req: any, res: any, next: any) => d().lmsAccess(req, res, next);
  const bad = (code: number, message: string, details = {}) => new (d().HttpError)(code, message, details);
  const route = (method: string, path: string, handler: any) => (app as any)[method]('/api/practice' + path, auth, lms, async (req: any, res: any) => { try { await handler(req, res); } catch (e) { d().sendError(res, e); } });
  const access = async (db: any, courseId: string, res: any) => {
    if (!courseId) throw bad(400, 'courseId bắt buộc.');
    const course = await db.course.findUnique({ where: { id: courseId } });
    if (!course) throw bad(403, 'Không có quyền học khóa này.');
    if (res.locals.userRole === 'ADMIN') return course;
    if (res.locals.userRole === 'INSTRUCTOR') { const scope = await d().instructorScope(res.locals.userId); if (scope.courseIds.has(courseId)) return course; }
    const e = await db.enrollment.findFirst({ where: { courseId, userId: res.locals.userId, accessStatus: 'ACTIVE' } });
    if (res.locals.userRole !== 'HOC_VIEN' || !e) throw bad(403, 'Không có quyền học đang hoạt động.');
    return course;
  };
  const owned = async (db: any, id: string, res: any) => {
    const s = await db.practiceSession.findUnique({ where: { id }, include: { answers: true, course: true } });
    if (!s) throw bad(404, 'Không tìm thấy phiên luyện tập.');
    if (s.userId !== res.locals.userId) throw bad(403, 'Không phải chủ phiên.');
    await access(db, s.courseId, res); return s;
  };
  const shape = (s: any) => {
    const paper = parseJson<any[]>(s.snapshotJson, []);
    const done = s.status === 'COMPLETED';
    const questions = paper.map(q => {
      const a = s.answers.find((a: any) => a.questionId === q.id);
      const reveal = done || (s.mode !== 'MOCK_EXAM' && !!a);
      return { id: q.id, questionId: q.id, prompt: q.prompt, type: q.type, questionType: q.type, topic: q.topic, chapterId: q.chapterId, chapterTitle: q.chapterTitle, difficulty: q.difficulty, bloomLevel: q.bloomLevel,
        options: q.options.map((o: any) => ({ id: o.id, content: o.content, ...(reveal ? { isCorrect: o.isCorrect } : {}) })),
        selectedOptionIds: a ? parseJson(a.selectedOptionIdsJson, []) : [], textAnswer: a?.textAnswer ?? '', ...(reveal ? feedback(q, a) : {}) };
    });
    const topicBreakdown = [...new Set(paper.map(q => q.topic))].map(topic => {
      const qs = paper.filter(q => q.topic === topic); const answers = s.answers.filter((a: any) => qs.some(q => q.id === a.questionId));
      const correct = answers.filter((a: any) => a.isCorrect === true).length;
      return { topic, total: qs.length, answered: answers.length, correct, accuracyPercent: percent(correct, s.mode === 'MOCK_EXAM' ? qs.filter(auto).length : answers.filter((a: any) => a.isCorrect !== null).length) };
    });
    return { id: s.id, courseId: s.courseId, courseTitle: s.course.title, mode: s.mode, title: s.title, status: s.status, totalQuestions: s.totalQuestions, answeredCount: s.answeredCount,
      correctCount: s.mode === 'MOCK_EXAM' && !done ? null : s.correctCount, accuracyPercent: s.mode === 'MOCK_EXAM' && !done ? null : s.accuracyPercent,
      durationMinutes: s.durationMinutes, startedAt: s.startedAt, completedAt: s.completedAt, note: NOTE, questions, ...(done ? { topicBreakdown } : {}) };
  };
  // Only read released official answers; practice writes never touch assessment/gradebook tables.
  const history = async (db: any, userId: string, courseId: string) => {
    const practice = await db.practiceAnswer.findMany({ where: { userId, courseId, isCorrect: { not: null }, session: { OR: [{ mode: { not: 'MOCK_EXAM' } }, { status: 'COMPLETED' }] } } });
    const exams = await db.attemptAnswer.findMany({ where: { isCorrect: { not: null }, attempt: { userId, exam: { courseId }, status: 'SUBMITTED' } }, include: { attempt: { include: { exam: true } } } });
    const rows = [...practice.map((a: any) => ({ ...a, time: a.answeredAt, source: 'PRACTICE' })), ...exams.filter((a: any) => isAttemptReleased(a.attempt, a.attempt.exam)).map((a: any) => ({ ...a, time: a.attempt.submittedAt, source: 'EXAM' }))].sort((a, b) => +new Date(a.time) - +new Date(b.time));
    const latest = new Map<string, any>(); const wrongCounts = new Map<string, number>();
    for (const a of rows) { latest.set(a.questionId, a); if (a.isCorrect === false) wrongCounts.set(a.questionId, (wrongCounts.get(a.questionId) || 0) + 1); }
    return { rows, wrong: [...latest.values()].filter(a => a.isCorrect === false), wrongCounts };
  };
  const questions = (db: any, courseId: string) => db.question.findMany({ where: { courseId, status: 'PUBLISHED' }, include: { options: true, chapter: true } });
  const reminders = (db: any, userId: string, courseId?: string) => db.practiceReminder.findMany({ where: { userId, ...(courseId ? { courseId } : {}) }, orderBy: [{ status: 'asc' }, { scheduledAt: 'asc' }] });
  route('get', '/overview', async (req: any, res: any) => {
    const db = d().prisma; const uid = res.locals.userId;
    const enrolled = await db.enrollment.findMany({ where: { userId: uid, accessStatus: 'ACTIVE' }, select: { courseId: true } });
    let ids = enrolled.map(e => e.courseId);
    if (res.locals.userRole === 'INSTRUCTOR') ids = [...(await d().instructorScope(uid)).courseIds];
    const available = await db.course.findMany({ where: res.locals.userRole === 'ADMIN' ? {} : { id: { in: ids } }, orderBy: { id: 'asc' } });
    const courses = await Promise.all(available.map(async c => ({ id: c.id, title: c.title, publishedQuestionCount: await db.question.count({ where: { courseId: c.id, status: 'PUBLISHED' } }) })));
    const courseId = text(req.query.courseId) || courses[0]?.id || null;
    if (courseId) await access(db, courseId, res);
    const qs: any[] = courseId ? await questions(db, courseId) : [];
    const h = courseId ? await history(db, uid, courseId) : { rows: [], wrong: [] };
    const sessions = courseId ? await db.practiceSession.findMany({ where: { userId: uid, courseId }, orderBy: { startedAt: 'desc' } }) : [];
    if (!courseId && res.locals.userRole === 'HOC_VIEN' && await db.enrollment.count({ where: { userId: uid, accessStatus: 'REVOKED' } })) throw bad(403, 'Quy?n h?c ?? thu h?i.');
    const rs = await reminders(db, uid, courseId || undefined);
    for (const r of rs) await access(db, r.courseId, res);
    const groups = new Map<string, any[]>(); for (const q of qs) { const key = JSON.stringify([q.chapterId, q.topic]); groups.set(key, [...(groups.get(key) || []), q]); }
    const topicMastery = [...groups].map(([key, items]) => {
      const rows = h.rows.filter((a: any) => items.some(q => q.id === a.questionId)); const correctCount = rows.filter((a: any) => a.isCorrect).length; const accuracyPercent = percent(correctCount, rows.length);
      return { key, label: items[0].topic || items[0].chapter?.title || 'Chưa phân loại', chapterId: items[0].chapterId, chapterTitle: items[0].chapter?.title || null, topic: items[0].topic, questionCount: items.length, attemptedCount: rows.length, correctCount, accuracyPercent, masteryLevel: !rows.length ? 'NOT_STARTED' : accuracyPercent! < 60 ? 'NEEDS_WORK' : accuracyPercent! >= 85 && rows.length >= 2 ? 'MASTERED' : 'DEVELOPING', lastPracticedAt: rows.at(-1)?.time || null };
    });
    const recommendations: any[] = [];
    if (h.wrong.length) recommendations.push({ id: 'wrong', type: 'WRONG_REVIEW', title: 'Ôn câu sai', reason: 'Câu trả lời gần nhất còn sai.', courseId, questionCount: h.wrong.length, suggestedMode: 'WRONG_REVIEW' });
    for (const t of topicMastery.filter(t => t.masteryLevel === 'NEEDS_WORK' || t.masteryLevel === 'NOT_STARTED')) recommendations.push({ id: t.key, type: t.masteryLevel === 'NOT_STARTED' ? 'UNPRACTICED_TOPIC' : 'WEAK_TOPIC', title: t.label, reason: t.masteryLevel === 'NOT_STARTED' ? 'Chưa luyện tập.' : 'Độ chính xác dưới 60%.', courseId, topic: t.topic, chapterId: t.chapterId, questionCount: t.questionCount, suggestedMode: 'TOPIC_DRILL' });
    if (qs.length) recommendations.push({ id: 'mock', type: 'MOCK_EXAM', title: 'Thi thử', reason: 'Tự đánh giá với ngân hàng câu hỏi đã công bố.', courseId, questionCount: Math.min(10, qs.length), suggestedMode: 'MOCK_EXAM' });
    const counts = (field: string) => [...new Set(qs.map(q => q[field]))].map(value => ({ value, count: qs.filter(q => q[field] === value).length }));
    res.json({ selectedCourseId: courseId, courses, summary: { totalSessions: sessions.length, completedSessions: sessions.filter(s => s.status === 'COMPLETED').length, totalAnswered: h.rows.length, totalCorrect: h.rows.filter((a: any) => a.isCorrect).length, overallAccuracyPercent: percent(h.rows.filter((a: any) => a.isCorrect).length, h.rows.length), wrongPoolCount: h.wrong.length, activeRemindersCount: rs.filter((r: any) => r.status === 'ACTIVE').length, note: NOTE }, taxonomy: { chapters: [...new Set(qs.map(q => q.chapterId).filter(Boolean))].map(id => ({ id, title: qs.find(q => q.chapterId === id).chapter.title, questionCount: qs.filter(q => q.chapterId === id).length })), topics: counts('topic').map(x => ({ topic: x.value, questionCount: x.count })), difficulties: counts('difficulty'), bloomLevels: counts('bloomLevel') }, topicMastery, recommendations: recommendations.slice(0, 5), wrongQuestionsCount: h.wrong.length, recentSessions: sessions.slice(0, 10).map(({ snapshotJson, configJson, ...s }) => ({ ...s, ...(s.mode === 'MOCK_EXAM' && s.status !== 'COMPLETED' ? { correctCount: null, accuracyPercent: null } : {}) })), reminders: rs });
  });
  route('get', '/wrong-questions', async (req: any, res: any) => {
    const db = d().prisma; const cid = text(req.query.courseId); await access(db, cid, res);
    const h = await history(db, res.locals.userId, cid); const qs = await db.question.findMany({ where: { courseId: cid }, include: { chapter: true } });
    const items = h.wrong.map(a => { const q = qs.find((q: any) => q.id === a.questionId); return q ? { questionId: q.id, prompt: q.prompt, questionType: q.type, difficulty: q.difficulty, bloomLevel: q.bloomLevel, topic: q.topic, chapterId: q.chapterId, chapterTitle: q.chapter?.title || null, wrongCount: h.wrongCounts.get(q.id), lastWrongAt: a.time, source: a.source } : null; }).filter(Boolean);
    res.json({ total: items.length, items: items.slice(0, Math.min(100, Math.max(1, Number(req.query.limit) || 30))) });
  });
  const integer = (v: any, fallback: number, min: number, max: number) => { const n = v === undefined ? fallback : v; if (!Number.isInteger(n) || n < min || n > max) throw bad(400, `Giá trị phải là số nguyên ${min}..${max}.`); return n; };
  route('post', '/sessions', async (req: any, res: any) => {
    const b = req.body || {}; const db = d().prisma; await access(db, text(b.courseId), res);
    if (!['TOPIC_DRILL', 'WRONG_REVIEW', 'MOCK_EXAM'].includes(b.mode)) throw bad(400, 'Chế độ không hợp lệ.');
    const count = integer(b.questionCount, 10, 1, 50); const duration = b.durationMinutes !== undefined || b.mode === 'MOCK_EXAM' ? integer(b.durationMinutes, 20, 5, 180) : null;
    let qs = await questions(db, b.courseId);
    for (const field of ['chapterId', 'topic', 'difficulty', 'bloomLevel']) if (b[field] !== undefined) qs = qs.filter((q: any) => q[field] === b[field]);
    if (b.mode === 'WRONG_REVIEW') { const h = await history(db, res.locals.userId, b.courseId); qs = qs.filter((q: any) => h.wrong.some(a => a.questionId === q.id)); }
    if (!qs.length) throw bad(400, 'Không có câu hỏi phù hợp.', { code: 'NO_QUESTIONS_AVAILABLE' });
    const paper = shuffle(qs).slice(0, count).map(q => ({ id: q.id, type: q.type, prompt: q.prompt, topic: q.topic, chapterId: q.chapterId, chapterTitle: q.chapter?.title || null, difficulty: q.difficulty, bloomLevel: q.bloomLevel, explanation: q.explanation, answerKey: q.answerKey, options: shuffle(q.options).map(o => ({ id: o.id, content: o.content, isCorrect: o.isCorrect })) }));
    const s = await db.practiceSession.create({ data: { userId: res.locals.userId, courseId: b.courseId, mode: b.mode, title: text(b.title) || 'Luyện tập', configJson: JSON.stringify(b), snapshotJson: JSON.stringify(paper), totalQuestions: paper.length, durationMinutes: duration }, include: { course: true, answers: true } });
    res.status(201).json({ success: true, session: shape(s) });
  });
  route('get', '/sessions/:id', async (req: any, res: any) => res.json({ session: shape(await owned(d().prisma, req.params.id, res)) }));
  route('put', '/sessions/:id/answers', async (req: any, res: any) => {
    const result = await d().scheduleTransaction(async tx => {
      const s = await owned(tx, req.params.id, res); if (s.status !== 'IN_PROGRESS') throw bad(409, 'Phiên đã hoàn thành.', { code: 'SESSION_COMPLETED' });
      const b = req.body || {}; const paper = parseJson<any[]>(s.snapshotJson, []); const q = paper.find(q => q.id === b.questionId); if (!q) throw bad(400, 'Câu hỏi không thuộc phiên.');
      const selected = b.selectedOptionIds ?? []; if (!Array.isArray(selected) || selected.some(x => typeof x !== 'string' || !q.options.some((o: any) => o.id === x)) || new Set(selected).size !== selected.length || (b.textAnswer !== undefined && typeof b.textAnswer !== 'string')) throw bad(400, 'Câu trả lời không hợp lệ.');
      const correctIds = q.options.filter((o: any) => o.isCorrect).map((o: any) => o.id);
      const isCorrect = !auto(q) ? null : q.type === 'SHORT_ANSWER' ? shortAnswerMatches(b.textAnswer || '', q.answerKey) : correctIds.length === selected.length && correctIds.every((id: string) => selected.includes(id));
      const data = { selectedOptionIdsJson: JSON.stringify(selected), textAnswer: b.textAnswer || '', isCorrect, answeredAt: new Date() };
      const answer = await tx.practiceAnswer.upsert({ where: { sessionId_questionId: { sessionId: s.id, questionId: q.id } }, create: { ...data, userId: s.userId, courseId: s.courseId, sessionId: s.id, questionId: q.id, orderNo: paper.indexOf(q), topic: q.topic, chapterId: q.chapterId }, update: data });
      const answers = await tx.practiceAnswer.findMany({ where: { sessionId: s.id } }); const correctCount = answers.filter(a => a.isCorrect === true).length;
      const accuracyPercent = percent(correctCount, answers.filter(a => a.isCorrect !== null).length);
      await tx.practiceSession.update({ where: { id: s.id }, data: { answeredCount: answers.length, correctCount, accuracyPercent } });
      const hide = s.mode === 'MOCK_EXAM';
      return { success: true, answer: { id: answer.id, questionId: answer.questionId, selectedOptionIds: selected, textAnswer: answer.textAnswer, answeredAt: answer.answeredAt, ...(!hide ? { isCorrect } : {}) }, feedback: !hide && b.checkNow !== false ? feedback(q, answer) : null, progress: { answeredCount: answers.length, totalQuestions: s.totalQuestions, correctCount: hide ? null : correctCount, accuracyPercent: hide ? null : accuracyPercent } };
    }, true); res.json(result);
  });
  route('post', '/sessions/:id/complete', async (req: any, res: any) => {
    const result = await d().scheduleTransaction(async tx => { const s = await owned(tx, req.params.id, res); if (s.status === 'COMPLETED') return { success: true, duplicate: true, session: shape(s) };
      const correctCount = s.answers.filter((a: any) => a.isCorrect === true).length; const denominator = s.mode === 'MOCK_EXAM' ? parseJson<any[]>(s.snapshotJson, []).filter(auto).length : s.answers.filter((a: any) => a.isCorrect !== null).length;
      const updated = await tx.practiceSession.update({ where: { id: s.id }, data: { status: 'COMPLETED', completedAt: new Date(), correctCount, accuracyPercent: percent(correctCount, denominator) }, include: { answers: true, course: true } }); return { success: true, duplicate: false, session: shape(updated) }; }, true); res.json(result);
  });
  route('get', '/reminders', async (req: any, res: any) => { const cid = text(req.query.courseId); if (cid) await access(d().prisma, cid, res); else { const es = await d().prisma.enrollment.findMany({ where: { userId: res.locals.userId, accessStatus: 'ACTIVE' } }); if (!es.length && !['ADMIN', 'INSTRUCTOR'].includes(res.locals.userRole)) throw bad(403, 'Không có quyền học đang hoạt động.'); } const rs = await reminders(d().prisma, res.locals.userId, cid || undefined); for (const r of rs) await access(d().prisma, r.courseId, res); res.json({ reminders: rs }); });
  const reminderData = (b: any, creating: boolean) => { const out: any = {}; for (const f of ['title', 'topic', 'note']) if (b[f] !== undefined) { if (typeof b[f] !== 'string') throw bad(400, 'Nội dung không hợp lệ.'); out[f] = text(b[f]); }
    if ((creating || b.title !== undefined) && !out.title) throw bad(400, 'title bắt buộc.');
    if (creating || b.scheduledAt !== undefined) { const date = new Date(b.scheduledAt); if (!b.scheduledAt || !Number.isFinite(+date)) throw bad(400, 'Ngày không hợp lệ.'); out.scheduledAt = date; }
    if (creating || b.frequency !== undefined) { out.frequency = b.frequency ?? 'ONCE'; if (!['ONCE', 'DAILY', 'WEEKLY'].includes(out.frequency)) throw bad(400, 'Tần suất không hợp lệ.'); }
    if (creating || b.targetQuestions !== undefined) out.targetQuestions = integer(b.targetQuestions, 10, 1, 100);
    if (b.status !== undefined) { if (!['ACTIVE', 'DONE', 'DISMISSED'].includes(b.status)) throw bad(400, 'Trạng thái không hợp lệ.'); out.status = b.status; out.completedAt = b.status === 'DONE' ? new Date() : null; } return out; };
  route('post', '/reminders', async (req: any, res: any) => { const b = req.body || {}; await access(d().prisma, text(b.courseId), res); const reminder = await d().prisma.practiceReminder.create({ data: { ...reminderData(b, true), courseId: b.courseId, userId: res.locals.userId } }); res.status(201).json({ success: true, reminder }); });
  for (const method of ['patch', 'delete']) route(method, '/reminders/:id', async (req: any, res: any) => { const db = d().prisma; const r = await db.practiceReminder.findUnique({ where: { id: req.params.id } }); if (!r) throw bad(404, 'Không tìm thấy lịch.'); if (r.userId !== res.locals.userId) throw bad(403, 'Không phải chủ lịch.'); await access(db, r.courseId, res); if (method === 'delete') { await db.practiceReminder.delete({ where: { id: r.id } }); res.json({ success: true }); } else res.json({ success: true, reminder: await db.practiceReminder.update({ where: { id: r.id }, data: reminderData(req.body || {}, false) }) }); });
};
