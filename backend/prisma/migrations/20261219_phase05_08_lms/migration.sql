-- Phase 05-08: OrderItem, Transaction idempotency, Assignment, Submission, Discussion, CourseReview
-- Idempotent PostgreSQL migration (safe to re-run, 100% backwards-compatible)

CREATE TABLE IF NOT EXISTS "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "classId" TEXT,
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX IF NOT EXISTS "OrderItem_courseId_idx" ON "OrderItem"("courseId");
CREATE INDEX IF NOT EXISTS "OrderItem_classId_idx" ON "OrderItem"("classId");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrderItem_orderId_fkey') THEN
        ALTER TABLE "OrderItem"
            ADD CONSTRAINT "OrderItem_orderId_fkey"
            FOREIGN KEY ("orderId") REFERENCES "Order"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

ALTER TABLE "Transaction" ADD COLUMN IF NOT EXISTS "provider" TEXT;
ALTER TABLE "Transaction" ADD COLUMN IF NOT EXISTS "externalTxId" TEXT;
ALTER TABLE "Transaction" ADD COLUMN IF NOT EXISTS "orderId" TEXT;
ALTER TABLE "Transaction" ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "Transaction_externalTxId_key" ON "Transaction"("externalTxId");
CREATE INDEX IF NOT EXISTS "Transaction_orderId_idx" ON "Transaction"("orderId");

CREATE TABLE IF NOT EXISTS "Assignment" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "classId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "attachmentUrl" TEXT,
    "dueAt" TIMESTAMP(3),
    "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Assignment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Assignment_courseId_dueAt_idx" ON "Assignment"("courseId", "dueAt");
CREATE INDEX IF NOT EXISTS "Assignment_classId_dueAt_idx" ON "Assignment"("classId", "dueAt");

CREATE TABLE IF NOT EXISTS "Submission" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "content" TEXT,
    "fileUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "score" DOUBLE PRECISION,
    "feedback" TEXT,
    "gradedById" TEXT,
    "gradedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Submission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Submission_assignmentId_studentId_key" ON "Submission"("assignmentId", "studentId");
CREATE INDEX IF NOT EXISTS "Submission_studentId_submittedAt_idx" ON "Submission"("studentId", "submittedAt");
CREATE INDEX IF NOT EXISTS "Submission_status_idx" ON "Submission"("status");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Submission_assignmentId_fkey') THEN
        ALTER TABLE "Submission"
            ADD CONSTRAINT "Submission_assignmentId_fkey"
            FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "DiscussionThread" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "classId" TEXT,
    "lessonId" TEXT,
    "authorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "isResolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DiscussionThread_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DiscussionThread_courseId_createdAt_idx" ON "DiscussionThread"("courseId", "createdAt");
CREATE INDEX IF NOT EXISTS "DiscussionThread_classId_createdAt_idx" ON "DiscussionThread"("classId", "createdAt");
CREATE INDEX IF NOT EXISTS "DiscussionThread_lessonId_idx" ON "DiscussionThread"("lessonId");

CREATE TABLE IF NOT EXISTS "DiscussionReply" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DiscussionReply_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DiscussionReply_threadId_createdAt_idx" ON "DiscussionReply"("threadId", "createdAt");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DiscussionReply_threadId_fkey') THEN
        ALTER TABLE "DiscussionReply"
            ADD CONSTRAINT "DiscussionReply_threadId_fkey"
            FOREIGN KEY ("threadId") REFERENCES "DiscussionThread"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CourseReview" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CourseReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CourseReview_courseId_userId_key" ON "CourseReview"("courseId", "userId");
CREATE INDEX IF NOT EXISTS "CourseReview_courseId_isVisible_createdAt_idx" ON "CourseReview"("courseId", "isVisible", "createdAt");
