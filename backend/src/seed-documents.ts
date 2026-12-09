import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

type CourseWithAuthor = {
  id: string
  title: string
  instructor: string
  instructorId: string | null
}

type DocumentSeed = {
  title: string
  category: string
  courseId: string
  courseTitle: string
  description: string
  fileUrl: string
  fileType: string
  accessLevel: 'PUBLIC' | 'STUDENT'
  authorId: string | null
  authorName: string
}

function pickCourse(
  courses: CourseWithAuthor[],
  keyword: RegExp,
  fallbackIndex: number,
) {
  return courses.find((course) => keyword.test(course.title))
    ?? courses[Math.min(fallbackIndex, courses.length - 1)]
}

function authorFor(
  course: CourseWithAuthor,
  staffById: Map<string, { id: string; name: string }>,
) {
  const staff = course.instructorId
    ? staffById.get(course.instructorId)
    : undefined

  return {
    authorId: staff?.id ?? null,
    authorName: staff?.name ?? course.instructor,
  }
}

async function main() {
  const [courses, staff, existingDocuments] = await Promise.all([
    prisma.course.findMany({
      where: { status: 'active' },
      select: {
        id: true,
        title: true,
        instructor: true,
        instructorId: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.user.findMany({
      where: { role: { in: ['INSTRUCTOR', 'ADMIN'] } },
      select: { id: true, name: true },
    }),
    prisma.studyDocument.findMany({ select: { title: true } }),
  ])

  if (courses.length === 0) {
    throw new Error('Không có khóa học đang hoạt động để gắn tài liệu.')
  }

  const staffById = new Map(staff.map((user) => [user.id, user]))
  const facebookCourse = pickCourse(courses, /facebook/i, 0)
  const comboCourse = pickCourse(courses, /combo/i, 1)
  const tiktokCourse = pickCourse(courses, /reup/i, 2)

  const seeds: DocumentSeed[] = [
    {
      title: 'Giáo trình nền tảng quảng cáo Facebook',
      category: 'Giáo trình',
      courseId: facebookCourse.id,
      courseTitle: facebookCourse.title,
      description: 'Tài liệu nhập môn về cấu trúc tài khoản, mục tiêu chiến dịch và cách đọc các chỉ số quảng cáo cốt lõi.',
      fileUrl: 'https://www.facebook.com/business/learn/courses',
      fileType: 'LINK',
      accessLevel: 'PUBLIC',
      ...authorFor(facebookCourse, staffById),
    },
    {
      title: 'Slide bài giảng: Thiết lập và tối ưu chiến dịch Facebook Ads',
      category: 'Slide bài giảng',
      courseId: facebookCourse.id,
      courseTitle: facebookCourse.title,
      description: 'Nội dung theo buổi học, từ thiết lập chiến dịch đến tối ưu ngân sách, nhóm đối tượng và mẫu quảng cáo.',
      fileUrl: 'https://www.facebook.com/business/ads',
      fileType: 'LINK',
      accessLevel: 'STUDENT',
      ...authorFor(facebookCourse, staffById),
    },
    {
      title: 'Bài tập thực hành: Lập kế hoạch chiến dịch quảng cáo đa nền tảng',
      category: 'Bài tập thực hành',
      courseId: comboCourse.id,
      courseTitle: comboCourse.title,
      description: 'Bài tập cuối mô-đun giúp học viên xác định mục tiêu, chân dung khách hàng, ngân sách và chỉ số đánh giá.',
      fileUrl: 'https://ads.tiktok.com/business/creativecenter/',
      fileType: 'LINK',
      accessLevel: 'STUDENT',
      ...authorFor(comboCourse, staffById),
    },
    {
      title: 'Biểu mẫu kế hoạch nội dung và ngân sách quảng cáo',
      category: 'Biểu mẫu',
      courseId: comboCourse.id,
      courseTitle: comboCourse.title,
      description: 'Khung tham khảo để lập lịch nội dung, phân bổ ngân sách và theo dõi kết quả theo tuần.',
      fileUrl: 'https://www.facebook.com/business/tools/ads-manager',
      fileType: 'LINK',
      accessLevel: 'PUBLIC',
      ...authorFor(comboCourse, staffById),
    },
    {
      title: 'Giáo trình vận hành Reup Live TikTok an toàn',
      category: 'Giáo trình',
      courseId: tiktokCourse.id,
      courseTitle: tiktokCourse.title,
      description: 'Quy trình chuẩn bị nội dung, vận hành phiên live và lưu ý về quyền sử dụng nội dung trên TikTok.',
      fileUrl: 'https://www.tiktok.com/community-guidelines/',
      fileType: 'LINK',
      accessLevel: 'PUBLIC',
      ...authorFor(tiktokCourse, staffById),
    },
    {
      title: 'Bài tập thực hành: Xây dựng kịch bản Reup Live TikTok',
      category: 'Bài tập thực hành',
      courseId: tiktokCourse.id,
      courseTitle: tiktokCourse.title,
      description: 'Phiếu thực hành xây dựng kịch bản mở đầu, nhịp nội dung, lời kêu gọi hành động và phương án xử lý tình huống.',
      fileUrl: 'https://ads.tiktok.com/business/learn',
      fileType: 'LINK',
      accessLevel: 'STUDENT',
      ...authorFor(tiktokCourse, staffById),
    },
  ]

  const existingTitles = new Set(existingDocuments.map((document) => document.title))
  const missingSeeds = seeds.filter((document) => !existingTitles.has(document.title))

  if (missingSeeds.length > 0) {
    await prisma.studyDocument.createMany({ data: missingSeeds })
  }

  console.log(JSON.stringify({
    existingBefore: existingDocuments.length,
    inserted: missingSeeds.length,
    skipped: seeds.length - missingSeeds.length,
    totalAfter: existingDocuments.length + missingSeeds.length,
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
