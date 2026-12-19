import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

// Explicit isolated database only; never use the application's default URL.
const db = new PrismaClient({
  datasources: {
    db: { url: `file:${resolve('.student-code-test/isolated.db').replaceAll('\\', '/')}` },
  },
});

const ts = Date.now();
let userId: string | undefined;
let orderId: string | undefined;
let assignmentId: string | undefined;
let threadId: string | undefined;
let reviewId: string | undefined;

try {
  const user = await db.user.create({
    data: { name: 'LMS Test Student', email: `lms-p05-${ts}@example.invalid`, password: 'unused' },
  });
  userId = user.id;

  // 1. Order + multiple OrderItems + Transaction externalTxId uniqueness
  orderId = `#ORD-P05-${ts}`;
  await db.order.create({
    data: {
      id: orderId,
      userId: user.id,
      platform: 'TQ_ACADEMY',
      service: 'COURSE_CART',
      target: user.email,
      status: 'completed',
      total: '1.500.000 đ',
      totalNum: 1500000,
      items: {
        create: [
          { courseId: 'course-1', classId: 'class-1', unitPrice: 1000000, discountAmount: 0 },
          { courseId: 'course-2', unitPrice: 500000, discountAmount: 0 },
        ],
      },
    },
  });
  assert.equal(await db.orderItem.count({ where: { orderId } }), 2);

  const extId = `payos-tx-${ts}`;
  await db.transaction.create({
    data: {
      id: `#TRX-P05-A-${ts}`,
      userId: user.id,
      type: 'THANH_TOAN',
      amount: '-1.500.000 đ',
      balance: '0 đ',
      desc: 'Thanh toán đơn hàng',
      typeClass: 'text-emerald-500',
      provider: 'PAYOS',
      externalTxId: extId,
      orderId,
      verifiedAt: new Date(),
    },
  });
  await assert.rejects(
    db.transaction.create({
      data: {
        id: `#TRX-P05-B-${ts}`,
        userId: user.id,
        type: 'THANH_TOAN',
        amount: '-1.500.000 đ',
        balance: '0 đ',
        desc: 'Webhook lặp',
        typeClass: 'text-emerald-500',
        provider: 'PAYOS',
        externalTxId: extId,
        orderId,
      },
    })
  );

  // 2. Assignment + Submission unique per student + Grading
  const assignment = await db.assignment.create({
    data: { courseId: 'course-1', classId: 'class-1', title: 'Lab 1', maxScore: 10 },
  });
  assignmentId = assignment.id;

  const sub = await db.submission.create({
    data: { assignmentId: assignment.id, studentId: user.id, content: 'Bài nộp lần 1' },
  });
  await assert.rejects(
    db.submission.create({
      data: { assignmentId: assignment.id, studentId: user.id, content: 'Nộp trùng' },
    })
  );
  const graded = await db.submission.update({
    where: { id: sub.id },
    data: { status: 'GRADED', score: 9.5, feedback: 'Tốt', gradedById: 'instructor-1', gradedAt: new Date() },
  });
  assert.equal(graded.score, 9.5);

  // 3. DiscussionThread + Reply
  const thread = await db.discussionThread.create({
    data: {
      courseId: 'course-1',
      classId: 'class-1',
      authorId: user.id,
      title: 'Hỏi về bài 1',
      content: 'Em chưa rõ phần ERD',
      replies: { create: [{ authorId: 'instructor-1', content: 'Thầy đã giải thích thêm nhé' }] },
    },
    include: { replies: true },
  });
  threadId = thread.id;
  assert.equal(thread.replies.length, 1);

  // 4. CourseReview unique per (courseId, userId)
  const review = await db.courseReview.create({
    data: { courseId: 'course-1', userId: user.id, rating: 5, comment: 'Rất dễ hiểu' },
  });
  reviewId = review.id;
  await assert.rejects(
    db.courseReview.create({
      data: { courseId: 'course-1', userId: user.id, rating: 4, comment: 'Trùng đánh giá' },
    })
  );

  console.log('PASS: phase 05-08 OrderItem, Transaction externalTxId idempotency, Assignment/Submission, Discussion, CourseReview');
} finally {
  if (reviewId) await db.courseReview.delete({ where: { id: reviewId } });
  if (threadId) await db.discussionThread.delete({ where: { id: threadId } });
  if (assignmentId) await db.assignment.delete({ where: { id: assignmentId } });
  if (orderId) {
    await db.transaction.deleteMany({ where: { orderId } });
    await db.order.delete({ where: { id: orderId } });
  }
  if (userId) await db.user.delete({ where: { id: userId } });
  await db.$disconnect();
}
