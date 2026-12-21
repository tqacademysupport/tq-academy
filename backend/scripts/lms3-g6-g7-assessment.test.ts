import assert from 'node:assert/strict';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms3:g6g7
const t = await bootLms3('lms3g67');
const { db, call, raw, actor, pass } = t;
try {
  const [admin, owner, other, outsider] = await Promise.all([actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor()]);
  const students = [];
  for (let i = 0; i < 25; i += 1) students.push(await actor());
  const course = await db.course.create({
    data: {
      title: 'Khóa G67', instructor: owner.name, instructorId: owner.id, type: 'single', deliveryMode: 'BLENDED',
      tag: 'g67', tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const otherCourse = await db.course.create({
    data: {
      title: 'Khóa khác', instructor: other.name, instructorId: other.id, type: 'single', deliveryMode: 'BLENDED',
      tag: 'oth', tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const klass = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp G67', code: 'G67-A', days: 'T2', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/g67-g67g-g67', teacherId: owner.id, maxStudents: 60, isPublished: true,
    },
  });
  const klassB = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp G67-B', code: 'G67-B', days: 'T3', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/g67-g67h-g67', teacherId: owner.id, maxStudents: 60, isPublished: true,
    },
  });
  for (const s of students) {
    await call('POST', '/api/academic/assign-student', admin, { userId: s.id, courseId: course.id, scheduleIds: [klass.id], notifyEmail: false });
  }
  const lateStudent = await actor();
  await call('POST', '/api/academic/assign-student', admin, { userId: lateStudent.id, courseId: course.id, scheduleIds: [klassB.id], notifyEmail: false });

  // ---------- G6-01 Danh mục + 6 dạng câu hỏi ----------
  const cat = (await call('POST', '/api/admin/question-categories', owner, { name: 'Ngữ pháp' }, 201)).category;
  await call('POST', '/api/admin/question-categories', owner, { name: 'Ngữ pháp' }, 409);
  await call('POST', '/api/admin/question-categories', students[0], { name: 'x' }, 403);
  assert.ok((await call('GET', '/api/admin/question-categories', owner)).categories.some((c: any) => c.id === cat.id));
  const base = { courseId: course.id, categoryId: cat.id, difficulty: 'EASY' };
  const q = async (body: any, expect = 201, user = owner) => call('POST', '/api/admin/question-bank', user, { ...base, ...body }, expect);
  const opts = (...flags: boolean[]) => flags.map((f, i) => ({ content: `Lựa chọn ${i + 1}`, isCorrect: f }));

  await q({ type: 'SINGLE_CHOICE', prompt: 'hai đáp án đúng', options: opts(true, true, false) }, 400);
  await q({ type: 'SINGLE_CHOICE', prompt: 'không đáp án đúng', options: opts(false, false) }, 400);
  await q({ type: 'MULTI_CHOICE', prompt: 'không đáp án', options: opts(false, false, false) }, 400);
  await q({ type: 'TRUE_FALSE', prompt: 'thiếu đáp án' }, 400);
  await q({ type: 'SHORT_ANSWER', prompt: 'thiếu answerKey' }, 400);
  await q({ type: 'LOREM', prompt: 'sai dạng' }, 400);
  await q({ type: 'SINGLE_CHOICE', prompt: 'x', options: opts(true, false), courseId: otherCourse.id }, 403); // ngoài phạm vi GV
  await q({ type: 'SINGLE_CHOICE', prompt: 'x', options: opts(true, false) }, 403, students[0]);

  const single = (await q({ type: 'SINGLE_CHOICE', prompt: '2+2=?', options: [
    { content: '3', isCorrect: false }, { content: '4', isCorrect: true }, { content: '5', isCorrect: false }] })).question;
  const multi = (await q({ type: 'MULTI_CHOICE', prompt: 'Số nguyên tố?', difficulty: 'MEDIUM', options: [
    { content: '2', isCorrect: true }, { content: '3', isCorrect: true }, { content: '4', isCorrect: false }] })).question;
  const tf = (await q({ type: 'TRUE_FALSE', prompt: 'Trái đất tròn', answerKey: 'true' })).question;
  const short = (await q({ type: 'SHORT_ANSWER', prompt: 'Thủ đô Việt Nam?', answerKey: 'Hà Nội|Ha Noi', difficulty: 'HARD' })).question;
  const essay = (await q({ type: 'ESSAY', prompt: 'Viết đoạn văn 100 từ', rubricGuide: 'Ý, bố cục' })).question;
  const practical = (await q({ type: 'PRACTICAL', prompt: 'Nộp sản phẩm demo' })).question;
  assert.equal(tf.options.length, 2);
  assert.equal(tf.options.find((o: any) => o.isCorrect).content, 'Đúng');
  assert.equal(single.type, 'SINGLE_CHOICE');

  const search = async (qs: string, user = owner) => (await call('GET', `/api/admin/question-bank?${qs}`, user)).questions;
  assert.equal((await search(`courseId=${course.id}`)).length, 6);
  assert.deepEqual((await search('questionType=SHORT_ANSWER')).map((x: any) => x.id), [short.id]);
  assert.equal((await search('difficulty=EASY')).length, 4);
  assert.equal((await search(`categoryId=${cat.id}&q=Thủ đô`)).length, 1);
  assert.equal((await search('', other)).length, 0); // GV khác không thấy câu của khóa không phụ trách
  // PUT sửa
  const upd = (await call('PUT', `/api/admin/question-bank/${single.id}`, owner, {
    prompt: '1+3=?', options: single.options.map((o: any) => ({ id: o.id, content: o.content, isCorrect: o.content === '4' })).concat([{ content: '6', isCorrect: false }]),
  })).question;
  assert.equal(upd.prompt, '1+3=?');
  assert.equal(upd.options.length, 4);
  await call('PUT', `/api/admin/question-bank/${single.id}`, other, { prompt: 'hack' }, 403);
  // Lưu trữ
  const spare = (await q({ type: 'ESSAY', prompt: 'Câu sẽ lưu trữ' })).question;
  const arch = (await call('PATCH', `/api/admin/question-bank/${spare.id}/archive`, owner)).question;
  assert.equal(arch.status, 'ARCHIVED');
  assert.ok(arch.archivedAt);
  assert.ok(!(await search('')).some((x: any) => x.id === spare.id));
  assert.ok((await search('status=ARCHIVED')).some((x: any) => x.id === spare.id));
  await call('PATCH', `/api/admin/question-bank/${spare.id}/archive`, other, undefined, 403);
  // Import
  const imp = await call('POST', '/api/admin/question-bank/import', owner, { courseId: course.id, questions: [
    { type: 'SINGLE_CHOICE', prompt: 'Import OK 1', options: opts(true, false), categoryName: 'Từ vựng' },
    { type: 'SHORT_ANSWER', prompt: 'Import thiếu đáp án' },
    { type: 'TRUE_FALSE', prompt: 'Import OK 2', answerKey: 'false' },
  ] });
  assert.equal(imp.importedCount, 2);
  assert.equal(imp.errors.length, 1);
  assert.equal(imp.errors[0].row, 2);
  pass('G6-01/02/03 Ngân hàng 6 dạng câu hỏi: validate, lọc, sửa, lưu trữ, import từng dòng');

  // ---------- G6-04/05 Đề thi: rút câu, snapshot ----------
  const mkExam = async (body: any, expect = 201) => call('POST', '/api/admin/exams', owner, {
    courseId: course.id, title: 'Đề G67', durationMinutes: 30, maxAttempts: 1, passingScore: 5, status: 'DRAFT', ...body,
  }, expect);
  await call('POST', '/api/admin/exams', other, { courseId: course.id, title: 'Trái phép', durationMinutes: 10 }, 403);
  await mkExam({ purpose: 'XYZ' }, 400);
  await mkExam({ releasePolicy: 'LATER' }, 400);
  const drawExam = (await mkExam({
    purpose: 'MIDTERM', scheduleId: klass.id, shuffleQuestions: true, shuffleOptions: true,
    drawRule: [{ difficulty: 'EASY', count: 2 }, { questionType: 'SHORT_ANSWER', count: 1 }],
  })).exam;
  assert.equal(drawExam.purpose, 'MIDTERM');
  assert.equal(drawExam.scheduleId, klass.id);
  assert.equal(drawExam.shuffleQuestions, true);
  const tooMany = await call('POST', `/api/admin/exams/${drawExam.id}/draw-questions`, owner, { rules: [{ questionType: 'ESSAY', count: 5 }] }, 400);
  assert.equal(tooMany.code, 'INSUFFICIENT_QUESTIONS');
  await call('POST', `/api/admin/exams/${drawExam.id}/draw-questions`, other, undefined, 403);
  const drawn = await call('POST', `/api/admin/exams/${drawExam.id}/draw-questions`, owner, { rules: [{ difficulty: 'EASY', count: 2 }, { questionType: 'SHORT_ANSWER', count: 1 }] });
  assert.equal(drawn.drawn, 3);
  assert.equal(new Set(drawn.questionIds).size, 3);
  const preview = await call('GET', `/api/admin/exams/${drawExam.id}/preview`, owner);
  assert.equal(preview.questions.length, 3);
  assert.ok(!JSON.stringify(preview).includes('isCorrect'));
  await call('GET', `/api/admin/exams/${drawExam.id}/preview`, other, undefined, 403);

  // đề không có câu hỏi không được công bố
  const empty = (await mkExam({})).exam;
  assert.equal((await call('PATCH', `/api/admin/exams/${empty.id}/status`, owner, { status: 'PUBLISHED' }, 400)).code, 'EMPTY_EXAM');
  await call('PATCH', `/api/admin/exams/${empty.id}/status`, owner, { status: 'WHATEVER' }, 400);
  await call('PATCH', `/api/admin/exams/${empty.id}/status`, owner, { status: 'CLOSED' }, 409);

  // Đề chính dùng cho thi: 4 dạng tự động + 1 tự luận
  const exam = (await mkExam({
    title: 'Đề thi chính', durationMinutes: 30, maxAttempts: 2, passingScore: 5, scheduleId: klass.id,
    shuffleQuestions: true, shuffleOptions: true, releasePolicy: 'IMMEDIATE', showExplanation: 'AFTER_SUBMIT',
  })).exam;
  await call('PUT', `/api/admin/exams/${exam.id}/bank-questions`, owner, { questions: [
    { questionId: single.id, points: 2 }, { questionId: multi.id, points: 2 }, { questionId: tf.id, points: 1 },
    { questionId: short.id, points: 2 }, { questionId: essay.id, points: 3 },
  ] });
  await call('POST', `/api/exams/${exam.id}/attempts`, students[0], undefined, 404); // chưa PUBLISHED
  const pub = await call('PATCH', `/api/admin/exams/${exam.id}/status`, owner, { status: 'PUBLISHED' });
  assert.equal(pub.frozen, true);
  const frozen = await db.exam.findUniqueOrThrow({ where: { id: exam.id } });
  const snap = JSON.parse(frozen.snapshotJson);
  assert.equal(snap.questions.length, 5);
  // Sửa ngân hàng sau khi công bố không làm lệch đề
  await call('PUT', `/api/admin/question-bank/${short.id}`, owner, { prompt: 'ĐÃ SỬA SAU KHI CÔNG BỐ', answerKey: 'khác hoàn toàn' });
  await call('PUT', `/api/admin/exams/${exam.id}/bank-questions`, owner, { questions: [{ questionId: single.id, points: 1 }] }, 409);
  await call('POST', `/api/admin/exams/${exam.id}/questions`, owner, { prompt: 'thêm', options: opts(true, false) }, 409);
  pass('G6-04/05/06 Đề thi: rút câu (INSUFFICIENT_QUESTIONS), preview không lộ đáp án, đóng băng snapshot khi PUBLISHED');

  // ---------- G7 Phòng thi ----------
  await call('POST', `/api/exams/${exam.id}/attempts`, outsider, undefined, 403);
  await call('POST', `/api/exams/${exam.id}/attempts`, lateStudent, undefined, 403); // khác lớp
  const s0 = students[0];
  const started = await call('POST', `/api/exams/${exam.id}/attempts`, s0, undefined, 201);
  const att = started.attempt;
  assert.equal(att.questions.length, 5);
  assert.equal(att.status, 'IN_PROGRESS');
  const body = JSON.stringify(att);
  for (const leak of ['isCorrect', 'answerKey', 'correctOptionIds']) assert.ok(!body.includes(leak), `lộ ${leak}`);
  assert.ok(att.questions.every((x: any) => x.explanation === null));
  assert.ok(new Date(att.expiresAt).getTime() > Date.now());
  // Tải lại: giữ nguyên thứ tự, dùng lại lượt đang làm
  const again = await call('POST', `/api/exams/${exam.id}/attempts`, s0, undefined, 200);
  assert.equal(again.attempt.id, att.id);
  assert.deepEqual(again.attempt.questions.map((x: any) => x.questionId), att.questions.map((x: any) => x.questionId));
  const reload = (await call('GET', `/api/exam-attempts/${att.id}`, s0)).attempt;
  assert.deepEqual(reload.questions.map((x: any) => [x.questionId, x.options.map((o: any) => o.id)]),
    att.questions.map((x: any) => [x.questionId, x.options.map((o: any) => o.id)]));
  await call('GET', `/api/exam-attempts/${att.id}`, students[1], undefined, 403);

  const qOf = (attempt: any, id: string) => attempt.questions.find((x: any) => x.questionId === id);
  const optId = (attempt: any, qid: string, content: string) => qOf(attempt, qid).options.find((o: any) => o.content === content).id;
  const save1 = await call('PUT', `/api/exam-attempts/${att.id}/answers`, s0, {
    answers: [{ questionId: single.id, selectedOptionId: optId(att, single.id, '4') }],
    flaggedQuestionIds: [essay.id], revision: 0, clientEvent: { type: 'BLUR' },
  });
  assert.equal(save1.revision, 1);
  assert.ok(save1.savedAt);
  await call('PUT', `/api/exam-attempts/${att.id}/answers`, s0, { answers: [], revision: 0 }, 409).then((r) => {
    assert.equal(r.code, 'REVISION_CONFLICT');
    assert.equal(r.currentRevision, 1);
  });
  await call('PUT', `/api/exam-attempts/${att.id}/answers`, s0, { answers: [{ questionId: single.id, selectedOptionId: 'khong-phai-lua-chon' }], revision: 1 }, 400);
  const save2 = await call('PUT', `/api/exam-attempts/${att.id}/answers`, s0, {
    answers: [
      { questionId: multi.id, selectedOptionIds: [optId(att, multi.id, '2'), optId(att, multi.id, '3')] },
      { questionId: tf.id, selectedOptionId: optId(att, tf.id, 'Đúng') },
      { questionId: short.id, textAnswer: '  HÀ   nội ' },
      { questionId: essay.id, textAnswer: 'Bài văn của em' },
    ], revision: 1,
  });
  assert.equal(save2.revision, 2);
  const stored = await db.examAttempt.findUniqueOrThrow({ where: { id: att.id } });
  assert.equal(JSON.parse(stored.clientEvents).length, 1);
  assert.deepEqual(JSON.parse(stored.flaggedQuestionIds), [essay.id]);
  const reloaded = (await call('GET', `/api/exam-attempts/${att.id}`, s0)).attempt;
  assert.equal(qOf(reloaded, short.id).textAnswer, '  HÀ   nội ');
  assert.equal(qOf(reloaded, multi.id).selectedOptionIds.length, 2);

  // Nộp bài: chấm tự động (single sai mới đúng? single=đúng '4'), có tự luận => PENDING_MANUAL
  const sub1 = await call('POST', `/api/exam-attempts/${att.id}/submit`, s0, {});
  assert.equal(sub1.duplicate, false);
  assert.equal(sub1.attempt.gradingStatus, 'PENDING_MANUAL');
  assert.equal(sub1.attempt.score, null); // chưa công bố
  assert.ok(!JSON.stringify(sub1.attempt).includes('answerKey'));
  const dup = await call('POST', `/api/exam-attempts/${att.id}/submit`, s0, {});
  assert.equal(dup.duplicate, true);
  await call('PUT', `/api/exam-attempts/${att.id}/answers`, s0, { answers: [], revision: 2 }, 409);
  const rows = await db.attemptAnswer.findMany({ where: { attemptId: att.id } });
  const scoreOf = (qid: string) => rows.find((r) => r.questionId === qid)?.score;
  assert.deepEqual([scoreOf(single.id), scoreOf(multi.id), scoreOf(tf.id), scoreOf(short.id)], [2, 2, 1, 2]);
  pass('G7-01..05 Phòng thi: không lộ đáp án, giữ thứ tự khi tải lại, revision conflict, nộp idempotent, chấm 4 dạng tự động');

  // MULTI chọn thiếu / dư => 0 điểm; SHORT sai => 0
  const s1 = students[1];
  const a1 = (await call('POST', `/api/exams/${exam.id}/attempts`, s1, undefined, 201)).attempt;
  await call('PUT', `/api/exam-attempts/${a1.id}/answers`, s1, { answers: [
    { questionId: multi.id, selectedOptionIds: [optId(a1, multi.id, '2')] },
    { questionId: short.id, textAnswer: 'Sài Gòn' },
    { questionId: tf.id, selectedOptionId: optId(a1, tf.id, 'Sai') },
  ] });
  await call('POST', `/api/exam-attempts/${a1.id}/submit`, s1, {});
  const rows1 = await db.attemptAnswer.findMany({ where: { attemptId: a1.id } });
  assert.ok(rows1.every((r) => r.score === 0));
  // Hết giờ
  await db.examAttempt.update({ where: { id: a1.id }, data: { status: 'IN_PROGRESS' } });
  await db.examAttempt.update({ where: { id: a1.id }, data: { startedAt: new Date(Date.now() - 3 * 3600_000) } });
  await call('PUT', `/api/exam-attempts/${a1.id}/answers`, s1, { answers: [] }, 409).then((r) => assert.equal(r.code, 'ATTEMPT_EXPIRED'));
  assert.equal((await db.examAttempt.findUniqueOrThrow({ where: { id: a1.id } })).status, 'SUBMITTED');
  pass('G7-03 Hết giờ: 409 ATTEMPT_EXPIRED và bài được chốt tự động');

  // Cửa sổ thời gian & số lượt
  const timed = (await mkExam({ title: 'Đề có cửa sổ', availableFrom: new Date(Date.now() + 3600_000).toISOString() })).exam;
  await call('PUT', `/api/admin/exams/${timed.id}/bank-questions`, owner, { questions: [{ questionId: tf.id }] });
  await call('PATCH', `/api/admin/exams/${timed.id}/status`, owner, { status: 'PUBLISHED' });
  assert.equal((await call('POST', `/api/exams/${timed.id}/attempts`, s1, undefined, 403)).code, 'EXAM_NOT_OPEN');
  await call('PUT', `/api/admin/exams/${timed.id}`, owner, { availableUntil: new Date(Date.now() - 1000).toISOString() }, 400); // đóng trước giờ mở
  await call('PUT', `/api/admin/exams/${timed.id}`, owner, { availableFrom: new Date(Date.now() - 7200_000).toISOString(), availableUntil: new Date(Date.now() - 3600_000).toISOString() });
  assert.equal((await call('POST', `/api/exams/${timed.id}/attempts`, s1, undefined, 403)).code, 'EXAM_CLOSED');
  pass('G7-06 Cửa sổ thời gian đề thi');

  // ---------- Chấm tự luận & công bố ----------
  const myExams = await call('GET', '/api/my/exams', s0);
  assert.ok(!JSON.stringify(myExams).includes('snapshotJson') && !JSON.stringify(myExams).includes('answerKey'));
  await call('GET', `/api/admin/exams/${exam.id}/attempts`, other, undefined, 403);
  const list = await call('GET', `/api/admin/exams/${exam.id}/attempts?gradingStatus=PENDING_MANUAL`, owner);
  assert.equal(list.attempts.length, 2); // s0 và s1 (hết giờ) đều có câu tự luận chưa chấm
  assert.equal(list.attempts.find((a: any) => a.id === att.id).pendingManualCount, 1);
  await call('PUT', `/api/admin/exam-attempts/${att.id}/grade`, other, { grades: [{ questionId: essay.id, manualScore: 1 }] }, 403);
  await call('PUT', `/api/admin/exam-attempts/${att.id}/grade`, owner, { grades: [{ questionId: essay.id, manualScore: 4 }] }, 400); // > 3
  await call('POST', `/api/admin/exam-attempts/${att.id}/release`, owner, {}, 409); // còn PENDING_MANUAL
  const graded = await call('PUT', `/api/admin/exam-attempts/${att.id}/grade`, owner, {
    grades: [{ questionId: essay.id, manualScore: 2.5, manualFeedback: 'Khá tốt' }], reason: 'Chấm lần đầu',
  });
  assert.equal(graded.score, 9.5);
  assert.equal(graded.gradingStatus, 'GRADED');
  const hidden = (await call('GET', `/api/exam-attempts/${att.id}`, s0)).attempt;
  assert.equal(hidden.score, null); // chưa công bố
  const rel = await call('POST', `/api/admin/exam-attempts/${att.id}/release`, owner, {});
  assert.equal(rel.gradingStatus, 'RELEASED');
  const shown = (await call('GET', `/api/exam-attempts/${att.id}`, s0)).attempt;
  assert.equal(shown.score, 9.5);
  assert.equal(shown.passed, true);
  assert.equal(qOf(shown, essay.id).manualFeedback, 'Khá tốt');
  assert.ok(JSON.stringify(shown).includes('isCorrect')); // sau công bố mới được lộ đáp án
  const audits = await db.assessmentAuditLog.findMany({ where: { attemptId: att.id } });
  assert.ok(audits.length >= 2);
  assert.ok(audits.some((a) => a.reason === 'Chấm lần đầu'));
  // Sửa điểm đã công bố cần lý do
  await call('PUT', `/api/admin/exam-attempts/${att.id}/grade`, owner, { grades: [{ questionId: essay.id, manualScore: 3 }] }, 400);
  const regrade = await call('PUT', `/api/admin/exam-attempts/${att.id}/grade`, owner, { grades: [{ questionId: essay.id, manualScore: 3 }], reason: 'Phúc khảo' });
  assert.equal(regrade.score, 10);
  assert.equal(regrade.gradingStatus, 'RELEASED');
  assert.ok((await db.assessmentAuditLog.count({ where: { attemptId: att.id } })) >= 3);
  assert.ok((await db.notification.count()) > 0);
  pass('G7-07 Chấm tự luận: PENDING_MANUAL → GRADED → RELEASED, AuditLog, phân quyền theo khóa');

  // ---------- Chính sách MANUAL, IMMEDIATE không tự luận ----------
  const auto = (await mkExam({ title: 'Đề tự động', releasePolicy: 'IMMEDIATE' })).exam;
  await call('PUT', `/api/admin/exams/${auto.id}/bank-questions`, owner, { questions: [{ questionId: tf.id, points: 1 }, { questionId: single.id, points: 1 }] });
  await call('PATCH', `/api/admin/exams/${auto.id}/status`, owner, { status: 'PUBLISHED' });
  const au = (await call('POST', `/api/exams/${auto.id}/attempts`, students[2], undefined, 201)).attempt;
  await call('PUT', `/api/exam-attempts/${au.id}/answers`, students[2], { answers: [{ questionId: tf.id, selectedOptionId: optId(au, tf.id, 'Đúng') }] });
  const auSub = await call('POST', `/api/exam-attempts/${au.id}/submit`, students[2], {});
  assert.equal(auSub.attempt.gradingStatus, 'RELEASED');
  assert.equal(auSub.attempt.score, 1);
  const man = (await mkExam({ title: 'Đề công bố tay', releasePolicy: 'MANUAL' })).exam;
  await call('PUT', `/api/admin/exams/${man.id}/bank-questions`, owner, { questions: [{ questionId: tf.id, points: 1 }] });
  await call('PATCH', `/api/admin/exams/${man.id}/status`, owner, { status: 'PUBLISHED' });
  const mn = (await call('POST', `/api/exams/${man.id}/attempts`, students[2], undefined, 201)).attempt;
  const mnSub = await call('POST', `/api/exam-attempts/${mn.id}/submit`, students[2], { answers: [{ questionId: tf.id, selectedOptionId: optId(mn, tf.id, 'Đúng') }] });
  assert.equal(mnSub.attempt.gradingStatus, 'AUTO_GRADED');
  assert.equal(mnSub.attempt.score, null);
  await call('POST', `/api/admin/exam-attempts/${mn.id}/release`, owner, {});
  assert.equal((await call('GET', `/api/exam-attempts/${mn.id}`, students[2])).attempt.score, 1);
  // Vòng đời trạng thái
  await call('PATCH', `/api/admin/exams/${auto.id}/status`, owner, { status: 'CLOSED' });
  await call('POST', `/api/exams/${auto.id}/attempts`, students[3], undefined, 404);
  await call('PATCH', `/api/admin/exams/${auto.id}/status`, owner, { status: 'DRAFT' }, 409); // CLOSED -> DRAFT không hợp lệ
  pass('G7 releasePolicy IMMEDIATE/MANUAL & vòng đời trạng thái đề');

  // ---------- Stress: 25 lượt thi đồng thời ----------
  const stress = (await mkExam({ title: 'Đề stress', durationMinutes: 30, maxAttempts: 1, shuffleQuestions: true, shuffleOptions: true })).exam;
  await call('PUT', `/api/admin/exams/${stress.id}/bank-questions`, owner, { questions: [
    { questionId: single.id, points: 2 }, { questionId: multi.id, points: 2 }, { questionId: tf.id, points: 1 }, { questionId: short.id, points: 2 },
  ] });
  await call('PATCH', `/api/admin/exams/${stress.id}/status`, owner, { status: 'PUBLISHED' });
  const statuses: number[] = [];
  const track = async (method: string, path: string, user: any, body?: unknown) => {
    const response = await raw(method, path, user, body);
    statuses.push(response.status);
    return { status: response.status, payload: (await response.json()) as any };
  };
  const startAll = await Promise.all(students.map((s) => track('POST', `/api/exams/${stress.id}/attempts`, s)));
  assert.ok(startAll.every((r) => r.status === 201), JSON.stringify(startAll.filter((r) => r.status !== 201).map((r) => [r.status, r.payload])));
  const attemptsBy = new Map(students.map((s, i) => [s.id, startAll[i].payload.attempt]));
  assert.equal(new Set(startAll.map((r) => r.payload.attempt.id)).size, 25);
  const answerFor = (a: any, i: number) => {
    const single_ = a.questions.find((x: any) => x.questionId === single.id);
    return [
      { questionId: single.id, selectedOptionId: single_.options.find((o: any) => o.content === (i % 2 ? '4' : '3')).id },
      { questionId: multi.id, selectedOptionIds: a.questions.find((x: any) => x.questionId === multi.id).options.filter((o: any) => o.content !== '4').map((o: any) => o.id) },
      { questionId: tf.id, selectedOptionId: a.questions.find((x: any) => x.questionId === tf.id).options.find((o: any) => o.content === 'Đúng').id },
      { questionId: short.id, textAnswer: `đáp án ${i}` },
    ];
  };
  const saveAll = await Promise.all(students.map((s, i) => track('PUT', `/api/exam-attempts/${attemptsBy.get(s.id).id}/answers`, s, { answers: answerFor(attemptsBy.get(s.id), i), revision: 0 })));
  assert.ok(saveAll.every((r) => r.status === 200), JSON.stringify(saveAll.filter((r) => r.status !== 200).map((r) => [r.status, r.payload])));
  const submitAll = await Promise.all(students.map((s) => track('POST', `/api/exam-attempts/${attemptsBy.get(s.id).id}/submit`, s, {})));
  assert.ok(submitAll.every((r) => r.status === 200), JSON.stringify(submitAll.filter((r) => r.status !== 200).map((r) => [r.status, r.payload])));
  assert.ok(statuses.every((code) => code < 500), 'có lỗi 5xx');
  for (const [i, s] of students.entries()) {
    const a = attemptsBy.get(s.id);
    const rowsS = await db.attemptAnswer.findMany({ where: { attemptId: a.id } });
    assert.equal(rowsS.length, 4, `mất đáp án của học viên ${i}`);
    const total = Math.round(rowsS.reduce((sum, r) => sum + (r.score ?? 0), 0) * 100) / 100;
    const expected = (i % 2 ? 2 : 0) + 2 + 1 + 0;
    assert.equal(total, expected, `điểm học viên ${i}`);
    const done = await db.examAttempt.findUniqueOrThrow({ where: { id: a.id } });
    assert.equal(done.status, 'SUBMITTED');
    assert.equal(done.score, expected);
    assert.equal(done.gradingStatus, 'RELEASED');
  }
  // Nộp trùng đồng thời cùng 1 lượt: chỉ 1 lần chốt, không lỗi
  const dupRace = await Promise.all(Array.from({ length: 5 }, () => track('POST', `/api/exam-attempts/${attemptsBy.get(students[0].id).id}/submit`, students[0], {})));
  assert.ok(dupRace.every((r) => r.status === 200 && r.payload.duplicate === true));
  // Bắt đầu đồng thời cùng 1 học viên (lượt mới) không sinh trùng
  const raceExam = (await mkExam({ title: 'Đề race', maxAttempts: 3 })).exam;
  await call('PUT', `/api/admin/exams/${raceExam.id}/bank-questions`, owner, { questions: [{ questionId: tf.id }] });
  await call('PATCH', `/api/admin/exams/${raceExam.id}/status`, owner, { status: 'PUBLISHED' });
  const race = await Promise.all(Array.from({ length: 6 }, () => track('POST', `/api/exams/${raceExam.id}/attempts`, students[5])));
  assert.ok(race.every((r) => r.status === 200 || r.status === 201), JSON.stringify(race.map((r) => [r.status, r.payload.error])));
  assert.equal(await db.examAttempt.count({ where: { examId: raceExam.id, userId: students[5].id } }), 1);
  assert.ok(statuses.every((code) => code < 500));
  pass('G7 Stress 25 lượt thi đồng thời (bắt đầu + lưu + nộp): không 5xx, không mất đáp án, điểm đúng, nộp/bắt đầu trùng an toàn');
} finally {
  await t.close();
}
process.exit(0);
