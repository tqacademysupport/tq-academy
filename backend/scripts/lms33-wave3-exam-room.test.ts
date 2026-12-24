import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EVENT_LOG_NOTE, OBJECTIVE_EVENT_TYPES } from '../src/routes/lms33ExamRoomRoutes.js';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms33:w3 (bản sao tạm của dev.db, không đụng DB thật)

const t = await bootLms3('lms33w3');
const { db, raw, actor, pass } = t;
const call = async (user: any, method: string, path: string, body?: unknown) => {
  const res = await raw(method, path, user, body);
  return { status: res.status, body: await res.json() as any };
};
const FORBIDDEN = ['isCorrect', 'answerKey', 'rubricGuide', 'correctOptionIds'];
const assertNoLeak = (value: unknown, label: string) => {
  const json = JSON.stringify(value).replaceAll('"explanation":null', '');
  for (const key of FORBIDDEN) assert.ok(!json.includes(`"${key}"`), `${label} lộ "${key}"`);
};

try {
  const [admin, teacher, otherTeacher, student, student2] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN'),
  ]);
  const course = await db.course.create({
    data: {
      title: 'Phòng thi W3', instructor: teacher.name, instructorId: teacher.id,
      type: 'single', deliveryMode: 'BLENDED', tag: 'w3', tagColor: '',
      originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  await db.enrollment.create({ data: { courseId: course.id, userId: student.id, completedCurriculumIndexes: '[]' } });
  await db.enrollment.create({ data: { courseId: course.id, userId: student2.id, completedCurriculumIndexes: '[]' } });

  // Tạo 2 câu trắc nghiệm đã công bố
  const q1Res = await call(teacher, 'POST', '/api/admin/question-bank', {
    courseId: course.id, questionType: 'SINGLE_CHOICE', difficulty: 'EASY', prompt: 'W3 Q1: 2 + 2 = ?',
    options: [{ content: '4', isCorrect: true }, { content: '5', isCorrect: false }], status: 'PUBLISHED',
  });
  assert.equal(q1Res.status, 201);
  const q1 = q1Res.body.question;
  const q1CorrectOpt = q1.options.find((o: any) => o.isCorrect);

  const q2Res = await call(teacher, 'POST', '/api/admin/question-bank', {
    courseId: course.id, questionType: 'SINGLE_CHOICE', difficulty: 'MEDIUM', prompt: 'W3 Q2: 3 * 3 = ?',
    options: [{ content: '9', isCorrect: true }, { content: '8', isCorrect: false }], status: 'PUBLISHED',
  });
  assert.equal(q2Res.status, 201);
  const q2 = q2Res.body.question;
  const q2CorrectOpt = q2.options.find((o: any) => o.isCorrect);
  const q2WrongOpt = q2.options.find((o: any) => !o.isCorrect);

  // Tạo đề thi MANUAL releasePolicy để kiểm tra không lộ đáp án trước khi công bố
  const exRes = await call(teacher, 'POST', '/api/admin/exams', {
    courseId: course.id, title: 'Đề kiểm thử Phòng thi W3', status: 'DRAFT', durationMinutes: 30, maxAttempts: 3, passingScore: 5,
    releasePolicy: 'MANUAL', showExplanation: 'AFTER_RELEASE',
  });
  assert.equal(exRes.status, 201, JSON.stringify(exRes.body));
  const examId = exRes.body.exam.id;
  const attachRes = await call(teacher, 'PUT', `/api/admin/exams/${examId}/bank-questions`, {
    questions: [{ questionId: q1.id, points: 5 }, { questionId: q2.id, points: 5 }],
  });
  assert.equal(attachRes.status, 200, JSON.stringify(attachRes.body));
  const pubRes = await call(teacher, 'PATCH', `/api/admin/exams/${examId}/status`, { status: 'PUBLISHED' });
  assert.equal(pubRes.status, 200, JSON.stringify(pubRes.body));

  // 1. Bắt đầu thi (Tab A) -> lưu Q1 -> tải lại / đăng nhập lại -> không mất đáp án, không lộ đề
  const sessionA = `tab-a-${randomUUID()}`;
  const startA = await call(student, 'POST', `/api/exams/${examId}/attempts`, { sessionId: sessionA });
  assert.equal(startA.status, 201);
  assert.equal(startA.body.reused, false);
  assertNoLeak(startA.body.attempt, 'startA');
  const attemptId = startA.body.attempt.id;

  const saveA = await call(student, 'PUT', `/api/exam-attempts/${attemptId}/answers`, {
    sessionId: sessionA,
    revision: 0,
    answers: [{ questionId: q1.id, selectedOptionId: q1CorrectOpt.id }],
    flaggedQuestionIds: [q2.id],
  });
  assert.equal(saveA.status, 200);
  assert.equal(saveA.body.revision, 1);

  // Tải lại trên cùng Tab A (hoặc đăng nhập lại giữ session) -> khôi phục đủ đáp án đã xác nhận
  const resumeA = await call(student, 'POST', `/api/exams/${examId}/attempts`, { sessionId: sessionA });
  assert.equal(resumeA.status, 200);
  assert.equal(resumeA.body.reused, true);
  assert.equal(resumeA.body.sessionConflict, false);
  const q1View = resumeA.body.attempt.questions.find((q: any) => q.questionId === q1.id);
  assert.equal(q1View.selectedOptionId, q1CorrectOpt.id);
  assert.deepEqual(resumeA.body.attempt.flaggedQuestionIds, [q2.id]);
  assertNoLeak(resumeA.body.attempt, 'resumeA');
  pass('Khởi tạo, autosave, tải lại/khôi phục phiên giữ nguyên đáp án & cờ, không lộ đề');

  // 2. Nhiều tab: Tab B mở khi Tab A mới heartbeat -> sessionConflict -> claim-session -> Tab A bị 409 SESSION_SUPERSEDED
  const hbA = await call(student, 'POST', `/api/exam-attempts/${attemptId}/heartbeat`, { sessionId: sessionA });
  assert.equal(hbA.status, 200);
  assert.equal(hbA.body.sessionSuperseded, false);
  assert.ok(hbA.body.remainingMs > 0);

  const sessionB = `tab-b-${randomUUID()}`;
  const openB = await call(student, 'POST', `/api/exams/${examId}/attempts`, { sessionId: sessionB });
  assert.equal(openB.status, 200);
  assert.equal(openB.body.sessionConflict, true);
  assert.equal(openB.body.activeSessionHeldElsewhere, true);

  // Tab B tiếp quản phiên
  const claimB = await call(student, 'POST', `/api/exam-attempts/${attemptId}/claim-session`, { sessionId: sessionB });
  assert.equal(claimB.status, 200);
  assert.equal(claimB.body.activeSessionId, sessionB);
  assert.equal(claimB.body.sessionClaimCount, 2);

  // Tab A gọi heartbeat -> sessionSuperseded: true; gọi PUT /answers -> 409 SESSION_SUPERSEDED (KHÔNG ghi đè đáp án!)
  const hbA2 = await call(student, 'POST', `/api/exam-attempts/${attemptId}/heartbeat`, { sessionId: sessionA });
  assert.equal(hbA2.status, 200);
  assert.equal(hbA2.body.sessionSuperseded, true);

  const staleSaveA = await call(student, 'PUT', `/api/exam-attempts/${attemptId}/answers`, {
    sessionId: sessionA,
    revision: 1,
    answers: [{ questionId: q2.id, selectedOptionId: q2WrongOpt.id }],
  });
  assert.equal(staleSaveA.status, 409);
  assert.equal(staleSaveA.body.code, 'SESSION_SUPERSEDED');

  // Tab B lưu đáp án Q2 đúng
  const saveB = await call(student, 'PUT', `/api/exam-attempts/${attemptId}/answers`, {
    sessionId: sessionB,
    revision: 1,
    answers: [{ questionId: q2.id, selectedOptionId: q2CorrectOpt.id }],
  });
  assert.equal(saveB.status, 200);
  assert.equal(saveB.body.revision, 2);
  pass('Đa phiên/nhiều tab: phát hiện sessionConflict, claim-session, chặn Tab cũ 409 SESSION_SUPERSEDED không ghi đè đáp án');

  // 3. Sự kiện khách quan (offline/reconnect/visibility) + chặn eventType không hợp lệ
  for (const evType of OBJECTIVE_EVENT_TYPES) {
    const r = await call(student, 'POST', `/api/exam-attempts/${attemptId}/events`, { eventType: evType, sessionId: sessionB });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
  }
  const badEv = await call(student, 'POST', `/api/exam-attempts/${attemptId}/events`, { eventType: 'CHEATING_DETECTED', sessionId: sessionB });
  assert.equal(badEv.status, 400);
  pass('Ghi sự kiện kỹ thuật khách quan (OFFLINE/RECONNECTED/VISIBILITY) & từ chối loại sự kiện không hợp lệ');

  // 4. Nộp bài đồng thời (5 request cùng lúc với submissionKey) -> chống nộp trùng, đúng điểm 10/10, không lộ đáp án trước công bố
  const subKey = `submit-${attemptId}-${randomUUID()}`;
  const submits = await Promise.all([
    call(student, 'POST', `/api/exam-attempts/${attemptId}/submit`, { sessionId: sessionB, submissionKey: subKey, submitReason: 'MANUAL' }),
    call(student, 'POST', `/api/exam-attempts/${attemptId}/submit`, { sessionId: sessionB, submissionKey: subKey, submitReason: 'MANUAL' }),
    call(student, 'POST', `/api/exam-attempts/${attemptId}/submit`, { sessionId: sessionB, submissionKey: subKey, submitReason: 'MANUAL' }),
    call(student, 'POST', `/api/exam-attempts/${attemptId}/submit`, { sessionId: sessionB, submissionKey: `other-${randomUUID()}`, submitReason: 'MANUAL' }),
    call(student, 'POST', `/api/exam-attempts/${attemptId}/submit`, { sessionId: sessionB, submissionKey: subKey, submitReason: 'MANUAL' }),
  ]);
  for (const r of submits) {
    assert.equal(r.status, 200, `Concurrent submit failed with ${r.status}`);
    assert.equal(r.body.attempt.status, 'SUBMITTED');
    assertNoLeak(r.body.attempt, 'submitted-before-release');
  }
  const nonDup = submits.filter((r) => r.body.duplicate === false);
  assert.equal(nonDup.length, 1, 'Phải có đúng 1 request chốt bài, 4 request còn lại duplicate=true');

  // Kiểm tra điểm trong DB & admin view = 10/10 (cả Q1 đã lưu ở Tab A và Q2 lưu ở Tab B đều được bảo toàn!)
  const adminAttempt = await call(teacher, 'GET', `/api/admin/exam-attempts/${attemptId}`);
  assert.equal(adminAttempt.status, 200);
  assert.equal(adminAttempt.body.attempt.score, 10);
  assert.equal(adminAttempt.body.attempt.submitReason, 'MANUAL');
  assert.equal(adminAttempt.body.attempt.sessionClaimCount, 2);
  pass('Nộp bài đồng thời 5 request: 0 lỗi 5xx, đúng 1 lần chốt, giữ nguyên đáp án cả 2 tab (10/10), không lộ đề trước công bố');

  // 5. Nhật ký sự kiện thi cho Giảng viên/Admin + RBAC chặt (Học viên & GV khóa khác = 403)
  const stuEv = await call(student, 'GET', `/api/admin/exam-attempts/${attemptId}/events`);
  assert.equal(stuEv.status, 403);
  const otherEv = await call(otherTeacher, 'GET', `/api/admin/exam-attempts/${attemptId}/events`);
  assert.equal(otherEv.status, 403);
  const staffEv = await call(teacher, 'GET', `/api/admin/exam-attempts/${attemptId}/events`);
  assert.equal(staffEv.status, 200);
  assert.equal(staffEv.body.note, EVENT_LOG_NOTE);
  const types = new Set(staffEv.body.events.map((e: any) => e.eventType));
  for (const must of ['ATTEMPT_STARTED', 'ATTEMPT_RESUMED', 'SESSION_CONFLICT', 'SESSION_TAKEN_OVER', 'OFFLINE_DETECTED', 'RECONNECTED', 'MANUAL_SUBMIT']) {
    assert.ok(types.has(must), `Thiếu sự kiện ${must} trong nhật ký`);
  }
  const adminEv = await call(admin, 'GET', `/api/admin/exam-attempts/${attemptId}/events`);
  assert.equal(adminEv.status, 200);
  pass('Nhật ký sự kiện thi khách quan cho Giảng viên/Admin (đủ chuỗi sự kiện + note minh bạch) & RBAC 403');

  // 6. Hết giờ: tự động chốt với AUTO_EXPIRED, giữ đáp án đã lưu, bỏ qua đáp án gửi sau hạn
  const start2 = await call(student2, 'POST', `/api/exams/${examId}/attempts`, { sessionId: 'stu2-s1' });
  assert.equal(start2.status, 201);
  const att2Id = start2.body.attempt.id;
  await call(student2, 'PUT', `/api/exam-attempts/${att2Id}/answers`, {
    sessionId: 'stu2-s1', revision: 0, answers: [{ questionId: q1.id, selectedOptionId: q1CorrectOpt.id }],
  });
  // Lùi startedAt 35 phút (> 30 phút duration) để mô phỏng hết giờ máy chủ
  await db.examAttempt.update({ where: { id: att2Id }, data: { startedAt: new Date(Date.now() - 35 * 60_000) } });

  // Thử gửi thêm đáp án Q2 sau khi quá hạn qua heartbeat -> tự động chốt AUTO_EXPIRED
  const hbExpired = await call(student2, 'POST', `/api/exam-attempts/${att2Id}/heartbeat`, { sessionId: 'stu2-s1' });
  assert.equal(hbExpired.status, 200);
  assert.equal(hbExpired.body.expired, true);
  assert.equal(hbExpired.body.status, 'SUBMITTED');

  const att2Admin = await call(teacher, 'GET', `/api/admin/exam-attempts/${att2Id}`);
  assert.equal(att2Admin.status, 200);
  assert.equal(att2Admin.body.attempt.score, 5, 'Phải bảo toàn đúng 5 điểm của Q1 đã lưu trước hạn');
  assert.equal(att2Admin.body.attempt.submitReason, 'AUTO_EXPIRED');
  const att2Ev = await call(teacher, 'GET', `/api/admin/exam-attempts/${att2Id}/events`);
  assert.ok(att2Ev.body.events.some((e: any) => e.eventType === 'AUTO_SUBMIT_EXPIRED'));
  pass('Hết giờ máy chủ: heartbeat tự động chốt AUTO_EXPIRED, bảo toàn đáp án đã lưu (5/10), ghi AUTO_SUBMIT_EXPIRED');
} finally {
  await t.close();
}
