import assert from 'node:assert/strict';
import {
  buildSepayQrUrl,
  buildSepayTransferContent,
  extractSepayOrderCode,
  getAdminSepayStatus,
  getPublicSepayPaymentInfo,
  isSepayApiConfigured,
  isSepayConfigured,
  parseSepayWebhookPayload,
  verifySepayWebhookAuth,
} from './sepay.js';

const fullEnv: NodeJS.ProcessEnv = {
  SEPAY_BANK_CODE: 'MB',
  SEPAY_ACCOUNT_NUMBER: '0123456789',
  SEPAY_ACCOUNT_NAME: 'LAM TRAN QUAN',
  SEPAY_ORDER_PREFIX: 'TQ',
  SEPAY_QR_TEMPLATE: 'compact',
  SEPAY_WEBHOOK_API_KEY: 'sepay-secret-webhook-key-999',
  SEPAY_API_TOKEN: 'sepay-user-bearer-token-888',
};

// ---------- isSepayConfigured & isSepayApiConfigured ----------
assert.equal(isSepayConfigured(fullEnv), true);
assert.equal(isSepayApiConfigured(fullEnv), true);
assert.equal(isSepayConfigured({}), false);
for (const key of ['SEPAY_BANK_CODE', 'SEPAY_ACCOUNT_NUMBER', 'SEPAY_WEBHOOK_API_KEY'] as const) {
  assert.equal(isSepayConfigured({ ...fullEnv, [key]: '' }), false, key);
  assert.equal(isSepayConfigured({ ...fullEnv, [key]: '   ' }), false, key);
}
assert.equal(isSepayConfigured({ ...fullEnv, SEPAY_API_TOKEN: '' }), true);
assert.equal(isSepayApiConfigured({ ...fullEnv, SEPAY_API_TOKEN: '' }), false);

// ---------- QR URL & transfer content ----------
assert.equal(buildSepayTransferContent(123456789, fullEnv), 'TQ123456789');
const qrUrl = buildSepayQrUrl({ amountVnd: 2_000_000, orderCode: 123456789 }, fullEnv);
assert.ok(qrUrl.startsWith('https://qr.sepay.vn/img?'));
const parsedUrl = new URL(qrUrl);
assert.equal(parsedUrl.searchParams.get('acc'), '0123456789');
assert.equal(parsedUrl.searchParams.get('bank'), 'MB');
assert.equal(parsedUrl.searchParams.get('amount'), '2000000');
assert.equal(parsedUrl.searchParams.get('des'), 'TQ123456789');
assert.equal(parsedUrl.searchParams.get('template'), 'compact');

const pubInfo = getPublicSepayPaymentInfo({ orderCode: 123456789, totalVnd: 2_000_000 }, fullEnv);
assert.ok(pubInfo);
assert.equal(pubInfo.bankCode, 'MB');
assert.equal(pubInfo.accountNumber, '0123456789');
assert.equal(pubInfo.accountName, 'LAM TRAN QUAN');
assert.equal(pubInfo.transferContent, 'TQ123456789');
assert.equal((pubInfo as any).webhookApiKey, undefined);
assert.equal((pubInfo as any).apiToken, undefined);

const adminStatus = getAdminSepayStatus(fullEnv);
assert.equal(adminStatus.enabled, true);
assert.equal(adminStatus.apiEnabled, true);
assert.equal(adminStatus.webhookKeyConfigured, true);
assert.equal(adminStatus.apiTokenConfigured, true);
assert.equal(JSON.stringify(adminStatus).includes('sepay-secret-webhook-key-999'), false);
assert.equal(JSON.stringify(adminStatus).includes('sepay-user-bearer-token-888'), false);

// ---------- Webhook Authorization header ----------
assert.equal(verifySepayWebhookAuth('Apikey sepay-secret-webhook-key-999', fullEnv.SEPAY_WEBHOOK_API_KEY), true);
assert.equal(verifySepayWebhookAuth('apikey sepay-secret-webhook-key-999', fullEnv.SEPAY_WEBHOOK_API_KEY), true);
assert.equal(verifySepayWebhookAuth('APIKEY   sepay-secret-webhook-key-999', fullEnv.SEPAY_WEBHOOK_API_KEY), true);
for (const bad of [
  undefined,
  null,
  '',
  'Bearer sepay-secret-webhook-key-999',
  'Apikey wrong-key',
  'Apikey ',
  'sepay-secret-webhook-key-999',
]) {
  assert.equal(verifySepayWebhookAuth(bad, fullEnv.SEPAY_WEBHOOK_API_KEY), false, String(bad));
}
assert.equal(verifySepayWebhookAuth('Apikey anything', ''), false);

// ---------- Order code extraction ----------
assert.equal(extractSepayOrderCode({ code: 'TQ123456789' }, 'TQ'), 123456789);
assert.equal(extractSepayOrderCode({ content: 'MBVCB.9999.TQ123456789.CT tu NGUYEN VAN A' }, 'TQ'), 123456789);
assert.equal(extractSepayOrderCode({ content: 'chuyen tien tq 987654321 hoc phi' }, 'TQ'), 987654321);
assert.equal(extractSepayOrderCode({ content: 'thanh toan TQ-55566677' }, 'TQ'), 55566677);
assert.equal(extractSepayOrderCode({ content: 'khong co ma don 123456' }, 'TQ'), null);
assert.equal(extractSepayOrderCode({ content: 'XTQ123456789' }, 'TQ'), null); // không khớp tiền tố lệch

// ---------- parseSepayWebhookPayload ----------
const validParsed = parseSepayWebhookPayload(
  {
    id: 92704,
    gateway: 'MBBank',
    transactionDate: '2026-12-20 21:05:00',
    accountNumber: '0123456789',
    subAccount: '',
    code: 'TQ123456789',
    content: 'TQ123456789 chuyen tien',
    transferType: 'in',
    transferAmount: 2_000_000,
    referenceCode: 'FT261220001',
  },
  fullEnv
);
assert.equal(validParsed.ignored, false);
assert.equal(validParsed.providerTxnId, 'SEPAY-92704');
assert.equal(validParsed.orderCode, 123456789);
assert.equal(validParsed.amountVnd, 2_000_000);

// VA subAccount match
const vaParsed = parseSepayWebhookPayload(
  {
    id: 92705,
    accountNumber: '9999999999',
    subAccount: '0123456789',
    content: 'TQ123456789',
    transferType: 'in',
    transferAmount: 2_000_000,
  },
  fullEnv
);
assert.equal(vaParsed.ignored, false);

// Outgoing transfer ignored
const outParsed = parseSepayWebhookPayload(
  { id: 92706, accountNumber: '0123456789', content: 'TQ123456789', transferType: 'out', transferAmount: 2_000_000 },
  fullEnv
);
assert.equal(outParsed.ignored, true);
assert.equal(outParsed.reason, 'NOT_INCOMING_TRANSFER');

// Mismatched bank account ignored
const wrongAcc = parseSepayWebhookPayload(
  { id: 92707, accountNumber: '8888888888', content: 'TQ123456789', transferType: 'in', transferAmount: 2_000_000 },
  fullEnv
);
assert.equal(wrongAcc.ignored, true);
assert.equal(wrongAcc.reason, 'ACCOUNT_MISMATCH');

console.log('PASS sepay: cấu hình, QR VietQR, xác thực Apikey, tách mã đơn và parse webhook');
