-- Dual-surface SSO handoff codes (PostgreSQL, additive & idempotent)

CREATE TABLE IF NOT EXISTS "AuthHandoffCode" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "targetPath" TEXT NOT NULL DEFAULT '/dashboard',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthHandoffCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AuthHandoffCode_codeHash_key" ON "AuthHandoffCode"("codeHash");
CREATE INDEX IF NOT EXISTS "AuthHandoffCode_userId_createdAt_idx" ON "AuthHandoffCode"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuthHandoffCode_expiresAt_idx" ON "AuthHandoffCode"("expiresAt");
