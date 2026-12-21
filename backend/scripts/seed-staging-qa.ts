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
    update: { status: 'PUBLISHED' },
    create: {
      id: lesson1Id,
      courseId: course.id,
      chapterId,
      title: 'Cấu trúc chiến dịch & đo lường ROAS',
      orderNo: 1,
      status: 'PUBLISHED',
      content: 'Nội dung mẫu Staging cho kiểm thử phòng học bài giảng, tiến độ video và tài liệu.',
      videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    },
  });
  await db.lesson.upsert({
    where: { id: lesson2Id },
    update: { status: 'PUBLISHED' },
    create: {
      id: lesson2Id,
      courseId: course.id,
      chapterId,
      title: 'Tối ưu ngân sách & phân tích chỉ số chuyển đổi',
      orderNo: 2,
      status: 'PUBLISHED',
      content: 'Bài học thứ 2 dùng để kiểm thử điều hướng bài tiếp theo và tiến độ 50% / 100%.',
      videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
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
