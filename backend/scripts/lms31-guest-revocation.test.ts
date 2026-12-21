import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms31:guest (trên bản sao tạm của dev.db, không đụng DB thật/Supabase)
const t = await bootLms3('lms31guest');
const { db, call, raw, actor, pass } = t;

const DAY = 86400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

try {
  const [admin, teacher, student, peer] = await Promise.all([actor('ADMIN'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN')]);
  const tag = Date.now();
  const course = await db.course.create({
    data: {
      title: 'Khóa thu hồi mềm', instructor: teacher.name, instructorId: teacher.id, type: 'single', deliveryMode: 'BLENDED', tag: 'g31',
      tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  // Khóa thứ hai chưa xếp lớp: dùng để kiểm tra waitingClassCount
  const course2 = await db.course.create({
    data: {
      title: 'Khóa chờ lớp', instructor: teacher.name, instructorId: teacher.id, type: 'single', deliveryMode: 'LIVE', tag: 'g31',
      tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const schedule = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp G31', code: `G31-${tag}`, days: 'T2', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/g31-test', teacherId: teacher.id, maxStudents: 30, isPublished: true,
    },
  });
  const academicClass = await db.academicClass.create({ data: { code: `AC-${tag}`, name: 'Lớp học thuật G31', courseId: course.id } });
  const code = '482915';
  await db.user.update({ where: { id: student.id }, data: { studentCode: code } });
  await db.studentProfile.create({ data: { userId: student.id, studentCode: code } });
  const enrollment = await db.enrollment.create({
    data: { courseId: course.id, userId: student.id, completedCurriculumIndexes: '[]', registeredScheduleId: schedule.id, registeredScheduleIds: JSON.stringify([schedule.id]) },
  });
  const enrollment2 = await db.enrollment.create({
    data: { courseId: course2.id, userId: student.id, completedCurriculumIndexes: '[]' },
  });
  await db.enrollment.create({
    data: { courseId: course.id, userId: peer.id, completedCurriculumIndexes: '[]', registeredScheduleId: schedule.id, registeredScheduleIds: JSON.stringify([schedule.id]) },
  });
  await db.classEnrollment.create({ data: { classId: academicClass.id, studentId: student.id, enrollmentId: enrollment.id } });

  const lesson = await db.lesson.create({ data: { courseId: course.id, title: 'Bài 1', orderNo: 1, status: 'PUBLISHED', videoUrl: 'https://example.test/v.mp4' } });
  await db.lessonProgress.create({ data: { enrollmentId: enrollment.id, lessonId: lesson.id, status: 'COMPLETED', progress: 100, completedAt: new Date() } });
  await db.sessionCompletion.create({
    data: { enrollmentId: enrollment.id, courseId: course.id, scheduleId: schedule.id, userId: student.id, sessionDate: '2026-01-05', verifiedById: teacher.id },
  });
  await db.scheduleConflictRequest.create({
    data: { enrollmentId: enrollment.id, userId: student.id, courseId: course.id, currentScheduleId: schedule.id, reason: 'Trùng lịch' },
  });

  // Đơn hàng + thanh toán
  const order = await db.courseOrder.create({
    data: { orderCode: Math.floor(Math.random() * 1e9) + 1000, userId: student.id, status: 'PAID', paymentMethod: 'MANUAL', subtotalVnd: 1, totalVnd: 1, paidAt: new Date() },
  });
  await db.courseOrderItem.create({
    data: { orderId: order.id, courseId: course.id, scheduleId: schedule.id, enrollmentId: enrollment.id, courseTitle: course.title, unitPriceVnd: 1 },
  });
  await db.payment.create({ data: { orderId: order.id, provider: 'MANUAL', providerTxnId: `g31-${tag}`, amountVnd: 1, status: 'SUCCEEDED', paidAt: new Date() } });

  // Bài tập + rubric + bài nộp + điểm
  const rubric = await db.rubric.create({
    data: {
      courseId: course.id, title: 'Rubric G31', maxPoints: 10, createdById: teacher.id,
      criteria: { create: [{ title: 'Nội dung', description: 'Đủ ý', maxPoints: 10, orderNo: 1, levels: JSON.stringify([{ label: 'Tốt', points: 10, desc: 'Đủ' }]) }] },
    },
    include: { criteria: true },
  });
  const assignment = await db.classAssignment.create({
    data: { courseId: course.id, scheduleId: schedule.id, title: 'BT thu hồi', dueAt: new Date(Date.now() + 5 * DAY), maxScore: 10, rubricId: rubric.id, maxAttempts: 3 },
  });
  const submission = await db.assignmentSubmission.create({
    data: {
      assignmentId: assignment.id, userId: student.id, scheduleId: schedule.id, status: 'GRADED', score: 9, maxScore: 10, gradedAt: new Date(),
      submittedAt: ago(1), version: 2, submissionHistory: JSON.stringify([{ version: 1, contentText: 'bản cũ' }]),
    } as any,
  });
  await db.submissionRubricScore.create({ data: { submissionId: submission.id, criterionId: rubric.criteria[0].id, points: 9 } });
  await db.gradeHistory.create({ data: { submissionId: submission.id, previousScore: null, newScore: 9, maxScore: 10, newStatus: 'GRADED', changedById: teacher.id } });

  // Bài thi: một đề công bố ngay, một đề công bố thủ công (điểm bị ẩn)
  const mkExam = async (title: string, releasePolicy: string) => {
    const exam = await db.exam.create({ data: { courseId: course.id, title, durationMinutes: 30, status: 'PUBLISHED', passingScore: 5, releasePolicy, maxAttempts: 3 } });
    const q = await db.question.create({ data: { bankKey: `g31-${title}-${tag}`, type: 'SINGLE_CHOICE', prompt: `Câu hỏi ${title}` } });
    await db.examQuestion.create({ data: { examId: exam.id, questionId: q.id, orderNo: 1, points: 10 } });
    return { exam, q };
  };
  const open = await mkExam('Đề công bố', 'IMMEDIATE');
  const hidden = await mkExam('Đề ẩn điểm', 'MANUAL');
  const attempt = await db.examAttempt.create({
    data: { examId: open.exam.id, userId: student.id, attemptNo: 1, status: 'SUBMITTED', submittedAt: new Date(), score: 8, passed: true, gradingStatus: 'AUTO_GRADED' },
  });
  await db.attemptAnswer.create({ data: { attemptId: attempt.id, questionId: open.q.id, textAnswer: 'x', score: 8 } });
  await db.examAttempt.create({
    data: { examId: hidden.exam.id, userId: student.id, attemptNo: 1, status: 'SUBMITTED', submittedAt: new Date(), score: 9, passed: true, gradingStatus: 'GRADED' },
  });
  await db.courseCertificate.create({ data: { code: `CERT-G31-${tag}`, courseId: course.id, userId: student.id, studentName: student.name, courseTitle: course.title } });

  const asStudent = { id: student.id, role: 'HOC_VIEN' };
  const adminUser = { id: admin.id, role: 'ADMIN' };
  const asGuest = { id: student.id, role: 'GUEST' };
  const status = async (path: string, user: { id: string; role: string }) => (await raw('GET', path, user)).status;

  // ===== Hạng mục 2: mở rộng API (đo trước khi thu hồi) =====
  const exams = await call('GET', '/api/my/exams', asStudent);
  const openItem = exams.find((e: any) => e.id === open.exam.id);
  const hiddenItem = exams.find((e: any) => e.id === hidden.exam.id);
  assert.equal(openItem.latestSubmittedAttemptId, attempt.id);
  assert.equal(openItem.attempts[0].score, 8);
  assert.equal(openItem.attempts[0].passed, true);
  assert.equal(openItem.attempts[0].released, true);
  assert.equal(hiddenItem.attempts[0].released, false);
  assert.equal(hiddenItem.attempts[0].score, null, 'điểm chưa công bố phải ẩn');
  assert.equal(hiddenItem.attempts[0].passed, null, 'passed chưa công bố phải ẩn');
  assert.ok(typeof hiddenItem.latestSubmittedAttemptId === 'string');
  pass('my/exams: latestSubmittedAttemptId + attempts[] ẩn điểm chưa công bố');

  const detail = await call('GET', `/api/academic/assignments/${assignment.id}`, asStudent);
  assert.equal(detail.assignment.maxAttempts, 3);
  assert.equal(detail.assignment.rubric.id, rubric.id);
  assert.equal(detail.assignment.rubric.criteria[0].levels[0].label, 'Tốt');
  assert.equal(detail.submission.version, 2);
  assert.deepEqual(detail.submission.submissionHistory, [{ version: 1, contentText: 'bản cũ' }]);
  pass('assignments/:id: rubric + maxAttempts + version + submissionHistory');

  const analytics = await call('GET', '/api/analytics/overview?days=7', asStudent).catch(() => null);
  const adminAnalytics = await call('GET', '/api/analytics/overview?days=7', adminUser);
  assert.equal(adminAnalytics.trends.length, 7);
  assert.deepEqual(Object.keys(adminAnalytics.trends[0]).sort(), ['attendanceRate', 'completedLessons', 'date', 'label', 'submissionsCount']);
  const longTrends = (await call('GET', '/api/analytics/overview?days=30', adminUser)).trends;
  assert.ok(longTrends.length >= 7 && longTrends.length <= 10, `bucket ${longTrends.length}`);
  void analytics;
  pass('analytics/overview: trends (ngày / bucket)');

  assert.equal(await status('/api/admin/ai/usage', asStudent), 403);
  await db.aiUsageLog.create({ data: { actorId: student.id, role: 'HOC_VIEN', feature: 'STUDENT_TUTOR', status: 'SUCCESS' } as any });
  await db.aiUsageLog.create({ data: { actorId: student.id, role: 'HOC_VIEN', feature: 'STUDENT_TUTOR', status: 'QUOTA_EXCEEDED', errorCode: 'QUOTA' } as any });
  const usage = await call('GET', '/api/admin/ai/usage?days=7', adminUser);
  assert.equal(usage.days, 7);
  assert.ok(usage.total >= 2 && usage.today >= 2);
  const tutor = usage.byFeature.find((f: any) => f.feature === 'STUDENT_TUTOR');
  assert.ok(tutor.count >= 2 && tutor.successCount >= 1 && tutor.quotaExceededCount >= 1);
  assert.deepEqual(Object.keys(usage.recentEvents[0]).sort(), ['createdAt', 'errorCode', 'feature', 'id', 'role', 'status']);
  assert.equal((await call('GET', '/api/admin/ai/usage?days=999', adminUser)).days, 90);
  pass('admin/ai/usage: Student 403, Admin 200, không PII');

  // ===== Hạng mục 1: thu hồi mềm =====
  const statsBefore = await call('GET', '/api/admin/stats', adminUser);
  const coursesBefore = await call('GET', '/api/courses', adminUser);
  const seatsBefore = coursesBefore.find((c: any) => c.id === course.id).schedules.find((s: any) => s.id === schedule.id).enrolledCount;
  assert.equal(seatsBefore, 2);
  assert.equal(await status(`/api/learn/courses/${course.id}`, asStudent), 200);

  await call('PUT', `/api/admin/users/${student.id}`, adminUser, { name: student.name, email: student.email, role: 'GUEST' });

  const me = await call('GET', '/api/auth/me', asGuest);
  assert.equal(me.role, 'GUEST');
  assert.equal(me.hasLmsAccess, false);
  assert.equal(me.studentCode, null);
  for (const path of [
    `/api/learn/courses/${course.id}`, '/api/my/exams', '/api/academic/my-assignments', `/api/academic/assignments/${assignment.id}`,
    `/api/exam-attempts/${attempt.id}`, '/api/my/grades', '/api/analytics/overview',
  ]) {
    assert.equal(await status(path, asGuest), 403, `${path} phải 403 với Khách`);
  }
  // Token cũ còn role HOC_VIEN nhưng đã bị thu hồi: vẫn bị chặn
  for (const path of [`/api/learn/courses/${course.id}`, `/api/academic/assignments/${assignment.id}`, `/api/exam-attempts/${attempt.id}`, '/api/my/grades']) {
    assert.equal(await status(path, asStudent), 403, `${path} phải 403 với token cũ`);
  }
  // Tài liệu / nội dung bài giảng: route /api/courses/:id/documents không tồn tại; kiểm tra curriculum & kho tài liệu.
  const curriculum = await call('GET', `/api/courses/${course.id}/curriculum`, asGuest);
  const lessonView = curriculum.ungroupedLessons.concat(...curriculum.chapters.map((c: any) => c.lessons)).find((l: any) => l.id === lesson.id);
  assert.equal(lessonView.locked, true);
  assert.equal(lessonView.videoUrl, null);
  assert.equal(lessonView.myProgress, null);
  const docs = await call('GET', '/api/documents', asGuest);
  assert.ok(!JSON.stringify(docs).includes('"fileUrl":"https://private'), 'kho tài liệu không lộ tệp riêng');

  const coursesAfter = await call('GET', '/api/courses', adminUser);
  const seatsAfter = coursesAfter.find((c: any) => c.id === course.id).schedules.find((s: any) => s.id === schedule.id).enrolledCount;
  assert.equal(seatsAfter, seatsBefore - 1, 'enrolledCount của lớp phải giảm');
  const statsAfter = await call('GET', '/api/admin/stats', adminUser);
  assert.equal(statsAfter.waitingClassCount, statsBefore.waitingClassCount - 1, 'waitingClassCount không còn tính người này');

  const count = async () => ({
    order: await db.courseOrder.count({ where: { userId: student.id } }),
    item: await db.courseOrderItem.findFirst({ where: { orderId: order.id } }),
    payment: await db.payment.count({ where: { orderId: order.id } }),
    progress: await db.lessonProgress.count({ where: { enrollmentId: enrollment.id } }),
    sessions: await db.sessionCompletion.count({ where: { userId: student.id } }),
    conflicts: await db.scheduleConflictRequest.count({ where: { userId: student.id } }),
    subs: await db.assignmentSubmission.count({ where: { userId: student.id } }),
    rubricScores: await db.submissionRubricScore.count({ where: { submissionId: submission.id } }),
    grades: await db.gradeHistory.count({ where: { submissionId: submission.id } }),
    attempts: await db.examAttempt.count({ where: { userId: student.id } }),
    answers: await db.attemptAnswer.count({ where: { attemptId: attempt.id } }),
    certs: await db.courseCertificate.count({ where: { userId: student.id } }),
  });
  const kept = await count();
  assert.deepEqual({ ...kept, item: undefined }, { order: 1, item: undefined, payment: 1, progress: 1, sessions: 1, conflicts: 1, subs: 1, rubricScores: 1, grades: 1, attempts: 2, answers: 1, certs: 1 });
  assert.ok(kept.item?.enrollmentId, 'CourseOrderItem.enrollmentId vẫn còn');
  const classRow = await db.classEnrollment.findFirstOrThrow({ where: { studentId: student.id } });
  assert.equal(classRow.status, 'REVOKED');
  assert.ok(await db.studentProfile.findUnique({ where: { userId: student.id } }), 'StudentProfile được giữ');
  const revoked = await db.enrollment.findMany({ where: { userId: student.id } });
  assert.equal(revoked.length, 2);
  for (const row of revoked) {
    assert.equal(row.accessStatus, 'REVOKED');
    assert.ok(row.revokedAt);
    assert.equal(row.revokedReason, 'ROLE_CHANGED_TO_GUEST');
    assert.equal(row.registeredScheduleId, null);
  }
  assert.ok(await db.activityLog.findFirst({ where: { action: 'USER_ACCESS_REVOKED', entityId: student.id } }), 'ActivityLog USER_ACCESS_REVOKED');
  pass('PUT users {role:GUEST}: chặn truy cập, bảo toàn 100% lịch sử');

  // ===== Kiểm tra giỏ hàng sau thu hồi mềm 1 khóa (học viên vẫn là HOC_VIEN có khóa khác -> alreadyEnrolled=false cho khóa đã thu hồi) =====
  // Guest không được tự đăng ký khóa qua giỏ (quy tắc TQ Academy: chỉ HOC_VIEN) -> 403
  assert.equal((await raw('GET', '/api/cart', asGuest)).status, 403);
  // Staff không thể sửa tiến độ legacy trên enrollment đã thu hồi
  assert.equal((await raw('PUT', '/api/enrollments/progress', adminUser, { courseId: course.id, userId: student.id, completedIndexes: [0] })).status, 409);
  pass('Chặn GUEST tự gọi GET /api/cart (403) & chặn PUT /api/enrollments/progress trên bản ghi đã thu hồi (409)');

  // ===== Bảo vệ xóa tài khoản (DELETE /api/admin/users/:id) =====
  const delBlocked = await raw('DELETE', `/api/admin/users/${student.id}`, adminUser);
  assert.equal(delBlocked.status, 409, 'Tài khoản Khách có lịch sử thanh toán/học tập phải bị chặn xóa 409');
  const delBody: any = await delBlocked.json();
  assert.equal(delBody.code, 'USER_HAS_PROTECTED_HISTORY');
  assert.ok(await db.user.findUnique({ where: { id: student.id } }), 'Tài khoản được giữ nguyên sau khi chặn xóa');
  assert.equal((await raw('DELETE', `/api/admin/users/${admin.id}`, adminUser)).status, 409, 'Không cho tự xóa tài khoản Admin đang đăng nhập');
  const cleanGuest = await actor('GUEST');
  assert.equal((await raw('DELETE', `/api/admin/users/${cleanGuest.id}`, adminUser)).status, 200, 'Tài khoản Khách sạch không có lịch sử vẫn xóa được');
  assert.equal(await db.user.findUnique({ where: { id: cleanGuest.id } }), null);
  pass('DELETE /api/admin/users/:id: chặn xóa tài khoản có lịch sử (409) & tự xóa, cho xóa Khách sạch');

  // ===== Cấp lại =====
  await call('POST', '/api/admin/enrollments', adminUser, { email: student.email, courseId: course.id });
  const reactivated = await db.enrollment.findUniqueOrThrow({ where: { courseId_userId: { courseId: course.id, userId: student.id } } });
  assert.equal(reactivated.id, enrollment.id, 'phải kích hoạt lại đúng bản ghi cũ');
  assert.equal(reactivated.accessStatus, 'ACTIVE');
  assert.equal(reactivated.revokedAt, null);
  assert.equal(reactivated.revokedReason, '');
  assert.equal(reactivated.registeredScheduleId, null, 'cấp lại không tự gán lại lớp cũ bỏ qua kiểm tra sĩ số');
  assert.ok(JSON.parse(reactivated.history).some((h: any) => h.action === 'REACTIVATED'));
  assert.equal((await db.enrollment.findUniqueOrThrow({ where: { id: enrollment2.id } })).accessStatus, 'REVOKED', 'khóa không được cấp lại vẫn bị thu hồi');
  const restored = await db.user.findUniqueOrThrow({ where: { id: student.id } });
  assert.equal(restored.role, 'HOC_VIEN');
  assert.equal(restored.studentCode, code, 'giữ nguyên mã 6 số');
  const regrantedUser = { id: student.id, role: 'HOC_VIEN' };
  const me2 = await call('GET', '/api/auth/me', regrantedUser);
  assert.equal(me2.hasLmsAccess, true);
  assert.equal(me2.studentCode, code);
  const learn = await call('GET', `/api/learn/courses/${course.id}`, regrantedUser);
  assert.equal(learn.stats.completedLessons, 1);
  const grades = await call('GET', '/api/my/grades', regrantedUser);
  assert.equal(grades.items.length, 1);
  assert.equal(grades.items[0].score, 9);
  assert.equal((await db.classEnrollment.findFirstOrThrow({ where: { studentId: student.id } })).status, 'REVOKED', 'ClassEnrollment cũ giữ trạng thái lịch sử REVOKED, không tự chiếm lại chỗ lớp cũ');
  pass('POST admin/enrollments: kích hoạt lại, khôi phục HOC_VIEN + mã 6 số + tiến độ + điểm (không tự chiếm chỗ lớp cũ)');

  // ===== Xếp lớp mới & Chuyển lớp sau khi cấp lại =====
  const scheduleFull = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp Đầy', code: `FULL-${tag}`, days: 'T3', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/g31-full', teacherId: teacher.id, maxStudents: 1, isPublished: true,
    },
  });
  const filler = await actor('HOC_VIEN');
  await db.enrollment.create({
    data: { courseId: course.id, userId: filler.id, completedCurriculumIndexes: '[]', registeredScheduleId: scheduleFull.id, registeredScheduleIds: JSON.stringify([scheduleFull.id]) },
  });
  const scheduleNew = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp Mới K17', code: `K17-${tag}`, days: 'T4', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/g31-k17', teacherId: teacher.id, maxStudents: 20, isPublished: true,
    },
  });
  // Gán vào lớp đầy phải trả 409
  assert.equal((await raw('POST', '/api/academic/assign-student', adminUser, { userId: student.id, courseId: course.id, scheduleIds: [scheduleFull.id], notifyEmail: false })).status, 409);
  // Gán vào lớp cũ còn chỗ rồi chuyển sang lớp mới K17
  await call('POST', '/api/academic/assign-student', adminUser, { userId: student.id, courseId: course.id, scheduleIds: [schedule.id], notifyEmail: false });
  const xfer = await call('POST', '/api/admin/schedules/transfer-student', adminUser, {
    userId: student.id, courseId: course.id, fromScheduleId: schedule.id, toScheduleId: scheduleNew.id, reason: 'Đổi ca sau cấp lại', notifyEmail: false,
  });
  assert.equal(xfer.enrollment.registeredScheduleId, scheduleNew.id);
  assert.equal(await db.classTransferLog.count({ where: { userId: student.id, toScheduleId: scheduleNew.id } }), 1);
  assert.equal(await db.lessonProgress.count({ where: { enrollmentId: enrollment.id } }), 1);
  assert.equal(await db.assignmentSubmission.count({ where: { userId: student.id } }), 1);
  assert.equal(await db.examAttempt.count({ where: { userId: student.id } }), 2);
  pass('Cấp lại → Xếp lớp (kiểm maxStudents) → Chuyển lớp (giữ nguyên toàn bộ điểm/bài/tiến độ/thi)');

  // ===== Đăng nhập đồng bộ Cookie SSO qua toàn bộ vòng đời (HOC_VIEN → GUEST → HOC_VIEN → Logout) =====
  await db.user.update({ where: { id: student.id }, data: { password: await bcrypt.hash('Password123!', 10) } });
  const loginRes = await fetch(`${t.origin}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: student.email, password: 'Password123!' }),
  });
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get('set-cookie') || '';
  const cookiePair = setCookie.split(';')[0];
  assert.ok(cookiePair.startsWith('tq_session='), 'Login phải phát cookie tq_session');
  const meCookie1: any = await (await fetch(`${t.origin}/api/auth/me`, { headers: { Cookie: cookiePair } })).json();
  assert.equal(meCookie1.role, 'HOC_VIEN');
  assert.equal(meCookie1.hasLmsAccess, true);
  // Chuyển sang GUEST bằng PUT /role: CÙNG cookie cũ lập tức mất quyền LMS (không chờ hết hạn token)
  await call('PUT', `/api/admin/users/${student.id}/role`, adminUser, { role: 'GUEST' });
  const meCookieDemoted: any = await (await fetch(`${t.origin}/api/auth/me`, { headers: { Cookie: cookiePair } })).json();
  assert.equal(meCookieDemoted.role, 'GUEST');
  assert.equal(meCookieDemoted.hasLmsAccess, false);
  assert.equal((await fetch(`${t.origin}/api/my/exams`, { headers: { Cookie: cookiePair } })).status, 403);
  // Cấp lại khóa: CÙNG cookie cũ lập tức khôi phục quyền LMS + mã HV cũ
  await call('POST', '/api/admin/enrollments', adminUser, { email: student.email, courseId: course.id });
  const meCookieRestored: any = await (await fetch(`${t.origin}/api/auth/me`, { headers: { Cookie: cookiePair } })).json();
  assert.equal(meCookieRestored.role, 'HOC_VIEN');
  assert.equal(meCookieRestored.hasLmsAccess, true);
  assert.equal(meCookieRestored.studentCode, code);
  // Handoff 2 domain + chống replay + Logout xóa cookie
  const handoff: any = await (await fetch(`${t.origin}/api/auth/handoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
    body: JSON.stringify({ targetPath: '/dashboard/exams' }),
  })).json();
  assert.ok(handoff.code, 'Sinh mã handoff 2 domain thành công bằng cookie');
  const ex1 = await fetch(`${t.origin}/api/auth/handoff/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: handoff.code }),
  });
  assert.equal(ex1.status, 200);
  assert.ok((ex1.headers.get('set-cookie') || '').includes('tq_session='));
  const exReplay = await fetch(`${t.origin}/api/auth/handoff/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: handoff.code }),
  });
  assert.ok(exReplay.status >= 400, 'Mã handoff dùng lại phải bị từ chối');
  const logoutRes = await fetch(`${t.origin}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookiePair } });
  assert.equal(logoutRes.status, 200);
  const logoutCookie = logoutRes.headers.get('set-cookie') || '';
  assert.ok(logoutCookie.includes('tq_session=;') && (logoutCookie.includes('Expires=Thu, 01 Jan 1970') || logoutCookie.includes('Max-Age=0')), `logout cookie phải xóa phiên: ${logoutCookie}`);
  pass('Đăng nhập đồng bộ Cookie SSO: cập nhật quyền tức thì khi hạ GUEST/cấp lại, handoff chống replay & logout xóa cookie');

  // ===== Thu hồi qua DELETE enrollment =====
  await call('DELETE', `/api/admin/enrollments/${course.id}/${student.id}`, adminUser);
  assert.equal((await db.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).accessStatus, 'REVOKED');
  assert.equal(await db.lessonProgress.count({ where: { enrollmentId: enrollment.id } }), 1, 'DELETE không xóa tiến độ');
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: student.id } })).role, 'GUEST');
  assert.ok(await db.studentProfile.findUnique({ where: { userId: student.id } }));
  pass('DELETE admin/enrollments/:courseId/:userId: thu hồi mềm');

  console.log = console.info;
  process.stdout.write('ALL LMS31 GUEST REVOCATION TESTS PASSED\n');
} finally {
  await t.close();
}
