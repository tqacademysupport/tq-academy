import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import {
  isPayosConfigured,
  payosConfigHandler,
  signPayosData,
  signPayosPaymentRequest,
  verifyPayosSignature,
} from './payos.js';

const names = ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'] as const;
const full = { PAYOS_CLIENT_ID: 'fixture-client', PAYOS_API_KEY: 'fixture-api', PAYOS_CHECKSUM_KEY: 'fixture-checksum' };

// ---------- isPayosConfigured ----------
assert.equal(isPayosConfigured(full), true);
assert.equal(isPayosConfigured({}), false);
for (const name of names) {
  for (const value of [undefined, '', '   ']) assert.equal(isPayosConfigured({ ...full, [name]: value }), false, name);
}

// ---------- Chữ ký: dữ liệu mẫu trong tài liệu payOS ----------
const key = '1a54716c8f0efb2744fb28b6e38b25da7f67a925d98bc1c18bd8faaecadd7675';
const signature = '412e915d2871504ed31be63c8f62a149a4410d34c4c42affc9006ef9917eaa03';
const data = {
  orderCode: 123, amount: 3000, description: 'VQRIO123', accountNumber: '12345678', reference: 'TF230204212323',
  transactionDateTime: '2023-02-04 18:25:00', currency: 'VND', paymentLinkId: '124c33293c43417ab7879e14c8d9eb18',
  code: '00', desc: 'Thành công', counterAccountBankId: '', counterAccountBankName: '', counterAccountName: '',
  counterAccountNumber: '', virtualAccountName: '', virtualAccountNumber: '',
};
assert.equal(signPayosData(data, key), signature);
assert.equal(verifyPayosSignature(data, signature, key), true);
assert.equal(verifyPayosSignature(data, signature.toUpperCase(), key), true);
assert.equal(verifyPayosSignature({ ...data, virtualAccountName: null }, signature, key), true); // null = rỗng

assert.equal(verifyPayosSignature({ ...data, amount: 3001 }, signature, key), false);
assert.equal(verifyPayosSignature(data, signature, 'khoa-sai'), false);
assert.equal(verifyPayosSignature(data, signature, ''), false);
for (const bad of ['', 'abc', signature.slice(0, -1), signature + '0', 'z'.repeat(64), '0'.repeat(64), undefined, null, 123, [signature]]) {
  assert.equal(verifyPayosSignature(data, bad, key), false, String(bad));
}
for (const bad of [undefined, null, 'x', [data]]) assert.equal(verifyPayosSignature(bad, signature, key), false);
assert.throws(() => signPayosData(data, ''));

const hmac = (text: string) => crypto.createHmac('sha256', key).update(text).digest('hex');
assert.equal(signPayosData({ b: [{ y: 2, x: 1 }], a: null, c: undefined }, key), hmac('a=&b=[{"x":1,"y":2}]'));
const request = { returnUrl: 'https://a.test/ok?x=1', orderCode: 7, description: 'TQ7', cancelUrl: 'https://a.test/huy', amount: 2000 };
assert.equal(
  signPayosPaymentRequest({ ...request, buyerName: 'khong ky' } as typeof request, key),
  hmac('amount=2000&cancelUrl=https://a.test/huy&description=TQ7&orderCode=7&returnUrl=https://a.test/ok?x=1'),
);

// ---------- GET /api/payments/config ----------
const app = express();
app.get('/api/payments/config', payosConfigHandler);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/payments/config`;
  const read = async () => {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    return response.json();
  };
  for (const name of names) delete process.env[name];
  assert.deepEqual(await read(), { provider: 'payos', enabled: false });
  Object.assign(process.env, full);
  assert.deepEqual(await read(), { provider: 'payos', enabled: true }); // không lộ khóa
} finally {
  server.close();
}
console.log('PASS payos: cấu hình, chữ ký, GET /api/payments/config');
