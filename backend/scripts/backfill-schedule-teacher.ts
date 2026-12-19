import { PrismaClient } from '@prisma/client';

// Gán Schedule.teacherId cho lớp đang trống. Chỉ gán khi khớp đúng một giảng viên.
// Mặc định chỉ xem trước; thêm --apply để ghi. Chạy lại được, không ghi đè giá trị đã có.
// Bắt buộc đặt BACKFILL_DATABASE_URL, và Prisma Client phải được sinh đúng provider của DB đó.
const databaseUrl = process.env.BACKFILL_DATABASE_URL;
const args = process.argv.slice(2);

const normalize = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');

async function main() {
  if (!databaseUrl) throw new Error('Đặt BACKFILL_DATABASE_URL trỏ đúng DB cần xử lý.');
  if (args.some((arg) => arg !== '--apply')) throw new Error('Chỉ nhận tham số --apply.');
  const apply = args.includes('--apply');
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    const teachers = await prisma.user.findMany({
      where: { OR: [{ role: 'INSTRUCTOR' }, { teacherProfile: { isNot: null } }] },
      select: { id: true, name: true },
    });
    const teacherIds = new Set(teachers.map((teacher) => teacher.id));
    const schedules = await prisma.schedule.findMany({
      where: { teacherId: null },
      select: {
        id: true, code: true, name: true, instructorName: true,
        course: { select: { title: true, instructor: true, instructorId: true } },
      },
      orderBy: [{ code: 'asc' }, { id: 'asc' }],
    });

    let matched = 0;
    let written = 0;
    const unassigned: Record<string, string>[] = [];
    for (const schedule of schedules) {
      const { course } = schedule;
      const name = normalize(schedule.instructorName || course.instructor);
      const candidates = new Set(teachers.filter((teacher) => name && normalize(teacher.name) === name).map((teacher) => teacher.id));
      // Course.instructorId chỉ được tính khi lớp không ghi một giảng viên khác với khóa.
      if (course.instructorId && teacherIds.has(course.instructorId) && name === normalize(course.instructor)) {
        candidates.add(course.instructorId);
      }
      if (candidates.size !== 1) {
        unassigned.push({
          scheduleId: schedule.id, code: schedule.code, class: schedule.name, course: course.title,
          instructorName: schedule.instructorName || course.instructor,
          reason: candidates.size ? `khớp ${candidates.size} giảng viên` : 'không khớp giảng viên nào',
        });
        continue;
      }
      matched += 1;
      if (!apply) continue;
      const [teacherId] = candidates;
      // SQL trực tiếp để không đổi updatedAt (cả giá trị lẫn định dạng lưu) của lớp cũ.
      written += await prisma.$executeRaw`
        UPDATE "Schedule" SET "teacherId" = ${teacherId} WHERE "id" = ${schedule.id} AND "teacherId" IS NULL`;
    }

    console.log(JSON.stringify({
      mode: apply ? 'apply' : 'dry-run',
      pending: schedules.length, matched, written, unassigned,
    }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
