import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';

// Keep the existing code forever. The database enforces one profile per user
// and uniqueness of the full (untruncated) generated identifier.
export async function ensureStudentProfile(tx: Prisma.TransactionClient, userId: string) {
  return tx.studentProfile.upsert({
    where: { userId },
    update: {},
    create: { userId, studentCode: `HV-${randomUUID()}` },
  });
}
