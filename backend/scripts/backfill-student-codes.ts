import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { ensureStudentProfile } from '../src/studentProfile.js';

export interface BackfillResult {
  totalEnrolledUsers: number;
  alreadyHadCode: number;
  missingBefore: number;
  created: number;
  applied: boolean;
}

export async function backfillStudentCodes(
  prisma: PrismaClient,
  options: { apply?: boolean } = {}
): Promise<BackfillResult> {
  const apply = Boolean(options.apply);

  const enrolledRows = await prisma.enrollment.findMany({
    select: { userId: true },
    distinct: ['userId'],
  });
  const enrolledUserIds = enrolledRows.map((row) => row.userId);

  if (enrolledUserIds.length === 0) {
    return {
      totalEnrolledUsers: 0,
      alreadyHadCode: 0,
      missingBefore: 0,
      created: 0,
      applied: apply,
    };
  }

  const existingProfiles = await prisma.studentProfile.findMany({
    where: { userId: { in: enrolledUserIds } },
    select: { userId: true },
  });
  const existingSet = new Set(existingProfiles.map((p) => p.userId));
  const missingUserIds = enrolledUserIds.filter((id) => !existingSet.has(id));

  let created = 0;
  if (apply && missingUserIds.length > 0) {
    for (const userId of missingUserIds) {
      await prisma.$transaction(async (tx) => {
        const before = await tx.studentProfile.findUnique({
          where: { userId },
          select: { id: true },
        });
        if (!before) {
          await ensureStudentProfile(tx, userId);
          created += 1;
        }
      });
    }
  }

  return {
    totalEnrolledUsers: enrolledUserIds.length,
    alreadyHadCode: existingSet.size,
    missingBefore: missingUserIds.length,
    created,
    applied: apply,
  };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const prisma = new PrismaClient();
  try {
    const result = await backfillStudentCodes(prisma, { apply });
    console.log(
      JSON.stringify(
        {
          mode: apply ? 'apply' : 'dry-run',
          ...result,
        },
        null,
        2
      )
    );
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectRun =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  main().catch((err) => {
    console.error('Backfill failed:', err);
    process.exit(1);
  });
}
