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

// Chạy từ backend/: npm run test:step6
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

const directory = await mkdtemp(join(tmpdir(), 'tq-step6-'));
const database = join(directory, 'step6.db');
const jwtSecret = 'local-step6-fixture-secret-without-external-access';
const originalFetch = globalThis.fetch;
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
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    return Response.json({ id: 'fixture-mail' });
  };

  const url = 'file:' + database.replace(/\\/g, '/');
  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;
  const db = new PrismaClient({ datasourceUrl: url });
  prisma = db;
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;
  const mod = await import('../src/server.js');
  httpServer = mod.httpServer;
  io = mod.io;
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const base = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  const token = (user: { id: string; role: string }) => jwt.sign({ id: user.id, role: user.role }, jwtSecret, { expiresIn: '1h' });
  const call = async (path: string, method = 'GET', auth?: string, body?: unknown) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any = text;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json };
  };

  const mkUser = (role: string, suffix: string) => prisma!.user.create({
    data: { name: `Step6 ${suffix}`, email: `step6-${suffix}-${Date.now()}@example.test`, password: 'x', role },
  });

  const admin = await mkUser('ADMIN', 'admin');
  const teacher = await mkUser('INSTRUCTOR', 'teacher');
  const student = await mkUser('USER', 'student');

  // 1. Category CRUD & RBAC
  const studentCatDenied = await call('/api/admin/categories', 'POST', token(student), { name: 'Lập trình' });
  assert.equal(studentCatDenied.status, 403);
  const teacherCatDenied = await call('/api/admin/categories', 'POST', token(teacher), { name: 'Lập trình' });
  assert.equal(teacherCatDenied.status, 403);

  const createdCat = await call('/api/admin/categories', 'POST', token(admin), {
    name: 'Kỹ thuật Phần mềm',
    description: 'Nhóm môn học nền tảng phần mềm',
    orderNo: 1,
  });
  assert.equal(createdCat.status, 201);
  assert.equal(createdCat.json.category.slug, 'ky-thuat-phan-mem');
  const catId = createdCat.json.category.id;

  const dupSlug = await call('/api/admin/categories', 'POST', token(admin), { name: 'Kỹ thuật Phần mềm' });
  assert.equal(dupSlug.status, 409);

  // 2. Assign course to category & slug lookup
  const createdCourse = await call('/api/admin/courses', 'POST', token(admin), {
    title: 'SWE201c Thực chiến',
    slug: 'swe201c-thuc-chien',
    categoryId: catId,
    instructor: teacher.name,
    instructorId: teacher.id,
    type: 'single',
    tag: 'HOT',
    tagColor: '#146B34',
    originalPrice: 1200000,
    salePrice: 790000,
    deliveryMode: 'SELF_PACED',
    status: 'active',
    thumbnail: 'https://example.test/swe.jpg',
    description: 'Khóa học phần mềm',
    curriculum: ['Buổi 1'],
    schedules: [],
  });
  assert.equal(createdCourse.status, 200);
  const courseId = createdCourse.json.course.id;
  assert.equal(createdCourse.json.course.categoryId, catId);
  assert.equal(createdCourse.json.course.slug, 'swe201c-thuc-chien');

  // Public categories count + filter by categoryId + lookup by slug
  const pubCats = await call('/api/categories');
  assert.equal(pubCats.status, 200);
  const foundCat = pubCats.json.items.find((c: any) => c.id === catId);
  assert.ok(foundCat);
  assert.equal(foundCat.activeCourseCount, 1);

  const filtered = await call(`/api/courses?status=active&categoryId=${encodeURIComponent(catId)}`);
  assert.equal(filtered.status, 200);
  assert.ok(Array.isArray(filtered.json));
  assert.equal(filtered.json.length, 1);
  assert.equal(filtered.json[0].id, courseId);

  const bySlug = await call('/api/courses/swe201c-thuc-chien');
  assert.equal(bySlug.status, 200);
  assert.equal(bySlug.json.id, courseId);
  assert.equal(bySlug.json.category.name, 'Kỹ thuật Phần mềm');

  // 3. Checkout + Admin manual reconcile -> Revenue analytics + ActivityLog
  const addCart = await call('/api/cart/items', 'POST', token(student), { courseId });
  assert.equal(addCart.status, 201);
  const checkout = await call('/api/checkout', 'POST', token(student), { note: 'Step6 test' });
  assert.equal(checkout.status, 201);
  const orderId = checkout.json.order.id;

  const reconciled = await call(`/api/admin/checkout/orders/${orderId}/reconcile`, 'POST', token(admin), { manualConfirm: true });
  assert.equal(reconciled.status, 200);
  assert.equal(reconciled.json.order.status, 'PAID');

  const analytics = await call('/api/admin/analytics/revenue', 'GET', token(admin));
  assert.equal(analytics.status, 200);
  assert.ok(analytics.json.summary.totalRevenueVnd >= 790000);
  assert.ok(analytics.json.summary.succeededPayments >= 1);
  assert.ok(analytics.json.topCourses.some((c: any) => c.courseId === courseId && c.revenueVnd >= 790000));

  // 4. Student review + Admin review list & moderation
  const rev = await call(`/api/courses/${courseId}/reviews`, 'POST', token(student), { rating: 5, comment: 'Rất dễ hiểu!' });
  assert.equal(rev.status, 201);
  const reviewId = rev.json.review.id;

  const adminRevs = await call('/api/admin/reviews', 'GET', token(admin));
  assert.equal(adminRevs.status, 200);
  assert.ok(adminRevs.json.items.some((r: any) => r.id === reviewId && r.status === 'APPROVED'));

  const pubRevsBefore = await call('/api/public/reviews?limit=6', 'GET');
  assert.equal(pubRevsBefore.status, 200);
  const foundPubRev = pubRevsBefore.json.items.find((r: any) => r.id === reviewId);
  assert.ok(foundPubRev, 'Approved review appears in /api/public/reviews');
  assert.equal('userId' in foundPubRev, false, 'Public review must not expose userId');

  const hideRev = await call(`/api/admin/reviews/${reviewId}`, 'PATCH', token(admin), { status: 'HIDDEN' });
  assert.equal(hideRev.status, 200);

  const pubRevsAfter = await call('/api/public/reviews?limit=6', 'GET');
  assert.equal(pubRevsAfter.status, 200);
  assert.equal(pubRevsAfter.json.items.some((r: any) => r.id === reviewId), false, 'Hidden review excluded from /api/public/reviews');

  // 5. ActivityLog audit trail check + RBAC
  const studentLogsDenied = await call('/api/admin/activity-logs', 'GET', token(student));
  assert.equal(studentLogsDenied.status, 403);

  const logs = await call('/api/admin/activity-logs', 'GET', token(admin));
  assert.equal(logs.status, 200);
  const actions = new Set(logs.json.items.map((l: any) => l.action));
  assert.ok(actions.has('CATEGORY_CREATED'));
  assert.ok(actions.has('CHECKOUT_ORDER_RECONCILED'));
  assert.ok(actions.has('REVIEW_MODERATED'));

  // 6. Delete category keeps course intact (categoryId -> null)
  const delCat = await call(`/api/admin/categories/${catId}`, 'DELETE', token(admin));
  assert.equal(delCat.status, 200);
  const afterDel = await prisma.course.findUnique({ where: { id: courseId }, select: { categoryId: true } });
  assert.equal(afterDel?.categoryId, null);

  // 7. Site-wide event concept settings (public exposure + sanitization + custom colors)
  const saveEvent = await call('/api/admin/settings', 'PUT', token(admin), {
    event_concept: 'tet',
    event_effects_intensity: 'festive',
    event_banner_enabled: 'true',
    event_banner_text: 'Khai xuân bứt phá cùng TQ Academy',
    event_banner_cta_label: 'Xem ưu đãi Tết',
    event_banner_cta_href: 'javascript:alert(1)',
    event_primary_color: '#C81E1E',
    event_secondary_color: '#D97706',
    event_button_color: '#B91C1C',
    event_particle_color: 'not-a-color',
    event_apply_global_colors: 'true',
    telegram_bot_token: 'secret-token-should-not-leak',
  });
  assert.equal(saveEvent.status, 200);

  const pubSettings = await call('/api/settings', 'GET');
  assert.equal(pubSettings.status, 200);
  assert.equal(pubSettings.json.event_concept, 'tet');
  assert.equal(pubSettings.json.event_effects_intensity, 'festive');
  assert.equal(pubSettings.json.event_banner_enabled, 'true');
  assert.equal(pubSettings.json.event_banner_text, 'Khai xuân bứt phá cùng TQ Academy');
  assert.equal(pubSettings.json.event_banner_cta_label, 'Xem ưu đãi Tết');
  assert.equal(pubSettings.json.event_banner_cta_href, '/academy');
  assert.equal(pubSettings.json.event_primary_color, '#c81e1e');
  assert.equal(pubSettings.json.event_secondary_color, '#d97706');
  assert.equal(pubSettings.json.event_button_color, '#b91c1c');
  assert.equal(pubSettings.json.event_particle_color, '');
  assert.equal(pubSettings.json.event_apply_global_colors, 'true');
  assert.equal('telegram_bot_token' in pubSettings.json, false);

  // Verify Noel 2 (christmas_frost) is accepted and stored cleanly
  const saveNoel2 = await call('/api/admin/settings', 'PUT', token(admin), {
    event_concept: 'christmas_frost',
    event_effects_intensity: 'festive',
  });
  assert.equal(saveNoel2.status, 200);
  const pubNoel2 = await call('/api/settings', 'GET');
  assert.equal(pubNoel2.status, 200);
  assert.equal(pubNoel2.json.event_concept, 'christmas_frost');
  assert.equal(pubNoel2.json.event_effects_intensity, 'festive');

  console.log('PASS: step6-storefront-admin-ops (categories, slug, revenue analytics, review moderation, activity logs, event concepts)');
} finally {
  globalThis.fetch = originalFetch;
  if (io) await new Promise<void>((r) => io!.close(() => r()));
  else if (httpServer) await new Promise<void>((r) => httpServer!.close(() => r()));
  await prisma?.$disconnect();
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
