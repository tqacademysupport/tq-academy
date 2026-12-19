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

const directory = await mkdtemp(join(tmpdir(), 'tq-p06-voucher-'));
const database = join(directory, 'voucher.db');
const jwtSecret = 'local-p06-voucher-fixture-secret';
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
    'if not any(c[1] == "teacherId" for c in target.execute("PRAGMA table_info(Schedule)")): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: '', SMTP_HOST: '', TELEGRAM_BOT_TOKEN: '', GROQ_API_KEY: '',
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

  const tokenFor = (user: { id: string; email: string; role: string }) =>
    jwt.sign({ id: user.id, role: user.role }, jwtSecret, { expiresIn: '1h' });

  async function api(method: string, path: string, token: string, body?: unknown) {
    const res = await fetch(baseUrl + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => null) as any };
  }

  const admin = await prisma.user.create({
    data: { email: 'admin.p06@test.local', name: 'Admin P06', password: 'x', role: 'ADMIN' },
  });
  const student1 = await prisma.user.create({
    data: { email: 'student1.p06@test.local', name: 'HV 1', password: 'x', role: 'HOC_VIEN' },
  });
  const student2 = await prisma.user.create({
    data: { email: 'student2.p06@test.local', name: 'HV 2', password: 'x', role: 'HOC_VIEN' },
  });
  const course = await prisma.course.create({
    data: {
      title: 'Khóa P06 Voucher',
      instructor: 'GV P06',
      type: 'ONLINE',
      tag: 'P06',
      tagColor: '#000000',
      thumbnail: '',
      curriculum: '[]',
      originalPrice: 1000000,
      salePrice: 800000,
      status: 'active',
      deliveryMode: 'SELF_PACED',
    },
  });
  const voucher = await prisma.voucher.create({
    data: {
      code: 'TQ20OFF',
      discountType: 'PERCENT',
      discountValue: 20,
      maxDiscount: 100000,
      minOrderValue: 500000,
      usageLimit: 1,
      usedCount: 0,
      applicableTo: 'COURSE',
      validFrom: new Date(Date.now() - 3600_000),
      validTo: new Date(Date.now() + 3600_000),
      isActive: true,
    },
  });

  const adminToken = tokenFor(admin);
  const s1Token = tokenFor(student1);
  const s2Token = tokenFor(student2);

  // 1. HV1 đặt mua kèm voucher TQ20OFF -> giảm 100.000đ (20% của 800k = 160k, trần maxDiscount = 100k)
  const create1 = await api('POST', '/api/course-orders', s1Token, {
    courseId: course.id,
    voucherCode: 'TQ20OFF',
  });
  assert.equal(create1.status, 201, JSON.stringify(create1.data));
  assert.equal(create1.data.order.unitPrice, 800000);
  assert.equal(create1.data.order.discountAmount, 100000);
  assert.equal(create1.data.order.totalNum, 700000);
  assert.equal(create1.data.order.voucherCode, 'TQ20OFF');

  const vAfter1 = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
  assert.equal(vAfter1.usedCount, 1);

  // 2. HV2 dùng cùng mã khi đã hết lượt -> 400 INVALID_VOUCHER
  const create2 = await api('POST', '/api/course-orders', s2Token, {
    courseId: course.id,
    voucherCode: 'TQ20OFF',
  });
  assert.equal(create2.status, 400);
  assert.equal(create2.data.code, 'INVALID_VOUCHER');
  process.stdout.write('PASS áp dụng voucher khi đặt mua khóa học và chặn khi hết lượt\n');

  // 3. HV1 hủy đơn -> hoàn lượt voucher về 0 -> HV2 đặt được
  const cancel1 = await api('POST', `/api/course-orders/${create1.data.order.id}/cancel`, s1Token);
  assert.equal(cancel1.status, 200);
  const vAfterCancel = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
  assert.equal(vAfterCancel.usedCount, 0);

  const create2Ok = await api('POST', '/api/course-orders', s2Token, {
    courseId: course.id,
    voucherCode: 'TQ20OFF',
  });
  assert.equal(create2Ok.status, 201);
  assert.equal(create2Ok.data.order.totalNum, 700000);
  process.stdout.write('PASS hủy đơn hoàn lượt voucher để học viên khác sử dụng\n');

  // 4. Admin từ chối đơn HV2 -> hoàn lượt voucher về 0
  const reject2 = await api('POST', `/api/admin/course-orders/${create2Ok.data.order.id}/reject`, adminToken, {
    reason: 'Chưa nhận được chuyển khoản',
  });
  assert.equal(reject2.status, 200);
  const vAfterReject = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
  assert.equal(vAfterReject.usedCount, 0);
  process.stdout.write('PASS admin từ chối đơn cũng hoàn lượt voucher\n');
} finally {
  if (io) await io.close().catch(() => {});
  if (httpServer?.listening) await new Promise<void>((r) => httpServer!.close(() => r()));
  await prisma?.$disconnect().catch(() => {});
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
