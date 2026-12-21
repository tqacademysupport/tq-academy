import assert from 'node:assert/strict';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms3:g8g9 (trên bản sao tạm của dev.db)
const t = await bootLms3('lms3g89');
const { db, call, raw, actor, pass } = t;

const DAY = 86400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const vnDay = (days: number) => new Date(Date.now() + 7 * 3600_000 - days * DAY).toISOString().slice(0, 10);
const mkCourse = (title: string, owner: { id: string; name: string }) => db.course.create({
  data: {
    title, instructor: owner.name, instructorId: owner.id, type: 'single', deliveryMode: 'BLENDED', tag: 'g89', tagColor: '',
    originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]',
  },
});
const mkClass = (courseId: string, code: string, teacherId: string) => db.schedule.create({
  data: { courseId, name: `Lớp ${code}`, code, days: 'T2', time: '19:00 - 20:30', meetLink: 'https://meet.google.com/g89-test', teacherId, maxStudents: 60, isPublished: true },
});
const enroll = (courseId: string, userId: string, scheduleId: string) => db.enrollment.create({
  data: { courseId, userId, completedCurriculumIndexes: '[]', registeredScheduleId: scheduleId, registeredScheduleIds: JSON.stringify([scheduleId]) },
});
const attend = (scheduleId: string, userId: string, sessionDate: string, status: string) =>
  db.sessionAttendance.create({ data: { scheduleId, userId, sessionDate, status } });
const mkAssignment = (course: { id: string }, scheduleId: string, title: string, dueAt: Date) =>
  db.classAssignment.create({ data: { courseId: course.id, scheduleId, title, dueAt, maxScore: 10 } });
const submit = (assignmentId: string, userId: string, scheduleId: string, o: Record<string, unknown>) =>
  db.assignmentSubmission.create({ data: { assignmentId, userId, scheduleId, ...o } as any });
const lesson = (courseId: string, orderNo: number) => db.lesson.create({ data: { courseId, title: `Bài ${orderNo}`, orderNo, status: 'PUBLISHED' } });
const progress = (enrollmentId: string, lessonId: string) =>
  db.lessonProgress.create({ data: { enrollmentId, lessonId, status: 'COMPLETED', progress: 100, completedAt: new Date() } });
const mkExam = (courseId: string, title: string, scheduleId: string | null = null) => db.exam.create({
  data: { courseId, title, durationMinutes: 30, status: 'PUBLISHED', passingScore: 5, scheduleId, releasePolicy: 'IMMEDIATE' },
});
const attempt = (examId: string, userId: string, passed: boolean) => db.examAttempt.create({
  data: { examId, userId, attemptNo: 1, status: 'SUBMITTED', submittedAt: new Date(), score: passed ? 8 : 2, passed, gradingStatus: 'AUTO_GRADED' },
});

try {
  const [admin, instrA, instrB, instrD, s1, s2, s3, sc] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor(), actor(), actor(), actor(),
  ]);
  await db.user.update({ where: { id: s2.id }, data: { name: '=HYPERLINK("http://x")' } });

  // =====================================================================
  // G9 — bộ seed TÍNH TAY
  // =====================================================================
  const courseA = await mkCourse('Khóa A G9', instrA);
  const courseB = await mkCourse('Khóa B G9', instrB);
  const courseC = await mkCourse('Khóa C G9', instrB);
  const A1 = await mkClass(courseA.id, 'A1', instrA.id);
  const A2 = await mkClass(courseA.id, 'A2', instrA.id);
  const B1 = await mkClass(courseB.id, 'B1', instrB.id);
  const C1 = await mkClass(courseC.id, 'C1', instrB.id);
  const eS1 = await enroll(courseA.id, s1.id, A1.id);
  const eS2 = await enroll(courseA.id, s2.id, A1.id);
  await enroll(courseA.id, s3.id, A2.id);
  await enroll(courseC.id, sc.id, C1.id);
  const [L1, L2] = [await lesson(courseA.id, 1), await lesson(courseA.id, 2)];
  await progress(eS1.id, L1.id); await progress(eS1.id, L2.id); await progress(eS2.id, L1.id); // 3/6 = 50%

  // Chuyên cần lớp A1: s1 2/2 có mặt, s2 1/2 -> 3/4 = 75%. Bản ghi cũ 60 ngày trước: s1 ABSENT (chỉ vào khi days>=90)
  await attend(A1.id, s1.id, vnDay(1), 'PRESENT'); await attend(A1.id, s1.id, vnDay(2), 'LATE');
  await attend(A1.id, s2.id, vnDay(1), 'PRESENT'); await attend(A1.id, s2.id, vnDay(2), 'ABSENT');
  await attend(A1.id, s1.id, vnDay(60), 'ABSENT');
  await attend(A2.id, s3.id, vnDay(1), 'EXCUSED'); // EXCUSED không tính vào mẫu số

  const ass1 = await mkAssignment(courseA, A1.id, 'BT1', ago(3));
  const ass2 = await mkAssignment(courseA, A1.id, 'BT2', ago(2));
  await mkAssignment(courseA, A1.id, 'BT3 chưa đến hạn', new Date(Date.now() + 3 * DAY));
  const ass4 = await mkAssignment(courseA, A2.id, 'BT4', ago(2));
  await submit(ass1.id, s1.id, A1.id, { status: 'GRADED', score: 0, maxScore: 10, submittedAt: ago(4) });   // 0 điểm đã công bố
  await submit(ass2.id, s1.id, A1.id, { status: 'GRADED', score: 8, maxScore: 10, submittedAt: ago(3) });   // 8 điểm
  await submit(ass1.id, s2.id, A1.id, { status: 'LATE', score: 9, maxScore: 10, isDraftGrade: true, submittedAt: ago(1) }); // nháp + nộp muộn
  await submit(ass4.id, s3.id, A2.id, { status: 'GRADED', score: 10, maxScore: 10, submittedAt: ago(3) });

  const exam = await mkExam(courseA.id, 'Đề A1', A1.id);
  const q1 = await db.question.create({ data: { bankKey: `g89-q1-${Date.now()}`, type: 'SINGLE_CHOICE', prompt: 'Câu 1 dễ hơn' } });
  const q2 = await db.question.create({ data: { bankKey: `g89-q2-${Date.now()}`, type: 'SINGLE_CHOICE', prompt: 'Câu 2 khó nhất' } });
  const at1 = await attempt(exam.id, s1.id, true);
  const at2 = await attempt(exam.id, s2.id, false);
  await db.attemptAnswer.createMany({ data: [
    { attemptId: at1.id, questionId: q1.id, isCorrect: true }, { attemptId: at1.id, questionId: q2.id, isCorrect: false },
    { attemptId: at2.id, questionId: q1.id, isCorrect: false }, { attemptId: at2.id, questionId: q2.id, isCorrect: false },
  ] });

  // Khóa C: giá trị 0 THẬT (chuyên cần 0/1, điểm 0 đã công bố), không có đề thi -> examPassRate null
  await attend(C1.id, sc.id, vnDay(1), 'ABSENT');
  const assC = await mkAssignment(courseC, C1.id, 'BT C', ago(2));
  await submit(assC.id, sc.id, C1.id, { status: 'GRADED', score: 0, maxScore: 10, submittedAt: ago(3) });

  const ov = (user: any, qs = '', expect = 200) => call('GET', `/api/analytics/overview${qs}`, user, undefined, expect);

  // ---- G9-01: số liệu admin theo lớp A1 (tính tay)
  const a1 = await ov(admin, `?courseId=${courseA.id}&scheduleId=${A1.id}`);
  assert.equal(a1.role, 'ADMIN');
  assert.ok(a1.computedAt);
  assert.equal(a1.kpis.attendanceRate, 75); assert.equal(a1.kpis.attendedCount, 3); assert.equal(a1.kpis.totalAttendanceRecords, 4);
  assert.equal(a1.kpis.totalSubmissions, 3); assert.equal(a1.kpis.onTimeSubmissions, 2); assert.equal(a1.kpis.onTimeSubmissionRate, 66.67);
  assert.equal(a1.kpis.averageScore10, 4); assert.equal(a1.kpis.gradedSubmissionsCount, 2); assert.equal(a1.kpis.ungradedSubmissionsCount, 1);
  assert.equal(a1.kpis.completedLessons, 3); assert.equal(a1.kpis.totalExpectedLessons, 4); assert.equal(a1.kpis.lessonCompletionRate, 75);
  assert.equal(a1.kpis.releasedExamAttempts, 2); assert.equal(a1.kpis.passedExamAttempts, 1); assert.equal(a1.kpis.examPassRate, 50);
  assert.equal(a1.kpis.activeLearners, 2);
  assert.equal(a1.hardestQuestions[0].questionId, q2.id);
  assert.equal(a1.hardestQuestions[0].correctRate, 0);
  assert.equal(a1.hardestQuestions[0].attempts, 2);
  assert.equal(a1.hardestQuestions[1].correctRate, 50);
  const risk = a1.atRiskLearners.map((r: any) => r.userId).sort();
  assert.deepEqual(risk, [s1.id, s2.id].sort()); // s1: điểm TB 4 < 5; s2: chuyên cần 50% < 70
  const r2 = a1.atRiskLearners.find((r: any) => r.userId === s2.id);
  assert.equal(r2.attendanceRate, 50); assert.equal(r2.averageScore10, null); assert.equal(r2.overdueCount, 1);
  assert.ok(a1.availableCourses.length >= 3 && a1.availableSchedules.some((s: any) => s.id === A2.id));
  pass('G9-01 KPI lớp A1 khớp số tính tay (75% / 66.67% / TB 4.0 tách 1 bài chưa công bố / 50% / câu khó 0%)');

  // ---- G9-02: đổi bộ lọc đổi đúng mẫu số
  const allA = await ov(admin, `?courseId=${courseA.id}`);
  assert.equal(allA.kpis.totalSubmissions, 4); assert.equal(allA.kpis.onTimeSubmissionRate, 75);
  assert.equal(allA.kpis.averageScore10, 6); assert.equal(allA.kpis.gradedSubmissionsCount, 3); assert.equal(allA.kpis.ungradedSubmissionsCount, 1);
  assert.equal(allA.kpis.totalExpectedLessons, 6); assert.equal(allA.kpis.lessonCompletionRate, 50);
  assert.equal(allA.kpis.activeLearners, 3);
  const a2 = await ov(admin, `?scheduleId=${A2.id}`);
  assert.equal(a2.kpis.averageScore10, 10); assert.equal(a2.kpis.totalSubmissions, 1); assert.equal(a2.kpis.onTimeSubmissionRate, 100);
  assert.equal(a2.kpis.attendanceRate, null); assert.equal(a2.kpis.totalAttendanceRecords, 0); // EXCUSED không vào mẫu số -> null, không phải 0
  assert.equal(a2.kpis.examPassRate, null);
  const d90 = await ov(admin, `?scheduleId=${A1.id}&days=90`);
  assert.equal(d90.kpis.totalAttendanceRecords, 5); assert.equal(d90.kpis.attendanceRate, 60);
  assert.equal(d90.filters.days, 90);
  assert.equal((await ov(admin, '?days=9999')).filters.days, 365);
  pass('G9-02 Bộ lọc courseId / scheduleId / days đổi mẫu số đúng; clamp days 1..365');

  // ---- G9-03: giá trị 0 thật vs null
  const c = await ov(admin, `?courseId=${courseC.id}`);
  assert.equal(c.kpis.attendanceRate, 0); assert.equal(c.kpis.attendedCount, 0); assert.equal(c.kpis.totalAttendanceRecords, 1);
  assert.equal(c.kpis.averageScore10, 0); assert.equal(c.kpis.gradedSubmissionsCount, 1);
  assert.equal(c.kpis.onTimeSubmissionRate, 100);
  assert.equal(c.kpis.examPassRate, null); assert.equal(c.kpis.releasedExamAttempts, 0);
  assert.equal(c.kpis.lessonCompletionRate, null); // khóa C chưa có bài học
  const empty = await ov(instrB, `?courseId=${courseB.id}`); // khóa B không có học viên nào
  assert.equal(empty.kpis.attendanceRate, null); assert.equal(empty.kpis.averageScore10, null); assert.equal(empty.kpis.activeLearners, 0);
  assert.deepEqual(empty.atRiskLearners, []);
  pass('G9-03 Tôn trọng 0 thật (0%, điểm 0) và trả null khi mẫu số = 0');

  // ---- G9-04: phân quyền 3 vai trò + CSV
  const ia = await ov(instrA);
  assert.equal(ia.role, 'INSTRUCTOR');
  assert.deepEqual(ia.availableCourses.map((x: any) => x.id), [courseA.id]);
  assert.equal(ia.kpis.totalSubmissions, 4);
  await ov(instrA, `?courseId=${courseB.id}`, 403);
  await ov(instrA, `?scheduleId=${B1.id}`, 403);
  await ov(instrB, `?scheduleId=${A1.id}`, 403);
  const st = await ov(s1);
  assert.equal(st.role, 'HOC_VIEN');
  assert.equal(st.kpis.totalAttendanceRecords, 2); assert.equal(st.kpis.attendanceRate, 100);
  assert.equal(st.kpis.totalSubmissions, 2); assert.equal(st.kpis.averageScore10, 4); assert.equal(st.kpis.ungradedSubmissionsCount, 0);
  assert.equal(st.kpis.lessonCompletionRate, 100); assert.equal(st.kpis.activeLearners, 1);
  assert.deepEqual(st.hardestQuestions, []); assert.deepEqual(st.atRiskLearners, []);
  assert.deepEqual(st.availableCourses.map((x: any) => x.id), [courseA.id]);
  await ov(s1, `?scheduleId=${A2.id}`, 403);
  await ov(s1, `?courseId=${courseB.id}`, 403);
  await call('GET', '/api/analytics/overview', null, undefined, 401);

  const csvRes = await raw('GET', `/api/analytics/export?courseId=${courseA.id}&scheduleId=${A1.id}`, admin);
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get('content-type') || '', /text\/csv/);
  const bytes = new Uint8Array(await csvRes.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xEF, 0xBB, 0xBF], 'CSV phải có UTF-8 BOM');
  const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  assert.ok(csv.includes('Tỷ lệ chuyên cần (%),75,3,4'), csv);
  assert.ok(csv.includes('Tỷ lệ nộp đúng hạn (%),66.67,2,3'), csv);
  assert.ok(csv.includes('Điểm trung bình (thang 10),4,,2'), csv);
  assert.ok(csv.includes("'=HYPERLINK"), 'CSV phải chặn formula injection');
  assert.ok(!/(^|\n)=HYPERLINK/.test(csv));
  assert.equal((await raw('GET', '/api/analytics/export', s1)).status, 403);
  assert.equal((await raw('GET', `/api/analytics/export?courseId=${courseB.id}`, instrA)).status, 403);
  assert.equal((await raw('GET', '/api/analytics/export', instrA)).status, 200);
  pass('G9-04 Instructor chỉ thấy lớp mình (403 lớp khác), học viên chỉ số của mình, CSV có BOM, khớp tổng và chống injection');

  // =====================================================================
  // G8 — completionRule & chứng chỉ
  // =====================================================================
  const courseD = await mkCourse('Khóa D G8', instrD);
  const D1 = await mkClass(courseD.id, 'D1', instrD.id);
  const [dL1, dL2] = [await lesson(courseD.id, 1), await lesson(courseD.id, 2)];
  const [sd1, sd2, sd3] = await Promise.all([actor(), actor(), actor()]);
  const eD1 = await enroll(courseD.id, sd1.id, D1.id);
  const eD2 = await enroll(courseD.id, sd2.id, D1.id);
  await enroll(courseD.id, sd3.id, D1.id);
  const otherExam = await mkExam(courseA.id, 'Đề khóa khác');
  const examD = await mkExam(courseD.id, 'Đề bắt buộc D');

  // Khóa chưa cấu hình: giữ quy tắc Step 8 (100% bài học)
  const g0 = await call('GET', `/api/admin/courses/${courseD.id}/completion-rule`, instrD);
  assert.equal(g0.configured, false);
  let comp = await call('GET', `/api/my/completion/${courseD.id}`, sd1);
  assert.equal(comp.configured, false); assert.equal(comp.eligible, false);
  await progress(eD1.id, dL1.id);
  let inc = await call('POST', '/api/my/certificates/issue', sd1, { courseId: courseD.id }, 400);
  assert.equal(inc.code, 'INCOMPLETE_COURSE');
  await progress(eD1.id, dL2.id);
  comp = await call('GET', `/api/my/completion/${courseD.id}`, sd1);
  assert.equal(comp.eligible, true); assert.equal(comp.configured, false);
  const legacyCert = await call('POST', '/api/my/certificates/issue', sd1, { courseId: courseD.id }, 201);
  assert.equal(legacyCert.certificate.status, 'ISSUED');
  assert.equal((await call('POST', '/api/my/certificates/issue', sd1, { courseId: courseD.id })).alreadyIssued, true);
  pass('G8-03 Khóa chưa cấu hình rule: giữ nguyên quy tắc Step 8 (100% bài học, INCOMPLETE_COURSE)');

  // Validate PUT rule
  const ruleUrl = `/api/admin/courses/${courseD.id}/completion-rule`;
  await call('PUT', ruleUrl, instrD, { minLessonPercent: 150 }, 400);
  await call('PUT', ruleUrl, instrD, { minAverageScore: 11 }, 400);
  await call('PUT', ruleUrl, instrD, { minAttendancePercent: -1 }, 400);
  await call('PUT', ruleUrl, instrD, { requiredExamIds: [otherExam.id] }, 400);
  await call('PUT', ruleUrl, instrA, { minLessonPercent: 50 }, 403);
  await call('PUT', ruleUrl, sd1, { minLessonPercent: 50 }, 403);
  const saved = await call('PUT', ruleUrl, instrD, { minLessonPercent: 50, minAttendancePercent: 75, minAverageScore: 6, requiredExamIds: [examD.id] });
  assert.equal(saved.success, true); assert.equal(saved.configured, true); assert.equal(saved.rule.minAttendancePercent, 75);
  assert.deepEqual((await call('GET', ruleUrl, admin)).rule.requiredExamIds, [examD.id]);
  pass('G8-01 Lưu/đọc completionRule, validate % 0..100, điểm 0..10, đề phải thuộc khóa, phân quyền');

  // sd2: đạt mỗi tiêu chí lesson 50% -> thiếu 3 tiêu chí còn lại
  await progress(eD2.id, dL1.id);
  await attend(D1.id, sd2.id, vnDay(1), 'PRESENT'); await attend(D1.id, sd2.id, vnDay(2), 'ABSENT');
  comp = await call('GET', `/api/my/completion/${courseD.id}`, sd2);
  assert.equal(comp.configured, true); assert.equal(comp.eligible, false);
  assert.equal(comp.metrics.lessonPercent, 50); assert.equal(comp.metrics.attendancePercent, 50);
  assert.equal(comp.metrics.averageScore10, null); assert.equal(comp.metrics.requiredExamsTotalCount, 1);
  assert.deepEqual(comp.criteria.map((x: any) => x.passed), [true, false, false, false]);
  assert.equal(comp.missingReasons.length, 3);
  assert.equal(comp.certificate, null);
  const blocked = await call('POST', '/api/my/certificates/issue', sd2, { courseId: courseD.id }, 400);
  assert.equal(blocked.code, 'COMPLETION_CRITERIA_NOT_MET'); assert.equal(blocked.missingReasons.length, 3);
  assert.equal(await db.courseCertificate.count({ where: { userId: sd2.id } }), 0);
  pass('G8-04 Báo thiếu từng tiêu chí và chặn cấp chứng chỉ với COMPLETION_CRITERIA_NOT_MET');

  // Hoàn thành dần từng tiêu chí
  await attend(D1.id, sd2.id, vnDay(3), 'PRESENT'); await attend(D1.id, sd2.id, vnDay(4), 'PRESENT'); // 3/4 = 75%
  comp = await call('GET', `/api/my/completion/${courseD.id}`, sd2);
  assert.deepEqual(comp.criteria.map((x: any) => x.passed), [true, true, false, false]);
  const assD = await mkAssignment(courseD, D1.id, 'BT D', ago(2));
  await submit(assD.id, sd2.id, D1.id, { status: 'GRADED', score: 5, maxScore: 10, isDraftGrade: true, submittedAt: ago(3) });
  comp = await call('GET', `/api/my/completion/${courseD.id}`, sd2);
  assert.equal(comp.metrics.averageScore10, null, 'điểm nháp không được tính');
  await db.assignmentSubmission.updateMany({ where: { userId: sd2.id }, data: { isDraftGrade: false, score: 8 } });
  comp = await call('GET', `/api/my/completion/${courseD.id}`, sd2);
  assert.equal(comp.metrics.averageScore10, 8);
  assert.deepEqual(comp.criteria.map((x: any) => x.passed), [true, true, true, false]);
  await call('POST', '/api/my/certificates/issue', sd2, { courseId: courseD.id }, 400);
  await db.examAttempt.create({ data: { examId: examD.id, userId: sd2.id, attemptNo: 1, status: 'SUBMITTED', submittedAt: new Date(), score: 9, passed: true, gradingStatus: 'PENDING_MANUAL' } });
  assert.equal((await call('GET', `/api/my/completion/${courseD.id}`, sd2)).eligible, false, 'đề chưa công bố điểm thì chưa tính đạt');
  await db.examAttempt.updateMany({ where: { userId: sd2.id, examId: examD.id }, data: { gradingStatus: 'RELEASED' } });
  comp = await call('GET', `/api/my/completion/${courseD.id}`, sd2);
  assert.equal(comp.eligible, true); assert.deepEqual(comp.missingReasons, []); assert.deepEqual(comp.metrics.passedExamIds, [examD.id]);
  const issued = await call('POST', '/api/my/certificates/issue', sd2, { courseId: courseD.id }, 201);
  const again = await call('POST', '/api/my/certificates/issue', sd2, { courseId: courseD.id });
  assert.equal(again.alreadyIssued, true); assert.equal(again.certificate.id, issued.certificate.id);
  assert.equal(await db.courseCertificate.count({ where: { userId: sd2.id, courseId: courseD.id } }), 1);
  comp = await call('GET', `/api/my/completion/${courseD.id}`, sd2);
  assert.equal(comp.certificate.code, issued.certificate.code);
  const list = await call('GET', '/api/my/certificates', sd2);
  assert.equal(list.courses.find((x: any) => x.courseId === courseD.id).eligible, true);
  pass('G8-05 Đủ tiêu chí (kể cả đề đã công bố) -> cấp chứng chỉ, gọi lặp không cấp trùng');

  // Quyền xem + xóa rule
  await call('GET', `/api/my/completion/${courseA.id}`, sd3, undefined, 403);
  assert.equal((await call('GET', `/api/my/completion/${courseD.id}`, admin)).eligible, false);
  const cleared = await call('PUT', ruleUrl, instrD, { minLessonPercent: null, minAttendancePercent: '', requiredExamIds: [] });
  assert.equal(cleared.configured, false);
  assert.equal((await db.course.findUnique({ where: { id: courseD.id } }))!.completionRule, '');
  pass('G8-06 Học viên chưa ghi danh bị 403, admin xem thử được, xóa rule trả configured:false');
} finally {
  await t.close();
}
process.exit(0);
