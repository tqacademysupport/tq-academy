export interface RubricScoreRow {
  criterionId: string
  title?: string
  points: number | null
  maxPoints?: number
  comment?: string | null
}

export interface SubmissionVersion {
  version: number
  submittedAt: string | null
  contentText?: string
  submissionUrl?: string
}

export interface GradebookCell {
  assignmentId: string
  submissionId: string | null
  status: string
  score: number | null
  maxScore: number | null
  grade: string
  feedback: string
  submittedAt: string | null
  gradedAt: string | null
  contentText?: string
  submissionUrl?: string
  isDraftGrade?: boolean
  version?: number
  submissionHistory?: SubmissionVersion[]
  rubricScores?: RubricScoreRow[]
}

export interface RubricLevel {
  label?: string
  title?: string
  points?: number
  score?: number
  description?: string
  desc?: string
}

export interface GradebookAssignment {
  id: string
  title: string
  dueAt: string
  isPublished: boolean
  rubricId?: string | null
  rubric?: { id: string; title: string; criteria: { id: string; title: string; description?: string; maxPoints: number; weight?: number; levels?: RubricLevel[] | null }[] } | null
  maxScore?: number | null
  weight?: number | null
  maxAttempts?: number | null
}

export interface GradebookStudent {
  id: string
  name: string
  email: string
  studentCode: string | null
  gradedCount: number
  averageScore10: number | null
  weightedTotal?: number | null
  items: GradebookCell[]
}

export interface GradebookData {
  schedule: { id: string; code: string; name: string; courseId: string; courseTitle: string }
  assignments: GradebookAssignment[]
  students: GradebookStudent[]
}

export interface GradingTarget {
  student: GradebookStudent
  assignment: GradebookAssignment
  cell: GradebookCell
}

export interface GradeHistoryEntry {
  id: string
  action?: string
  previousScore?: number | null
  newScore?: number | null
  previousStatus?: string | null
  newStatus?: string | null
  reason?: string | null
  actorName?: string | null
  createdAt: string
}
