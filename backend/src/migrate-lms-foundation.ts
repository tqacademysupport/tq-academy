import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const permissions = [
  ['USER_READ_SELF', 'Xem hồ sơ cá nhân'],
  ['USER_MANAGE', 'Quản lý người dùng'],
  ['COURSE_READ', 'Xem khóa học'],
  ['COURSE_MANAGE', 'Quản lý khóa học'],
  ['CLASS_MANAGE', 'Quản lý lớp học'],
  ['ENROLLMENT_MANAGE', 'Quản lý ghi danh'],
  ['MATERIAL_MANAGE', 'Quản lý tài liệu học tập'],
  ['EXAM_TAKE', 'Thực hiện bài kiểm tra'],
  ['EXAM_MANAGE', 'Quản lý bài kiểm tra'],
  ['SCORE_MANAGE', 'Chấm và điều chỉnh điểm'],
  ['VOCABULARY_LEARN', 'Học từ vựng'],
  ['VOCABULARY_MANAGE', 'Quản lý kho từ vựng'],
  ['REPORT_READ', 'Xem báo cáo'],
  ['SYSTEM_MANAGE', 'Quản lý cấu hình hệ thống'],
] as const

const roleNames: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  INSTRUCTOR: 'Giảng viên',
  STUDENT: 'Học viên',
  GUEST: 'Khách',
  TECHNICIAN: 'Kỹ thuật viên',
}

const rolePermissions: Record<string, string[]> = {
  ADMIN: permissions.map(([code]) => code),
  INSTRUCTOR: [
    'USER_READ_SELF',
    'COURSE_READ',
    'COURSE_MANAGE',
    'CLASS_MANAGE',
    'ENROLLMENT_MANAGE',
    'MATERIAL_MANAGE',
    'EXAM_MANAGE',
    'SCORE_MANAGE',
    'VOCABULARY_MANAGE',
    'REPORT_READ',
  ],
  STUDENT: ['USER_READ_SELF', 'COURSE_READ', 'EXAM_TAKE', 'VOCABULARY_LEARN'],
  GUEST: ['USER_READ_SELF', 'COURSE_READ'],
  TECHNICIAN: ['USER_READ_SELF'],
}

function parseCurriculum(value: string): string[] {
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : []
  } catch {
    return []
  }
}

async function main() {
  const [users, courses] = await Promise.all([
    prisma.user.findMany({ select: { id: true, role: true } }),
    prisma.course.findMany({ select: { id: true, curriculum: true } }),
  ])

  const legacyRoles = new Set(users.map((user) => user.role.toUpperCase()))
  const roleCodes = new Set([...Object.keys(roleNames), ...legacyRoles])

  for (const code of roleCodes) {
    await prisma.$executeRaw`
      INSERT INTO "Role" ("id", "code", "name", "description", "isSystem", "createdAt", "updatedAt")
      VALUES (${`role-${code.toLowerCase()}`}, ${code}, ${roleNames[code] ?? code}, ${`Vai trò đồng bộ từ hệ thống hiện tại: ${code}`}, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT("code") DO UPDATE SET "name" = excluded."name", "updatedAt" = CURRENT_TIMESTAMP
    `
  }

  for (const [code, name] of permissions) {
    await prisma.$executeRaw`
      INSERT INTO "Permission" ("id", "code", "name", "description", "createdAt")
      VALUES (${`permission-${code.toLowerCase()}`}, ${code}, ${name}, ${name}, CURRENT_TIMESTAMP)
      ON CONFLICT("code") DO UPDATE SET "name" = excluded."name", "description" = excluded."description"
    `
  }

  for (const [roleCode, permissionCodes] of Object.entries(rolePermissions)) {
    for (const permissionCode of permissionCodes) {
      await prisma.$executeRaw`
        INSERT OR IGNORE INTO "RolePermission" ("roleId", "permissionId")
        SELECT role."id", permission."id"
        FROM "Role" role, "Permission" permission
        WHERE role."code" = ${roleCode} AND permission."code" = ${permissionCode}
      `
    }
  }

  for (const user of users) {
    const roleCode = user.role.toUpperCase()
    await prisma.$executeRaw`
      INSERT OR IGNORE INTO "UserRole" ("userId", "roleId", "assignedAt")
      SELECT ${user.id}, "id", CURRENT_TIMESTAMP FROM "Role" WHERE "code" = ${roleCode}
    `

    if (roleCode === 'INSTRUCTOR') {
      await prisma.$executeRaw`
        INSERT OR IGNORE INTO "TeacherProfile"
          ("id", "userId", "teacherCode", "yearsExperience", "createdAt", "updatedAt")
        VALUES
          (${`teacher-profile-${user.id}`}, ${user.id}, ${`GV-${user.id.slice(0, 8).toUpperCase()}`}, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `
    }

    if (roleCode === 'STUDENT') {
      await prisma.$executeRaw`
        INSERT OR IGNORE INTO "StudentProfile"
          ("id", "userId", "studentCode", "createdAt", "updatedAt")
        VALUES
          (${`student-profile-${user.id}`}, ${user.id}, ${`HV-${user.id.slice(0, 8).toUpperCase()}`}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `
    }
  }

  let insertedLessons = 0
  for (const course of courses) {
    const curriculum = parseCurriculum(course.curriculum)
    for (const [index, title] of curriculum.entries()) {
      insertedLessons += await prisma.$executeRaw`
        INSERT OR IGNORE INTO "Lesson"
          ("id", "courseId", "title", "orderNo", "status", "createdAt", "updatedAt")
        VALUES
          (${`lesson-${course.id}-${index + 1}`}, ${course.id}, ${title.trim()}, ${index + 1}, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `
    }
  }

  const keyedDocuments = await prisma.$executeRaw`
    UPDATE "StudyDocument"
    SET "documentKey" = 'document-' || "id"
    WHERE "documentKey" IS NULL
  `

  const [roleCount, userRoleCount, teacherProfileCount, lessonCount, documentCount] = await Promise.all([
    prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM "Role"`,
    prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM "UserRole"`,
    prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM "TeacherProfile"`,
    prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM "Lesson"`,
    prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM "StudyDocument" WHERE "documentKey" IS NOT NULL`,
  ])

  console.log(JSON.stringify({
    roles: Number(roleCount[0].count),
    userRoles: Number(userRoleCount[0].count),
    teacherProfiles: Number(teacherProfileCount[0].count),
    lessons: Number(lessonCount[0].count),
    insertedLessons,
    versionedDocuments: Number(documentCount[0].count),
    newlyKeyedDocuments: keyedDocuments,
  }, null, 2))
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
