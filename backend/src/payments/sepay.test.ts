import assert from 'node:assert/strict';
import { buildSepayQrInfo, extractSepayPaymentCode, isSepayConfigured, isSepayQrConfigured, verifySepayApiKey } from './sepay.js';

const key = 'sepay-secret-key-123';
assert.equal(isSepayConfigured({}), false);
assert.equal(isSepayConfigured({ SEPAY_WEBHOOK_API_KEY: key }), true);
assert.equal(isSepayQrConfigured({}), false);
assert.equal(isSepayQrConfigured({ SEPAY_BANK_CODE: 'MB', SEPAY_ACCOUNT_NUMBER: '0123456789' }), true);

assert.equal(verifySepayApiKey(`Apikey ${key}`, key), true);
assert.equal(verifySepayApiKey(`apikey ${key}`, key), true);
assert.equal(verifySepayApiKey(`Bearer ${key}`, key), false);
assert.equal(verifySepayApiKey('Apikey wrong', key), false);
assert.equal(verifySepayApiKey(undefined, key), false);

assert.equal(extractSepayPaymentCode({ content: 'MBVCB chuyen khoan TQ123456789012' }), 123456789012);
assert.equal(extractSepayPaymentCode({ code: 'TQ99887766' }), 99887766);
assert.equal(extractSepayPaymentCode({ description: 'Thanh toan tq1122334455 ok' }), 1122334455);
assert.equal(extractSepayPaymentCode({ content: 'chuyen tien khong co ma' }), null);

const qr = buildSepayQrInfo(123456789, 500000, {
  SEPAY_BANK_CODE: 'MB',
  SEPAY_ACCOUNT_NUMBER: '0123456789',
  SEPAY_ACCOUNT_NAME: 'TQ ACADEMY',
});
assert.equal(qr.transferContent, 'TQ123456789');
assert.equal(qr.amount, 500000);
assert.ok(qr.qrUrl.startsWith('https://qr.sepay.vn/img?'));
assert.ok(qr.qrUrl.includes('acc=0123456789'));
assert.ok(qr.qrUrl.includes('bank=MB'));
assert.ok(qr.qrUrl.includes('des=TQ123456789'));

process.stdout.write('PASS sepay: cấu hình, xác thực Apikey, trích mã thanh toán và tạo URL QR\n');
