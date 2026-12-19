// SePay: xác thực Webhook (Authorization: Apikey <key>), trích mã thanh toán và tạo link ảnh QR VietQR.
import crypto from 'node:crypto';

export function isSepayConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.SEPAY_WEBHOOK_API_KEY?.trim());
}

export function isSepayQrConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.SEPAY_BANK_CODE?.trim() && env.SEPAY_ACCOUNT_NUMBER?.trim());
}

/** Xác thực header Authorization: Apikey <SEPAY_WEBHOOK_API_KEY> bằng timingSafeEqual. */
export function verifySepayApiKey(authHeader: unknown, expectedKey = process.env.SEPAY_WEBHOOK_API_KEY?.trim() ?? ''): boolean {
  if (!expectedKey || typeof authHeader !== 'string') return false;
  const match = authHeader.trim().match(/^Apikey\s+(.+)$/i);
  if (!match) return false;
  const provided = match[1].trim();
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expectedKey, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Trích mã paymentCode (số nguyên) từ trường code, content hoặc description của SePay webhook. */
export function extractSepayPaymentCode(body: Record<string, unknown>): number | null {
  const sources = [body.code, body.content, body.description];
  for (const raw of sources) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const m = raw.match(/\bTQ(\d{6,15})\b/i);
    if (m) {
      const num = Number(m[1]);
      if (Number.isSafeInteger(num) && num > 0) return num;
    }
  }
  return null;
}

/** Tạo URL ảnh QR SePay chuẩn để học viên quét chuyển khoản tự động. */
export function buildSepayQrInfo(
  paymentCode: number,
  amount: number,
  env: NodeJS.ProcessEnv = process.env,
) {
  const bankCode = env.SEPAY_BANK_CODE?.trim() ?? '';
  const accountNumber = env.SEPAY_ACCOUNT_NUMBER?.trim() ?? '';
  const accountName = env.SEPAY_ACCOUNT_NAME?.trim() ?? '';
  const transferContent = `TQ${paymentCode}`;
  const params = new URLSearchParams({
    acc: accountNumber,
    bank: bankCode,
    amount: String(Math.max(0, Math.round(amount))),
    des: transferContent,
  });
  return {
    bankCode,
    accountNumber,
    accountName,
    amount: Math.max(0, Math.round(amount)),
    transferContent,
    qrUrl: `https://qr.sepay.vn/img?${params.toString()}`,
  };
}
