import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { bootLms3 } from './lms3-harness.js';

// G11 Integrated Security + E01–E06 End-to-End + Latency Measurement on isolated dev.db copy
const t = await bootLms3('lms3g11');
const { db, call, raw, actor, pass, origin } = t;

const percentile = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 10) / 10;
};

try {
  const [admin, teacher, outsiderTeacher, student, otherStudent, guest] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN'), actor('GUEST'),
  ]);

  // =========================================================================
  // 1. G1-03 & G1-04: Security, Open Redirect & Cross-Role Isolation Matrix
  // =========================================================================
  // Open redirect sanitization on handoff
  const evilHandoff = await call('POST', '/api/auth/handoff', student, { targetPath: 'https://evil.example/phish' }, 201);
  const evilExch = await call('POST', '/api/auth/handoff/exchange', null, { code: evilHandoff.code }, 200);
  assert.equal(evilExch.targetPath, '/dashboard', 'Handoff must reject external URL and fallback to /dashboard');

  const protoHandoff = await call('POST', '/api/auth/handoff', student, { targetPath: '//evil.example/x' }, 201);
  const protoExch = await call('POST', '/api/auth/handoff/exchange', null, { code: protoHandoff.code }, 200);
  assert.equal(protoExch.targetPath, '/dashboard', 'Handoff must reject protocol-relative URL');

  // Replay protection on handoff exchange
  await call('POST', '/api/auth/handoff/exchange', null, { code: protoHandoff.code }, 401);

  // Guest blocked from all LMS 3.0 endpoints
  for (const [method, path] of [
    ['GET', '/api/my/grades'],
    ['GET', '/api/my/exams'],
    ['GET', '/api/analytics/overview'],
    ['GET', '/api/admin/rubrics'],
    ['GET', '/api/admin/question-bank'],
    ['GET', '/api/admin/ai/settings'],
  ] as const) {
    const res = await raw(method, path, guest);
    assert.equal(res.status, 403, `GUEST must get 403 on ${method} ${path}, got ${res.status}`);
  }

  // Student blocked from all Admin/Teacher LMS 3.0 endpoints
  for (const [method, path] of [
    ['GET', '/api/admin/rubrics'],
    ['GET', '/api/admin/question-bank'],
    ['GET', '/api/admin/ai/settings'],
    ['GET', '/api/analytics/export'],
  ] as const) {
    const res = await raw(method, path, student);
    assert.equal(res.status, 403, `HOC_VIEN must get 403 on ${method} ${path}, got ${res.status}`);
  }

  // Instructor blocked from Admin-only AI settings
  assert.equal((await raw('GET', '/api/admin/ai/settings', teacher)).status, 403);
  assert.equal((await raw('PUT', '/api/admin/ai/settings', teacher, { enabled: true })).status, 403);

  // Public /api/settings never leaks secrets or internal ai_* keys
  await db.setting.upsert({ where: { key: 'groq_api_key' }, update: { value: 'gsk_secret_g11_never_leak' }, create: { key: 'groq_api_key', value: 'gsk_secret_g11_never_leak' } });
  const pubSettingsText = await (await fetch(origin + '/api/settings')).text();
  assert.equal(pubSettingsText.includes('gsk_secret_g11_never_leak'), false, 'Public settings leaked groq_api_key');
  assert.equal(pubSettingsText.includes('ai_enabled'), false, 'Public settings leaked internal ai_enabled');
  pass('G1-03/G1-04/E05 Open redirect guard, replay guard, RBAC matrix & zero secret leak');

  // =========================================================================
  // 2. E01 -> E02 -> E03 -> G8 -> G9 Unified Integrated Journey
  // =========================================================================
  const course = await db.course.create({
    data: {
      title: 'Khóa LMS 3.0 G11 E2E', instructor: teacher.name, instructorId: teacher.id,
      type: 'single', deliveryMode: 'BLENDED', tag: 'g11', tagColor: '',
      originalPrice: 2000000, salePrice: 1500000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const sched = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp G11 K15', code: 'G11K15', days: 'T2-T4-T6', time: '19:30 - 21:00',
      meetLink: 'https://meet.google.com/g11-k15', teacherId: teacher.id, maxStudents: 30, isPublished: true,
    },
  });
  const enrollment = await db.enrollment.create({
    data: {
      courseId: course.id, userId: student.id, completedCurriculumIndexes: '[]',
      registeredScheduleId: sched.id, registeredScheduleIds: JSON.stringify([sched.id]),
    },
  });
  const lesson = await db.lesson.create({
    data: {
      courseId: course.id, title: 'Bài 1: Khởi chạy chiến dịch thực chiến', orderNo: 1,
      status: 'PUBLISHED', summary: 'Hướng dẫn thiết lập chiến dịch chuẩn và đo lường chuyển đổi.',
      content: '<p>Nội dung chi tiết bài 1 về cấu trúc tài khoản quảng cáo và ngân sách thử nghiệm.</p>',
    },
  });

  // E01 + G4-04: Save & restore video lastPositionSec + complete lesson
  await call('PUT', `/api/learn/lessons/${lesson.id}/progress`, student, { progress: 60, lastPositionSec: 145, status: 'IN_PROGRESS' }, 200);
  const learnRes1 = await call('GET', `/api/learn/courses/${course.id}`, student, undefined, 200);
  const loadedLesson = (learnRes1.chapters || []).flatMap((c: any) => c.lessons || []).concat(learnRes1.ungroupedLessons || []).find((l: any) => l.id === lesson.id);
  assert.equal(loadedLesson?.myProgress?.lastPositionSec, 145, 'lastPositionSec must persist across reloads');
  await call('PUT', `/api/learn/lessons/${lesson.id}/progress`, student, { progress: 100, lastPositionSec: 300, status: 'COMPLETED' }, 200);

  // Record attendance for G8/G9
  await db.sessionAttendance.create({
    data: { scheduleId: sched.id, userId: student.id, sessionDate: new Date().toISOString().slice(0, 10), status: 'PRESENT' },
  });

  // E02 (G5): Rubric -> Assignment -> Submit -> Draft (hidden) -> Publish (visible) -> Detail endpoint
  const rub = await call('POST', '/api/admin/rubrics', teacher, {
    title: 'Rubric Dự án G11', courseId: course.id,
    criteria: [
      { title: 'Chiến lược', maxPoints: 6, weight: 1, orderNo: 1, levels: [{ label: 'Tốt', points: 6 }] },
      { title: 'Trình bày', maxPoints: 4, weight: 1, orderNo: 2, levels: [{ label: 'Tốt', points: 4 }] },
    ],
  }, 201);
  assert.equal(Array.isArray(rub.rubric.criteria[0].levels), true, 'Rubric criteria levels must deserialize as array');

  const asg = await call('POST', `/api/admin/schedules/${sched.id}/assignments`, teacher, {
    title: 'Bài tập lớn G11', dueAt: new Date(Date.now() + 86400_000).toISOString(),
    rubricId: rub.rubric.id, maxScore: 10, weight: 2, maxAttempts: 3,
  }, 201);
  const sub = await call('POST', `/api/academic/assignments/${asg.assignment.id}/submit`, student, {
    contentText: 'Bài nộp phiên bản 1', submissionUrl: 'https://example.test/v1',
  }, 200);

  // Detail endpoint verifies contentText & version history for 2-column GradingWorkspace
  const subDetail = await call('GET', `/api/admin/submissions/${sub.submission.id}`, teacher, undefined, 200);
  assert.equal(subDetail.submission.contentText, 'Bài nộp phiên bản 1');
  assert.equal(subDetail.submission.submissionHistory.length, 1);

  // Outsider teacher gets 403 on submission detail & grade
  await call('GET', `/api/admin/submissions/${sub.submission.id}`, outsiderTeacher, undefined, 403);

  // Draft grade hidden from student
  await call('PUT', `/api/admin/submissions/${sub.submission.id}/grade`, teacher, {
    rubricScores: [
      { criterionId: rub.rubric.criteria[0].id, points: 5, comment: 'Rõ mục tiêu' },
      { criterionId: rub.rubric.criteria[1].id, points: 3.5, comment: 'Gọn gàng' },
    ],
    feedback: 'Bản nháp chưa công bố',
    publish: false,
  }, 200);
  const gradesDraft = await call('GET', '/api/my/grades', student, undefined, 200);
  assert.equal(gradesDraft.items[0].score, null, 'Draft grade must stay hidden from student');

  // Publish grade -> student sees 8.5/10 & rubric breakdown
  await call('PUT', `/api/admin/submissions/${sub.submission.id}/grade`, teacher, {
    rubricScores: [
      { criterionId: rub.rubric.criteria[0].id, points: 5, comment: 'Rõ mục tiêu' },
      { criterionId: rub.rubric.criteria[1].id, points: 3.5, comment: 'Gọn gàng' },
    ],
    feedback: 'Hoàn thành tốt dự án',
    publish: true,
  }, 200);
  const gradesPub = await call('GET', '/api/my/grades', student, undefined, 200);
  assert.equal(gradesPub.items[0].score, 8.5);
  assert.equal(gradesPub.items[0].rubricScores.length, 2);

  // E03 (G6-G7): Question Bank -> Exam -> Publish Snapshot -> Take -> Submit -> Essay Grade -> Release
  const qMcq = await call('POST', '/api/admin/question-bank', teacher, {
    courseId: course.id, questionType: 'SINGLE_CHOICE', difficulty: 'EASY',
    prompt: 'Chỉ số ROAS đo lường điều gì?',
    options: [
      { content: 'Doanh thu trên chi phí quảng cáo', isCorrect: true },
      { content: 'Số lượt bấm chuột', isCorrect: false },
    ],
  }, 201);
  const qEssay = await call('POST', '/api/admin/question-bank', teacher, {
    courseId: course.id, questionType: 'ESSAY', difficulty: 'MEDIUM',
    prompt: 'Nêu quy trình tối ưu chiến dịch trong 7 ngày đầu.',
    rubricGuide: 'Có phân tích dữ liệu, tách nhóm test và tối ưu ngân sách.',
  }, 201);

  const examRes = await call('POST', '/api/admin/exams', teacher, {
    courseId: course.id, scheduleId: sched.id, title: 'Kiểm tra cuối khóa G11',
    purpose: 'FINAL', durationMinutes: 30, maxAttempts: 2, passingScore: 6,
    shuffleQuestions: true, shuffleOptions: true, showExplanation: 'AFTER_RELEASE', releasePolicy: 'MANUAL', status: 'DRAFT',
  }, 201);
  await call('PUT', `/api/admin/exams/${examRes.exam.id}/bank-questions`, teacher, {
    questions: [
      { questionId: qMcq.question.id, points: 4 },
      { questionId: qEssay.question.id, points: 6 },
    ],
  }, 200);
  await call('PATCH', `/api/admin/exams/${examRes.exam.id}/status`, teacher, { status: 'PUBLISHED' }, 200);

  // Unenrolled otherStudent blocked by requireLmsAccess (403 LMS_ACCESS_REQUIRED)
  await call('GET', '/api/my/exams', otherStudent, undefined, 403);
  await call('POST', `/api/exams/${examRes.exam.id}/attempts`, otherStudent, {}, 403);

  // Student enrolled in same course but DIFFERENT class still cannot see or start class-scoped exam
  const otherSched = await db.schedule.create({
    data: { courseId: course.id, name: 'Lớp G11 K16', code: 'G11K16', days: 'T3-T5', time: '19:30 - 21:00', meetLink: 'https://meet.google.com/g11-k16', teacherId: teacher.id, maxStudents: 30, isPublished: true },
  });
  await db.enrollment.create({
    data: { courseId: course.id, userId: otherStudent.id, completedCurriculumIndexes: '[]', registeredScheduleId: otherSched.id, registeredScheduleIds: JSON.stringify([otherSched.id]) },
  });
  const otherMyExams = await call('GET', '/api/my/exams', otherStudent, undefined, 200);
  assert.equal(otherMyExams.some((e: any) => e.id === examRes.exam.id), false, 'Class-scoped exam must not appear for student in another class');
  await call('POST', `/api/exams/${examRes.exam.id}/attempts`, otherStudent, {}, 403);

  // Student starts attempt -> verify questionType present & zero answer leak
  const started = await call('POST', `/api/exams/${examRes.exam.id}/attempts`, student, {}, 201);
  const attId = started.attempt.id;
  for (const q of started.attempt.questions) {
    assert.ok(q.questionType, 'studentSafeQuestion must expose questionType');
    assert.equal(q.answerKey, undefined, 'Must not leak answerKey during attempt');
    for (const o of q.options) assert.equal(o.isCorrect, undefined, 'Must not leak isCorrect during attempt');
  }
  const mcqRight = qMcq.question.options.find((o: any) => o.isCorrect);
  await call('PUT', `/api/exam-attempts/${attId}/answers`, student, {
    answers: [
      { questionId: qMcq.question.id, selectedOptionId: mcqRight.id, selectedOptionIds: [mcqRight.id] },
      { questionId: qEssay.question.id, textAnswer: 'Ngày 1-3 test creative, ngày 4-7 nhân nhóm thắng.' },
    ],
    revision: 0,
  }, 200);
  const submitted = await call('POST', `/api/exam-attempts/${attId}/submit`, student, {}, 200);
  assert.equal(submitted.attempt.gradingStatus, 'PENDING_MANUAL');
  assert.equal(submitted.attempt.score, null, 'Score must be hidden before release');

  // /api/my/exams must also hide unreleased score!
  const myExamsBefore = await call('GET', '/api/my/exams', student, undefined, 200);
  const myExamRow = myExamsBefore.find((e: any) => e.id === examRes.exam.id);
  assert.equal(myExamRow.bestScore, null, '/api/my/exams must not leak unreleased bestScore');

  // Teacher grades essay & releases
  await call('PUT', `/api/admin/exam-attempts/${attId}/grade`, teacher, {
    grades: [{ questionId: qEssay.question.id, manualScore: 5, manualFeedback: 'Tư duy thực chiến rõ ràng' }],
  }, 200);
  await call('POST', `/api/admin/exam-attempts/${attId}/release`, teacher, {}, 200);

  const attAfter = await call('GET', `/api/exam-attempts/${attId}`, student, undefined, 200);
  assert.equal(attAfter.attempt.gradingStatus, 'RELEASED');
  assert.equal(attAfter.attempt.score, 9);
  assert.equal(attAfter.attempt.passed, true);

  // G8: Completion rule requiring lesson 100%, attendance 80%, avg 7.0, and final exam -> eligible -> certificate issued!
  await call('PUT', `/api/admin/courses/${course.id}/completion-rule`, admin, {
    minLessonPercent: 100, minAttendancePercent: 80, minAverageScore: 7, requiredExamIds: [examRes.exam.id],
  }, 200);
  const comp = await call('GET', `/api/my/completion/${course.id}`, student, undefined, 200);
  assert.equal(comp.eligible, true);
  const cert = await call('POST', '/api/my/certificates/issue', student, { courseId: course.id }, 201);
  assert.ok(cert.certificate?.code);

  // G9: Analytics overview reflects exact integrated data
  const analytics = await call('GET', `/api/analytics/overview?days=30&courseId=${course.id}&scheduleId=${sched.id}`, teacher, undefined, 200);
  assert.equal(analytics.kpis.attendanceRate, 100);
  assert.equal(analytics.kpis.averageScore10, 8.5);
  assert.equal(analytics.kpis.examPassRate, 100);
  pass('E01/E02/E03/E06 Unified integrated journey (Learning -> Rubric -> Exam -> Completion -> Certificate -> Analytics)');

  // =========================================================================
  // 3. G11 Performance Baseline Measurement (real local timings)
  // =========================================================================
  const endpoints: Array<[string, any, string]> = [
    ['GET /api/analytics/overview', admin, `/api/analytics/overview?days=30&courseId=${course.id}`],
    ['GET /api/admin/schedules/:id/gradebook', teacher, `/api/admin/schedules/${sched.id}/gradebook`],
    ['GET /api/admin/question-bank', teacher, `/api/admin/question-bank?courseId=${course.id}`],
    ['GET /api/my/grades', student, '/api/my/grades'],
    ['GET /api/my/exams', student, '/api/my/exams'],
  ];
  const metrics: string[] = [];
  for (const [label, user, path] of endpoints) {
    const samples: number[] = [];
    for (let i = 0; i < 8; i += 1) {
      const t0 = performance.now();
      const res = await raw('GET', path, user);
      assert.equal(res.status, 200);
      await res.arrayBuffer();
      samples.push(performance.now() - t0);
    }
    const p50 = percentile(samples, 50);
    const p95 = percentile(samples, 95);
    assert.ok(p95 < 1500, `${label} p95 too slow: ${p95}ms`);
    metrics.push(`${label}: p50=${p50}ms, p95=${p95}ms`);
  }
  pass(`G11 Latency baseline (${metrics.join(' | ')})`);
  void enrollment;
} finally {
  await t.close();
}
