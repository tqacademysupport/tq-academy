import assert from 'node:assert/strict';
import { mergeWatchedRanges, normalizeInterval, parseChapters } from '../src/routes/lms32LearningRoomRoutes.js';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms32:w1 (bản sao tạm của dev.db, không đụng DB thật/Supabase)
// 0. Unit thuần: hợp nhất đoạn xem
{
  assert.deepEqual(mergeWatchedRanges([], [[0, 60], [0, 60], [0, 60]]), { ranges: [[0, 60]], watchedSeconds: 60 });
  assert.deepEqual(mergeWatchedRanges([[0, 60]], [[40, 120]]), { ranges: [[0, 120]], watchedSeconds: 120 });
  assert.deepEqual(mergeWatchedRanges([[0, 120]], [[120, 180], [180, 240]]).ranges, [[0, 240]]);
  assert.deepEqual(mergeWatchedRanges([[0, 10]], [[11, 20], [30, 40]]).ranges, [[0, 20], [30, 40]]);
  assert.equal(mergeWatchedRanges([[0, 10], [30, 40]], []).watchedSeconds, 20);
  assert.deepEqual(mergeWatchedRanges([], [[-5, 10], [10, 5], [Number.NaN, 4], ['a', 3], [0, 99999]]).ranges, []);
  assert.deepEqual(mergeWatchedRanges([], [[0, 900]], 600).ranges, [[0, 600]]);
  assert.equal(normalizeInterval([5, 5]), null);
  assert.deepEqual(parseChapters('{bad'), []);
  assert.deepEqual(parseChapters(JSON.stringify([{ id: 'b', timeSec: 90, title: 'B' }, { id: 'a', timeSec: 10, title: 'A' }])).map((c) => c.id), ['a', 'b']);
}

const t = await bootLms3('lms32w1');
const { db, call, raw, actor, pass } = t;

try {
  const [admin, teacher, otherTeacher, a, b] = await Promise.all([actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN')]);
  const tag = Date.now();
  const mkCourse = (title: string, mode: string, instructor: typeof teacher) => db.course.create({
    data: { title, instructor: instructor.name, instructorId: instructor.id, type: 'single', deliveryMode: mode, tag: 'w1', tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]',
      completionRule: JSON.stringify({ minLessonPercent: 80 }) },
  });
  const course = await mkCourse('Phòng học thông minh', 'BLENDED', teacher);
  const selfPaced = await mkCourse('Khóa tự học', 'SELF_PACED', teacher);
  const schedule = await db.schedule.create({ data: { courseId: course.id, name: 'Lớp W1', code: `W1-${tag}`, days: 'T2', time: '19:00 - 20:30', meetLink: 'https://meet.google.com/w1', teacherId: teacher.id, maxStudents: 30, isPublished: true } });
  const enr = (userId: string, courseId: string, sch?: string) => db.enrollment.create({
    data: { courseId, userId, completedCurriculumIndexes: '[]', ...(sch ? { registeredScheduleId: sch, registeredScheduleIds: JSON.stringify([sch]) } : {}) },
  });
  const enrA = await enr(a.id, course.id, schedule.id);
  await enr(b.id, course.id, schedule.id);
  await enr(a.id, selfPaced.id);
  const lesson = await db.lesson.create({ data: { courseId: course.id, title: 'Bài video', orderNo: 1, status: 'PUBLISHED', videoUrl: 'https://example.test/v.mp4', videoDurationSec: 600 } });
  const lesson2 = await db.lesson.create({ data: { courseId: course.id, title: 'Bài văn bản', orderNo: 2, status: 'PUBLISHED', content: 'abc' } });
  const spLesson = await db.lesson.create({ data: { courseId: selfPaced.id, title: 'SP', orderNo: 1, status: 'PUBLISHED' } });
  const assignment = await db.classAssignment.create({ data: { courseId: course.id, scheduleId: schedule.id, title: 'BT W1', dueAt: new Date(Date.now() + 5 * 86400_000), maxScore: 10 } });
  await db.classAssignment.create({ data: { courseId: selfPaced.id, scheduleId: schedule.id, title: 'BT khác khóa', dueAt: new Date(Date.now() + 86400_000), maxScore: 10 } });
  await db.assignmentSubmission.create({ data: { assignmentId: assignment.id, userId: a.id, scheduleId: schedule.id, status: 'SUBMITTED' } });

  const prog = `/api/learn/lessons/${lesson.id}/progress`;
  const put = (body: unknown, user = a, expect = 200) => call('PUT', prog, user, body, expect);

  // 1. LR05 — hợp nhất đoạn xem
  let r = await Promise.all([1, 2, 3].map(() => put({ watchedInterval: [0, 60], durationSec: 600 })));
  let saved = await db.lessonProgress.findUniqueOrThrow({ where: { enrollmentId_lessonId: { enrollmentId: enrA.id, lessonId: lesson.id } } });
  assert.equal(saved.watchedSeconds, 60);
  assert.deepEqual(JSON.parse(saved.watchedRangesJson), [[0, 60]]);
  assert.equal(saved.sessionRevision, 3);
  assert.deepEqual(r.map((x) => x.progress.watchedRanges), [[[0, 60]], [[0, 60]], [[0, 60]]]);
  r = [await put({ watchedInterval: [40, 120], durationSec: 600 })];
  assert.equal(r[0].progress.watchedSeconds, 120);
  r = [await put({ watchedIntervals: [[120, 180], [180, 240]], durationSec: 600 })];
  assert.equal(r[0].progress.watchedSeconds, 240);
  assert.equal(r[0].progress.status, 'IN_PROGRESS');
  // tua: vị trí 590/600 nhưng chỉ xem 5 giây mới
  const seek = await put({ lastPositionSec: 590, watchedInterval: [585, 590], durationSec: 600 });
  assert.equal(seek.progress.status, 'IN_PROGRESS');
  assert.equal(seek.progress.completedAt, null);
  assert.equal(seek.progress.watchedSeconds, 245);
  // xem >= 85%
  const done = await put({ watchedInterval: [0, 520], durationSec: 600 });
  assert.equal(done.progress.status, 'COMPLETED');
  assert.equal(done.progress.progress, 100);
  assert.ok(done.progress.completedAt);
  // đoạn bất thường bị bỏ qua
  const bad = await put({ watchedIntervals: [[-5, 10], [50, 20], [Number.NaN, 9]], durationSec: 600 });
  assert.equal(bad.progress.watchedSeconds, 525);
  // đã hoàn thành thì không tụt trạng thái
  assert.equal((await put({ watchedInterval: [0, 5], durationSec: 600 })).progress.status, 'COMPLETED');
  // tương thích ngược kiểu cũ
  const legacy = await call('PUT', `/api/learn/lessons/${lesson2.id}/progress`, a, { completed: true });
  assert.equal(legacy.progress.status, 'COMPLETED');
  const legacy2 = await call('PUT', `/api/learn/lessons/${spLesson.id}/progress`, a, { progress: 100 });
  assert.equal(legacy2.progress.status, 'COMPLETED');
  pass('LR05 hợp nhất đoạn xem, chống cộng trùng đa tab, chống hoàn thành khi tua, tương thích ngược');

  // 2. LR02 — tốc độ phát & thiết bị
  await db.lessonProgress.deleteMany({ where: { enrollmentId: enrA.id, lessonId: lesson.id } });
  await put({ playbackRate: 1.5, lastPositionSec: 125, deviceLabel: 'Desktop', watchedInterval: [100, 125], durationSec: 600 });
  assert.equal((await put({ playbackRate: 9, deviceLabel: 'X'.repeat(200) })).progress.playbackRate, 1.5);
  const again = await put({ deviceLabel: 'Desktop' });
  assert.equal(again.progress.sessionRevision, 3);
  const courseView = await call('GET', `/api/learn/courses/${course.id}`, a);
  const cl = [...courseView.chapters.flatMap((c: any) => c.lessons), ...courseView.ungroupedLessons].find((l: any) => l.id === lesson.id);
  assert.equal(cl.myProgress.playbackRate, 1.5);
  assert.equal(cl.myProgress.lastPositionSec, 125);
  assert.equal(cl.myProgress.watchedSeconds, 25);
  assert.deepEqual(cl.myProgress.watchedRanges, [[100, 125]]);
  assert.equal(cl.myProgress.sessionRevision, 3);
  assert.equal(cl.myProgress.lastDeviceLabel, 'Desktop');
  assert.ok(cl.myProgress.lastHeartbeatAt);
  const lessonView = await call('GET', `/api/learn/lessons/${lesson.id}`, a);
  assert.equal(lessonView.myProgress.playbackRate, 1.5);
  assert.equal(lessonView.myProgress.sessionRevision, 3);
  assert.deepEqual(lessonView.lesson.chapters, []);
  pass('LR02 khôi phục tốc độ/vị trí/phiên giữa các thiết bị');

  // 3. Mốc chương & phụ đề
  const meta = `/api/admin/lessons/${lesson.id}/media-meta`;
  const okMeta = await call('PUT', meta, teacher, {
    chapters: [{ timeSec: 300, title: 'Phần 2' }, { id: 'c1', timeSec: 0, title: 'Mở đầu', description: 'Giới thiệu' }],
    subtitles: [{ lang: 'vi', label: 'Tiếng Việt', src: '/uploads/sub-vi.vtt', isDefault: true }, { lang: 'en', label: 'English', src: 'https://cdn.example.test/en.vtt' }],
  });
  assert.deepEqual(okMeta.lesson.chapters.map((c: any) => c.timeSec), [0, 300]);
  assert.ok(okMeta.lesson.chapters[1].id);
  for (const src of ['javascript:alert(1)', 'data:text/vtt,x', 'vbscript:x', '/uploads/../etc/passwd', '//evil.test/x.vtt']) {
    await call('PUT', meta, teacher, { subtitles: [{ lang: 'vi', label: 'x', src }] }, 400);
  }
  await call('PUT', meta, teacher, { chapters: [{ timeSec: -1, title: 'x' }] }, 400);
  await call('PUT', meta, teacher, { chapters: [{ timeSec: 1, title: '' }] }, 400);
  await call('PUT', meta, otherTeacher, { chapters: [] }, 403);
  await call('PUT', meta, a, { chapters: [] }, 403);
  await call('PUT', meta, admin, { chapters: [{ timeSec: 5, title: 'Admin' }, { timeSec: 300, title: 'Phần 2' }, { timeSec: 0, title: 'Mở đầu' }] });
  const viewMeta = await call('GET', `/api/learn/courses/${course.id}`, a);
  const ml = [...viewMeta.chapters.flatMap((c: any) => c.lessons), ...viewMeta.ungroupedLessons].find((l: any) => l.id === lesson.id);
  assert.deepEqual(ml.chapters.map((c: any) => c.timeSec), [0, 5, 300]);
  assert.equal(ml.subtitles.length, 2);
  assert.equal(ml.subtitles[0].isDefault, true);
  pass('Media-meta: chương, phụ đề, chặn URL nguy hiểm, phân quyền giảng viên');

  // 4. LR03 — sổ tay
  const notesUrl = `/api/learn/lessons/${lesson.id}/notes`;
  const n1 = (await call('POST', notesUrl, a, { content: 'Công thức <script>alert(1)</script>quan trọng', timestampSec: 75, isBookmark: true, tag: 'ôn thi' }, 201)).note;
  assert.ok(!n1.content.includes('<script'));
  await call('POST', notesUrl, a, { content: 'Ghi chú chung' }, 201);
  await call('POST', notesUrl, a, { content: '' }, 400);
  await call('POST', notesUrl, a, { content: 'x'.repeat(2001) }, 400);
  await call('POST', notesUrl, a, { content: 'x', timestampSec: -3 }, 400);
  await call('POST', notesUrl, a, { content: 'x', timestampSec: 1.5 }, 400);
  await call('POST', notesUrl, a, { content: 'x', tag: 'y'.repeat(41) }, 400);
  const list = await call('GET', notesUrl, a);
  assert.equal(list.notes.length, 2);
  assert.equal(list.notes[0].timestampSec, 75);
  assert.equal(list.notes[1].timestampSec, null);
  assert.equal((await call('GET', `${notesUrl}?q=on%20thi`, a)).notes.length, 1);
  assert.equal((await call('GET', `${notesUrl}?q=cong+thuc`.replace('+', '%20'), a)).notes.length, 1);
  assert.equal((await call('GET', `${notesUrl}?bookmarkedOnly=true`, a)).notes.length, 1);
  const upd = await call('PUT', `/api/learn/notes/${n1.id}`, a, { content: 'Đã sửa', isBookmark: false, timestampSec: null });
  assert.equal(upd.note.content, 'Đã sửa');
  assert.equal(upd.note.isBookmark, false);
  const courseNotes = await call('GET', `/api/learn/courses/${course.id}/notes`, a);
  assert.equal(courseNotes.notes.length, 2);
  assert.equal(courseNotes.notes[0].lesson.id, lesson.id);
  const lessonCounts = await call('GET', `/api/learn/courses/${course.id}`, a);
  const nl = [...lessonCounts.chapters.flatMap((c: any) => c.lessons), ...lessonCounts.ungroupedLessons].find((l: any) => l.id === lesson.id);
  assert.equal(nl.noteCount, 2);
  assert.equal(nl.bookmarkCount, 0);
  assert.equal(lessonCounts.stats.totalNotes, 2);
  // học viên B không thấy/sửa/xóa
  assert.equal((await call('GET', notesUrl, b)).notes.length, 0);
  await call('PUT', `/api/learn/notes/${n1.id}`, b, { content: 'hack' }, 404);
  await call('DELETE', `/api/learn/notes/${n1.id}`, b, undefined, 404);
  const outsider = await actor('HOC_VIEN');
  await call('GET', notesUrl, outsider, undefined, 403);
  await call('POST', notesUrl, outsider, { content: 'x' }, 403);
  assert.equal((await raw('GET', notesUrl, null)).status, 401);
  const n2 = (await call('POST', notesUrl, a, { content: 'Sẽ xóa', timestampSec: 10 }, 201)).note;
  await call('DELETE', `/api/learn/notes/${n2.id}`, a);
  assert.equal(await db.lessonNote.count({ where: { id: n2.id } }), 0);
  pass('LR03 sổ tay cá nhân: CRUD, tìm kiếm không dấu, bookmark, cô lập chủ sở hữu');

  // 5. LR04 — học liệu liên kết
  const linked = await call('GET', `/api/learn/courses/${course.id}`, a);
  assert.equal(linked.courseAssignments.length, 1);
  assert.equal(linked.courseAssignments[0].id, assignment.id);
  assert.equal(linked.courseAssignments[0].mySubmission.status, 'SUBMITTED');
  assert.deepEqual(linked.completionRule, { minLessonPercent: 80 });
  assert.equal((await call('GET', `/api/learn/courses/${course.id}`, b)).courseAssignments[0].mySubmission, null);
  assert.deepEqual((await call('GET', `/api/learn/courses/${selfPaced.id}`, a)).courseAssignments, []);
  assert.ok(typeof linked.stats.totalWatchedSeconds === 'number');
  const discussion = await call('POST', '/api/discussions', a, { courseId: course.id, lessonId: lesson.id, title: 'Hỏi bài 1', content: 'Giải thích giúp mình' }, 201);
  await call('POST', `/api/discussions/${discussion.discussion.id}/posts`, teacher, { content: 'Thầy trả lời' }, 201);
  const qa = await call('GET', `/api/discussions?courseId=${course.id}&lessonId=${lesson.id}`, a);
  assert.equal(qa.length, 1);
  assert.equal(qa[0].posts.length, 1);
  pass('LR04 bài tập, tài liệu, completionRule, hỏi đáp gắn bài học');

  // 6. Thu hồi mềm → Khách rồi cấp lại
  const beforeNotes = await db.lessonNote.count({ where: { userId: a.id } });
  const before = await db.lessonProgress.findUniqueOrThrow({ where: { enrollmentId_lessonId: { enrollmentId: enrA.id, lessonId: lesson.id } } });
  await call('PUT', `/api/admin/users/${a.id}`, admin, { name: a.name, email: a.email, role: 'GUEST' });
  const g = { id: a.id, role: 'GUEST' };
  await call('GET', `/api/learn/courses/${course.id}`, g, undefined, 403);
  await call('GET', notesUrl, g, undefined, 403);
  await call('GET', `/api/learn/courses/${course.id}/notes`, g, undefined, 403);
  await call('POST', notesUrl, g, { content: 'x' }, 403);
  await call('PUT', `/api/learn/notes/${n1.id}`, g, { content: 'x' }, 403);
  await call('DELETE', `/api/learn/notes/${n1.id}`, g, undefined, 403);
  const blocked = await call('PUT', prog, g, { watchedInterval: [0, 30], durationSec: 600 }, 403);
  assert.equal(blocked.code, 'LMS_ACCESS_REQUIRED');
  assert.equal(await db.lessonNote.count({ where: { userId: a.id } }), beforeNotes);
  await call('POST', '/api/admin/enrollments', admin, { email: a.email, courseId: course.id });
  const back = { id: a.id, role: 'HOC_VIEN' };
  const after = await db.lessonProgress.findUniqueOrThrow({ where: { enrollmentId_lessonId: { enrollmentId: enrA.id, lessonId: lesson.id } } });
  assert.equal(after.watchedSeconds, before.watchedSeconds);
  assert.equal(after.watchedRangesJson, before.watchedRangesJson);
  assert.equal(after.lastPositionSec, before.lastPositionSec);
  assert.equal((await call('GET', notesUrl, back)).notes.length, 2);
  const restored = await call('GET', `/api/learn/courses/${course.id}`, back);
  assert.equal(restored.stats.totalNotes, 2);
  assert.equal((await put({ watchedInterval: [100, 125], durationSec: 600 }, back as any)).progress.watchedSeconds, 25);
  pass('LR05 thu hồi mềm Học viên→Khách chặn 403 toàn bộ, cấp lại bảo toàn ghi chú & tiến độ');
} finally {
  await t.close();
}
