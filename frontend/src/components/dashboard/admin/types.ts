export type LoadState = 'loading' | 'ok' | 'error'

export interface UnassignedStudentItem {
  id: string
  enrollmentId?: string
  userId?: string
  studentName?: string
  name?: string
  email?: string
  studentCode?: string | null
  courseId?: string
  courseTitle?: string
  reason?: string
  waitingType?: 'NO_CLASS' | 'NO_SHIFT' | string
  createdAt?: string
}

export interface OpenScheduleSummary {
  id: string
  courseId: string
  code?: string
  name: string
  semester?: string
  days?: string
  time?: string
  room?: string
  status?: string
  isPublished?: boolean
  maxStudents?: number
  enrolledCount?: number
  availableSlots?: number
}

export interface UnassignedStudentsResponse {
  students: UnassignedStudentItem[]
  total: number
  summary?: {
    noClass?: number
    noShift?: number
    totalWaiting?: number
    assigned?: number
  }
  openSchedulesByCourse?: Record<string, OpenScheduleSummary[]>
}

export interface ScheduleConflictItem {
  id: string
  studentName?: string
  user?: { id?: string; name?: string; email?: string; studentCode?: string | null }
  schedule?: { id?: string; code?: string; name?: string; days?: string; time?: string }
  courseTitle?: string
  reason?: string
  note?: string
  status?: string
  createdAt?: string
}

export interface ScheduleConflictsResponse {
  items: ScheduleConflictItem[]
  openCount: number
  summary?: {
    open?: number
    resolvedKeep?: number
    resolvedTransferred?: number
  }
}

export interface GradingExamQueueItem {
  id: string
  attemptId?: string
  examId?: string
  examTitle?: string
  courseTitle?: string
  studentName?: string
  studentCode?: string | null
  submittedAt?: string
  status?: string
  pendingQuestionsCount?: number
}

export interface GradingAppealItem {
  id: string
  attemptId: string
  examId: string
  userId: string
  reason: string
  status: 'PENDING' | 'RESOLVED' | 'REJECTED' | string
  previousScore?: number | null
  revisedScore?: number | null
  resolutionNote?: string
  createdAt: string
  exam?: {
    id: string
    title: string
    courseId?: string
    course?: { id: string; title: string }
  }
  user?: {
    id: string
    name: string
    studentCode?: string | null
  }
}

export interface GradingAssignmentQueueItem {
  id: string
  assignmentTitle?: string
  courseTitle?: string
  studentName?: string
  submittedAt?: string
}

export interface GradingQueueResponse {
  summary?: {
    pendingManualCount?: number
    readyToReleaseCount?: number
    openAppealsCount?: number
    pendingAssignmentCount?: number
  }
  examQueue?: GradingExamQueueItem[]
  appeals?: GradingAppealItem[]
  assignmentQueue?: GradingAssignmentQueueItem[]
}

export interface AdminAnalyticsResponse {
  success?: boolean
  stats?: {
    totalUsers?: number
    totalOrders?: number
    totalIncome?: number
    totalProfit?: number
  }
  trends?: {
    incomeTrend?: string
    usersTrend?: string
    profitTrend?: string
  }
  baseline?: {
    prevUsers?: number | null
    currentUsers?: number | null
    prevIncome?: number | null
  }
  monthlyData?: Array<{
    month?: string
    label?: string
    income?: number
    revenue?: number
    orders?: number
    users?: number
    enrollments?: number
  }>
}

export interface CompetencyProfileItem {
  key: string
  label: string
  chapterTitle?: string
  topic?: string
  bloomLevel?: string
  attemptCount: number
  correctCount: number
  accuracyPercent: number | null
  level: 'PROFICIENT' | 'DEVELOPING' | 'NEEDS_SUPPORT' | 'NOT_STARTED' | string
}

export interface AtRiskStudentItem {
  userId: string
  name: string
  studentCode?: string | null
  avgPercent?: number | null
  failedExamsCount?: number
  weakTopics?: Array<{ label: string; accuracyPercent?: number | null }>
  reasons?: string[]
}

export interface CompetencyOverviewResponse {
  courses?: Array<{ id: string; title: string }>
  exams?: Array<{ id: string; title: string; rubricId?: string | null }>
  competencyProfile?: CompetencyProfileItem[]
  atRiskStudents?: AtRiskStudentItem[]
  prePostComparison?: {
    preExam?: { id: string; title: string } | null
    postExam?: { id: string; title: string } | null
    matchedStudents?: number
    smallSampleWarning?: { active?: boolean; sampleSize?: number; threshold?: number; message?: string } | null
    preAvgPercent?: number | null
    postAvgPercent?: number | null
    deltaPercent?: number | null
    improvedCount?: number
    unchangedCount?: number
    declinedCount?: number
  } | null
}

export interface AdminScheduleCapacityItem {
  id: string
  courseId: string
  code?: string
  name: string
  days?: string
  time?: string
  room?: string
  status?: string
  isPublished?: boolean
  isOverduePublish?: boolean
  maxStudents?: number
  enrolledCount?: number
  availableSlots?: number
  effectiveInstructor?: string
  course?: { id: string; title: string }
}

export type WorkbenchTab = 'all' | 'unassigned' | 'conflicts' | 'tasks'

export const fmtNumber = (val?: number | null) =>
  typeof val === 'number' && Number.isFinite(val) ? new Intl.NumberFormat('vi-VN').format(val) : '—'

export const fmtVnd = (val?: number | null) =>
  typeof val === 'number' && Number.isFinite(val)
    ? `${new Intl.NumberFormat('vi-VN').format(val)} ₫`
    : '—'
