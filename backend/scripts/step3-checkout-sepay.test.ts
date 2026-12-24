import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';

// Chạy từ backend/: npm run test:step3:sepay
const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = [
  '20261210094500_schedule_dates_and_attendance',
  '20261210103500_academic_portal_v2',
  '20261210110000_session_completion',
  '20261219120000_class_teacher_delivery_mode',
  '20261219163000_lessons_class_docs_grading',
  '20261219170000_cart_course_orders_payos',
  '20261219173000_notifications_read_outbox',
  '20261219180000_reviews_discussions',
  '20261219183000_course_categories',
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-sepay-'));
const database = join(directory, 'sepay.db');
const jwtSecret = 'local-sepay-fixture-secret-without-external-access';
const webhookApiKey = 'fixture-sepay-webhook-secret-key-2026';
const apiToken = 'fixture-sepay-user-api-token-2026';
const originalFetch = globalThis.fetch;
let reconcileOrderCode = 0;
let reconcileAmountVnd = 0;
let sepayApiCalls = 0;
let prisma: PrismaClient | undefined;
let httpServer: typeof import('../src/server.js').httpServer | undefined;
let io: typeof import('../src/server.js').io | undefined;

try {
  execFileSync(process.env.TQ_SCHEDULE_TEST_PYTHON || 'python', ['-I', '-c', [
    'import pathlib, sqlite3, sys',
    'source = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True)',
    'target = sqlite3.connect(sys.argv[2])',
    'source.backup(target)',
    'if not any(c[1] == "accessStatus" for c in target.execute("PRAGMA table_info(Enrollment)")): target.executescript("ALTER TABLE Enrollment ADD COLUMN accessStatus TEXT NOT NULL DEFAULT \'ACTIVE\'; ALTER TABLE Enrollment ADD COLUMN revokedAt DATETIME; ALTER TABLE Enrollment ADD COLUMN revokedReason TEXT NOT NULL DEFAULT \'\'; CREATE INDEX IF NOT EXISTS Enrollment_userId_accessStatus_idx ON Enrollment(userId, accessStatus); CREATE INDEX IF NOT EXISTS Enrollment_courseId_accessStatus_idx ON Enrollment(courseId, accessStatus);")',
    'has = lambda name: target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (name,)).fetchone()',
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:6]):',
    '    if not has(marker): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "teacherId" for c in target.execute("PRAGMA table_info(Schedule)")): target.executescript(pathlib.Path(sys.argv[6]).read_text(encoding="utf-8-sig"))',
    'if not has("Chapter"): target.executescript(pathlib.Path(sys.argv[7]).read_text(encoding="utf-8-sig"))',
    'if not has("CourseOrder"): target.executescript(pathlib.Path(sys.argv[8]).read_text(encoding="utf-8-sig"))',
    'if not has("NotificationOutbox"): target.executescript(pathlib.Path(sys.argv[9]).read_text(encoding="utf-8-sig"))',
    'if not has("CourseReview"): target.executescript(pathlib.Path(sys.argv[10]).read_text(encoding="utf-8-sig"))',
    'if not has("CourseCategory"): target.executescript(pathlib.Path(sys.argv[11]).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    SEPAY_BANK_CODE: 'MB',
    SEPAY_ACCOUNT_NUMBER: '0987654321',
    SEPAY_ACCOUNT_NAME: 'TQ ACADEMY',
    SEPAY_ORDER_PREFIX: 'TQ',
    SEPAY_QR_TEMPLATE: 'compact',
    SEPAY_WEBHOOK_API_KEY: webhookApiKey,
    SEPAY_API_TOKEN: apiToken,
    PAYOS_CLIENT_ID: '', PAYOS_API_KEY: '', PAYOS_CHECKSUM_KEY: '',
    RESEND_API_KEY: 'fixture-key', RESEND_FROM_EMAIL: 'fixture@example.test',
    SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });

  // Giả lập SePay User API để kiểm thử đối soát chủ động, không gọi mạng ngoài.
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    if (url.startsWith('https://my.sepay.vn/userapi/transactions/list')) {
      sepayApiCalls += 1;
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization || '';
      assert.equal(auth, `Bearer ${apiToken}`);
      return Response.json({
        status: 200,
        transactions: reconcileOrderCode
          ? [
              {
                id: '880011',
                transaction_date: '2026-12-20 21:10:00',
                account_number: '0987654321',
                amount_in: String(reconcileAmountVnd),
                amount_out: '0.00',
                transaction_content: `MBVCB TQ${reconcileOrderCode} hoc phi`,
                reference_number: `FT-SEPAY-REC-${reconcileOrderCode}`,
              },
            ]
          : [],
      });
    }
    return Response.json({ id: 'fixture-mail' });
  };
  console.log = () => {};

  const db = new PrismaClient({ datasourceUrl: 'file:' + database.replaceAll('\\', '/') });
  prisma = db;
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;
  const server = await import('../src/server.js');
  httpServer = server.httpServer;
  io = server.io;
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const origin = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  const pass = (name: string) => process.stdout.write(`PASS ${name}\n`);
  type User = { id: string; role: string };
  let serial = 0;
  const actor = (role = 'HOC_VIEN') => {
    serial += 1;
    return db.user.create({
      data: { name: `sepay ${role} ${serial}`, role, email: `sepay-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const call = async (
    method: string,
    path: string,
    user: User | null,
    body?: unknown,
    expect = 200,
    extraHeaders?: Record<string, string>
  ): Promise<any> => {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...(extraHeaders || {}) };
    if (user) headers.authorization = 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret);
    const response = await fetch(origin + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: any = await response.json();
    assert.equal(response.status, expect, `${method} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };

  const [admin, instructor, buyer, underpayer, reconcileBuyer] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor(), actor(), actor(),
  ]);

  const liveCourse = await db.course.create({
    data: {
      title: 'Khóa Live SePay Test', instructor: instructor.name, instructorId: instructor.id,
      type: 'single', deliveryMode: 'LIVE', tag: 'sepay', tagColor: '',
      originalPrice: 2_500_000, salePrice: 2_000_000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const selfPaced = await db.course.create({
    data: {
      title: 'Khóa Video SePay Test', instructor: instructor.name, instructorId: instructor.id,
      type: 'single', deliveryMode: 'SELF_PACED', tag: 'sepay', tagColor: '',
      originalPrice: 600_000, salePrice: 500_000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });

  // ---------- 1. /api/payments/config & /api/admin/payments/sepay-status (không lộ bí mật) ----------
  const pubCfg = await call('GET', '/api/payments/config', null);
  assert.equal(pubCfg.provider, 'sepay');
  assert.equal(pubCfg.enabled, true);
  assert.equal(pubCfg.activeProvider, 'SEPAY');
  assert.equal(pubCfg.sepay.bankCode, 'MB');
  assert.equal(pubCfg.sepay.accountNumber, '0987654321');
  assert.equal(JSON.stringify(pubCfg).includes(webhookApiKey), false);
  assert.equal(JSON.stringify(pubCfg).includes(apiToken), false);

  await call('GET', '/api/admin/payments/sepay-status', buyer, undefined, 403);
  const adminStatus = await call('GET', '/api/admin/payments/sepay-status', admin);
  assert.equal(adminStatus.enabled, true);
  assert.equal(adminStatus.apiEnabled, true);
  assert.equal(adminStatus.webhookKeyConfigured, true);
  assert.equal(adminStatus.webhookPath, '/api/webhooks/sepay');
  assert.equal(JSON.stringify(adminStatus).includes(webhookApiKey), false);
  assert.equal(JSON.stringify(adminStatus).includes(apiToken), false);
  pass('Cấu hình công khai và Admin SePay không lộ khóa bí mật');

  // ---------- 2. Checkout tạo đơn SEPAY + QR VietQR động ----------
  const checkoutRes = await call('POST', '/api/checkout', buyer, {
    items: [{ courseId: liveCourse.id }],
  }, 201, { 'Idempotency-Key': 'idem-sepay-001' });
  const order = checkoutRes.order;
  assert.equal(order.paymentMethod, 'SEPAY');
  assert.equal(order.status, 'PENDING');
  assert.equal(order.totalVnd, 2_000_000);
  assert.equal(order.paymentLinkId, `TQ${order.orderCode}`);
  assert.ok(order.qrCode?.startsWith('https://qr.sepay.vn/img?'));
  assert.equal(order.sepayPayment?.bankCode, 'MB');
  assert.equal(order.sepayPayment?.transferContent, `TQ${order.orderCode}`);

  const detail = await call('GET', `/api/checkout/orders/${order.id}`, buyer);
  assert.equal(detail.sepayPayment?.accountNumber, '0987654321');
  pass('Checkout tạo đơn SEPAY kèm ảnh QR VietQR động và thông tin chuyển khoản');

  // ---------- 3. Webhook SePay: sai Apikey (401), giao dịch ra (bỏ qua), thiếu tiền, hợp lệ đồng thời ----------
  const validPayload = {
    id: 770001,
    gateway: 'MBBank',
    transactionDate: '2026-12-20 21:06:00',
    accountNumber: '0987654321',
    subAccount: '',
    code: `TQ${order.orderCode}`,
    content: `MBVCB.1234.TQ${order.orderCode}.HOC PHI`,
    transferType: 'in',
    transferAmount: 2_000_000,
    referenceCode: 'FT261220999',
  };

  // Không có hoặc sai Apikey → 401
  await call('POST', '/api/webhooks/sepay', null, validPayload, 401);
  await call('POST', '/api/webhooks/sepay', null, validPayload, 401, { Authorization: 'Apikey wrong-key' });
  await call('POST', '/api/webhooks/sepay', null, validPayload, 401, { Authorization: `Bearer ${webhookApiKey}` });
  assert.equal(await db.enrollment.count({ where: { userId: buyer.id } }), 0);

  // Giao dịch tiền ra (out) → 200 ignored, không cấp quyền
  const outRes = await call(
    'POST',
    '/api/webhooks/sepay',
    null,
    { ...validPayload, id: 770002, transferType: 'out' },
    200,
    { Authorization: `Apikey ${webhookApiKey}` }
  );
  assert.equal(outRes.ignored, true);
  assert.equal(await db.enrollment.count({ where: { userId: buyer.id } }), 0);

  // Thiếu tiền → NEEDS_REVIEW, không cấp quyền
  const underOrder = (await call('POST', '/api/checkout', underpayer, { items: [{ courseId: selfPaced.id }] }, 201)).order;
  const underRes = await call(
    'POST',
    '/api/webhooks/sepay',
    null,
    {
      id: 770003,
      gateway: 'MBBank',
      accountNumber: '0987654321',
      content: `Chuyen khoan TQ${underOrder.orderCode}`,
      transferType: 'in',
      transferAmount: 300_000,
    },
    200,
    { Authorization: `Apikey ${webhookApiKey}` }
  );
  assert.equal(underRes.status, 'NEEDS_REVIEW');
  assert.equal(await db.enrollment.count({ where: { userId: underpayer.id } }), 0);

  // 3 webhook SePay hợp lệ đến đồng thời (kèm User-Agent PHP/Guzzle/curl như máy chủ SePay thật) → chỉ cấp quyền đúng 1 lần, không tự xếp lớp
  const concurrent = await Promise.all([1, 2, 3].map(() =>
    call('POST', '/api/webhooks/sepay', null, validPayload, 200, {
      Authorization: `Apikey ${webhookApiKey}`,
      'User-Agent': 'GuzzleHttp/7 curl/7.81.0 PHP/8.2',
    })
  ));
  assert.equal(concurrent.filter((r) => !r.duplicate).length, 1);
  assert.equal(concurrent.filter((r) => r.duplicate).length, 2);

  const enr = await db.enrollment.findUniqueOrThrow({
    where: { courseId_userId: { courseId: liveCourse.id, userId: buyer.id } },
  });
  assert.equal(enr.registeredScheduleId, null);
  assert.equal(await db.payment.count({ where: { orderId: order.id, provider: 'SEPAY', status: 'SUCCEEDED' } }), 1);
  pass('Webhook SePay: xác thực Apikey, lọc tiền ra, gắn cờ thiếu tiền và cấp quyền nguyên tử chống lặp');

  // ---------- 4. Admin đối soát chủ động qua SePay User API ----------
  const recOrder = (await call('POST', '/api/checkout', reconcileBuyer, { items: [{ courseId: selfPaced.id }] }, 201)).order;
  reconcileOrderCode = 0;
  await call('POST', `/api/admin/checkout/orders/${recOrder.id}/reconcile`, admin, { manualConfirm: false }, 409);

  reconcileOrderCode = recOrder.orderCode;
  reconcileAmountVnd = 500_000;
  const reconciled = await call('POST', `/api/admin/checkout/orders/${recOrder.id}/reconcile`, admin, { manualConfirm: false });
  assert.equal(reconciled.order.status, 'PAID');
  assert.equal(sepayApiCalls, 2);
  assert.ok(await db.enrollment.findUnique({ where: { courseId_userId: { courseId: selfPaced.id, userId: reconcileBuyer.id } } }));
  pass('Admin đối soát chủ động đơn SePay qua SePay User API thành công');

  // ---------- 5. Admin lưu cấu hình SePay qua API (DB override + không lộ khóa) ----------
  await call('PUT', '/api/admin/payments/sepay-config', buyer, { bankCode: 'ACB', accountNumber: '11223344' }, 403);
  const rotatedKey = 'db-saved-sepay-webhook-key-2026';
  const savedCfg = await call('PUT', '/api/admin/payments/sepay-config', admin, {
    bankCode: 'ACB',
    accountNumber: '1122334455',
    accountName: 'TQ ACADEMY TEST',
    orderPrefix: 'TQA',
    qrTemplate: 'compact',
    webhookApiKey: rotatedKey,
  });
  assert.equal(savedCfg.status.enabled, true);
  assert.equal(savedCfg.status.bankCode, 'ACB');
  assert.equal(savedCfg.status.orderPrefix, 'TQA');
  assert.equal(savedCfg.status.webhookKeyHint, '••••2026');
  assert.equal(JSON.stringify(savedCfg).includes(rotatedKey), false);

  const genericAdminSettings = await call('GET', '/api/admin/settings', admin);
  assert.equal(JSON.stringify(genericAdminSettings).includes(rotatedKey), false);
  const updatedPub = await call('GET', '/api/payments/config', null);
  assert.equal(updatedPub.sepay.bankCode, 'ACB');
  assert.equal(updatedPub.sepay.orderPrefix, 'TQA');
  assert.equal(JSON.stringify(updatedPub).includes(rotatedKey), false);
  pass('Admin cập nhật cấu hình SePay vào DB an toàn, che khóa ở mọi API');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
