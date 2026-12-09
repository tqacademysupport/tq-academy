import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

type CountRow = { count: bigint }

async function count(sql: string) {
  const rows = await prisma.$queryRawUnsafe<CountRow[]>(sql)
  return Number(rows[0]?.count ?? 0)
}

function curriculumSize(value: string) {
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string' && item.trim()).length : 0
  } catch {
    return 0
  }
}

async function main() {
  const foreignKeyViolations = await prisma.$queryRawUnsafe<Record<string, unknown>[]>('PRAGMA foreign_key_check')
  const courses = await prisma.course.findMany({ select: { id: true, curriculum: true } })
  const lessonRows = await prisma.$queryRawUnsafe<Array<{ courseId: string; count: bigint }>>(
    'SELECT "courseId", COUNT(*) AS count FROM "Lesson" GROUP BY "courseId"',
  )
  const lessonCountByCourse = new Map(lessonRows.map((row) => [row.courseId, Number(row.count)]))
  const curriculumMismatches = courses
    .map((course) => ({
      courseId: course.id,
      curriculumItems: curriculumSize(course.curriculum),
      lessons: lessonCountByCourse.get(course.id) ?? 0,
    }))
    .filter((course) => course.curriculumItems !== course.lessons)

  const problems = {
    foreignKeyViolations,
    usersWithoutRole: await count('SELECT COUNT(*) AS count FROM "User" u LEFT JOIN "UserRole" ur ON ur."userId" = u."id" WHERE ur."userId" IS NULL'),
    orphanDocuments: await count('SELECT COUNT(*) AS count FROM "StudyDocument" d LEFT JOIN "Course" c ON c."id" = d."courseId" WHERE d."courseId" IS NOT NULL AND c."id" IS NULL'),
    documentCourseTitleMismatches: await count('SELECT COUNT(*) AS count FROM "StudyDocument" d JOIN "Course" c ON c."id" = d."courseId" WHERE d."courseTitle" IS NOT c."title"'),
    unversionedDocuments: await count('SELECT COUNT(*) AS count FROM "StudyDocument" WHERE "documentKey" IS NULL OR "version" < 1'),
    invalidLessonProgress: await count('SELECT COUNT(*) AS count FROM "LessonProgress" WHERE "progress" < 0 OR "progress" > 100'),
    answerOptionQuestionMismatches: await count('SELECT COUNT(*) AS count FROM "AttemptAnswer" a JOIN "QuestionOption" o ON o."id" = a."selectedOptionId" WHERE a."selectedOptionId" IS NOT NULL AND a."questionId" <> o."questionId"'),
    curriculumMismatches,
  }

  const counts = {
    users: await count('SELECT COUNT(*) AS count FROM "User"'),
    roles: await count('SELECT COUNT(*) AS count FROM "Role"'),
    userRoles: await count('SELECT COUNT(*) AS count FROM "UserRole"'),
    courses: await count('SELECT COUNT(*) AS count FROM "Course"'),
    classes: await count('SELECT COUNT(*) AS count FROM "AcademicClass"'),
    lessons: await count('SELECT COUNT(*) AS count FROM "Lesson"'),
    documents: await count('SELECT COUNT(*) AS count FROM "StudyDocument"'),
    exams: await count('SELECT COUNT(*) AS count FROM "Exam"'),
    vocabularyItems: await count('SELECT COUNT(*) AS count FROM "VocabularyItem"'),
  }

  const problemCount = foreignKeyViolations.length
    + problems.usersWithoutRole
    + problems.orphanDocuments
    + problems.documentCourseTitleMismatches
    + problems.unversionedDocuments
    + problems.invalidLessonProgress
    + problems.answerOptionQuestionMismatches
    + curriculumMismatches.length

  console.log(JSON.stringify({ counts, problems, ok: problemCount === 0 }, null, 2))
  if (problemCount > 0) process.exitCode = 1
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
