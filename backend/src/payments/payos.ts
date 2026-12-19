// payOS: cấu hình và chữ ký. Chưa có đủ khóa thì tính năng tắt, chưa gọi ra payOS.
// Chuẩn ký: https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/
import crypto from 'node:crypto';
import type { Request, Response } from 'express';

const REQUIRED_ENV = ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'] as const;

export function isPayosConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return REQUIRED_ENV.every((name) => Boolean(env[name]?.trim()));
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const sortKeys = (value: unknown) =>
  isPlainObject(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value;

// key1=value1&key2=value2, key xếp theo alphabet, không URL-encode (chuẩn payment-requests, khác payouts).
function toSignString(data: Record<string, unknown>): string {
  return Object.keys(data)
    .filter((key) => data[key] !== undefined)
    .sort()
    .map((key) => {
      let value = data[key];
      if (value === null || value === 'null' || value === 'undefined') value = '';
      else if (Array.isArray(value)) value = JSON.stringify(value.map(sortKeys));
      else if (isPlainObject(value)) value = JSON.stringify(sortKeys(value));
      return `${key}=${value}`;
    })
    .join('&');
}

/** Chữ ký HMAC-SHA256 (hex) cho dữ liệu `data` của webhook/phản hồi payOS. */
export function signPayosData(data: Record<string, unknown>, checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim() ?? ''): string {
  // Khóa rỗng thì ai cũng giả được chữ ký.
  if (!checksumKey) throw new Error('PAYOS_CHECKSUM_KEY is not configured');
  return crypto.createHmac('sha256', checksumKey).update(toSignString(data)).digest('hex');
}

export function verifyPayosSignature(data: unknown, signature: unknown, checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim() ?? ''): boolean {
  if (!checksumKey || !isPlainObject(data) || typeof signature !== 'string' || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  return crypto.timingSafeEqual(Buffer.from(signPayosData(data, checksumKey), 'hex'), Buffer.from(signature, 'hex'));
}

export type PayosPaymentRequest = {
  amount: number;
  cancelUrl: string;
  description: string;
  orderCode: number;
  returnUrl: string;
};

/** Chữ ký khi tạo link thanh toán: chỉ ký đúng 5 trường này. */
export function signPayosPaymentRequest(request: PayosPaymentRequest, checksumKey?: string): string {
  const { amount, cancelUrl, description, orderCode, returnUrl } = request;
  return signPayosData({ amount, cancelUrl, description, orderCode, returnUrl }, checksumKey);
}

/** GET /api/payments/config — công khai, không bao giờ trả khóa. */
export function payosConfigHandler(_req: Request, res: Response) {
  res.json({ provider: 'payos', enabled: isPayosConfigured() });
}

const PAYOS_API_BASE = 'https://api-merchant.payos.vn/v2/payment-requests';

export type PayosLinkResult = {
  checkoutUrl: string;
  qrCode: string | null;
  paymentLinkId: string | null;
};

/** Tạo link thanh toán qua API payOS v2. Chỉ gọi khi isPayosConfigured() === true. */
export async function createPayosPaymentLink(
  input: PayosPaymentRequest & { buyerName?: string; buyerEmail?: string; items?: { name: string; quantity: number; price: number }[] },
  env: NodeJS.ProcessEnv = process.env
): Promise<PayosLinkResult> {
  if (!isPayosConfigured(env)) throw new Error('PAYOS_NOT_CONFIGURED');
  const clientId = env.PAYOS_CLIENT_ID!.trim();
  const apiKey = env.PAYOS_API_KEY!.trim();
  const checksumKey = env.PAYOS_CHECKSUM_KEY!.trim();
  const signature = signPayosPaymentRequest(input, checksumKey);
  const res = await fetch(PAYOS_API_BASE, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-client-id': clientId,
      'x-api-key': apiKey,
    },
    body: JSON.stringify({
      orderCode: input.orderCode,
      amount: input.amount,
      description: input.description.slice(0, 25),
      buyerName: input.buyerName,
      buyerEmail: input.buyerEmail,
      items: input.items,
      returnUrl: input.returnUrl,
      cancelUrl: input.cancelUrl,
      signature,
    }),
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || body?.code !== '00' || !body?.data?.checkoutUrl) {
    throw new Error(body?.desc || `payOS HTTP ${res.status}`);
  }
  return {
    checkoutUrl: String(body.data.checkoutUrl),
    qrCode: typeof body.data.qrCode === 'string' ? body.data.qrCode : null,
    paymentLinkId: typeof body.data.paymentLinkId === 'string' ? body.data.paymentLinkId : null,
  };
}

/** Tra cứu trạng thái đơn thanh toán trên payOS để đối soát. */
export async function getPayosPaymentStatus(
  orderCode: number,
  env: NodeJS.ProcessEnv = process.env
): Promise<{ status: string; amountPaid: number; providerTxnId: string; raw: unknown }> {
  if (!isPayosConfigured(env)) throw new Error('PAYOS_NOT_CONFIGURED');
  const res = await fetch(`${PAYOS_API_BASE}/${orderCode}`, {
    method: 'GET',
    headers: {
      'x-client-id': env.PAYOS_CLIENT_ID!.trim(),
      'x-api-key': env.PAYOS_API_KEY!.trim(),
    },
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || body?.code !== '00' || !body?.data) {
    throw new Error(body?.desc || `payOS HTTP ${res.status}`);
  }
  const firstTx = Array.isArray(body.data.transactions) ? body.data.transactions[0] : null;
  const providerTxnId = String(firstTx?.reference || body.data.id || `PAYOS-${orderCode}`);
  return {
    status: String(body.data.status || ''),
    amountPaid: Number(body.data.amountPaid ?? 0),
    providerTxnId,
    raw: body,
  };
}
