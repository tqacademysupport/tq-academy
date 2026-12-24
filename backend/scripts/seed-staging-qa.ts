import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

/**
 * Nạp dữ liệu kiểm thử TỔNG HỢP 100% cho môi trường Staging / Preview PostgreSQL.
 * - TUYỆT ĐỐI KHÔNG sao chép dữ liệu thật của học viên.
 * - Chỉ tạo tài khoản @tqacademy.test, tự chặn nếu phát hiện email thật (gmail/tqacademy.click) trong DB.
 * - Bắt buộc đặt: STAGING_SEED_CONFIRM=YES_SYNTHETIC_STAGING và STAGING_QA_PASSWORD (>= 10 ký tự).
 */
if (process.env.STAGING_SEED_CONFIRM !== 'YES_SYNTHETIC_STAGING') {
  throw new Error('Từ chối nạp Staging seed: cần đặt STAGING_SEED_CONFIRM=YES_SYNTHETIC_STAGING.');
}
const qaPassword = (process.env.STAGING_QA_PASSWORD || '').trim();
if (qaPassword.length < 10) {
  throw new Error('Cần đặt STAGING_QA_PASSWORD (>= 10 ký tự) để tạo tài khoản Staging an toàn.');
}

const db = process.env.DATABASE_URL
  ? new PrismaClient({ datasourceUrl: process.env.DATABASE_URL })
  : new PrismaClient();

async function main() {
  // Bảo vệ chống chạy nhầm lên Production: từ chối nếu có tài khoản email thật ngoài @tqacademy.test
  const nonStagingUsers = await db.user.count({
    where: { NOT: { email: { endsWith: '@tqacademy.test' } } },
  });
  if (nonStagingUsers > 0) {
    throw new Error(`AN TOÀN DỪNG KHẨN: Phát hiện ${nonStagingUsers} tài khoản không thuộc @tqacademy.test — nghi ngờ DB Production, hủy seed.`);
  }

  const hash = await bcrypt.hash(qaPassword, 10);

  const admin = await db.user.upsert({
    where: { email: 'admin-staging@tqacademy.test' },
    update: { name: 'Admin Staging TQ', role: 'ADMIN', password: hash, isEmailVerified: true },
    create: { name: 'Admin Staging TQ', email: 'admin-staging@tqacademy.test', role: 'ADMIN', password: hash, isEmailVerified: true },
  });
  const teacher = await db.user.upsert({
    where: { email: 'teacher-staging@tqacademy.test' },
    update: { name: 'Giảng viên Staging Minh Quân', role: 'INSTRUCTOR', password: hash, isEmailVerified: true },
    create: { name: 'Giảng viên Staging Minh Quân', email: 'teacher-staging@tqacademy.test', role: 'INSTRUCTOR', password: hash, isEmailVerified: true },
  });
  const student = await db.user.upsert({
    where: { email: 'student-staging@tqacademy.test' },
    update: { name: 'Học viên Staging Hoàng Anh', role: 'HOC_VIEN', studentCode: '300001', password: hash, isEmailVerified: true },
    create: { name: 'Học viên Staging Hoàng Anh', email: 'student-staging@tqacademy.test', role: 'HOC_VIEN', studentCode: '300001', password: hash, isEmailVerified: true },
  });
  await db.studentProfile.upsert({
    where: { userId: student.id },
    update: { studentCode: '300001' },
    create: { userId: student.id, studentCode: '300001' },
  });
  const pendingStudent = await db.user.upsert({
    where: { email: 'pending-staging@tqacademy.test' },
    update: { name: 'Học viên Staging Chờ Xếp Lớp', role: 'HOC_VIEN', studentCode: '300002', password: hash, isEmailVerified: true },
    create: { name: 'Học viên Staging Chờ Xếp Lớp', email: 'pending-staging@tqacademy.test', role: 'HOC_VIEN', studentCode: '300002', password: hash, isEmailVerified: true },
  });
  await db.studentProfile.upsert({
    where: { userId: pendingStudent.id },
    update: { studentCode: '300002' },
    create: { userId: pendingStudent.id, studentCode: '300002' },
  });
  await db.user.upsert({
    where: { email: 'guest-staging@tqacademy.test' },
    update: { name: 'Khách Staging Thử Nghiệm', role: 'GUEST', studentCode: null, password: hash, isEmailVerified: true },
    create: { name: 'Khách Staging Thử Nghiệm', email: 'guest-staging@tqacademy.test', role: 'GUEST', studentCode: null, password: hash, isEmailVerified: true },
  });

  // Đảm bảo khóa tổng hợp BLENDED & SELF_PACED idempotent theo ID cố định cho Staging
  const blendedId = 'staging-course-blended-01';
  const selfPacedId = 'staging-course-selfpaced-01';
  const scheduleId = 'staging-schedule-k15';
  const chapterId = 'staging-chapter-01';
  const lesson1Id = 'staging-lesson-01';
  const lesson2Id = 'staging-lesson-02';

  const course = await db.course.upsert({
    where: { id: blendedId },
    update: { instructor: teacher.name, instructorId: teacher.id, status: 'active' },
    create: {
      id: blendedId,
      title: 'Thực chiến Quảng cáo & Tăng trưởng (Staging QA)',
      instructor: teacher.name,
      instructorId: teacher.id,
      type: 'single',
      deliveryMode: 'BLENDED',
      tag: 'Staging QA',
      tagColor: '#0A54C2',
      originalPrice: 3500000,
      salePrice: 2490000,
      status: 'active',
      thumbnail: '',
      curriculum: '[]',
    },
  });

  await db.course.upsert({
    where: { id: selfPacedId },
    update: { instructor: teacher.name, instructorId: teacher.id, status: 'active' },
    create: {
      id: selfPacedId,
      title: 'Tự học Tối ưu Nội dung & Chuyển đổi (Staging Self-Paced)',
      instructor: teacher.name,
      instructorId: teacher.id,
      type: 'single',
      deliveryMode: 'SELF_PACED',
      tag: 'Tự học',
      tagColor: '#0E7A5F',
      originalPrice: 1200000,
      salePrice: 890000,
      status: 'active',
      thumbnail: '',
      curriculum: '[]',
    },
  });

  const today = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const startDate = fmt(new Date(today.getTime() - 7 * 86400_000));
  const endDate = fmt(new Date(today.getTime() + 60 * 86400_000));

  const schedule = await db.schedule.upsert({
    where: { id: scheduleId },
    update: { teacherId: teacher.id, isPublished: true, startDate, endDate, meetLink: 'https://meet.google.com/staging-k15-demo' },
    create: {
      id: scheduleId,
      courseId: course.id,
      code: 'STG-K15',
      name: 'Ca Tối 2-4-6 (Staging K15)',
      days: 'Thứ 2, Thứ 4, Thứ 6',
      time: '19:30 - 21:30',
      startDate,
      endDate,
      room: 'Online · Google Meet (Staging)',
      meetLink: 'https://meet.google.com/staging-k15-demo',
      teacherId: teacher.id,
      maxStudents: 25,
      isPublished: true,
    },
  });

  await db.chapter.upsert({
    where: { id: chapterId },
    update: { isPublished: true },
    create: { id: chapterId, courseId: course.id, title: 'Nền tảng cấu trúc chiến dịch', orderNo: 1, isPublished: true },
  });
  await db.lesson.upsert({
    where: { id: lesson1Id },
    update: {
      status: 'PUBLISHED',
      videoDurationSec: 360,
      chaptersJson: JSON.stringify([
        { id: 'stg-ch1', timeSec: 0, title: 'Tổng quan 3 tầng chiến dịch', description: 'Chiến dịch → Nhóm quảng cáo → Mẫu quảng cáo' },
        { id: 'stg-ch2', timeSec: 3, title: 'Công thức đo lường ROAS hòa vốn', description: 'Biên lợi nhuận gộp & ngưỡng cắt lỗ' },
      ]),
    },
    create: {
      id: lesson1Id,
      courseId: course.id,
      chapterId,
      title: 'Cấu trúc chiến dịch & đo lường ROAS',
      orderNo: 1,
      status: 'PUBLISHED',
      content: 'Nội dung mẫu Staging cho kiểm thử phòng học bài giảng, tiến độ video và tài liệu.',
      videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      videoDurationSec: 360,
      chaptersJson: JSON.stringify([
        { id: 'stg-ch1', timeSec: 0, title: 'Tổng quan 3 tầng chiến dịch', description: 'Chiến dịch → Nhóm quảng cáo → Mẫu quảng cáo' },
        { id: 'stg-ch2', timeSec: 3, title: 'Công thức đo lường ROAS hòa vốn', description: 'Biên lợi nhuận gộp & ngưỡng cắt lỗ' },
      ]),
    },
  });

  const sampleBlocks = [
    { id: 'stg-blk-h1', type: 'HEADING', order: 0, data: { level: 2, text: 'Quy trình tối ưu ngân sách sau 72 giờ', subtitle: 'Nội dung tương tác chuẩn LMS 3.2' } },
    { id: 'stg-blk-rt', type: 'RICH_TEXT', order: 1, data: { html: '<p>Giữ ổn định ngân sách trong 72 giờ đầu để thuật toán hoàn tất giai đoạn máy học. Chỉ tăng tối đa <strong>20–30%</strong> mỗi chu kỳ khi ROAS vượt ngưỡng hòa vốn.</p>' } },
    { id: 'stg-blk-co', type: 'CALLOUT', order: 2, data: { tone: 'TIP', title: 'Nguyên tắc an toàn ngân sách', text: 'Theo dõi đồng thời CPA, tỷ lệ chuyển đổi trang đích và biên lợi nhuận gộp trước khi nhân bản nhóm quảng cáo.' } },
    {
      id: 'stg-blk-qc',
      type: 'QUICK_CHECK',
      order: 3,
      data: {
        question: 'Ngưỡng tăng ngân sách an toàn mỗi chu kỳ để tránh khởi động lại giai đoạn máy học là bao nhiêu?',
        kind: 'SINGLE_CHOICE',
        options: [
          { id: 'opt-a', label: 'Tối đa 20–30% mỗi lần điều chỉnh' },
          { id: 'opt-b', label: 'Tăng gấp 3 lần ngay trong ngày đầu' },
          { id: 'opt-c', label: 'Tắt bật chiến dịch liên tục mỗi 2 giờ' },
        ],
        correctOptionIds: ['opt-a'],
        explanation: 'Tăng ngân sách 20–30% giúp hệ thống phân phối ổn định mà không đặt lại Learning Phase.',
        points: 1,
        maxAttempts: 3,
      },
    },
  ];
  await db.lesson.upsert({
    where: { id: lesson2Id },
    update: {
      status: 'PUBLISHED',
      videoDurationSec: 420,
      draftBlocksJson: JSON.stringify(sampleBlocks),
      publishedBlocksJson: JSON.stringify(sampleBlocks),
      currentVersion: 1,
      publishedVersion: 1,
      builderUpdatedAt: new Date(),
    },
    create: {
      id: lesson2Id,
      courseId: course.id,
      chapterId,
      title: 'Tối ưu ngân sách & phân tích chỉ số chuyển đổi',
      orderNo: 2,
      status: 'PUBLISHED',
      content: 'Bài học thứ 2 dùng để kiểm thử trình soạn bài dạng khối, Quick Knowledge Check và điều hướng phòng học.',
      videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      videoDurationSec: 420,
      draftBlocksJson: JSON.stringify(sampleBlocks),
      publishedBlocksJson: JSON.stringify(sampleBlocks),
      currentVersion: 1,
      publishedVersion: 1,
      builderUpdatedAt: new Date(),
    },
  });

  // Buổi học hôm nay để hiện trên cả Admin / Teacher / Student Dashboard
  const todayStr = fmt(today);
  await db.classSession.upsert({
    where: { id: 'staging-session-today' },
    update: { sessionDate: todayStr, status: 'SCHEDULED' },
    create: {
      id: 'staging-session-today',
      scheduleId: schedule.id,
      sessionNumber: 1,
      sessionDate: todayStr,
      startTime: '19:30',
      endTime: '21:30',
      title: 'Buổi 1: Cấu trúc chiến dịch & đo lường ROAS (Staging)',
      room: 'Online · Google Meet (Staging)',
      meetLink: 'https://meet.google.com/staging-k15-demo',
      status: 'SCHEDULED',
    },
  });

  // Dữ liệu mẫu tổng hợp LMS 3.2 (Wave 1-3): Ghi chú mẫu, Phiên bản bài giảng, Poll buổi trực tiếp & Kho nhận xét Rubric
  await db.lessonNote.upsert({
    where: { id: 'staging-note-01' },
    update: { content: 'Ghi chú mẫu Staging: luôn kiểm tra ngưỡng ROAS hòa vốn trước khi mở rộng ngân sách.' },
    create: {
      id: 'staging-note-01',
      userId: student.id,
      courseId: course.id,
      lessonId: lesson1Id,
      timestampSec: 3,
      content: 'Ghi chú mẫu Staging: luôn kiểm tra ngưỡng ROAS hòa vốn trước khi mở rộng ngân sách.',
      isBookmark: true,
      tag: 'Quan trọng',
    },
  });
  await db.lessonVersion.upsert({
    where: { lessonId_versionNo: { lessonId: lesson2Id, versionNo: 1 } },
    update: { blocksJson: JSON.stringify(sampleBlocks) },
    create: {
      lessonId: lesson2Id,
      versionNo: 1,
      title: 'Tối ưu ngân sách & phân tích chỉ số chuyển đổi',
      summary: 'Bản công bố khởi tạo Staging LMS 3.2',
      blocksJson: JSON.stringify(sampleBlocks),
      status: 'PUBLISHED',
      changeNote: 'Khởi tạo dữ liệu tổng hợp Preview LMS 3.2',
      createdById: teacher.id,
    },
  });
  await db.liveSessionNote.upsert({
    where: { scheduleId_sessionDate: { scheduleId: schedule.id, sessionDate: todayStr } },
    update: { sharedWithStudents: true },
    create: {
      scheduleId: schedule.id,
      sessionDate: todayStr,
      teacherId: teacher.id,
      lessonPlanNotes: '1. Ôn cấu trúc chiến dịch\n2. Thực hành tính ROAS hòa vốn\n3. Hỏi đáp trực tiếp',
      teachingNotes: 'Học viên tập trung tốt, cần nhấn mạnh thêm ví dụ phân bổ ngân sách.',
      summaryNotes: 'Tổng kết buổi 1 (Staging): đã hoàn thành phần nền tảng chiến dịch và bài tập phân tích ROAS.',
      completedTopicIdsJson: JSON.stringify([lesson1Id]),
      sharedWithStudents: true,
    },
  });
  await db.liveSessionPoll.upsert({
    where: { id: 'staging-poll-today' },
    update: { sessionDate: todayStr, status: 'OPEN' },
    create: {
      id: 'staging-poll-today',
      scheduleId: schedule.id,
      sessionDate: todayStr,
      createdById: teacher.id,
      type: 'POLL',
      prompt: 'Bạn đã nắm vững cách tính ngưỡng ROAS hòa vốn chưa?',
      optionsJson: JSON.stringify([
        { id: 'p-opt-1', label: 'Đã nắm vững, sẵn sàng áp dụng' },
        { id: 'p-opt-2', label: 'Cần thêm ví dụ thực chiến' },
      ]),
      correctOptionIdsJson: '[]',
      allowMultiple: false,
      status: 'OPEN',
    },
  });
  await db.rubricCommentBank.upsert({
    where: { id: 'staging-rubric-comment-01' },
    update: { content: 'Phân tích số liệu chiến dịch rõ ràng, dẫn chứng sát mục tiêu doanh thu.' },
    create: {
      id: 'staging-rubric-comment-01',
      courseId: course.id,
      createdById: teacher.id,
      tag: 'Xuất sắc',
      content: 'Phân tích số liệu chiến dịch rõ ràng, dẫn chứng sát mục tiêu doanh thu.',
      usageCount: 3,
    },
  });

  // Ghi danh học viên chính vào K15 & học viên chờ xếp lớp
  const enr = await db.enrollment.upsert({
    where: { courseId_userId: { courseId: course.id, userId: student.id } },
    update: { accessStatus: 'ACTIVE', registeredScheduleId: schedule.id, registeredScheduleIds: JSON.stringify([schedule.id]) },
    create: {
      courseId: course.id,
      userId: student.id,
      accessStatus: 'ACTIVE',
      completedCurriculumIndexes: '[]',
      registeredScheduleId: schedule.id,
      registeredScheduleIds: JSON.stringify([schedule.id]),
      totalAmount: 2490000,
    },
  });
  await db.lessonProgress.upsert({
    where: { enrollmentId_lessonId: { enrollmentId: enr.id, lessonId: lesson1Id } },
    update: { status: 'COMPLETED', progress: 100, lastPositionSec: 45 },
    create: { enrollmentId: enr.id, lessonId: lesson1Id, status: 'COMPLETED', progress: 100, lastPositionSec: 45, completedAt: new Date() },
  });

  await db.enrollment.upsert({
    where: { courseId_userId: { courseId: course.id, userId: pendingStudent.id } },
    update: { accessStatus: 'ACTIVE', registeredScheduleId: null, registeredScheduleIds: '[]' },
    create: {
      courseId: course.id,
      userId: pendingStudent.id,
      accessStatus: 'ACTIVE',
      completedCurriculumIndexes: '[]',
      registeredScheduleId: null,
      registeredScheduleIds: '[]',
      totalAmount: 2490000,
    },
  });

  // Đảm bảo tính năng AI tắt mặc định trên Staging
  for (const [key, value] of [
    ['ai_tutor_enabled', 'false'],
    ['ai_teacher_assist_enabled', 'false'],
  ]) {
    await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }

  console.log(JSON.stringify({
    seeded: true,
    adminEmail: admin.email,
    teacherEmail: teacher.email,
    studentEmail: student.email,
    pendingStudentEmail: pendingStudent.email,
    guestEmail: 'guest-staging@tqacademy.test',
    courseId: course.id,
    scheduleId: schedule.id,
  }, null, 2));
}

main()
  .catch((err) => {
    console.error('STAGING_SEED_ERROR:', err?.message || err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
