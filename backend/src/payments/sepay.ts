// SePay: tạo QR VietQR động, xác thực webhook (Authorization: Apikey <KEY>),
// trích xuất mã đơn và đối soát giao dịch qua SePay User API.
// Tài liệu: https://docs.sepay.vn/
import crypto from 'node:crypto';

const SEPAY_QR_BASE = 'https://qr.sepay.vn/img';
const SEPAY_USER_API_TRANSACTIONS = 'https://my.sepay.vn/userapi/transactions/list';
const MAX_ORDER_CODE = 2_147_483_647;

export type SepayConfig = {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  orderPrefix: string;
  qrTemplate: string;
  webhookApiKey: string;
  apiToken: string;
};

export const SEPAY_SETTING_KEYS = {
  bankCode: 'sepay_bank_code',
  accountNumber: 'sepay_account_number',
  accountName: 'sepay_account_name',
  orderPrefix: 'sepay_order_prefix',
  qrTemplate: 'sepay_qr_template',
  webhookApiKey: 'sepay_webhook_api_key',
  apiToken: 'sepay_api_token',
} as const;

export const SEPAY_SECRET_SETTING_KEYS = new Set<string>([
  SEPAY_SETTING_KEYS.webhookApiKey,
  SEPAY_SETTING_KEYS.apiToken,
]);

export type SepayDbOverrides = Partial<Record<keyof SepayConfig, string>>;

export type PublicSepayPaymentInfo = {
  provider: 'SEPAY';
  bankCode: string;
  accountNumber: string;
  accountName: string;
  orderPrefix: string;
  transferContent: string;
  amountVnd: number;
  qrUrl: string;
};

export type ParsedSepayWebhook = {
  ignored: boolean;
  reason?: string;
  sepayId: string;
  providerTxnId: string;
  orderCode: number | null;
  amountVnd: number;
  transferType: string;
  gateway: string;
  accountNumber: string;
  subAccount: string;
  content: string;
  referenceCode: string;
  transactionDate: string;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeDigits = (value: unknown): string => String(value ?? '').replace(/\D+/g, '');

export function normalizeSepayPrefix(raw: unknown): string {
  const cleaned = String(raw ?? 'TQ')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (cleaned.length >= 2 && cleaned.length <= 10) return cleaned;
  return 'TQ';
}

export function getSepayConfig(
  env: NodeJS.ProcessEnv = process.env,
  overrides?: SepayDbOverrides | null
): SepayConfig {
  const pick = (overrideVal: string | undefined, envVal: string | undefined, fallback = '') => {
    const a = (overrideVal ?? '').trim();
    if (a) return a;
    const b = (envVal ?? '').trim();
    if (b) return b;
    return fallback;
  };
  return {
    bankCode: pick(overrides?.bankCode, env.SEPAY_BANK_CODE),
    accountNumber: pick(overrides?.accountNumber, env.SEPAY_ACCOUNT_NUMBER),
    accountName: pick(overrides?.accountName, env.SEPAY_ACCOUNT_NAME),
    orderPrefix: normalizeSepayPrefix(pick(overrides?.orderPrefix, env.SEPAY_ORDER_PREFIX, 'TQ')),
    qrTemplate: pick(overrides?.qrTemplate, env.SEPAY_QR_TEMPLATE, 'compact'),
    webhookApiKey: pick(overrides?.webhookApiKey, env.SEPAY_WEBHOOK_API_KEY),
    apiToken: pick(overrides?.apiToken, env.SEPAY_API_TOKEN),
  };
}

export function isSepayConfigReady(cfg: SepayConfig): boolean {
  return Boolean(cfg.bankCode && cfg.accountNumber && cfg.webhookApiKey);
}

export function isSepayApiConfigReady(cfg: SepayConfig): boolean {
  return Boolean(isSepayConfigReady(cfg) && cfg.apiToken);
}

/** SePay sẵn sàng khi đủ Mã ngân hàng, Số tài khoản và Khóa Webhook API Key. */
export function isSepayConfigured(
  env: NodeJS.ProcessEnv = process.env,
  overrides?: SepayDbOverrides | null
): boolean {
  return isSepayConfigReady(getSepayConfig(env, overrides));
}

/** Bật thêm đối soát chủ động qua SePay User API khi có SEPAY_API_TOKEN. */
export function isSepayApiConfigured(
  env: NodeJS.ProcessEnv = process.env,
  overrides?: SepayDbOverrides | null
): boolean {
  return isSepayApiConfigReady(getSepayConfig(env, overrides));
}

export function buildSepayTransferContent(
  orderCode: number,
  envOrCfg: NodeJS.ProcessEnv | SepayConfig = process.env
): string {
  const cfg = 'orderPrefix' in envOrCfg && 'bankCode' in envOrCfg
    ? (envOrCfg as SepayConfig)
    : getSepayConfig(envOrCfg as NodeJS.ProcessEnv);
  return `${cfg.orderPrefix}${orderCode}`;
}

export function buildSepayQrUrl(
  input: { amountVnd: number; orderCode: number; description?: string },
  envOrCfg: NodeJS.ProcessEnv | SepayConfig = process.env
): string {
  const cfg = 'orderPrefix' in envOrCfg && 'bankCode' in envOrCfg
    ? (envOrCfg as SepayConfig)
    : getSepayConfig(envOrCfg as NodeJS.ProcessEnv);
  if (!cfg.bankCode || !cfg.accountNumber) {
    throw new Error('SEPAY_NOT_CONFIGURED');
  }
  const amount = Math.max(0, Math.round(Number(input.amountVnd) || 0));
  const des = (input.description || buildSepayTransferContent(input.orderCode, cfg)).trim();
  const params = new URLSearchParams();
  params.set('acc', cfg.accountNumber);
  params.set('bank', cfg.bankCode);
  if (amount > 0) params.set('amount', String(amount));
  if (des) params.set('des', des);
  if (cfg.qrTemplate) params.set('template', cfg.qrTemplate);
  return `${SEPAY_QR_BASE}?${params.toString()}`;
}

export function getPublicSepayPaymentInfo(
  order: { orderCode: number; totalVnd: number; qrCode?: string | null; paymentLinkId?: string | null },
  envOrCfg: NodeJS.ProcessEnv | SepayConfig = process.env
): PublicSepayPaymentInfo | null {
  const cfg = 'orderPrefix' in envOrCfg && 'bankCode' in envOrCfg
    ? (envOrCfg as SepayConfig)
    : getSepayConfig(envOrCfg as NodeJS.ProcessEnv);
  if (!cfg.bankCode || !cfg.accountNumber) return null;
  const transferContent = (order.paymentLinkId || buildSepayTransferContent(order.orderCode, cfg)).trim();
  const qrUrl =
    order.qrCode && /^https:\/\/qr\.sepay\.vn\/img\?/i.test(order.qrCode)
      ? order.qrCode
      : buildSepayQrUrl({ amountVnd: order.totalVnd, orderCode: order.orderCode, description: transferContent }, cfg);
  return {
    provider: 'SEPAY',
    bankCode: cfg.bankCode,
    accountNumber: cfg.accountNumber,
    accountName: cfg.accountName,
    orderPrefix: cfg.orderPrefix,
    transferContent,
    amountVnd: Math.max(0, Math.round(Number(order.totalVnd) || 0)),
    qrUrl,
  };
}

/**
 * Xác thực header `Authorization: Apikey <KEY>` từ SePay Webhook theo thời gian hằng số.
 * Không rò độ dài khóa thông qua SHA-256 trước khi timingSafeEqual.
 */
export function verifySepayWebhookAuth(
  authHeader: unknown,
  expectedKey = getSepayConfig().webhookApiKey
): boolean {
  const secret = String(expectedKey || '').trim();
  if (!secret || typeof authHeader !== 'string') return false;
  const match = authHeader.trim().match(/^Apikey\s+(.+)$/i);
  if (!match) return false;
  const provided = match[1].trim();
  if (!provided) return false;
  const expectedDigest = crypto.createHash('sha256').update(secret, 'utf8').digest();
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

/** Trích xuất `orderCode` (số nguyên dương <= 2_147_483_647) theo tiền tố (mặc định TQ). */
export function extractSepayOrderCode(
  source: { code?: unknown; content?: unknown; description?: unknown },
  prefix = getSepayConfig().orderPrefix
): number | null {
  const safePrefix = normalizeSepayPrefix(prefix);
  const escaped = safePrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?:^|[^A-Z0-9])${escaped}[-_:\\s]?(\\d{5,10})(?=$|[^0-9])`, 'i');

  const candidates = [source.code, source.content, source.description];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const text = raw.trim();
    if (!text) continue;
    const matched = text.match(pattern);
    if (matched) {
      const num = Number(matched[1]);
      if (Number.isInteger(num) && num > 0 && num <= MAX_ORDER_CODE) {
        return num;
      }
    }
  }
  return null;
}

/** Kiểm tra tài khoản nhận trong webhook khớp với tài khoản đã cấu hình (hỗ trợ cả VA subAccount). */
export function isMatchingSepayAccount(
  payload: { accountNumber?: unknown; subAccount?: unknown },
  configuredAccount: string
): boolean {
  const expected = normalizeDigits(configuredAccount);
  if (!expected) return true;
  const mainAcc = normalizeDigits(payload.accountNumber);
  const subAcc = normalizeDigits(payload.subAccount);
  if (!mainAcc && !subAcc) return true;
  return mainAcc === expected || subAcc === expected;
}

export function parseSepayWebhookPayload(
  body: unknown,
  envOrCfg: NodeJS.ProcessEnv | SepayConfig = process.env
): ParsedSepayWebhook {
  const cfg = 'orderPrefix' in envOrCfg && 'bankCode' in envOrCfg
    ? (envOrCfg as SepayConfig)
    : getSepayConfig(envOrCfg as NodeJS.ProcessEnv);
  if (!isPlainObject(body)) {
    return {
      ignored: true,
      reason: 'INVALID_PAYLOAD',
      sepayId: '',
      providerTxnId: '',
      orderCode: null,
      amountVnd: 0,
      transferType: '',
      gateway: '',
      accountNumber: '',
      subAccount: '',
      content: '',
      referenceCode: '',
      transactionDate: '',
    };
  }

  const transferType = String(body.transferType ?? '').trim().toLowerCase();
  const sepayId = body.id !== undefined && body.id !== null ? String(body.id).trim() : '';
  const referenceCode = String(body.referenceCode ?? '').trim();
  const providerTxnId = sepayId
    ? `SEPAY-${sepayId}`
    : referenceCode
      ? `SEPAY-REF-${referenceCode}`
      : '';
  const amountVnd = Math.round(Number(body.transferAmount ?? 0));
  const gateway = String(body.gateway ?? '').trim();
  const accountNumber = String(body.accountNumber ?? '').trim();
  const subAccount = String(body.subAccount ?? '').trim();
  const content = String(body.content ?? '').trim();
  const transactionDate = String(body.transactionDate ?? '').trim();
  const orderCode = extractSepayOrderCode(
    { code: body.code, content: body.content, description: body.description },
    cfg.orderPrefix
  );

  const base = {
    sepayId,
    providerTxnId,
    orderCode,
    amountVnd: Number.isFinite(amountVnd) ? amountVnd : 0,
    transferType,
    gateway,
    accountNumber,
    subAccount,
    content,
    referenceCode,
    transactionDate,
  };

  if (transferType !== 'in') {
    return { ...base, ignored: true, reason: 'NOT_INCOMING_TRANSFER' };
  }
  if (!isMatchingSepayAccount({ accountNumber, subAccount }, cfg.accountNumber)) {
    return { ...base, ignored: true, reason: 'ACCOUNT_MISMATCH' };
  }
  if (!providerTxnId) {
    return { ...base, ignored: true, reason: 'MISSING_TXN_ID' };
  }
  if (!Number.isFinite(amountVnd) || amountVnd <= 0) {
    return { ...base, ignored: true, reason: 'INVALID_AMOUNT' };
  }
  if (!orderCode) {
    return { ...base, ignored: true, reason: 'ORDER_CODE_NOT_FOUND' };
  }

  return { ...base, ignored: false };
}

export type SepayReconcileMatch =
  | { found: false }
  | { found: true; amountVnd: number; providerTxnId: string; raw: unknown };

/** Tra cứu giao dịch gần nhất trên SePay User API để Admin đối soát đơn chưa nhận webhook. */
export async function findSepayTransactionForOrder(
  orderCode: number,
  envOrCfg: NodeJS.ProcessEnv | SepayConfig = process.env
): Promise<SepayReconcileMatch> {
  const cfg = 'orderPrefix' in envOrCfg && 'bankCode' in envOrCfg
    ? (envOrCfg as SepayConfig)
    : getSepayConfig(envOrCfg as NodeJS.ProcessEnv);
  if (!isSepayApiConfigReady(cfg)) throw new Error('SEPAY_API_NOT_CONFIGURED');
  const url = new URL(SEPAY_USER_API_TRANSACTIONS);
  url.searchParams.set('account_number', cfg.accountNumber);
  url.searchParams.set('limit', '50');

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${cfg.apiToken}`,
      Accept: 'application/json',
    },
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.messages?.error || body?.error || `SePay API HTTP ${res.status}`);
  }
  const rows: any[] = Array.isArray(body?.transactions) ? body.transactions : [];
  for (const tx of rows) {
    const amountIn = Math.round(Number(tx?.amount_in ?? 0));
    if (!Number.isFinite(amountIn) || amountIn <= 0) continue;
    const matchedCode = extractSepayOrderCode(
      { content: tx?.transaction_content, description: tx?.code },
      cfg.orderPrefix
    );
    if (matchedCode !== orderCode) continue;
    const txId = tx?.id !== undefined && tx?.id !== null ? String(tx.id).trim() : '';
    const ref = String(tx?.reference_number ?? '').trim();
    const providerTxnId = txId ? `SEPAY-${txId}` : ref ? `SEPAY-REF-${ref}` : `SEPAY-ORDER-${orderCode}`;
    return {
      found: true,
      amountVnd: amountIn,
      providerTxnId,
      raw: tx,
    };
  }
  return { found: false };
}

function maskSecretHint(secret: string): string {
  const s = secret.trim();
  if (!s) return '';
  if (s.length <= 6) return '••••';
  return `••••${s.slice(-4)}`;
}

export function getAdminSepayStatus(envOrCfg: NodeJS.ProcessEnv | SepayConfig = process.env) {
  const cfg = 'orderPrefix' in envOrCfg && 'bankCode' in envOrCfg
    ? (envOrCfg as SepayConfig)
    : getSepayConfig(envOrCfg as NodeJS.ProcessEnv);
  const enabled = isSepayConfigReady(cfg);
  const apiEnabled = isSepayApiConfigReady(cfg);
  const sampleQrUrl =
    cfg.bankCode && cfg.accountNumber
      ? buildSepayQrUrl({ amountVnd: 10000, orderCode: 999999 }, cfg)
      : '';
  return {
    enabled,
    apiEnabled,
    bankCode: cfg.bankCode,
    accountNumber: cfg.accountNumber,
    accountName: cfg.accountName,
    orderPrefix: cfg.orderPrefix,
    qrTemplate: cfg.qrTemplate,
    webhookKeyConfigured: Boolean(cfg.webhookApiKey),
    webhookKeyHint: maskSecretHint(cfg.webhookApiKey),
    apiTokenConfigured: Boolean(cfg.apiToken),
    apiTokenHint: maskSecretHint(cfg.apiToken),
    webhookPath: '/api/webhooks/sepay',
    sampleQrUrl,
  };
}
