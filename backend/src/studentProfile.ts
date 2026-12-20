import { randomInt } from 'node:crypto';
import type { Prisma } from '@prisma/client';

export const LEGACY_UUID_STUDENT_CODE_RE = /^HV-[0-9a-f]{8}-[0-9a-f]{4}-/i;

type StudentCodeTx = Pick<Prisma.TransactionClient, 'studentProfile' | 'user'>;

/** Sinh mã học viên gồm đúng 6 chữ số (100000–999999), đảm bảo không trùng trong cả User và StudentProfile. */
export async function generateUniqueSixDigitStudentCode(tx: StudentCodeTx): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const candidate = String(randomInt(100_000, 1_000_000));
    const [inProfile, inUser] = await Promise.all([
      tx.studentProfile.findUnique({ where: { studentCode: candidate }, select: { id: true } }),
      tx.user.findUnique({ where: { studentCode: candidate }, select: { id: true } }),
    ]);
    if (!inProfile && !inUser) return candidate;
  }
  throw new Error('Không thể sinh mã học viên 6 chữ số duy nhất.');
}

// Keep existing non-UUID codes forever; automatically shorten old auto-generated HV-<uuid> codes to 6 digits.
export async function ensureStudentProfile(tx: Prisma.TransactionClient, userId: string) {
  const existing = await tx.studentProfile.findUnique({ where: { userId } });
  if (existing) {
    if (LEGACY_UUID_STUDENT_CODE_RE.test(existing.studentCode)) {
      const nextCode = await generateUniqueSixDigitStudentCode(tx);
      return tx.studentProfile.update({
        where: { userId },
        data: { studentCode: nextCode },
      });
    }
    return existing;
  }

  // Retry on rare unique race across concurrent transactions
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const studentCode = await generateUniqueSixDigitStudentCode(tx);
    try {
      return await tx.studentProfile.upsert({
        where: { userId },
        update: {},
        create: { userId, studentCode },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        const raced = await tx.studentProfile.findUnique({ where: { userId } });
        if (raced) return raced;
        continue;
      }
      throw err;
    }
  }
  throw new Error('Không thể khởi tạo hồ sơ mã học viên.');
}

/** Tự động chuẩn hóa các mã học viên dạng HV-<uuid> cũ trong bảng StudentProfile / User sang 6 chữ số. */
export async function normalizeLegacyUuidStudentCode(
  db: StudentCodeTx,
  userId: string,
  profileCode?: string | null,
  userCode?: string | null
): Promise<string | null> {
  const active = profileCode ?? userCode ?? null;
  if (!active || !LEGACY_UUID_STUDENT_CODE_RE.test(active)) {
    return active;
  }
  try {
    const nextCode = await generateUniqueSixDigitStudentCode(db);
    if (profileCode && LEGACY_UUID_STUDENT_CODE_RE.test(profileCode)) {
      await db.studentProfile.update({
        where: { userId },
        data: { studentCode: nextCode },
      });
    }
    if (userCode && LEGACY_UUID_STUDENT_CODE_RE.test(userCode)) {
      await db.user.update({
        where: { id: userId },
        data: { studentCode: nextCode },
      });
    }
    return nextCode;
  } catch {
    return active;
  }
}
