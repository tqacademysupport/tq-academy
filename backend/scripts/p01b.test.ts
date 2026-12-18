import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { io as connect, type Socket } from 'socket.io-client';

// Chạy từ backend/: npm run test:p01b  (TQ_SCHEDULE_TEST_SOURCE=<đường dẫn dev.db nguồn, chỉ đọc>)
const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = ['20261210094500_schedule_dates_and_attendance', '20261210103500_academic_portal_v2', '20261210110000_session_completion']
  .map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));
const directory = await mkdtemp(join(tmpdir(), 'tq-p01b-'));
const database = join(directory, 'p01b.db');
const jwtSecret = 'local-p01b-fixture-secret-without-external-access';
const sepayToken = 'fixture-sepay-token';
const originalFetch = globalThis.fetch;
const sockets: Socket[] = [];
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
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:]):',
    '    if not has(marker): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, SEPAY_API_TOKEN: sepayToken, TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: 'fixture-key', RESEND_FROM_EMAIL: 'fixture@example.test',
    SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });
  // Chặn mọi lời gọi ra ngoài.
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    assert.equal(String(input), 'https://api.resend.com/emails');
    return Response.json({ id: 'fixture-email' });
  };
  console.log = () => {};

  const db = new PrismaClient({ datasourceUrl: 'file:' + database.replaceAll('\\', '/') });
  prisma = db;
  await db.setting.deleteMany({ where: { OR: [{ key: { startsWith: 'telegram' } }, { key: { startsWith: 'affiliate' } }, { key: { startsWith: 'discount_' } }] } });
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
  const actor = (role = 'HOC_VIEN', extra: Record<string, unknown> = {}) => {
    serial += 1;
    return db.user.create({
      data: { name: `p01b ${serial}`, role, email: `p01b-${serial}@example.test`, password: 'fixture', isEmailVerified: true, ...extra },
    });
  };
  const sign = (claims: object) => jwt.sign(claims, jwtSecret);
  const call = async (
    path: string, user: User | null, body: unknown, expect = 200, options: { method?: string; auth?: string } = {},
  ) => {
    const auth = options.auth ?? (user ? 'Bearer ' + sign({ id: user.id, role: user.role }) : '');
    const response = await fetch(origin + path, {
      method: options.method || 'POST',
      headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: any = await response.json();
    assert.equal(response.status, expect, `${path} ${JSON.stringify(payload)}`);
    return payload;
  };
  const course = (salePrice: number, instructorId?: string) => db.course.create({
    data: {
      title: `p01b course ${++serial}`, instructor: 'p01b', instructorId, type: 'single', tag: 'fixture', tagColor: '',
      originalPrice: salePrice, salePrice, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const klass = (courseId: string, maxStudents: number) => db.schedule.create({
    data: { courseId, name: `p01b class ${++serial}`, time: '19:00 - 20:30', days: 'Thứ 2', meetLink: '', maxStudents },
  });
  const balanceOf = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id } })).balance;
  const enrolled = (courseId: string, userId: string) => db.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } } });
  const PAYMENT = { code: 'PAYMENT_REQUIRED', error: 'Khóa học có học phí. Vui lòng liên hệ để đăng ký.' };

  const admin = await actor('ADMIN');
  const technician = await actor('TECHNICIAN');
  const instructor = await actor('INSTRUCTOR');

  // ---------- L1 ----------
  const paid = await course(500_000);
  const free = await course(0);
  const rich = await actor('HOC_VIEN', { balance: 1_000_000 });
  assert.deepEqual(await call('/api/enrollments/request', rich, { courseId: paid.id }, 402), PAYMENT);
  assert.equal(await enrolled(paid.id, rich.id), null);
  assert.equal((await call('/api/enrollments/request', rich, { courseId: free.id }, 201)).success, true);
  await db.enrollment.create({ data: { courseId: paid.id, userId: rich.id, completedCurriculumIndexes: '[]' } });
  assert.equal((await call('/api/enrollments/request', rich, { courseId: paid.id })).alreadyEnrolled, true);
  pass('L1 khóa có phí 402, khóa miễn phí và người đã ghi danh không đổi');

  // ---------- L2 ----------
  const buyer = await actor('HOC_VIEN', { balance: 1_000_000 });
  assert.deepEqual(await call(`/api/courses/${paid.id}/enroll`, buyer, { discount: 500_000 }, 402), PAYMENT);
  assert.equal(await balanceOf(buyer.id), 1_000_000);
  assert.equal(await enrolled(paid.id, buyer.id), null);
  await call(`/api/courses/${free.id}/enroll`, buyer, { discount: -999_999 });
  assert.equal(await balanceOf(buyer.id), 1_000_000);

  const resource = await db.resource.create({ data: { name: 'p01b resource', type: 'ACCOUNT' } });
  const variant = await db.resourceVariant.create({ data: { resourceId: resource.id, price: 100_000, stockData: 'a\nb\nc\nd' } });
  await call(`/api/resources/${resource.id}/buy`, buyer, { variantId: variant.id, discount: 100_000 });
  assert.equal(await balanceOf(buyer.id), 900_000);
  const voucher = await db.voucher.create({
    data: {
      code: 'P01BFIXED', discountType: 'FIXED', discountValue: 30_000,
      validFrom: new Date(Date.now() - 86_400_000), validTo: new Date(Date.now() + 86_400_000),
    },
  });
  await call(`/api/resources/${resource.id}/buy`, buyer, { variantId: variant.id, voucherCode: voucher.code, discount: 100_000 });
  assert.equal(await balanceOf(buyer.id), 830_000);
  assert.equal((await db.voucher.findUniqueOrThrow({ where: { id: voucher.id } })).usedCount, 1);
  await call(`/api/resources/${resource.id}/buy`, buyer, { variantId: variant.id, voucherCode: 'KHONG-CO', discount: 100_000 }, 400);
  assert.equal(await balanceOf(buyer.id), 830_000);
  const applied = await call('/api/vouchers/apply', buyer, { code: voucher.code, orderTotal: 100_000, applicableType: 'RESOURCES' });
  assert.equal(applied.discountAmount, 30_000);
  const poor = await actor('HOC_VIEN', { balance: 0 });
  await call(`/api/resources/${resource.id}/buy`, poor, { variantId: variant.id, discount: 100_000 }, 400);
  pass('L2 bỏ qua discount của client, voucher tính ở server, khóa có phí không trừ ví');

  const placed = await actor('HOC_VIEN');
  await call('/api/academic/assign-student', admin, { userId: placed.id, courseId: paid.id, notifyEmail: false });
  assert(await enrolled(paid.id, placed.id));
  const taught = await course(500_000, instructor.id);
  await call('/api/academic/assign-student', instructor, { userId: placed.id, courseId: taught.id, notifyEmail: false });
  await call('/api/academic/assign-student', instructor, { userId: placed.id, courseId: free.id, notifyEmail: false }, 403);
  pass('L2 admin/giảng viên xếp tay vẫn chạy, giảng viên khác khóa bị từ chối');

  // ---------- L3 ----------
  const registered = await call('/api/auth/register', null, { name: 'p01b new', email: 'p01b-new@example.test', password: 'p01b-password' });
  const guest = await db.user.findUniqueOrThrow({ where: { email: 'p01b-new@example.test' } });
  assert.equal(guest.role, 'GUEST');
  await call('/api/enrollments/request', guest, { courseId: free.id }, 403);
  const pending = { auth: 'Bearer ' + registered.tempToken };
  await call('/api/auth/verify-email', null, { code: 'sai' }, 400, pending);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: guest.id } })).role, 'GUEST');
  await call('/api/auth/verify-email', null, { code: guest.emailVerificationCode }, 200, pending);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: guest.id } })).role, 'HOC_VIEN');
  await call('/api/enrollments/request', guest, { courseId: free.id }, 201); // token cũ, role đọc từ DB

  for (const [role, expected] of [['GUEST', 'HOC_VIEN'], ['DAI_LY_1', 'DAI_LY_1'], ['USER', 'USER'], ['INSTRUCTOR', 'INSTRUCTOR']]) {
    const user = await actor(role, { isEmailVerified: false, emailVerificationCode: '123456' });
    const tempToken = sign({ id: user.id, pendingEmail: true });
    await call('/api/auth/verify-login-email', null, { tempToken, code: '000000' }, 400);
    const result = await call('/api/auth/verify-login-email', null, { tempToken, code: '123456' });
    assert.equal(result.user.role, expected);
    assert.equal((jwt.verify(result.token, jwtSecret) as any).role, expected);
  }
  const oldGuest = await actor('GUEST');
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: oldGuest.id } })).role, 'GUEST');
  pass('L3 GUEST → HOC_VIEN khi xác thực (cả hai đường), vai trò khác giữ nguyên');

  // ---------- L4 ----------
  const customer = await actor('HOC_VIEN', { twoFactorSecret: 'SECRET-2FA' });
  const other = await actor('HOC_VIEN');
  const session = await db.chatSession.create({ data: { userId: customer.id, status: 'LIVE_CHAT' } });
  const inbox = new Map<string, [string, any][]>();
  const open = async (label: string, token?: string) => {
    const socket = connect(origin, { transports: ['websocket'], forceNew: true, ...(token ? { auth: { token } } : {}) });
    sockets.push(socket);
    inbox.set(label, []);
    socket.onAny((event, payload) => inbox.get(label)!.push([event, payload]));
    await new Promise<void>((done, fail) => { socket.once('connect', done); socket.once('connect_error', fail); });
    socket.emit('join', 'admin_room');
    socket.emit('join', 'user:' + customer.id);
    return socket;
  };
  const tokenOf = (user: User) => sign({ id: user.id, role: user.role });
  await open('admin', tokenOf(admin));
  await open('technician', tokenOf(technician));
  await open('customer', tokenOf(customer));
  await open('other', tokenOf(other));
  await open('instructor', tokenOf(instructor));
  await open('anonymous');
  await open('garbage', 'not-a-jwt');
  await open('forged', jwt.sign({ id: admin.id, role: 'ADMIN' }, 'wrong-secret-wrong-secret-wrong-secret'));
  await open('pending', sign({ id: admin.id, pendingEmail: true }));
  await open('claimsAdmin', sign({ id: other.id, role: 'ADMIN' })); // role trong token không được tin
  const settle = () => new Promise((done) => setTimeout(done, 400));
  await settle();

  await call(`/api/admin/chat-sessions/${session.id}/message`, technician, { content: 'xin chào' });
  await call(`/api/admin/chat-sessions/${session.id}/join`, technician, {});
  await call(`/api/admin/chat-sessions/${session.id}/end`, admin, {});
  const invoice = await db.chatMessage.create({ data: { sessionId: session.id, senderRole: 'TECHNICIAN', content: '[INVOICE:1000|x]' } });
  await call(`/api/admin/chat-sessions/${session.id}/messages/${invoice.id}/cancel`, admin, {});
  await db.chatSession.update({ where: { id: session.id }, data: { status: 'LIVE_CHAT' } });
  await call('/api/chat/end-session', customer, {});
  await settle();

  const names = (label: string) => inbox.get(label)!.map(([event]) => event);
  for (const label of ['admin', 'technician']) {
    for (const event of ['new_admin_message', 'chat_session_updated', 'message_updated']) assert(names(label).includes(event), `${label} thiếu ${event}`);
    assert(!names(label).some((event) => event.endsWith(customer.id)));
  }
  for (const event of ['receive_message_', 'chat_status_changed_', 'message_updated_']) assert(names('customer').includes(event + customer.id), event);
  assert(names('customer').every((event) => event.endsWith(customer.id)));
  for (const label of ['other', 'instructor', 'anonymous', 'garbage', 'forged', 'pending', 'claimsAdmin']) assert.deepEqual(names(label), [], label);
  assert(!/password|twoFactorSecret|SECRET-2FA/.test(JSON.stringify([...inbox.values()])));
  pass('L4 socket: phòng admin và dữ liệu riêng được giới hạn, không lộ trường nhạy cảm');

  // ---------- L5 ----------
  const webhook = (body: unknown, expect = 200, auth = 'Apikey ' + sepayToken) => call('/api/sepay/webhook', null, body, expect, { auth });
  const hex = (user: { id: string }) => user.id.slice(0, 6);
  const depositor = await actor('HOC_VIEN', { id: 'abc123de-0000-4000-8000-000000000001', balance: 0 });
  const deposit = { id: 900001, transferType: 'in', transferAmount: 200_000, content: `NAPTQ ${hex(depositor)}`, referenceCode: 'FT1' };
  for (const auth of ['', 'Apikey x' + sepayToken, `Apikey ${sepayToken}x`, `foo ${sepayToken}`, 'Apikey ' + sepayToken.slice(1)]) {
    await webhook(deposit, 401, auth);
  }
  assert.equal(await balanceOf(depositor.id), 0);
  await webhook(deposit);
  assert.equal((await webhook(deposit)).duplicate, true);
  assert.equal(await balanceOf(depositor.id), 200_000);
  const parallel = { ...deposit, id: 900002 };
  const replies = await Promise.all(Array.from({ length: 4 }, () => webhook(parallel)));
  assert.equal(replies.filter((reply) => !reply.duplicate).length, 1);
  assert.equal(await balanceOf(depositor.id), 400_000);
  const noId = { transferType: 'in', transferAmount: 50_000, content: deposit.content, referenceCode: 'FT-NOID', gateway: 'MB' };
  await webhook(noId);
  await webhook(noId);
  assert.equal(await balanceOf(depositor.id), 450_000);
  assert.equal(await db.transaction.count({ where: { userId: depositor.id } }), 3);

  const payer = await actor('HOC_VIEN');
  const bill = await db.chatSession.create({ data: { id: 'fed987aa-0000-4000-8000-000000000002', userId: payer.id } });
  const chatPay = { id: 900003, transferType: 'in', transferAmount: 70_000, content: 'KTVTQ fed987' };
  await Promise.all([webhook(chatPay), webhook(chatPay)]);
  await webhook(chatPay);
  assert.equal(await db.chatMessage.count({ where: { sessionId: bill.id } }), 1);
  assert.equal(await db.order.count({ where: { userId: payer.id } }), 1);
  assert.equal(await db.transaction.count({ where: { userId: payer.id } }), 1);
  pass('L5 SePay: token khớp chính xác, gửi lại hoặc gửi song song chỉ ghi một lần');

  // ---------- L7 ----------
  const full = await klass(free.id, 1);
  await call('/api/enrollments/request', await actor(), { courseId: free.id, scheduleId: full.id }, 201);
  const late = await actor();
  assert.equal((await call('/api/enrollments/request', late, { courseId: free.id, scheduleId: full.id }, 409)).code, 'CLASS_FULL');
  assert.equal(await enrolled(free.id, late.id), null);
  assert.equal((await call('/api/academic/assign-student', admin, { userId: late.id, courseId: free.id, scheduleIds: [full.id] }, 409)).code, 'CLASS_FULL');
  assert.equal(await enrolled(free.id, late.id), null);
  const member = (await db.enrollment.findFirstOrThrow({ where: { registeredScheduleId: full.id } })).userId;
  await call('/api/academic/assign-student', admin, { userId: member, courseId: free.id, scheduleIds: [full.id], notifyEmail: false });

  const seats = async (scheduleId: string) => db.enrollment.count({ where: { registeredScheduleId: scheduleId } });
  const race = async (path: (userId: User) => Promise<number>) => {
    const users = [await actor(), await actor()];
    return Promise.all(users.map(path));
  };
  const status = async (user: User, path: string, body: unknown) => (await fetch(origin + path, {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tokenOf(user) },
  })).status;
  for (let round = 0; round < 5; round += 1) {
    const seat = await klass(free.id, 1);
    const results = await race((user) => status(user, '/api/enrollments/request', { courseId: free.id, scheduleId: seat.id }));
    assert.deepEqual(results.sort(), [201, 409], `request race ${round}`);
    assert.equal(await seats(seat.id), 1);
    const manual = await klass(free.id, 1);
    const assigned = await race((user) => status(admin, '/api/academic/assign-student', { userId: user.id, courseId: free.id, scheduleIds: [manual.id], notifyEmail: false }));
    assert.deepEqual(assigned.sort(), [200, 409], `assign race ${round}`);
    assert.equal(await seats(manual.id), 1);
    const mixed = await klass(free.id, 1);
    const [a, b] = [await actor(), await actor()];
    const both = await Promise.all([
      status(a, '/api/enrollments/request', { courseId: free.id, scheduleId: mixed.id }),
      status(admin, '/api/academic/assign-student', { userId: b.id, courseId: free.id, scheduleIds: [mixed.id], notifyEmail: false }),
    ]);
    assert.equal(both.filter((code) => code === 409).length, 1, `mixed race ${round} ${both}`);
    assert.equal(await seats(mixed.id), 1);
  }
  pass('L7 lớp đầy 409 CLASS_FULL, kể cả yêu cầu đồng thời');

  // ---------- L9 + hạ tầng ----------
  const code = await readFile(join(backend, 'src', 'server.ts'), 'utf8');
  assert.equal(code.match(/\p{L}\?\p{L}|\?\?\p{Ll}|['`] *\?\p{Ll}/gu), null);
  const newsletter = await call('/api/newsletter/subscribe', null, { email: 'sai' }, 400);
  assert.equal(newsletter.error, 'Vui lòng nhập địa chỉ Gmail hợp lệ.');
  assert(!(await readFile(join(backend, 'vercel.json'), 'utf8')).includes('db push'));
  const startCommand = (await readFile(join(backend, '..', 'render.yaml'), 'utf8')).match(/startCommand: npm.*/g)!.join();
  assert(!startCommand.includes('push'));
  pass('L9 không còn chuỗi hỏng dấu; build/start không còn db push');
} finally {
  globalThis.fetch = originalFetch;
  for (const socket of sockets) socket.close();
  await io?.close();
  httpServer?.close();
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
process.exit(0);
