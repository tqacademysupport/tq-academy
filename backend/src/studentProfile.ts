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

// Keep existing non-UUID codes forever; automatically shorten old auto-generated HV-<uuid> codes to 6 digits,
// and keep User.studentCode synchronized with StudentProfile.studentCode so every LMS view reads the same code.
export async function ensureStudentProfile(tx: Prisma.TransactionClient, userId: string) {
  const [existing, userRow] = await Promise.all([
    tx.studentProfile.findUnique({ where: { userId } }),
    tx.user.findUnique({ where: { id: userId }, select: { studentCode: true } }),
  ]);

  const syncUserCode = async (code: string) => {
    if (!userRow || userRow.studentCode === code) return;
    try {
      await tx.user.update({ where: { id: userId }, data: { studentCode: code } });
    } catch {
      // Ignore rare unique conflict on User.studentCode while StudentProfile remains authoritative
    }
  };

  if (existing) {
    if (LEGACY_UUID_STUDENT_CODE_RE.test(existing.studentCode)) {
      const nextCode = await generateUniqueSixDigitStudentCode(tx);
      const updated = await tx.studentProfile.update({
        where: { userId },
        data: { studentCode: nextCode },
      });
      await syncUserCode(nextCode);
      return updated;
    }
    await syncUserCode(existing.studentCode);
    return existing;
  }

  // Reuse existing valid non-UUID code already on User if present
  const existingUserCode =
    userRow?.studentCode && !LEGACY_UUID_STUDENT_CODE_RE.test(userRow.studentCode)
      ? userRow.studentCode
      : null;

  // Retry on rare unique race across concurrent transactions
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const studentCode =
      attempt === 0 && existingUserCode
        ? existingUserCode
        : await generateUniqueSixDigitStudentCode(tx);
    try {
      const profile = await tx.studentProfile.upsert({
        where: { userId },
        update: {},
        create: { userId, studentCode },
      });
      await syncUserCode(profile.studentCode);
      return profile;
    } catch (err: any) {
      if (err?.code === 'P2002') {
        const raced = await tx.studentProfile.findUnique({ where: { userId } });
        if (raced) {
          await syncUserCode(raced.studentCode);
          return raced;
        }
        continue;
      }
      throw err;
    }
  }
  throw new Error('Không thể khởi tạo hồ sơ mã học viên.');
}

/** Tự động chuẩn hóa các mã học viên dạng HV-<uuid> cũ trong bảng StudentProfile / User sang 6 chữ số và đồng bộ hai bảng. */
export async function normalizeLegacyUuidStudentCode(
  db: StudentCodeTx,
  userId: string,
  profileCode?: string | null,
  userCode?: string | null
): Promise<string | null> {
  const active = profileCode ?? userCode ?? null;
  if (!active) return null;

  if (LEGACY_UUID_STUDENT_CODE_RE.test(active)) {
    try {
      const nextCode = await generateUniqueSixDigitStudentCode(db);
      if (profileCode && LEGACY_UUID_STUDENT_CODE_RE.test(profileCode)) {
        await db.studentProfile.update({
          where: { userId },
          data: { studentCode: nextCode },
        });
      }
      await db.user.update({
        where: { id: userId },
        data: { studentCode: nextCode },
      });
      return nextCode;
    } catch {
      return active;
    }
  }

  if (profileCode && userCode !== profileCode) {
    try {
      await db.user.update({ where: { id: userId }, data: { studentCode: profileCode } });
    } catch {
      // Ignore conflict
    }
  }
  return active;
}
