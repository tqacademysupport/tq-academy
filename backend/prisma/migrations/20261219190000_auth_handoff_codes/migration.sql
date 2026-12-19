-- Dual-surface SSO handoff codes (SQLite)

CREATE TABLE IF NOT EXISTS "AuthHandoffCode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "codeHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "targetPath" TEXT NOT NULL DEFAULT '/dashboard',
    "expiresAt" DATETIME NOT NULL,
    "consumedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "AuthHandoffCode_codeHash_key" ON "AuthHandoffCode"("codeHash");
CREATE INDEX IF NOT EXISTS "AuthHandoffCode_userId_createdAt_idx" ON "AuthHandoffCode"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuthHandoffCode_expiresAt_idx" ON "AuthHandoffCode"("expiresAt");
