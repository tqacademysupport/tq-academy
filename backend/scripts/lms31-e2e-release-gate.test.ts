import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { bootLms3 } from './lms3-harness.js';

/**
 * LMS 3.1 Final Release Gate — Kiểm thử tích hợp đầu cuối (Items A2, A3, A4 + Cookie-only Teacher/Student Meet):
 * Mua khóa (SePay webhook idempotent) → Trung tâm xếp lớp & công bố → Học tập & lưu tiến độ →
 * Nộp bài tập & chấm Rubric → Thi trực tuyến & công bố điểm → Kiểm điều kiện & cấp/tra cứu chứng chỉ →
 * Đối chiếu trước/sau khi thu hồi mềm Học viên → Khách (cookie cũ bị chặn 403 tức thì, 12 bảng giữ 100%) →
 * Chặn xóa tài khoản có lịch sử (409) → Cấp lại khóa → Xếp lớp (kiểm maxStudents) → Chuyển lớp.
 * Chạy trên bản sao SQLite cô lập trong os.tmpdir(), 0 chạm DB thật.
 */
const t = await bootLms3('lms31e2e');
const { db, call, raw, actor, pass, origin } = t;

const DAY = 86400_000;

async function loginCookie(email: string, password: string): Promise<string> {
  const res = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login thất bại cho ${email}`);
  const pair = (res.headers.get('set-cookie') || '').split(';')[0];
  assert.ok(pair.startsWith('tq_session='), 'Phải phát cookie tq_session');
  return pair;
}

async function fetchWithCookie(method: string, path: string, cookie: string, body?: unknown) {
  const headers: Record<string, string> = { Cookie: cookie };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${origin}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data: any = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

try {
  const tag = Date.now();
  const [admin, teacher, student, filler] = await Promise.all([
    actor('ADMIN'),
    actor('INSTRUCTOR'),
    actor('HOC_VIEN'),
    actor('HOC_VIEN'),
  ]);
  const pwdHash = await bcrypt.hash('ReleaseGate123!', 10);
  await db.user.update({ where: { id: teacher.id }, data: { password: pwdHash } });
  await db.user.update({ where: { id: student.id }, data: { password: pwdHash } });

  // Cấu hình SePay thử nghiệm (cô lập trong bản sao tạm)
  const sepayKey = `sepay-e2e-key-${tag}`;
  for (const [key, value] of [
    ['sepay_enabled', 'true'],
    ['sepay_bank_code', 'MB'],
    ['sepay_account_number', '0123456789'],
    ['sepay_account_name', 'TQ ACADEMY TEST'],
    ['sepay_webhook_api_key', sepayKey],
  ]) {
    await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }

  // Tạo khóa BLENDED, chương, bài học, 3 lớp (K15, K16 đầy, K17 mở)
  const course = await db.course.create({
    data: {
      title: `Khóa E2E LMS 3.1 (${tag})`,
      instructor: teacher.name,
      instructorId: teacher.id,
      type: 'single',
      deliveryMode: 'BLENDED',
      tag: 'e2e31',
      tagColor: '',
      originalPrice: 1200000,
      salePrice: 900000,
      status: 'active',
      thumbnail: '',
      curriculum: '[]',
    },
  });
  const chapter = await db.chapter.create({ data: { courseId: course.id, title: 'Chương 1', orderNo: 1, isPublished: true } });
  const lesson = await db.lesson.create({
    data: { courseId: course.id, chapterId: chapter.id, title: 'Bài 1: Nền tảng', orderNo: 1, status: 'PUBLISHED', videoUrl: 'https://example.test/e2e.mp4' },
  });
  const meetUrlK15 = `https://meet.google.com/e2e-k15-${tag}`;
  const k15 = await db.schedule.create({
    data: {
      courseId: course.id, code: `E2E-K15-${tag}`, name: 'Ca Tối 2-4-6', days: 'Thứ 2, Thứ 4, Thứ 6', time: '19:30 - 21:30',
      startDate: '2026-12-20', endDate: '2027-02-20',
      room: 'Online · Google Meet', meetLink: meetUrlK15, teacherId: teacher.id, maxStudents: 15, isPublished: false,
    },
  });
  const k16Full = await db.schedule.create({
    data: {
      courseId: course.id, code: `E2E-K16-${tag}`, name: 'Ca Đầy', days: 'Thứ 3, Thứ 5', time: '19:30 - 21:30',
      room: 'Online', meetLink: 'https://meet.google.com/e2e-k16', teacherId: teacher.id, maxStudents: 1, isPublished: true,
    },
  });
  const k17 = await db.schedule.create({
    data: {
      courseId: course.id, code: `E2E-K17-${tag}`, name: 'Ca Cuối tuần', days: 'Thứ 7, Chủ nhật', time: '09:00 - 11:00',
      room: 'Online', meetLink: 'https://meet.google.com/e2e-k17', teacherId: teacher.id, maxStudents: 10, isPublished: true,
    },
  });
  await db.enrollment.create({
    data: { courseId: course.id, userId: filler.id, completedCurriculumIndexes: '[]', registeredScheduleId: k16Full.id, registeredScheduleIds: JSON.stringify([k16Full.id]) },
  });

  const adminUser = { id: admin.id, role: 'ADMIN' };
  const teacherUser = { id: teacher.id, role: 'INSTRUCTOR' };
  const studentCookie = await loginCookie(student.email, 'ReleaseGate123!');
  const teacherCookie = await loginCookie(teacher.email, 'ReleaseGate123!');

  // 1. Mua khóa qua giỏ + checkout + webhook SePay lặp (idempotent) → chờ xếp lớp, không tự gán ca
  const addCart = await fetchWithCookie('POST', '/api/cart/items', studentCookie, { courseId: course.id });
  assert.equal(addCart.status, 201);
  const checkout = await fetchWithCookie('POST', '/api/checkout', studentCookie, { paymentMethod: 'SEPAY', scheduleId: k15.id });
  assert.equal(checkout.status, 201, JSON.stringify(checkout.data));
  const orderCode = checkout.data.order.orderCode;
  const transferContent = checkout.data.payment?.transferContent || `TQ${orderCode}`;
  const webhookPayload = {
    id: Math.floor(Math.random() * 1e8) + 1000,
    transferType: 'in',
    transferAmount: 900000,
    content: transferContent,
    referenceCode: `REF-${tag}`,
  };
  for (const _ of [1, 2]) {
    const wh = await fetch(`${origin}/api/webhooks/sepay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Apikey ${sepayKey}` },
      body: JSON.stringify(webhookPayload),
    });
    assert.equal(wh.status, 200);
  }
  const enrollment = await db.enrollment.findUniqueOrThrow({ where: { courseId_userId: { courseId: course.id, userId: student.id } } });
  assert.equal(enrollment.accessStatus, 'ACTIVE');
  assert.equal(enrollment.registeredScheduleId, null, 'Mua khóa không được tự gán ca học');
  const studentAfterBuy = await db.user.findUniqueOrThrow({ where: { id: student.id } });
  assert.ok(studentAfterBuy.studentCode && /^\d{6}$/.test(studentAfterBuy.studentCode), 'Phải cấp mã học viên 6 chữ số');
  const originalCode = studentAfterBuy.studentCode;
  pass('E2E-1: Mua khóa + webhook SePay lặp → 1 Enrollment ACTIVE chờ xếp lớp + mã HV 6 số');

  // 2. Trung tâm xếp lớp K15 (nháp) → công bố lịch → kiểm Cookie-only GET /api/courses trả meetLink cho GV & HV, ẩn với Guest
  await call('POST', `/api/admin/schedules/${k15.id}/assign-students`, adminUser, { userIds: [student.id], notifyEmail: false });
  await call('POST', '/api/admin/schedules/publish', adminUser, { scheduleIds: [k15.id], notifyEmail: false });

  // Kiểm tra Cookie-only SSO trên GET /api/courses (vá lỗi mất nút Vào phòng Meet trên Teacher Portal)
  const guestCoursesRes = await fetch(`${origin}/api/courses`);
  const guestCourses: any[] = await guestCoursesRes.json();
  const guestK15 = guestCourses.find((c) => c.id === course.id)?.schedules?.find((s: any) => s.id === k15.id);
  assert.equal(guestK15?.meetLink || '', '', 'Khách vãng lai KHÔNG được thấy meetLink');

  const teacherCourses = await fetchWithCookie('GET', '/api/courses', teacherCookie);
  const teacherK15 = teacherCourses.data.find((c: any) => c.id === course.id)?.schedules?.find((s: any) => s.id === k15.id);
  assert.equal(teacherK15?.meetLink, meetUrlK15, 'Giảng viên đăng nhập Cookie-only PHẢI nhận được meetLink hợp lệ');

  const studentCourses = await fetchWithCookie('GET', '/api/courses', studentCookie);
  const studentK15 = studentCourses.data.find((c: any) => c.id === course.id)?.schedules?.find((s: any) => s.id === k15.id);
  assert.equal(studentK15?.meetLink, meetUrlK15, 'Học viên trong lớp đăng nhập Cookie-only PHẢI nhận được meetLink');
  pass('E2E-2: Trung tâm xếp lớp & công bố + Cookie-only GET /api/courses trả đúng meetLink cho GV/HV và ẩn với Khách');

  // 3. Học tập (tiến độ 100%) → Nộp bài tập → Chấm Rubric & công bố → Thi trực tuyến → Chấm & công bố → Cấp & xác minh chứng chỉ
  const prog = await fetchWithCookie('PUT', `/api/learn/lessons/${lesson.id}/progress`, studentCookie, { completed: true, progress: 100, lastPositionSec: 180 });
  assert.equal(prog.status, 200);

  const rubric = await call('POST', '/api/admin/rubrics', teacherUser, {
    courseId: course.id,
    title: 'Rubric E2E',
    criteria: [{ title: 'Thực hành', description: 'Đạt chuẩn', maxPoints: 10, weight: 1, orderNo: 1, levels: [{ label: 'Tốt', points: 10, desc: 'Xuất sắc' }] }],
  }, 201);
  const asg = await call('POST', `/api/admin/schedules/${k15.id}/assignments`, teacherUser, {
    title: 'Bài tập E2E', description: 'Nộp kế hoạch', dueAt: new Date(Date.now() + 3 * DAY).toISOString(),
    maxScore: 10, rubricId: rubric.rubric.id, maxAttempts: 2, isPublished: true,
  }, 201);
  const subRes = await fetchWithCookie('POST', `/api/academic/assignments/${asg.assignment.id}/submit`, studentCookie, {
    contentText: 'Kế hoạch chiến dịch hoàn chỉnh', attachmentUrl: '',
  });
  assert.equal(subRes.status, 200);
  await call('PUT', `/api/admin/submissions/${subRes.data.submission.id}/grade`, teacherUser, {
    rubricScores: [{ criterionId: rubric.rubric.criteria[0].id, points: 9, comment: 'Rất tốt' }],
    feedback: 'Đạt yêu cầu cao',
    publish: true,
  });

  const qMcq = await call('POST', '/api/admin/question-bank', teacherUser, {
    courseId: course.id, type: 'SINGLE_CHOICE', difficulty: 'EASY', prompt: 'ROAS là viết tắt của gì?',
    options: [{ content: 'Return on Ad Spend', isCorrect: true }, { content: 'Rate of Ad Sales', isCorrect: false }],
  }, 201);
  const qEssay = await call('POST', '/api/admin/question-bank', teacherUser, {
    courseId: course.id, type: 'ESSAY', difficulty: 'MEDIUM', prompt: 'Nêu 1 cách tối ưu CPA.',
    rubricGuide: 'Nêu đúng yếu tố tối ưu',
  }, 201);
  const examCreated = await call('POST', '/api/admin/exams', teacherUser, {
    courseId: course.id, scheduleId: k15.id, title: 'Đề cuối khóa E2E', durationMinutes: 30,
    passingScore: 5, maxAttempts: 2, releasePolicy: 'MANUAL', status: 'DRAFT',
  }, 201);
  await call('PUT', `/api/admin/exams/${examCreated.exam.id}/bank-questions`, teacherUser, {
    questions: [
      { questionId: qMcq.question.id, points: 5 },
      { questionId: qEssay.question.id, points: 5 },
    ],
  });
  await call('PATCH', `/api/admin/exams/${examCreated.exam.id}/status`, teacherUser, { status: 'PUBLISHED' });
  await call('PUT', `/api/admin/courses/${course.id}/completion-rule`, adminUser, {
    minLessonPercent: 80, minAverageScore: 7, requiredExamIds: [examCreated.exam.id],
  });

  const started = await fetchWithCookie('POST', `/api/exams/${examCreated.exam.id}/attempts`, studentCookie, {});
  assert.equal(started.status, 201);
  const attempt = started.data.attempt;
  const correctOpt = attempt.questions.find((q: any) => q.questionId === qMcq.question.id).options.find((o: any) => o.content.includes('Return on Ad Spend'));
  const savedAns = await fetchWithCookie('PUT', `/api/exam-attempts/${attempt.id}/answers`, studentCookie, {
    revision: attempt.revision ?? 0,
    answers: [
      { questionId: qMcq.question.id, selectedOptionId: correctOpt.id },
      { questionId: qEssay.question.id, textAnswer: 'Tối ưu tệp đối tượng và nội dung quảng cáo.' },
    ],
  });
  assert.equal(savedAns.status, 200);
  const submitted = await fetchWithCookie('POST', `/api/exam-attempts/${attempt.id}/submit`, studentCookie, {
    revision: savedAns.data.revision,
    answers: [
      { questionId: qMcq.question.id, selectedOptionId: correctOpt.id },
      { questionId: qEssay.question.id, textAnswer: 'Tối ưu tệp đối tượng và nội dung quảng cáo.' },
    ],
  });
  assert.equal(submitted.status, 200);
  await call('PUT', `/api/admin/exam-attempts/${attempt.id}/grade`, teacherUser, {
    grades: [{ questionId: qEssay.question.id, manualScore: 4, manualFeedback: 'Chuẩn xác' }],
  });
  await call('POST', `/api/admin/exam-attempts/${attempt.id}/release`, teacherUser, {});

  const issued = await fetchWithCookie('POST', '/api/my/certificates/issue', studentCookie, { courseId: course.id });
  assert.equal(issued.status, 201, JSON.stringify(issued.data));
  const certCode = issued.data.certificate.code;
  const verified = await fetch(`${origin}/api/public/certificates/${encodeURIComponent(certCode)}`);
  assert.equal(verified.status, 200);
  const verifiedBody: any = await verified.json();
  assert.equal(verifiedBody.valid, true);
  assert.equal(verifiedBody.certificate.code, certCode);
  pass('E2E-3: Học 100% → Nộp bài & chấm Rubric → Thi & chấm tự luận & công bố → Cấp & xác minh chứng chỉ công khai');

  // 4. Ảnh chụp số liệu TRƯỚC thu hồi mềm → Thu hồi Học viên → Khách → Đối chiếu SAU (0 mất dữ liệu, 403 tức thì)
  const snapshot = async () => ({
    orders: await db.courseOrder.count({ where: { userId: student.id } }),
    orderItemsLinked: await db.courseOrderItem.count({ where: { enrollmentId: enrollment.id } }),
    payments: await db.payment.count({ where: { order: { userId: student.id } } }),
    lessonProgress: await db.lessonProgress.count({ where: { enrollmentId: enrollment.id } }),
    submissions: await db.assignmentSubmission.count({ where: { userId: student.id } }),
    rubricScores: await db.submissionRubricScore.count({ where: { submissionId: subRes.data.submission.id } }),
    gradeHistories: await db.gradeHistory.count({ where: { submissionId: subRes.data.submission.id } }),
    examAttempts: await db.examAttempt.count({ where: { userId: student.id } }),
    attemptAnswers: await db.attemptAnswer.count({ where: { attemptId: attempt.id } }),
    certificates: await db.courseCertificate.count({ where: { userId: student.id } }),
    studentProfile: await db.studentProfile.count({ where: { userId: student.id } }),
  });
  const before = await snapshot();
  assert.deepEqual(before, {
    orders: 1, orderItemsLinked: 1, payments: 1, lessonProgress: 1, submissions: 1,
    rubricScores: 1, gradeHistories: 1, examAttempts: 1, attemptAnswers: 2, certificates: 1, studentProfile: 1,
  });

  await call('PUT', `/api/admin/users/${student.id}/role`, adminUser, { role: 'GUEST' });
  const after = await snapshot();
  assert.deepEqual(after, before, 'Toàn bộ 11 nhóm lịch sử trước & sau thu hồi mềm phải khớp 100%');

  // Phiên Cookie cũ lập tức mất quyền LMS & không còn thấy meetLink
  const meOldCookie = await fetchWithCookie('GET', '/api/auth/me', studentCookie);
  assert.equal(meOldCookie.data.role, 'GUEST');
  assert.equal(meOldCookie.data.hasLmsAccess, false);
  for (const path of [`/api/learn/courses/${course.id}`, '/api/my/exams', '/api/my/grades', '/api/my/certificates', '/api/analytics/overview']) {
    assert.equal((await fetchWithCookie('GET', path, studentCookie)).status, 403, `${path} phải chặn 403 ngay với cookie cũ`);
  }
  const demotedCourses = await fetchWithCookie('GET', '/api/courses', studentCookie);
  const demotedK15 = demotedCourses.data.find((c: any) => c.id === course.id)?.schedules?.find((s: any) => s.id === k15.id);
  assert.equal(demotedK15?.meetLink || '', '', 'Khách sau thu hồi KHÔNG được thấy meetLink');

  // Chặn xóa tài khoản có lịch sử (409)
  const delRes = await raw('DELETE', `/api/admin/users/${student.id}`, adminUser);
  assert.equal(delRes.status, 409);
  assert.equal((await delRes.json() as any).code, 'USER_HAS_PROTECTED_HISTORY');
  pass('E2E-4: Thu hồi mềm → cookie cũ mất quyền tức thì (403) & ẩn meetLink, đối chiếu trước/sau 11/11 bảng khớp 100%, chặn xóa 409');

  // 5. Cấp lại khóa → Khôi phục mã 6 số & lịch sử → Xếp lớp kiểm maxStudents → Chuyển lớp K15 → K17
  await call('POST', '/api/admin/enrollments', adminUser, { email: student.email, courseId: course.id });
  const meRestored = await fetchWithCookie('GET', '/api/auth/me', studentCookie);
  assert.equal(meRestored.data.role, 'HOC_VIEN');
  assert.equal(meRestored.data.hasLmsAccess, true);
  assert.equal(meRestored.data.studentCode, originalCode);
  assert.equal((await raw('POST', '/api/academic/assign-student', adminUser, { userId: student.id, courseId: course.id, scheduleIds: [k16Full.id], notifyEmail: false })).status, 409);
  await call('POST', '/api/academic/assign-student', adminUser, { userId: student.id, courseId: course.id, scheduleIds: [k15.id], notifyEmail: false });
  await call('POST', '/api/admin/schedules/transfer-student', adminUser, {
    userId: student.id, courseId: course.id, fromScheduleId: k15.id, toScheduleId: k17.id, reason: 'Đổi sang ca cuối tuần', notifyEmail: false,
  });
  const afterTransfer = await snapshot();
  assert.deepEqual(afterTransfer, before, 'Sau cấp lại & chuyển lớp, 11/11 bảng lịch sử vẫn nguyên vẹn 100%');
  const gradesRestored = await fetchWithCookie('GET', '/api/my/grades', studentCookie);
  assert.equal(gradesRestored.status, 200);
  assert.equal(gradesRestored.data.items[0].score, 9);
  pass('E2E-5: Cấp lại khóa khôi phục mã 6 số & lịch sử → kiểm maxStudents (409) → chuyển lớp K15→K17 giữ 100% dữ liệu');

  console.log = console.info;
  process.stdout.write('ALL LMS31 FINAL RELEASE GATE E2E TESTS PASSED\n');
} finally {
  await t.close();
}
