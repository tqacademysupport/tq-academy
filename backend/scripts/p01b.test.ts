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
const migrations = ['20261210094500_schedule_dates_and_attendance', '20261210103500_academic_portal_v2', '20261210110000_session_completion', '20261219120000_class_teacher_delivery_mode', '20261219163000_lessons_class_docs_grading', '20261219170000_cart_course_orders_payos', '20261219173000_notifications_read_outbox', '20261219180000_reviews_discussions', '20261219183000_course_categories']
  .map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));
const directory = await mkdtemp(join(tmpdir(), 'tq-p01b-'));
const database = join(directory, 'p01b.db');
const jwtSecret = 'local-p01b-fixture-secret-without-external-access';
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
    RESEND_API_KEY: 'fixture-key', RESEND_FROM_EMAIL: 'fixture@example.test',
    SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
    PAYOS_CLIENT_ID: '', PAYOS_API_KEY: '', PAYOS_CHECKSUM_KEY: '',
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
    data: { courseId, name: `p01b class ${++serial}`, time: '19:00 - 20:30', days: 'Thứ 2', meetLink: '', maxStudents, isPublished: true },
  });
  const balanceOf = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id } })).balance;
  const enrolled = (courseId: string, userId: string) => db.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } } });
  const BLOCKED = { code: 'ORDER_REQUIRED', error: 'Khóa học cần được đặt mua hoặc do quản trị viên cấp quyền.' };

  const admin = await actor('ADMIN');
  const technician = await actor('TECHNICIAN');
  const instructor = await actor('INSTRUCTOR');

  // ---------- L1 ----------
  const paid = await course(500_000);
  const free = await course(0);
  const rich = await actor('HOC_VIEN', { balance: 1_000_000 });
  for (const target of [paid, free]) {
    assert.deepEqual(await call('/api/enrollments/request', rich, { courseId: target.id }, 403), BLOCKED);
    assert.equal(await enrolled(target.id, rich.id), null);
  }
  pass('L1 không tự ghi danh được, kể cả khóa miễn phí');

  // Chưa có khóa thanh toán (SePay/payOS): báo tắt, tự ghi danh vẫn bị chặn (kiểm tra ở L1, L2).
  const payCfg = await call('/api/payments/config', null, undefined, 200, { method: 'GET' });
  assert.equal(payCfg.enabled, false);
  assert.equal(payCfg.activeProvider, 'MANUAL');
  assert.equal(payCfg.payos?.enabled, false);

  // ---------- Hợp đồng trang bán khóa ----------
  const shop = await course(200_000);
  await db.course.update({ where: { id: shop.id }, data: { importPrice: 90_000, curriculum: '["Bài 1"]' } });
  const secretLink = 'https://meet.example.test/bi-mat';
  const shopClass = await db.schedule.create({ data: {
    courseId: shop.id, name: 'p01b shop', time: '19:00 - 20:30', meetLink: secretLink, maxStudents: 3,
    scheduleConfig: JSON.stringify({ meetLink: secretLink, weekdays: [] }), isPublished: true,
  } });
  const closed = await course(100_000);
  await db.course.update({ where: { id: closed.id }, data: { status: 'inactive' } });
  const view = (path: string, user: User | null, expect = 200) => call(path, user, undefined, expect, { method: 'GET' });
  const detail = await view(`/api/courses/${shop.id}`, null);
  assert.deepEqual([detail.curriculum, detail.salePrice, detail.realStudentCount], [['Bài 1'], 200_000, 0]);
  assert(!('importPrice' in detail) && !('codePrefix' in detail));
  assert.deepEqual([detail.schedules[0].enrolledCount, detail.schedules[0].availableSlots], [0, 3]);
  assert(!JSON.stringify(detail).includes(secretLink));
  const catalog = await view('/api/courses', null);
  assert(catalog.some((c: any) => c.id === shop.id) && !catalog.some((c: any) => c.id === closed.id));
  assert(!JSON.stringify(catalog).includes(secretLink) && catalog.every((c: any) => !('importPrice' in c)));
  assert.equal((await view('/api/courses?status=inactive', null)).length, 0);
  await view(`/api/courses/${closed.id}`, null, 404);
  await view(`/api/courses/${closed.id}`, rich, 404);
  assert.equal((await view(`/api/courses/${closed.id}`, admin)).importPrice, 0);
  const member1 = await actor();
  const assignment = await db.enrollment.create({ data: { courseId: shop.id, userId: member1.id, completedCurriculumIndexes: '[]' } });
  const mine = async () => (await view('/api/enrollments', member1)).find((e: any) => e.courseId === shop.id).course;
  const before = await mine();
  assert(!('importPrice' in before) && !JSON.stringify(before).includes(secretLink));
  await db.enrollment.update({ where: { id: assignment.id }, data: { registeredScheduleId: shopClass.id } });
  assert.equal((await mine()).schedules[0].meetLink, secretLink);
  const assignedDetail = await view(`/api/courses/${shop.id}`, member1);
  assert.deepEqual([assignedDetail.schedules[0].meetLink, assignedDetail.schedules[0].availableSlots], [secretLink, 2]);
  pass('Danh sách/chi tiết khóa công khai: ẩn link lớp, giá vốn, khóa đóng');

  // ---------- L2 ----------
  const buyer = await actor('HOC_VIEN', { balance: 1_000_000 });
  assert.deepEqual(await call(`/api/courses/${paid.id}/enroll`, buyer, { discount: 500_000 }, 403), BLOCKED);
  assert.equal(await balanceOf(buyer.id), 1_000_000);
  assert.equal(await enrolled(paid.id, buyer.id), null);
  assert.deepEqual(await call(`/api/courses/${free.id}/enroll`, buyer, { discount: -999_999 }, 403), BLOCKED);
  assert.equal(await enrolled(free.id, buyer.id), null);
  assert.equal(await balanceOf(buyer.id), 1_000_000);

  assert.equal(await db.transaction.count({ where: { userId: buyer.id } }), 0); // không ghi sổ ví
  const voucher = await db.voucher.create({
    data: {
      code: 'P01BFIXED', discountType: 'FIXED', discountValue: 30_000,
      validFrom: new Date(Date.now() - 86_400_000), validTo: new Date(Date.now() + 86_400_000),
    },
  });
  const applied = await call('/api/vouchers/apply', buyer, { code: voucher.code, orderTotal: 100_000, applicableType: 'COURSES' });
  assert.equal(applied.discountAmount, 30_000);
  await call('/api/vouchers/apply', buyer, { code: 'KHONG-CO', orderTotal: 100_000 }, 400);
  pass('L2 bỏ qua discount của client, voucher tính ở server, không tự ghi danh');

  const placed = await actor('HOC_VIEN');
  await call('/api/academic/assign-student', admin, { userId: placed.id, courseId: paid.id, notifyEmail: false });
  assert(await enrolled(paid.id, placed.id));
  const taught = await course(500_000, instructor.id);
  const blocked = await call('/api/academic/assign-student', instructor, { userId: placed.id, courseId: taught.id, notifyEmail: false }, 403);
  assert.equal(blocked.code, 'ADMIN_APPROVAL_REQUIRED');
  await call('/api/academic/assign-student', admin, { userId: placed.id, courseId: taught.id, notifyEmail: false });
  await call('/api/academic/assign-student', instructor, { userId: placed.id, courseId: taught.id, notifyEmail: false });
  await call('/api/academic/assign-student', instructor, { userId: placed.id, courseId: free.id, notifyEmail: false }, 403);
  pass('L2 chỉ admin cấp ghi danh mới, giảng viên xếp lớp học viên đã ghi danh, giảng viên khác khóa bị từ chối');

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
  await call('/api/course-orders', guest, { courseId: free.id }, 201); // token cũ, role đọc từ DB

  for (const [role, expected] of [['GUEST', 'HOC_VIEN'], ['DAI_LY_1', 'HOC_VIEN'], ['USER', 'USER'], ['INSTRUCTOR', 'INSTRUCTOR']]) {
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

  await call(`/api/admin/chat-sessions/${session.id}/message`, technician, { content: 'xin chào' }, 403);
  await call(`/api/admin/chat-sessions/${session.id}/join`, technician, {}, 403);
  await call(`/api/admin/chat-sessions/${session.id}/message`, admin, { content: 'xin chào' });
  await call(`/api/admin/chat-sessions/${session.id}/join`, admin, {});
  await call(`/api/admin/chat-sessions/${session.id}/end`, admin, {});
  await db.chatSession.update({ where: { id: session.id }, data: { status: 'LIVE_CHAT' } });
  await call('/api/chat/end-session', customer, {});
  await settle();

  const names = (label: string) => inbox.get(label)!.map(([event]) => event);
  for (const event of ['new_admin_message', 'chat_session_updated']) assert(names('admin').includes(event), `admin thiếu ${event}`);
  assert(!names('admin').some((event) => event.endsWith(customer.id)));
  for (const event of ['receive_message_', 'chat_status_changed_']) assert(names('customer').includes(event + customer.id), event);
  assert(names('customer').every((event) => event.endsWith(customer.id)));
  for (const label of ['other', 'technician', 'instructor', 'anonymous', 'garbage', 'forged', 'pending', 'claimsAdmin']) assert.deepEqual(names(label), [], label);
  assert(!/password|twoFactorSecret|SECRET-2FA/.test(JSON.stringify([...inbox.values()])));
  pass('L4 socket: phòng admin và dữ liệu riêng được giới hạn, không lộ trường nhạy cảm');

  // ---------- L7 ----------
  const full = await klass(free.id, 1);
  await call('/api/academic/assign-student', admin, { userId: (await actor()).id, courseId: free.id, scheduleIds: [full.id], notifyEmail: false });
  const late = await actor();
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
    const orderFor = async (user: User) =>
      (await call('/api/course-orders', user, { courseId: free.id, scheduleId: seat.id }, 201)).order.id as string;
    const approve = (orderId: string) => status(admin, `/api/admin/course-orders/${orderId}/approve`, {});
    const orders = [await orderFor(await actor()), await orderFor(await actor())];
    const results = await Promise.all(orders.map(approve));
    assert.deepEqual(results, [200, 200], `approve ${round}`);
    assert.equal(await seats(seat.id), 0);
    const manual = await klass(free.id, 1);
    const assigned = await race((user) => status(admin, '/api/academic/assign-student', { userId: user.id, courseId: free.id, scheduleIds: [manual.id], notifyEmail: false }));
    assert.deepEqual(assigned.sort(), [200, 409], `assign race ${round}`);
    assert.equal(await seats(manual.id), 1);
  }
  pass('L7 lớp đầy 409 CLASS_FULL kể cả đồng thời; duyệt đơn không chiếm chỗ');

  // ---------- Bỏ đại lý ----------
  const legacy = await actor('DAI_LY_2', { balance: 1_000_000, agencyLevel: 2 });
  const get = (path: string, user: User) => call(path, user, undefined, 200, { method: 'GET' });
  const me = await get('/api/auth/me', legacy);
  assert.equal(me.role, 'HOC_VIEN');
  assert(!('agencyLevel' in me) && !('agencyDiscounts' in me));
  await call('/api/course-orders', legacy, { courseId: free.id }, 201);

  const listed = await get('/api/admin/users?role=HOC_VIEN&q=' + 'p01b', admin);
  assert(listed.some((u: any) => u.id === legacy.id && u.role === 'HOC_VIEN' && !('agencyLevel' in u)));
  assert(listed.every((u: any) => !('balance' in u)));
  assert(!('balance' in me));
  for (const role of ['DAI_LY_1', 'TECHNICIAN']) {
    await call('/api/admin/users', admin, { name: 'x', email: 'p01b-dl@example.test', password: 'p01b-password', role }, 400);
    await call(`/api/admin/users/${legacy.id}`, admin, { name: 'x', email: 'p01b-x@example.test', role }, 400, { method: 'PUT' });
    await call(`/api/admin/users/${legacy.id}/role`, admin, { role }, 400, { method: 'PUT' });
  }
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: legacy.id } })).role, 'DAI_LY_2');
  // Tài khoản KTV cũ vẫn sửa được hồ sơ, số dư cũ trong DB giữ nguyên.
  const oldTech = await actor('TECHNICIAN', { balance: 5_000 });
  await call(`/api/admin/users/${oldTech.id}`, admin, { name: 'ktv cũ', email: 'p01b-ktv@example.test', role: 'TECHNICIAN', balance: 0 }, 200, { method: 'PUT' });
  assert.equal(await balanceOf(oldTech.id), 5_000);
  const created = await call('/api/admin/users', admin, { name: 'x', email: 'p01b-hv@example.test', password: 'p01b-password', role: 'HOC_VIEN', balance: 9 });
  assert(!('balance' in created.user) && !('password' in created.user));
  assert.equal(await balanceOf(created.user.id), 0);
  pass('Bỏ đại lý/KTV: tài khoản đại lý cũ như học viên, không gán mới, không trả số dư');

  // Affiliate: duyệt thưởng chỉ đổi trạng thái, không cộng ví.
  const reward = await db.referralReward.create({
    data: { referrerId: legacy.id, referredUserId: other.id, amount: 50_000, reason: 'p01b', status: 'PENDING', ipAddress: '127.0.0.1' },
  });
  await call(`/api/admin/referrals/${reward.id}`, admin, { status: 'COMPLETED' }, 200, { method: 'PUT' });
  assert.equal((await db.referralReward.findUniqueOrThrow({ where: { id: reward.id } })).status, 'COMPLETED');
  assert.equal(await balanceOf(legacy.id), 1_000_000);
  assert.equal(await db.transaction.count({ where: { userId: legacy.id } }), 0);

  const stats = await get('/api/admin/stats', admin);
  assert.deepEqual(Object.keys(stats).sort(), ['needsReviewOrdersCount', 'openScheduleConflictsCount', 'revenueVnd', 'todayIncome',
    'totalOrders', 'totalUsers', 'upcomingMissingLinkCount', 'waitingClassCount']);
  const analytics = await get('/api/admin/analytics?days=30', admin);
  assert.deepEqual(Object.keys(analytics.stats).sort(), ['totalIncome', 'totalOrders', 'totalProfit', 'totalUsers']);
  assert.equal(analytics.monthlyData.length, 30);
  pass('Affiliate giữ lại, thống kê chỉ còn khóa học');

  for (const [method, path] of [
    ['GET', '/api/user/agency-upgrade-config'], ['POST', '/api/user/upgrade-agency'],
    ['GET', '/api/admin/agency-upgrade-config'], ['PUT', '/api/admin/agency-upgrade-config'],
    ['GET', '/api/admin/agency-invite-links'], ['POST', '/api/admin/agency-invite-links'], ['DELETE', '/api/admin/agency-invite-links/x'],
    ['GET', '/api/admin/agency-discounts'], ['PUT', '/api/admin/agency-discounts'], ['DELETE', '/api/admin/agency-discounts'],
    ['PUT', `/api/admin/users/${legacy.id}/agency-level`],
    ['GET', '/api/services/tiktok'], ['GET', '/api/orders'], ['POST', '/api/orders'], ['PUT', '/api/orders/x/refund'],
    ['GET', '/api/admin/orders'], ['PUT', '/api/admin/orders/x/status'], ['GET', '/api/technician/orders'],
    ['PUT', '/api/technician/orders/x/approve-refund'], ['PUT', '/api/technician/orders/x/reject-refund'],
    ['GET', '/api/admin/servers'], ['POST', '/api/admin/servers'], ['GET', '/api/admin/services'],
    ['POST', '/api/admin/services/bulk-discount'], ['POST', '/api/admin/services/remove-discount'],
    ['GET', '/api/resources'], ['GET', '/api/resources/my-orders'], ['POST', '/api/resources/x/buy'],
    ['GET', '/api/admin/resources'], ['GET', '/api/admin/resource-orders'], ['POST', '/api/admin/resource-orders/x/revoke'],
    ['GET', '/api/transactions'], ['GET', '/api/admin/transactions'], ['POST', '/api/deposits'], ['POST', '/api/sepay/webhook'],
    ['POST', `/api/admin/users/${legacy.id}/refund`], ['POST', `/api/admin/users/${legacy.id}/revoke`],
    ['POST', `/api/admin/chat-sessions/${session.id}/messages/x/cancel`],
  ]) {
    const response = await fetch(origin + path, { method, headers: { authorization: 'Bearer ' + tokenOf(admin) } });
    assert.equal(response.status, 404, `${method} ${path}`);
  }
  pass('API đại lý, dịch vụ, tài nguyên, ví, KTV, hóa đơn đều 404');

  // ---------- Cron nhắc lịch ----------
  const cron = (expect: number, auth = '') => call('/api/cron/remind-schedules', null, undefined, expect, { method: 'GET', auth });
  for (const secret of [undefined, '', '   ']) {
    if (secret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = secret;
    for (const auth of ['', 'Bearer ', 'Bearer undefined']) await cron(503, auth);
  }
  process.env.CRON_SECRET = 'p01b-cron-secret';
  for (const auth of ['', 'Bearer sai', 'Bearer p01b-cron-secreX', 'Bearer p01b-cron-secret-dai-hon', 'p01b-cron-secret']) await cron(401, auth);
  assert.equal((await cron(200, 'Bearer p01b-cron-secret')).ok, true);
  pass('Cron: thiếu CRON_SECRET 503, sai token 401, đúng token 200');

  // ---------- Chat + bài viết nháp ----------
  const chatter = await actor();
  for (const claims of [{ id: chatter.id, pendingEmail: true }, { id: chatter.id, pending2FA: true }]) {
    const { reply } = await call('/api/chat', null, { message: 'hi' }, 200, { auth: 'Bearer ' + sign(claims) });
    assert.match(reply, /đăng nhập/);
  }
  assert.equal(await db.chatSession.count({ where: { userId: chatter.id } }), 0);
  await call('/api/chat', chatter, { message: 'hi' });
  assert.equal(await db.chatSession.count({ where: { userId: chatter.id } }), 1);
  const post = (status: string) => db.post.create({ data: { title: 'p01b', category: 'p01b', content: 'p01b', thumbnail: '', status } });
  const [draft, published] = [await post('Bản nháp'), await post('Công khai')];
  await call(`/api/posts/${draft.id}`, null, undefined, 404, { method: 'GET' });
  await call(`/api/posts/${published.id}`, null, undefined, 200, { method: 'GET' });
  assert.equal((await db.post.findUniqueOrThrow({ where: { id: draft.id } })).views, 0);
  pass('Chat chỉ nhận phiên đăng nhập đầy đủ; bài nháp 404 ở API công khai');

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
