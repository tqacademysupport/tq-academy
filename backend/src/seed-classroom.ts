import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const existingCount = await (prisma as any).sessionRecording.count()
  if (existingCount > 0) {
    console.log(`ℹ️ SessionRecording đã có ${existingCount} bản ghi, bỏ qua seed.`)
    return
  }

  const courses = await prisma.course.findMany({
    where: { status: 'active' },
    include: { schedules: true },
    orderBy: { createdAt: 'asc' },
  })

  if (courses.length === 0) {
    console.log('ℹ️ Chưa có khóa học active để seed recording.')
    return
  }

  const instructor = await prisma.user.findFirst({
    where: { role: 'INSTRUCTOR' },
    select: { id: true, name: true },
  })

  const seeds = courses.slice(0, 3).map((course, idx) => ({
    courseId: course.id,
    courseTitle: course.title,
    scheduleId: course.schedules[0]?.id || null,
    title: `Buổi ${idx + 1}: Hướng dẫn thực hành & chữa bài trực tiếp — ${course.title}`,
    sessionDate: '2026-12-08',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    duration: '01:35:00',
    summary: 'Nội dung buổi học trực tuyến đã được ghi hình lại đầy đủ để học viên vắng mặt hoặc muốn ôn tập có thể xem lại.',
    instructorId: course.instructorId || instructor?.id || null,
    instructorName: course.instructor || instructor?.name || 'Giảng viên',
  }))

  for (const item of seeds) {
    await (prisma as any).sessionRecording.create({ data: item })
  }

  console.log(`✅ Đã nạp ${seeds.length} buổi recording mẫu vào SessionRecording.`)
}

main()
  .catch((err) => {
    console.error('Seed classroom error:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
