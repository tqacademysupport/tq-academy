import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

/**
 * Tạo bản sao SQLite cô lập trong thư mục tạm (%TEMP%/tq-lms3-qa.db) có đủ dữ liệu mẫu 3 vai trò
 * để kiểm thử giao diện cục bộ G11 mà KHÔNG BAO GIỜ chạm vào dev.db hay database production.
 */
const backendDir = fileURLToPath(new URL('../', import.meta.url));
const sourceDb = join(backendDir, 'prisma', 'dev.db');
const targetDb = process.env.QA_DB_PATH || join(tmpdir(), 'tq-lms3-qa.db');

execFileSync('python', ['-I', '-c', [
  'import pathlib, sqlite3, sys',
  'source = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True)',
  'target = sqlite3.connect(sys.argv[2])',
  'source.backup(target)',
  'target.commit()',
  'for sql in [',
  '  "ALTER TABLE Enrollment ADD COLUMN accessStatus TEXT NOT NULL DEFAULT \'ACTIVE\'",',
  '  "ALTER TABLE Enrollment ADD COLUMN revokedAt DATETIME",',
  '  "ALTER TABLE Enrollment ADD COLUMN revokedReason TEXT NOT NULL DEFAULT \'\'",',
  '  "CREATE INDEX IF NOT EXISTS Enrollment_userId_accessStatus_idx ON Enrollment(userId, accessStatus)",',
  '  "CREATE INDEX IF NOT EXISTS Enrollment_courseId_accessStatus_idx ON Enrollment(courseId, accessStatus)",',
  ']:',
  '  try: target.execute(sql)',
  '  except sqlite3.OperationalError: pass',
  'target.commit(); target.close(); source.close()',
].join('\n'), resolve(sourceDb), resolve(targetDb)], { stdio: 'inherit' });

const db = new PrismaClient({ datasourceUrl: 'file:' + targetDb.replaceAll('\\', '/') });

async function main() {
  const pwAdmin = await bcrypt.hash('QaAdmin123!', 10);
  const pwTeacher = await bcrypt.hash('QaTeacher123!', 10);
  const pwStudent = await bcrypt.hash('QaStudent123!', 10);

  const admin = await db.user.upsert({
    where: { email: 'admin.qa@tqacademy.click' },
    update: { name: 'Admin QA TQ Academy', role: 'ADMIN', password: pwAdmin, isEmailVerified: true },
    create: { name: 'Admin QA TQ Academy', email: 'admin.qa@tqacademy.click', role: 'ADMIN', password: pwAdmin, isEmailVerified: true },
  });
  const teacher = await db.user.upsert({
    where: { email: 'teacher.qa@tqacademy.click' },
    update: { name: 'Giảng viên Minh Quân', role: 'INSTRUCTOR', password: pwTeacher, isEmailVerified: true },
    create: { name: 'Giảng viên Minh Quân', email: 'teacher.qa@tqacademy.click', role: 'INSTRUCTOR', password: pwTeacher, isEmailVerified: true },
  });
  const student = await db.user.upsert({
    where: { email: 'student.qa@tqacademy.click' },
    update: { name: 'Học viên Hoàng Anh', role: 'HOC_VIEN', studentCode: '300001', password: pwStudent, isEmailVerified: true },
    create: { name: 'Học viên Hoàng Anh', email: 'student.qa@tqacademy.click', role: 'HOC_VIEN', studentCode: '300001', password: pwStudent, isEmailVerified: true },
  });
  await db.studentProfile.upsert({
    where: { userId: student.id },
    update: { studentCode: '300001' },
    create: { userId: student.id, studentCode: '300001' },
  });
  const studentPending = await db.user.upsert({
    where: { email: 'pending.qa@tqacademy.click' },
    update: { name: 'Học viên Chờ Xếp Lớp', role: 'HOC_VIEN', studentCode: '300002', password: pwStudent, isEmailVerified: true },
    create: { name: 'Học viên Chờ Xếp Lớp', email: 'pending.qa@tqacademy.click', role: 'HOC_VIEN', studentCode: '300002', password: pwStudent, isEmailVerified: true },
  });
  await db.studentProfile.upsert({
    where: { userId: studentPending.id },
    update: { studentCode: '300002' },
    create: { userId: studentPending.id, studentCode: '300002' },
  });

  const course = await db.course.create({
    data: {
      title: 'Thực chiến Quảng cáo & Tăng trưởng (LMS 3.0 QA)',
      instructor: teacher.name,
      instructorId: teacher.id,
      type: 'single',
      deliveryMode: 'BLENDED',
      tag: 'Thực chiến',
      tagColor: '#0A54C2',
      originalPrice: 3500000,
      salePrice: 2490000,
      status: 'active',
      thumbnail: '',
      curriculum: '[]',
    },
  });

  const schedule = await db.schedule.create({
    data: {
      courseId: course.id,
      code: 'ADS-K15',
      name: 'Ca Tối 2-4-6 (K15)',
      days: 'Thứ 2, Thứ 4, Thứ 6',
      time: '19:30 - 21:30',
      meetLink: 'https://meet.google.com/tqa-k15-live',
      teacherId: teacher.id,
      maxStudents: 25,
      isPublished: true,
    },
  });

  const enr = await db.enrollment.create({
    data: {
      courseId: course.id,
      userId: student.id,
      completedCurriculumIndexes: '[]',
      registeredScheduleId: schedule.id,
      registeredScheduleIds: JSON.stringify([schedule.id]),
    },
  });
  // Second student enrolled but unassigned -> populates Admin KPI "Chờ xếp lớp"
  await db.enrollment.create({
    data: {
      courseId: course.id,
      userId: studentPending.id,
      completedCurriculumIndexes: '[]',
    },
  });

  const chapter = await db.chapter.create({
    data: { courseId: course.id, title: 'Chương 1: Nền tảng triển khai', orderNo: 1 },
  });
  const lesson1 = await db.lesson.create({
    data: {
      courseId: course.id, chapterId: chapter.id, title: 'Bài 1: Cấu trúc chiến dịch & đo lường ROAS', orderNo: 1,
      status: 'PUBLISHED', summary: 'Cách thiết lập tài khoản quảng cáo, pixel chuyển đổi và đọc chỉ số ROAS.',
      content: '<p>Chỉ số ROAS được tính bằng Doanh thu chia cho Chi phí quảng cáo. Giai đoạn đầu nên thử nghiệm 3 nhóm nội dung để tìm nhóm hiệu quả nhất.</p>',
    },
  });
  const lesson2 = await db.lesson.create({
    data: {
      courseId: course.id, chapterId: chapter.id, title: 'Bài 2: Tối ưu ngân sách và báo cáo tuần', orderNo: 2,
      status: 'PUBLISHED', summary: 'Quy trình đánh giá nhóm quảng cáo sau 72 giờ và mở rộng ngân sách an toàn.',
      content: '<p>Không tăng ngân sách quá 30% mỗi lần để tránh làm hệ thống phân phối học lại.</p>',
    },
  });
  await db.lessonProgress.create({
    data: { enrollmentId: enr.id, lessonId: lesson1.id, status: 'COMPLETED', progress: 100, lastPositionSec: 320, completedAt: new Date() },
  });
  await db.lessonProgress.create({
    data: { enrollmentId: enr.id, lessonId: lesson2.id, status: 'IN_PROGRESS', progress: 45, lastPositionSec: 135 },
  });

  // Attendance + Today's ClassSession (for Admin Command Center "Lịch học hôm nay")
  const todayStr = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  await db.sessionAttendance.create({
    data: { scheduleId: schedule.id, userId: student.id, sessionDate: todayStr, status: 'PRESENT' },
  });
  await db.classSession.create({
    data: {
      scheduleId: schedule.id,
      sessionNumber: 1,
      title: 'Buổi 1: Cấu trúc chiến dịch & đo lường ROAS',
      sessionDate: todayStr,
      startTime: '19:30',
      endTime: '21:30',
      meetLink: 'https://meet.google.com/tqa-k15-live',
      status: 'SCHEDULED',
    },
  });

  // Rubric + Assignments + Graded & Pending submissions
  const rubric = await db.rubric.create({
    data: {
      courseId: course.id, title: 'Rubric Kế hoạch Chiến dịch (10đ)', description: 'Đánh giá cấu trúc mục tiêu, đối tượng và dự toán ngân sách.',
      maxPoints: 10, createdById: teacher.id,
      criteria: {
        create: [
          { title: 'Cấu trúc chiến dịch & mục tiêu', description: 'Chọn đúng mục tiêu chuyển đổi và phân tầng phễu', maxPoints: 5, weight: 1, orderNo: 1, levels: JSON.stringify([{ label: 'Xuất sắc', points: 5 }, { label: 'Đạt', points: 3.5 }]) },
          { title: 'Dự toán ngân sách & KPI', description: 'Có kế hoạch phân bổ ngân sách test rõ ràng', maxPoints: 3, weight: 1, orderNo: 2, levels: JSON.stringify([{ label: 'Xuất sắc', points: 3 }]) },
          { title: 'Trình bày & minh chứng', description: 'Bố cục mạch lạc, đủ ảnh chụp cấu hình', maxPoints: 2, weight: 1, orderNo: 3, levels: JSON.stringify([{ label: 'Xuất sắc', points: 2 }]) },
        ],
      },
    },
    include: { criteria: { orderBy: { orderNo: 'asc' } } },
  });

  const asg1 = await db.classAssignment.create({
    data: {
      courseId: course.id, scheduleId: schedule.id, title: 'Bài tập 1: Lập kế hoạch chiến dịch tuần 1',
      description: 'Nộp bản kế hoạch chiến dịch gồm 3 nhóm đối tượng và ngân sách thử nghiệm.',
      dueAt: new Date(Date.now() + 2 * 86400_000), rubricId: rubric.id, maxScore: 10, weight: 2, maxAttempts: 3, status: 'PUBLISHED',
    },
  });
  const sub1 = await db.assignmentSubmission.create({
    data: {
      assignmentId: asg1.id, userId: student.id, scheduleId: schedule.id,
      contentText: 'Kế hoạch chiến dịch gồm 3 nhóm nội dung video ngắn, ngân sách thử nghiệm 500k/ngày và mục tiêu ROAS >= 3.0.',
      submissionUrl: 'https://docs.google.com/document/d/tq-qa-plan-v1',
      status: 'GRADED', score: 8.75, maxScore: 10, grade: '8.75/10',
      feedback: 'Cấu trúc chiến dịch chặt chẽ, nên bổ sung thêm kịch bản remarketing sau 7 ngày.',
      gradedById: teacher.id, gradedAt: new Date(), isDraftGrade: false, version: 1,
    },
  });
  await db.submissionRubricScore.createMany({
    data: [
      { submissionId: sub1.id, criterionId: rubric.criteria[0].id, points: 4.5, comment: 'Phân tầng mục tiêu rất rõ', gradedById: teacher.id },
      { submissionId: sub1.id, criterionId: rubric.criteria[1].id, points: 2.5, comment: 'Dự toán hợp lý, thiếu dự phòng', gradedById: teacher.id },
      { submissionId: sub1.id, criterionId: rubric.criteria[2].id, points: 1.75, comment: 'Trình bày sạch đẹp', gradedById: teacher.id },
    ],
  });

  const asg2 = await db.classAssignment.create({
    data: {
      courseId: course.id, scheduleId: schedule.id, title: 'Bài tập 2: Phân tích báo cáo chuyển đổi',
      description: 'Nộp phân tích 3 chỉ số CTR, CPA, ROAS từ tài khoản mẫu.',
      dueAt: new Date(Date.now() + 4 * 86400_000), rubricId: rubric.id, maxScore: 10, weight: 1, maxAttempts: 2, status: 'PUBLISHED',
    },
  });
  await db.assignmentSubmission.create({
    data: {
      assignmentId: asg2.id, userId: student.id, scheduleId: schedule.id,
      contentText: 'CTR đạt 2.4%, CPA giảm 18% sau khi tắt nhóm quảng cáo hiệu suất thấp.',
      status: 'SUBMITTED', version: 1,
    },
  });

  // Question Bank + Published Exam (ready for Student Exam Room QA)
  const cat = await db.questionCategory.upsert({
    where: { name: 'Chỉ số & Tối ưu Ads' },
    update: {},
    create: { name: 'Chỉ số & Tối ưu Ads', description: 'Các câu hỏi thực hành đo lường chiến dịch' },
  });
  const q1 = await db.question.create({
    data: {
      bankKey: `QA-Q1-${Date.now()}`, courseId: course.id, categoryId: cat.id, type: 'SINGLE_CHOICE', difficulty: 'EASY',
      prompt: 'Chỉ số ROAS phản ánh điều gì trong chiến dịch quảng cáo?',
      explanation: 'ROAS = Doanh thu mang lại từ quảng cáo / Chi phí quảng cáo.',
      status: 'PUBLISHED', createdById: teacher.id,
      options: { create: [
        { content: 'Tỷ suất doanh thu trên chi phí quảng cáo', isCorrect: true, orderNo: 1 },
        { content: 'Tỷ lệ người bấm vào quảng cáo trên lượt hiển thị', isCorrect: false, orderNo: 2 },
        { content: 'Chi phí trung bình cho 1.000 lượt hiển thị', isCorrect: false, orderNo: 3 },
      ] },
    },
    include: { options: true },
  });
  const q2 = await db.question.create({
    data: {
      bankKey: `QA-Q2-${Date.now()}`, courseId: course.id, categoryId: cat.id, type: 'MULTI_CHOICE', difficulty: 'MEDIUM',
      prompt: 'Những yếu tố nào ảnh hưởng trực tiếp tới tỷ lệ chuyển đổi trang đích?',
      status: 'PUBLISHED', createdById: teacher.id,
      options: { create: [
        { content: 'Tốc độ tải trang trên di động', isCorrect: true, orderNo: 1 },
        { content: 'Thông điệp khớp với mẫu quảng cáo', isCorrect: true, orderNo: 2 },
        { content: 'Màu nền phòng làm việc của nhân sự chạy ads', isCorrect: false, orderNo: 3 },
      ] },
    },
    include: { options: true },
  });
  const q3 = await db.question.create({
    data: {
      bankKey: `QA-Q3-${Date.now()}`, courseId: course.id, categoryId: cat.id, type: 'SHORT_ANSWER', difficulty: 'EASY',
      prompt: 'Viết tắt tiếng Anh của chỉ số Tỷ lệ nhấp chuột (3 chữ cái)?',
      answerKey: 'CTR', status: 'PUBLISHED', createdById: teacher.id,
    },
    include: { options: true },
  });
  const q4 = await db.question.create({
    data: {
      bankKey: `QA-Q4-${Date.now()}`, courseId: course.id, categoryId: cat.id, type: 'ESSAY', difficulty: 'HARD',
      prompt: 'Đề xuất 3 hành động tối ưu khi chiến dịch có CTR cao nhưng tỷ lệ mua hàng thấp.',
      rubricGuide: 'Kiểm tra trang đích, kiểm tra khớp đối tượng và quy trình chốt đơn/thanh toán.',
      status: 'PUBLISHED', createdById: teacher.id,
    },
    include: { options: true },
  });

  const snapshot = JSON.stringify({
    version: 1,
    frozenAt: new Date().toISOString(),
    questions: [
      { questionId: q1.id, orderNo: 1, points: 2, type: q1.type, prompt: q1.prompt, explanation: q1.explanation, answerKey: '', rubricGuide: '', options: q1.options.map((o) => ({ id: o.id, content: o.content, isCorrect: o.isCorrect, orderNo: o.orderNo })) },
      { questionId: q2.id, orderNo: 2, points: 2, type: q2.type, prompt: q2.prompt, explanation: null, answerKey: '', rubricGuide: '', options: q2.options.map((o) => ({ id: o.id, content: o.content, isCorrect: o.isCorrect, orderNo: o.orderNo })) },
      { questionId: q3.id, orderNo: 3, points: 2, type: q3.type, prompt: q3.prompt, explanation: null, answerKey: 'CTR', rubricGuide: '', options: [] },
      { questionId: q4.id, orderNo: 4, points: 4, type: q4.type, prompt: q4.prompt, explanation: null, answerKey: '', rubricGuide: q4.rubricGuide, options: [] },
    ],
  });

  const exam = await db.exam.create({
    data: {
      courseId: course.id, scheduleId: schedule.id, title: 'Đề kiểm tra giữa khóa K15 (4 dạng câu hỏi)',
      description: 'Gồm câu 1 đáp án, nhiều đáp án, điền khuyết và tự luận.',
      durationMinutes: 25, maxAttempts: 3, passingScore: 6, purpose: 'MIDTERM', status: 'PUBLISHED',
      shuffleQuestions: false, shuffleOptions: false, showExplanation: 'AFTER_RELEASE', releasePolicy: 'MANUAL',
      snapshotJson: snapshot,
      questions: { create: [
        { questionId: q1.id, orderNo: 1, points: 2 },
        { questionId: q2.id, orderNo: 2, points: 2 },
        { questionId: q3.id, orderNo: 3, points: 2 },
        { questionId: q4.id, orderNo: 4, points: 4 },
      ] },
    },
  });

  // Add 1 released attempt so Student Exam list demonstrates "Xem lại kết quả" + Analytics pass rate
  const releasedAttempt = await db.examAttempt.create({
    data: {
      examId: exam.id,
      userId: student.id,
      attemptNo: 1,
      status: 'SUBMITTED',
      gradingStatus: 'RELEASED',
      startedAt: new Date(Date.now() - 3600_000),
      submittedAt: new Date(Date.now() - 2400_000),
      score: 8,
      passed: true,
      questionOrder: JSON.stringify([q1.id, q2.id, q3.id, q4.id]),
      optionOrders: JSON.stringify({}),
    },
  });
  await db.attemptAnswer.createMany({
    data: [
      { attemptId: releasedAttempt.id, questionId: q1.id, selectedOptionId: q1.options[0].id, selectedOptionIds: JSON.stringify([q1.options[0].id]), isCorrect: true, score: 2 },
      { attemptId: releasedAttempt.id, questionId: q2.id, selectedOptionId: null, selectedOptionIds: JSON.stringify([q2.options[0].id, q2.options[1].id]), isCorrect: true, score: 2 },
      { attemptId: releasedAttempt.id, questionId: q3.id, textAnswer: 'CTR', isCorrect: true, score: 2 },
      { attemptId: releasedAttempt.id, questionId: q4.id, textAnswer: 'Kiểm tra tốc độ trang đích, đối chiếu thông điệp quảng cáo và tối ưu biểu mẫu thanh toán.', manualScore: 2, score: 2, manualFeedback: 'Đúng trọng tâm, nên thêm bước đo lường hành vi cuộn trang.' },
    ],
  });

  // Add 1 DRAFT exam so Teacher Assessment Center demonstrates "+ Chọn từ ngân hàng"
  await db.exam.create({
    data: {
      courseId: course.id, scheduleId: schedule.id, title: 'Đề luyện tập tuần 2 (Bản nháp)',
      description: 'Bản nháp dùng kiểm thử chọn câu hỏi từ ngân hàng đề.',
      durationMinutes: 15, maxAttempts: 2, passingScore: 5, purpose: 'PRACTICE', status: 'DRAFT',
    },
  });

  // Sample AI usage logs so Admin AI Settings shows real 7-day telemetry (flags remain OFF by default)
  await db.aiUsageLog.createMany({
    data: [
      { actorId: student.id, role: 'HOC_VIEN', feature: 'STUDENT_TUTOR', courseId: course.id, status: 'SUCCESS', model: 'extractive-fallback' },
      { actorId: teacher.id, role: 'INSTRUCTOR', feature: 'TEACHER_RUBRIC', courseId: course.id, status: 'SUCCESS', model: 'extractive-fallback' },
    ],
  });

  // Configure completion rule on QA course so Student Certificates page displays real multi-criteria checklist
  await db.course.update({
    where: { id: course.id },
    data: {
      completionRule: JSON.stringify({
        minLessonPercent: 80,
        minAttendancePercent: 75,
        minAverageScore: 7,
        requiredExamIds: [exam.id],
      }),
    },
  });

  console.log(JSON.stringify({
    qaDbPath: targetDb,
    courseId: course.id,
    scheduleId: schedule.id,
    examId: exam.id,
    accounts: {
      admin: { email: admin.email, password: 'QaAdmin123!' },
      teacher: { email: teacher.email, password: 'QaTeacher123!' },
      student: { email: student.email, password: 'QaStudent123!', studentCode: '300001' },
    },
  }, null, 2));
}

main()
  .catch((err) => { console.error(err); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });
