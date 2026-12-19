CREATE TABLE IF NOT EXISTS "CartItem" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "scheduleId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CartItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CartItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CartItem_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CartItem_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CartItem_userId_courseId_key" ON "CartItem"("userId", "courseId");
CREATE INDEX IF NOT EXISTS "CartItem_userId_updatedAt_idx" ON "CartItem"("userId", "updatedAt");

CREATE TABLE IF NOT EXISTS "CourseOrder" (
  "id" TEXT NOT NULL,
  "orderCode" INTEGER NOT NULL,
  "userId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "paymentMethod" TEXT NOT NULL DEFAULT 'PAYOS',
  "subtotalVnd" INTEGER NOT NULL,
  "discountVnd" INTEGER NOT NULL DEFAULT 0,
  "totalVnd" INTEGER NOT NULL,
  "voucherCode" TEXT,
  "idempotencyKey" TEXT,
  "checkoutUrl" TEXT,
  "qrCode" TEXT,
  "paymentLinkId" TEXT,
  "note" TEXT NOT NULL DEFAULT '',
  "paidAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CourseOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CourseOrder_orderCode_key" ON "CourseOrder"("orderCode");
CREATE UNIQUE INDEX IF NOT EXISTS "CourseOrder_idempotencyKey_key" ON "CourseOrder"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "CourseOrder_userId_createdAt_idx" ON "CourseOrder"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "CourseOrder_status_createdAt_idx" ON "CourseOrder"("status", "createdAt");

CREATE TABLE IF NOT EXISTS "CourseOrderItem" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "scheduleId" TEXT,
  "enrollmentId" TEXT,
  "courseTitle" TEXT NOT NULL,
  "scheduleName" TEXT,
  "deliveryMode" TEXT NOT NULL DEFAULT 'LIVE',
  "unitPriceVnd" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CourseOrderItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "CourseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CourseOrderItem_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CourseOrderItem_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "CourseOrderItem_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CourseOrderItem_enrollmentId_key" ON "CourseOrderItem"("enrollmentId");
CREATE UNIQUE INDEX IF NOT EXISTS "CourseOrderItem_orderId_courseId_key" ON "CourseOrderItem"("orderId", "courseId");
CREATE INDEX IF NOT EXISTS "CourseOrderItem_courseId_idx" ON "CourseOrderItem"("courseId");

CREATE TABLE IF NOT EXISTS "Payment" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'PAYOS',
  "providerTxnId" TEXT NOT NULL,
  "amountVnd" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "rawPayload" TEXT NOT NULL DEFAULT '',
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "CourseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_provider_providerTxnId_key" ON "Payment"("provider", "providerTxnId");
CREATE INDEX IF NOT EXISTS "Payment_orderId_status_idx" ON "Payment"("orderId", "status");

CREATE TABLE IF NOT EXISTS "VoucherRedemption" (
  "id" TEXT NOT NULL,
  "voucherId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "discountVnd" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VoucherRedemption_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VoucherRedemption_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VoucherRedemption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VoucherRedemption_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "CourseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "VoucherRedemption_orderId_key" ON "VoucherRedemption"("orderId");
CREATE INDEX IF NOT EXISTS "VoucherRedemption_voucherId_userId_idx" ON "VoucherRedemption"("voucherId", "userId");
