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

const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = [
  '20261210094500_schedule_dates_and_attendance',
  '20261210103500_academic_portal_v2',
  '20261210110000_session_completion',
  '20261219120000_class_teacher_delivery_mode',
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-p09-sepay-'));
const database = join(directory, 'sepay.db');
const jwtSecret = 'local-p09-sepay-fixture-secret';
const sepayKey = 'sepay-test-api-key-987654321';
let prisma: PrismaClient | undefined;
let httpServer: typeof import('../src/server.js').httpServer | undefined;
let io: typeof import('../src/server.js').io | undefined;

try {
  execFileSync(process.env.TQ_SCHEDULE_TEST_PYTHON || 'python', ['-I', '-c', [
    'import pathlib, sqlite3, sys',
    'source = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True)',
    'target = sqlite3.connect(sys.argv[2])',
    'source.backup(target)',
    'has = lambda name: target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (name,)).fetchone()',
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:6]):',
    '    if not has(marker): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "teacherId" for c in target.execute("PRAGMA table_info(Schedule)")): target.executescript(pathlib.Path(sys.argv[6]).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: '', SMTP_HOST: '', TELEGRAM_BOT_TOKEN: '', GROQ_API_KEY: '',
    SEPAY_WEBHOOK_API_KEY: sepayKey,
    SEPAY_BANK_CODE: 'MB',
    SEPAY_ACCOUNT_NUMBER: '0123456789',
    SEPAY_ACCOUNT_NAME: 'TQ ACADEMY',
  });
  console.log = () => {};

  const db = new PrismaClient({ datasourceUrl: 'file:' + database.replaceAll('\\', '/') });
  prisma = db;
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;
  const server = await import('../src/server.js');
  httpServer = server.httpServer;
  io = server.io;
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  const student = await prisma.user.create({
    data: { email: 'student.p09@test.local', name: 'HV SePay', password: 'x', role: 'HOC_VIEN' },
  });
  const other = await prisma.user.create({
    data: { email: 'other.p09@test.local', name: 'HV Khac', password: 'x', role: 'HOC_VIEN' },
  });
  const course = await prisma.course.findFirstOrThrow({ where: { status: 'active', salePrice: { gt: 0 } }, select: { id: true, salePrice: true } });

  const sToken = jwt.sign({ id: student.id, role: student.role }, jwtSecret, { expiresIn: '1h' });
  const oToken = jwt.sign({ id: other.id, role: other.role }, jwtSecret, { expiresIn: '1h' });

  const orderRes = await fetch(baseUrl + '/api/course-orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sToken}` },
    body: JSON.stringify({ courseId: course.id }),
  });
  const orderBody = await orderRes.json() as any;
  assert.equal(orderRes.status, 201, JSON.stringify(orderBody));
  const paymentCode: number = orderBody.order.paymentCode;
  const amount: number = orderBody.order.totalNum;

  // 1. GET /api/course-orders/:id/sepay-qr: người khác 404, chủ đơn 200 kèm qrUrl
  const qrOther = await fetch(baseUrl + `/api/course-orders/${orderBody.order.id}/sepay-qr`, {
    headers: { Authorization: `Bearer ${oToken}` },
  });
  assert.equal(qrOther.status, 404);
  const qrOk = await fetch(baseUrl + `/api/course-orders/${orderBody.order.id}/sepay-qr`, {
    headers: { Authorization: `Bearer ${sToken}` },
  });
  const qrBody = await qrOk.json() as any;
  assert.equal(qrOk.status, 200, JSON.stringify(qrBody));
  assert.equal(qrBody.transferContent, `TQ${paymentCode}`);
  assert.ok(String(qrBody.qrUrl).startsWith('https://qr.sepay.vn/img?'));
  process.stdout.write('PASS GET /api/course-orders/:id/sepay-qr tạo mã QR chuẩn SePay và kiểm quyền\n');

  // 2. Sai API key -> 401
  const badKey = await fetch(baseUrl + '/api/payments/sepay/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Apikey wrong-key' },
    body: JSON.stringify({ transferType: 'in', transferAmount: amount, content: `CK TQ${paymentCode}` }),
  });
  assert.equal(badKey.status, 401);
  process.stdout.write('PASS chặn webhook SePay sai API Key (401)\n');

  // 3. Giao dịch tiền ra (out) -> bỏ qua
  const outTx = await fetch(baseUrl + '/api/payments/sepay/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Apikey ${sepayKey}` },
    body: JSON.stringify({ transferType: 'out', transferAmount: amount, content: `TQ${paymentCode}` }),
  });
  const outBody = await outTx.json() as any;
  assert.equal(outTx.status, 200);
  assert.equal(outBody.ignored, true);

  // 4. Chuyển thiếu tiền -> 400, không cấp quyền
  const underpay = await fetch(baseUrl + '/api/payments/sepay/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Apikey ${sepayKey}` },
    body: JSON.stringify({ transferType: 'in', transferAmount: Math.max(0, amount - 1000), content: `Thanh toan TQ${paymentCode}` }),
  });
  assert.equal(underpay.status, 400);
  const enr0 = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId: course.id, userId: student.id } } });
  assert.equal(enr0, null);
  process.stdout.write('PASS chặn webhook SePay chuyển thiếu tiền (400)\n');

  // 5. Chuyển đủ tiền -> 200, tự động duyệt đơn & cấp quyền học
  const ok1 = await fetch(baseUrl + '/api/payments/sepay/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Apikey ${sepayKey}` },
    body: JSON.stringify({ id: 92704, gateway: 'MBBank', transferType: 'in', transferAmount: amount, content: `MBVCB chuyen khoan TQ${paymentCode}` }),
  });
  const ok1Body = await ok1.json() as any;
  assert.equal(ok1.status, 200, JSON.stringify(ok1Body));
  assert.equal(ok1Body.success, true);
  assert.equal(ok1Body.orderId, orderBody.order.id);
  const enr1 = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId: course.id, userId: student.id } } });
  assert.ok(enr1, 'Phải tự động tạo Enrollment sau webhook SePay hợp lệ');
  process.stdout.write('PASS webhook SePay hợp lệ tự động duyệt đơn và cấp quyền học\n');

  // 6. Gửi lại webhook lần 2 (idempotent) -> 200 alreadyProcessed: true
  const ok2 = await fetch(baseUrl + '/api/payments/sepay/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Apikey ${sepayKey}` },
    body: JSON.stringify({ id: 92704, gateway: 'MBBank', transferType: 'in', transferAmount: amount, content: `MBVCB chuyen khoan TQ${paymentCode}` }),
  });
  const ok2Body = await ok2.json() as any;
  assert.equal(ok2.status, 200);
  assert.equal(ok2Body.alreadyProcessed, true);
  process.stdout.write('PASS webhook SePay lặp lại được xử lý idempotent, không cấp quyền trùng\n');
} finally {
  if (io) await io.close().catch(() => {});
  if (httpServer?.listening) await new Promise<void>((r) => httpServer!.close(() => r()));
  await prisma?.$disconnect().catch(() => {});
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
