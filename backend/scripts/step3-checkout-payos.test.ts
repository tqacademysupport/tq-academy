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
import { signPayosData } from '../src/payments/payos.js';

// Chạy từ backend/: npm run test:step3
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

const directory = await mkdtemp(join(tmpdir(), 'tq-step3-'));
const database = join(directory, 'step3.db');
const jwtSecret = 'local-step3-fixture-secret-without-external-access';
const checksumKey = 'step3-fixture-payos-checksum-key-1234567890abcdef';
const originalFetch = globalThis.fetch;
let payosCreateCalls = 0;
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
    PAYOS_CLIENT_ID: 'fixture-client-id',
    PAYOS_API_KEY: 'fixture-api-key',
    PAYOS_CHECKSUM_KEY: checksumKey,
    RESEND_API_KEY: 'fixture-key', RESEND_FROM_EMAIL: 'fixture@example.test',
    SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });

  // Giả lập API tạo link payOS nội bộ, chặn mọi kết nối ra ngoài.
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    if (url === 'https://api-merchant.payos.vn/v2/payment-requests') {
      payosCreateCalls += 1;
      const body = JSON.parse(String(init?.body || '{}'));
      return Response.json({
        code: '00',
        desc: 'success',
        data: {
          checkoutUrl: `https://pay.payos.vn/web/fixture-${body.orderCode}`,
          qrCode: `000201010212FIXTURE${body.orderCode}`,
          paymentLinkId: `link-${body.orderCode}`,
        },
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
      data: { name: `step3 ${role} ${serial}`, role, email: `step3-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const call = async (method: string, path: string, user: User | null, body?: unknown, expect = 200, extraHeaders?: Record<string, string>): Promise<any> => {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...(extraHeaders || {}) };
    if (user) headers.authorization = 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret);
    const response = await fetch(origin + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: any = await response.json();
    assert.equal(response.status, expect, `${method} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };

  const [admin, instructor, buyer, buyer2, underpayer] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor(), actor(), actor(),
  ]);

  const blended = await db.course.create({
    data: {
      title: 'Khóa Blended Step 3', instructor: instructor.name, instructorId: instructor.id,
      type: 'single', deliveryMode: 'BLENDED', tag: 's3', tagColor: '',
      originalPrice: 1_000_000, salePrice: 800_000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const selfPaced = await db.course.create({
    data: {
      title: 'Khóa Video Tự Học Step 3', instructor: instructor.name, instructorId: instructor.id,
      type: 'single', deliveryMode: 'SELF_PACED', tag: 's3', tagColor: '',
      originalPrice: 300_000, salePrice: 200_000, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const openClass = await db.schedule.create({
    data: {
      courseId: blended.id, name: 'Lớp S3-01', code: 'S3-01', days: 'Thứ 2, 4', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/step3-secret', teacherId: instructor.id, maxStudents: 1, isPublished: true,
    },
  });
  const voucher = await db.voucher.create({
    data: {
      code: 'SALE20S3', discountType: 'PERCENT', discountValue: 20, minOrderValue: 100_000,
      maxDiscount: 300_000, usageLimit: 5, usedCount: 0,
      validFrom: new Date(Date.now() - 86_400_000), validTo: new Date(Date.now() + 86_400_000),
      applicableTo: 'COURSES', isActive: true,
    },
  });

  // ---------- 1. Giỏ hàng server ----------
  await call('GET', '/api/cart', admin, undefined, 403);
  await call('POST', '/api/cart/items', instructor, { courseId: selfPaced.id }, 403);
  await call('POST', '/api/cart/items', buyer, { courseId: selfPaced.id, scheduleId: openClass.id }, 201); // scheduleId bị bỏ qua
  await call('POST', '/api/cart/items', buyer, { courseId: blended.id, scheduleId: openClass.id }, 201);
  await call('POST', '/api/cart/items', buyer, { courseId: selfPaced.id }, 201);
  const cart = await call('GET', '/api/cart', buyer);
  assert.equal(cart.items.length, 2);
  assert.ok(cart.items.every((item: any) => item.scheduleId === null && item.scheduleName === null));
  assert.equal(cart.subtotalVnd, 1_000_000);
  assert.equal(cart.payosEnabled, true);
  pass('Giỏ hàng server: chỉ học viên, validate hình thức học, tính tổng từ server');

  // ---------- 2. Checkout + Voucher + Idempotency + Link payOS ----------
  const idemKey = 'idem-step3-checkout-001';
  const checkoutRes = await call('POST', '/api/checkout', buyer, {
    voucherCode: 'sale20s3',
    subtotalVnd: 1, totalVnd: 1, discountVnd: 999_999, // giả mạo giá phải bị bỏ qua
  }, 201, { 'Idempotency-Key': idemKey });
  const order = checkoutRes.order;
  assert.deepEqual([order.status, order.paymentMethod, order.subtotalVnd, order.discountVnd, order.totalVnd, order.voucherCode],
    ['PENDING', 'PAYOS', 1_000_000, 200_000, 800_000, 'SALE20S3']);
  assert.ok(order.checkoutUrl?.includes(String(order.orderCode)));
  assert.equal(payosCreateCalls, 1);

  // Giỏ hàng đã tự dọn sau khi tạo đơn
  assert.equal((await call('GET', '/api/cart', buyer)).items.length, 0);

  // Gửi lặp cùng Idempotency-Key không tạo đơn mới
  const replayRes = await call('POST', '/api/checkout', buyer, { voucherCode: 'sale20s3' }, 200, { 'Idempotency-Key': idemKey });
  assert.equal(replayRes.replayed, true);
  assert.equal(replayRes.order.id, order.id);
  assert.equal(payosCreateCalls, 1);
  pass('Checkout: tính giá & voucher trên server, chống lặp Idempotency-Key, tạo link payOS và dọn giỏ');

  // ---------- 3. Webhook payOS: sai chữ ký, thiếu tiền, hợp lệ và chống lặp ----------
  const webhookData = {
    orderCode: order.orderCode,
    amount: 800_000,
    description: `TQ${order.orderCode}`,
    reference: `FT-STEP3-${order.orderCode}`,
    code: '00',
    desc: 'Thành công',
  };
  const validSig = signPayosData(webhookData, checksumKey);
  await call('POST', '/api/webhooks/payos', null, { data: webhookData, signature: '0'.repeat(64) }, 401);
  assert.equal(await db.enrollment.count({ where: { userId: buyer.id } }), 0);

  // Thiếu tiền trên 1 đơn khác → NEEDS_REVIEW, không cấp quyền
  const underOrder = (await call('POST', '/api/checkout', underpayer, { items: [{ courseId: selfPaced.id }] }, 201)).order;
  const underData = { orderCode: underOrder.orderCode, amount: 150_000, reference: `FT-UNDER-${underOrder.orderCode}`, code: '00' };
  const underRes = await call('POST', '/api/webhooks/payos', null, { data: underData, signature: signPayosData(underData, checksumKey) });
  assert.equal(underRes.status, 'NEEDS_REVIEW');
  assert.equal(await db.enrollment.count({ where: { userId: underpayer.id } }), 0);

  // Gửi đồng thời 3 webhook hợp lệ giống hệt nhau → chỉ cấp đúng 1 lần
  const results = await Promise.all([1, 2, 3].map(() =>
    call('POST', '/api/webhooks/payos', null, { data: webhookData, signature: validSig })
  ));
  assert.equal(results.filter((r) => !r.duplicate).length, 1);
  assert.equal(results.filter((r) => r.duplicate).length, 2);

  const buyerEnrs = await db.enrollment.findMany({ where: { userId: buyer.id } });
  assert.equal(buyerEnrs.length, 2);
  const blendedEnr = buyerEnrs.find((e) => e.courseId === blended.id)!;
  const spEnr = buyerEnrs.find((e) => e.courseId === selfPaced.id)!;
  assert.equal(blendedEnr.registeredScheduleId, null); // trung tâm xếp lớp sau
  assert.equal(spEnr.registeredScheduleId, null);
  assert.equal((await db.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).usedCount, 1);
  assert.equal(await db.payment.count({ where: { orderId: order.id, status: 'SUCCEEDED' } }), 1);
  assert.ok(JSON.stringify(await call('GET', '/api/notifications', buyer)).includes('Thanh toán thành công'));
  pass('Webhook payOS: từ chối sai chữ ký (401), gắn cờ thiếu tiền, cấp quyền nguyên tử và chống lặp đồng thời');

  // ---------- 4. Đơn cũ còn mang scheduleId: cấp khóa, không tự xếp lớp ----------
  // giả lập đơn tạo trước bản 2.0 (item còn scheduleId) rồi webhook về
  const seatRaceOrder = await db.courseOrder.create({
    data: {
      orderCode: 987654321,
      userId: buyer2.id,
      status: 'PENDING',
      paymentMethod: 'PAYOS',
      subtotalVnd: 800_000,
      discountVnd: 0,
      totalVnd: 800_000,
      items: {
        create: [{
          courseId: blended.id,
          scheduleId: openClass.id,
          courseTitle: blended.title,
          scheduleName: openClass.name,
          deliveryMode: 'BLENDED',
          unitPriceVnd: 800_000,
        }],
      },
    },
  });
  const raceData = { orderCode: seatRaceOrder.orderCode, amount: 800_000, reference: 'FT-SEAT-RACE', code: '00' };
  const raceRes = await call('POST', '/api/webhooks/payos', null, { data: raceData, signature: signPayosData(raceData, checksumKey) });
  assert.equal(raceRes.status, 'PAID');
  const buyer2Enr = await db.enrollment.findUniqueOrThrow({ where: { courseId_userId: { courseId: blended.id, userId: buyer2.id } } });
  assert.equal(buyer2Enr.registeredScheduleId, null);
  assert.equal(await db.enrollment.count({ where: { registeredScheduleId: openClass.id } }), 0);
  pass('Đơn cũ mang scheduleId: cấp quyền khóa học, không tự xếp lớp');

  // ---------- 5. Hủy đơn & Đối soát Admin + Doanh thu ----------
  await call('POST', `/api/checkout/orders/${order.id}/cancel`, buyer, {}, 409);
  const cancelTarget = (await call('POST', '/api/checkout', buyer2, { items: [{ courseId: selfPaced.id }] }, 201)).order;
  const cancelled = (await call('POST', `/api/checkout/orders/${cancelTarget.id}/cancel`, buyer2)).order;
  assert.equal(cancelled.status, 'CANCELLED');

  // Đối soát thủ công đơn thiếu tiền sau khi học viên chuyển đủ bổ sung
  const reconciled = await call('POST', `/api/admin/checkout/orders/${underOrder.id}/reconcile`, admin, { manualConfirm: true });
  assert.equal(reconciled.order.status, 'PAID');
  assert.ok(await db.enrollment.findUnique({ where: { courseId_userId: { courseId: selfPaced.id, userId: underpayer.id } } }));

  const adminList = await call('GET', '/api/admin/checkout/orders', admin);
  assert.ok(adminList.summary.totalRevenueVnd >= 1_800_000);
  pass('Hủy đơn, đối soát Admin và tổng doanh thu từ Payment SUCCEEDED hoạt động chính xác');
} finally {
  globalThis.fetch = originalFetch;
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
