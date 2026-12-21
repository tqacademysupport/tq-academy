import assert from 'node:assert/strict';
import {
  gradeQuickCheck, sanitizeRichHtml, stripQuickCheckSecrets, SYSTEM_TEMPLATES, validateAndSanitizeBlocks, validateBlocksForPublish,
} from '../src/routes/lms32LessonBuilderRoutes.js';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms32:w2 (bản sao tạm của dev.db, không đụng DB thật/Supabase)
const ok = (type: string, data: Record<string, any>, id = `id-${type}`) => ({ id, type, order: 0, data });

// 0. Unit thuần
{
  const dirty = '<p onclick="x()">Chào <strong>bạn</strong></p><script>alert(1)</script><style>p{}</style><iframe src="https://e.test"></iframe><object data="x"></object><svg onload=alert(1)></svg>'
    + '<img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><a href="JaVa\tScRiPt:alert(1)">bad2</a><a href="data:text/html,x">bad3</a><a href="vbscript:x">bad4</a><a href="https://ok.test/a" onclick="x">good</a>';
  const clean = sanitizeRichHtml(dirty);
  for (const bad of ['<script', 'alert(1)</', '<style', '<iframe', '<object', '<svg', 'onerror', 'onclick', 'onload', 'javascript:', 'data:', 'vbscript:', '<img']) assert.ok(!clean.toLowerCase().includes(bad), `còn sót ${bad}: ${clean}`);
  assert.ok(clean.includes('<strong>bạn</strong>') && clean.includes('<a href="https://ok.test/a"') && clean.includes('<p>Chào'));
  assert.equal(sanitizeRichHtml('<scr<script>ipt>alert(1)</scr</script>ipt>').includes('<script'), false);
  assert.equal(sanitizeRichHtml('<script>alert(1)').includes('alert'), false);
  assert.equal(sanitizeRichHtml('<p>chưa đóng <b>đậm'), '<p>chưa đóng <b>đậm</b></p>');

  const all = validateAndSanitizeBlocks([
    ok('HEADING', { level: 1, text: '<b>Tiêu đề</b>', subtitle: 'Phụ' }, 'h'),
    ok('RICH_TEXT', { html: '<p>Hi</p><script>x</script>' }, 'r'),
    ok('IMAGE', { url: '/uploads/a.png', alt: 'Ảnh', width: 'wide' }, 'i'),
    ok('VIDEO', { url: 'https://youtu.be/x', durationSec: 90 }, 'v'),
    ok('ATTACHMENT', { title: 'Giáo trình', url: 'https://cdn.test/a.pdf', sizeBytes: 1000, mimeType: 'application/pdf' }, 'a'),
    ok('TABLE', { headers: ['<i>A</i>', 'B'], rows: [['<b>1</b>', '2'], ['x']] }, 't'),
    ok('CALLOUT', { tone: 'TIP', title: 'T', text: 'X' }, 'c'),
    ok('EXAMPLE', { title: 'Ví dụ', scenario: 'S', codeOrSteps: 'a < b', language: 'ts' }, 'e'),
    ok('QUICK_CHECK', { question: 'Q', kind: 'SINGLE_CHOICE', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], correctOptionIds: ['a'] }, 'q'),
    ok('ASSIGNMENT', { title: 'BT', instructions: 'Làm' }, 's'),
  ]);
  assert.deepEqual(all.errors, []);
  assert.equal(all.blocks.length, 10);
  assert.deepEqual(all.blocks.map((b) => b.order), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(all.blocks[0].data.text, 'Tiêu đề');
  assert.ok(!JSON.stringify(all.blocks[1]).includes('script'));
  assert.deepEqual(all.blocks[5].data, { headers: ['A', 'B'], rows: [['1', '2'], ['x', '']] });
  assert.equal(all.blocks[8].data.maxAttempts, 3);
  assert.equal(validateBlocksForPublish(all.blocks).ok, true);
  for (const tpl of SYSTEM_TEMPLATES) {
    const r = validateAndSanitizeBlocks(tpl.blocks);
    assert.deepEqual(r.errors, [], tpl.id);
    assert.equal(validateBlocksForPublish(r.blocks).ok, true, tpl.id);
  }
  assert.ok(SYSTEM_TEMPLATES.length >= 3);

  const errs = (b: any) => validateAndSanitizeBlocks([b]).errors;
  assert.ok(errs(ok('NOPE', {})).length);
  assert.ok(errs(ok('IMAGE', { url: 'javascript:alert(1)', alt: 'x' })).length);
  assert.ok(errs(ok('IMAGE', { url: 'data:image/png;base64,AA', alt: 'x' })).length);
  assert.ok(errs(ok('IMAGE', { url: '/uploads/../etc/passwd', alt: 'x' })).length);
  assert.ok(errs(ok('VIDEO', { url: '//evil.test/x.mp4' })).length);
  assert.ok(errs(ok('ATTACHMENT', { title: 'x', url: 'https://x.test/virus.exe' })).length);
  assert.ok(errs(ok('ATTACHMENT', { title: 'x', url: 'https://x.test/run.sh' })).length);
  assert.ok(errs(ok('ATTACHMENT', { title: 'x', url: 'https://x.test/page.html' })).length);
  assert.ok(errs(ok('ATTACHMENT', { title: 'x', url: 'https://x.test/a.js' })).length);
  assert.ok(errs(ok('ATTACHMENT', { title: 'x', url: 'https://x.test/a.bat' })).length);
  assert.ok(errs(ok('ATTACHMENT', { title: 'x', url: 'https://x.test/a.pdf', sizeBytes: 52_428_801 })).length);
  assert.deepEqual(errs(ok('ATTACHMENT', { title: 'x', url: 'https://x.test/a.pdf', sizeBytes: 52_428_800 })), []);
  assert.ok(errs(ok('ATTACHMENT', { title: 'x', url: 'https://x.test/a.pdf', fileType: 'EXE' })).length);
  assert.deepEqual(errs(ok('ATTACHMENT', { title: 'Trang', url: 'https://x.test/page', fileType: 'LINK' })), []);
  assert.ok(errs(ok('HEADING', { level: 9, text: 'x' })).length);
  assert.ok(errs(ok('CALLOUT', { tone: 'RED', title: 'x', text: 'y' })).length);
  assert.ok(errs(ok('QUICK_CHECK', { question: 'q', kind: 'ESSAY' })).length);
  assert.ok(errs(ok('QUICK_CHECK', { question: 'q', kind: 'SINGLE_CHOICE', options: [{ id: 'a', label: 'A' }], correctOptionIds: ['zzz'] })).length);
  assert.ok(validateAndSanitizeBlocks('x').errors.length);

  // publish
  assert.equal(validateBlocksForPublish([]).ok, false);
  const bad = (b: any) => validateBlocksForPublish(validateAndSanitizeBlocks([b]).blocks);
  assert.equal(bad(ok('HEADING', { level: 2, text: '  ' })).ok, false);
  assert.equal(bad(ok('IMAGE', { alt: 'x' })).ok, false);
  assert.equal(bad(ok('VIDEO', {})).ok, false);
  assert.equal(bad(ok('ATTACHMENT', { title: 'x' })).ok, false);
  assert.equal(bad(ok('TABLE', { headers: [], rows: [] })).ok, false);
  assert.equal(bad(ok('QUICK_CHECK', { question: 'q', kind: 'SINGLE_CHOICE', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] })).ok, false);
  assert.equal(bad(ok('QUICK_CHECK', { question: 'q', kind: 'SHORT_ANSWER' })).ok, false);
  assert.equal(bad(ok('QUICK_CHECK', { question: 'q', kind: 'TRUE_FALSE' })).ok, false);
  assert.equal(bad(ok('RICH_TEXT', { html: '<p> </p>' })).ok, false);

  // strip + grade
  const qc = all.blocks[8];
  const stripped = stripQuickCheckSecrets([qc, all.blocks[0]]);
  for (const key of ['correctOptionIds', 'acceptedAnswers', 'explanation']) assert.ok(!(key in stripped[0].data));
  assert.equal(stripped[0].data.question, 'Q');
  assert.ok('correctOptionIds' in stripQuickCheckSecrets([qc], new Set([qc.id]))[0].data);
  const single = { data: { kind: 'SINGLE_CHOICE', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], correctOptionIds: ['a'], points: 2 } };
  assert.deepEqual([gradeQuickCheck(single, { selectedOptionIds: ['a'] }).isCorrect, gradeQuickCheck(single, { selectedOptionIds: ['a'] }).score], [true, 2]);
  assert.equal(gradeQuickCheck(single, { selectedOptionIds: ['b'] }).isCorrect, false);
  assert.equal(gradeQuickCheck(single, { selectedOptionIds: ['a', 'b'] }).valid, false);
  assert.equal(gradeQuickCheck(single, { selectedOptionIds: ['zzz'] }).valid, false);
  const multi = { data: { kind: 'MULTI_CHOICE', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }], correctOptionIds: ['a', 'c'] } };
  assert.equal(gradeQuickCheck(multi, { selectedOptionIds: ['c', 'a'] }).isCorrect, true);
  assert.equal(gradeQuickCheck(multi, { selectedOptionIds: ['a'] }).isCorrect, false);
  assert.equal(gradeQuickCheck(multi, { selectedOptionIds: ['a', 'b', 'c'] }).isCorrect, false);
  const tf = { data: { kind: 'TRUE_FALSE', options: [{ id: 'true', label: 'Đúng' }, { id: 'false', label: 'Sai' }], correctOptionIds: ['false'] } };
  assert.equal(gradeQuickCheck(tf, { selectedOptionIds: ['false'] }).isCorrect, true);
  assert.equal(gradeQuickCheck(tf, { value: false }).isCorrect, true);
  assert.equal(gradeQuickCheck(tf, { value: true }).isCorrect, false);
  const short = { data: { kind: 'SHORT_ANSWER', acceptedAnswers: ['Hà Nội', 'Ha Noi'] } };
  assert.equal(gradeQuickCheck(short, { answerText: '  hà   NỘI ' }).isCorrect, true);
  assert.equal(gradeQuickCheck(short, { answerText: 'Huế' }).isCorrect, false);
  assert.equal(gradeQuickCheck(short, { answerText: '   ' }).valid, false);
  process.stdout.write('PASS Unit: sanitizeRichHtml, validateAndSanitizeBlocks (10 khối), validateBlocksForPublish, stripQuickCheckSecrets, gradeQuickCheck\n');
}

const t = await bootLms3('lms32w2');
const { db, call, raw, actor, pass } = t;

try {
  const [admin, teacher, otherTeacher, a, b, outsider] = await Promise.all([actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN'), actor('HOC_VIEN')]);
  const tag = Date.now();
  const mkCourse = (title: string, instructor: typeof teacher) => db.course.create({
    data: { title, instructor: instructor.name, instructorId: instructor.id, type: 'single', deliveryMode: 'BLENDED', tag: 'w2', tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]' },
  });
  const course = await mkCourse('Builder W2', teacher);
  const other = await mkCourse('Khóa khác', otherTeacher);
  const schedule = await db.schedule.create({ data: { courseId: course.id, name: 'Lớp W2', code: `W2-${tag}`, days: 'T2', time: '19:00 - 20:30', meetLink: 'https://meet.google.com/w2', teacherId: teacher.id, maxStudents: 30, isPublished: true } });
  const enrA = await db.enrollment.create({ data: { courseId: course.id, userId: a.id, completedCurriculumIndexes: '[]', registeredScheduleId: schedule.id, registeredScheduleIds: JSON.stringify([schedule.id]) } });
  await db.enrollment.create({ data: { courseId: course.id, userId: b.id, completedCurriculumIndexes: '[]' } });
  const lesson = await db.lesson.create({ data: { courseId: course.id, title: 'Bài builder', orderNo: 1, status: 'DRAFT', content: 'Dòng 1\n\nDòng 2 <script>x</script>', videoUrl: 'https://example.test/v.mp4', videoDurationSec: 300 } });
  const legacyLesson = await db.lesson.create({ data: { courseId: course.id, title: 'Bài cũ', orderNo: 2, status: 'PUBLISHED', content: 'Nội dung cũ' } });
  const otherLesson = await db.lesson.create({ data: { courseId: other.id, title: 'Bài khóa khác', orderNo: 1, status: 'PUBLISHED' } });
  const assignment = await db.classAssignment.create({ data: { courseId: course.id, scheduleId: schedule.id, title: 'BT W2', dueAt: new Date(Date.now() + 5 * 86400_000), maxScore: 10 } });
  const otherAssignment = await db.classAssignment.create({ data: { courseId: other.id, scheduleId: schedule.id, title: 'BT khóa khác', dueAt: new Date(Date.now() + 5 * 86400_000), maxScore: 10 } });
  await db.assignmentSubmission.create({ data: { assignmentId: assignment.id, userId: a.id, scheduleId: schedule.id, status: 'SUBMITTED' } });
  const lp = await db.lessonProgress.create({ data: { enrollmentId: enrA.id, lessonId: lesson.id, status: 'IN_PROGRESS', progress: 40, watchedSeconds: 120, lastPositionSec: 120 } });
  const examBefore = await db.examAttempt.count();
  const answersBefore = await db.attemptAnswer.count();
  const base = `/api/admin/lessons/${lesson.id}`;

  const blocks = [
    { id: 'h1', type: 'HEADING', order: 0, data: { level: 1, text: 'Bài builder' } },
    { id: 'r1', type: 'RICH_TEXT', order: 1, data: { html: '<p>Xin chào <b onclick="x()">bạn</b></p><script>alert(1)</script>' } },
    { id: 'att', type: 'ATTACHMENT', order: 2, data: { title: 'Slide', url: 'https://cdn.test/slide.pptx', sizeBytes: 2048 } },
    { id: 'qs', type: 'QUICK_CHECK', order: 3, data: { question: 'Chọn A', kind: 'SINGLE_CHOICE', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], correctOptionIds: ['a'], explanation: 'Vì A đúng', maxAttempts: 2 } },
    { id: 'qm', type: 'QUICK_CHECK', order: 4, data: { question: 'Chọn A và C', kind: 'MULTI_CHOICE', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }], correctOptionIds: ['a', 'c'], explanation: 'A và C', maxAttempts: 3 } },
    { id: 'qt', type: 'QUICK_CHECK', order: 5, data: { question: 'Trái đất tròn?', kind: 'TRUE_FALSE', correctOptionIds: ['true'], explanation: 'Đúng', maxAttempts: 1 } },
    { id: 'qa', type: 'QUICK_CHECK', order: 6, data: { question: 'Thủ đô VN?', kind: 'SHORT_ANSWER', acceptedAnswers: ['Hà Nội'], explanation: 'Hà Nội', maxAttempts: 0 } },
    { id: 'as', type: 'ASSIGNMENT', order: 7, data: { title: 'BT W2', instructions: 'Làm bài', assignmentId: assignment.id } },
  ];

  // 1. Phân quyền
  await call('GET', `${base}/builder`, otherTeacher, undefined, 403);
  await call('GET', `${base}/builder`, a, undefined, 403);
  await call('PUT', `${base}/builder`, otherTeacher, { blocks }, 403);
  await call('POST', `${base}/publish`, a, {}, 403);
  await call('GET', `${base}/builder`, null, undefined, 401);
  const empty = await call('GET', `${base}/builder`, teacher);
  assert.deepEqual([empty.draftBlocks, empty.publishedBlocks, empty.hasUnpublishedChanges, empty.versionsCount], [[], [], false, 0]);
  assert.equal(empty.lesson.courseTitle, 'Builder W2');
  assert.deepEqual(empty.courseAssignments.map((x: any) => x.id), [assignment.id]);
  await call('GET', `${base}/builder`, admin);
  pass('Phân quyền builder: ADMIN/giảng viên đúng khóa, giảng viên khóa khác & học viên 403');

  // 2. Lưu nháp + chặn dữ liệu xấu
  const bad = (override: any) => call('PUT', `${base}/builder`, teacher, { blocks: [override] }, 400);
  await bad({ type: 'IMAGE', data: { url: 'javascript:alert(1)', alt: 'x' } });
  await bad({ type: 'VIDEO', data: { url: 'data:text/html,<script>' } });
  await bad({ type: 'ATTACHMENT', data: { title: 'x', url: 'https://x.test/a.exe' } });
  await bad({ type: 'ATTACHMENT', data: { title: 'x', url: 'https://x.test/a.pdf', sizeBytes: 60_000_000 } });
  await bad({ type: 'WEIRD', data: {} });
  await bad({ type: 'ASSIGNMENT', data: { title: 'x', instructions: 'y', assignmentId: otherAssignment.id } });
  await call('PUT', `${base}/builder`, teacher, { blocks: 'x' }, 400);
  await call('PUT', `${base}/builder`, teacher, { title: '   ', blocks: [] }, 400);
  const saved = await call('PUT', `${base}/builder`, teacher, { title: 'Bài builder v1', summary: 'Tóm tắt', blocks });
  assert.equal(saved.draftBlocks.length, 8);
  assert.ok(!JSON.stringify(saved.draftBlocks).includes('<script'));
  assert.ok(!JSON.stringify(saved.draftBlocks).includes('onclick'));
  assert.equal(saved.hasUnpublishedChanges, true);
  assert.equal(saved.lesson.title, 'Bài builder v1');
  let row = await db.lesson.findUniqueOrThrow({ where: { id: lesson.id } });
  assert.equal(row.publishedBlocksJson, '[]');
  assert.equal(row.publishedVersion, 0);
  assert.ok(row.builderUpdatedAt);
  pass('LB01 lưu nháp, làm sạch HTML/URL/tệp, không ghi đè bản công bố');

  // 3. Preview
  const preview = await call('GET', `${base}/preview`, teacher);
  assert.equal(preview.previewBlocks.length, 8);
  assert.ok(!('correctOptionIds' in preview.previewBlocks[3].data));
  await call('GET', `${base}/preview`, otherTeacher, undefined, 403);
  assert.equal((await db.lesson.findUniqueOrThrow({ where: { id: lesson.id } })).publishedBlocksJson, '[]');
  pass('LB02 xem trước từ bản nháp, không ghi DB');

  // 4. Chặn công bố lỗi
  await db.lesson.update({ where: { id: lesson.id }, data: { draftBlocksJson: '[]' } });
  const emptyPub = await call('POST', `${base}/publish`, teacher, {}, 400);
  assert.ok(emptyPub.validationErrors.length);
  const incomplete = [
    { type: 'HEADING', data: { level: 2, text: '' } },
    { type: 'IMAGE', data: { alt: 'x' } },
    { type: 'QUICK_CHECK', data: { question: 'q', kind: 'SINGLE_CHOICE', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] } },
    { type: 'TABLE', data: { headers: [], rows: [] } },
  ];
  await call('PUT', `${base}/builder`, teacher, { blocks: incomplete });
  const pubBad = await call('POST', `${base}/publish`, teacher, {}, 400);
  assert.ok(pubBad.error && pubBad.validationErrors.length >= 4);
  row = await db.lesson.findUniqueOrThrow({ where: { id: lesson.id } });
  assert.equal(row.publishedVersion, 0);
  assert.equal(await db.lessonVersion.count({ where: { lessonId: lesson.id } }), 0);
  pass('LB02 chặn công bố bài rỗng / thiếu dữ liệu (400 + validationErrors)');

  // 5. Công bố hợp lệ v1
  await call('PUT', `${base}/builder`, teacher, { blocks });
  const pub1 = await call('POST', `${base}/publish`, teacher, { changeNote: 'Bản đầu' });
  assert.equal(pub1.version.versionNo, 1);
  assert.equal(pub1.lesson.status, 'PUBLISHED');
  assert.equal(pub1.lesson.publishedVersion, 1);
  assert.equal(pub1.hasUnpublishedChanges, false);
  assert.ok((await db.lesson.findUniqueOrThrow({ where: { id: lesson.id } })).publishedAt);
  const afterPub = await call('GET', `${base}/builder`, teacher);
  assert.equal(afterPub.hasUnpublishedChanges, false);
  assert.equal(afterPub.versionsCount, 1);
  pass('LB02 công bố v1');

  // 6. Học viên đọc: không lộ đáp án
  const learnCourse = await call('GET', `/api/learn/courses/${course.id}`, a);
  const cl = [...learnCourse.chapters.flatMap((c: any) => c.lessons), ...learnCourse.ungroupedLessons].find((l: any) => l.id === lesson.id);
  assert.equal(cl.publishedVersion, 1);
  assert.equal(cl.publishedBlocks.length, 8);
  assert.ok(!('draftBlocksJson' in cl) && !('publishedBlocksJson' in cl));
  const legacyInCourse = [...learnCourse.chapters.flatMap((c: any) => c.lessons), ...learnCourse.ungroupedLessons].find((l: any) => l.id === legacyLesson.id);
  assert.deepEqual(legacyInCourse.publishedBlocks, []);
  assert.equal(legacyInCourse.publishedVersion, 0);
  const view = await call('GET', `/api/learn/lessons/${lesson.id}`, a);
  const leak = JSON.stringify(view);
  for (const secret of ['correctOptionIds', 'acceptedAnswers', 'Vì A đúng', 'Hà Nội', 'draftBlocksJson', 'publishedBlocksJson']) assert.ok(!leak.includes(secret), `lộ ${secret}`);
  assert.deepEqual(view.quickCheckState.qs, { attemptsUsed: 0, maxAttempts: 2, canRetry: true, latestAttempt: null });
  assert.deepEqual(view.publishedBlocks.map((x: any) => x.id), ['h1', 'r1', 'att', 'qs', 'qm', 'qt', 'qa', 'as']);
  assert.equal(view.publishedBlocks[1].data.html.includes('<script'), false);
  const legacyView = await call('GET', `/api/learn/lessons/${legacyLesson.id}`, a);
  assert.deepEqual(legacyView.publishedBlocks, []);
  assert.equal(legacyView.lesson.content, 'Nội dung cũ');
  pass('Runtime học viên: publishedBlocks ẩn đáp án, bài cũ publishedBlocks = []');

  // 7. Nộp 4 dạng Quick Check
  const submit = (blockId: string, body: unknown, user = a, expect = 200) => call('POST', `/api/learn/lessons/${lesson.id}/quick-checks/${blockId}/submit`, user, body, expect);
  const s1 = await submit('qs', { selectedOptionIds: ['b'] });
  assert.deepEqual([s1.isCorrect, s1.attemptsUsed, s1.maxAttempts, s1.canRetry, s1.explanation, s1.correctOptionIds], [false, 1, 2, true, null, null]);
  const s2 = await submit('qs', { selectedOptionIds: ['a'] });
  assert.deepEqual([s2.isCorrect, s2.score, s2.canRetry, s2.explanation, s2.correctOptionIds], [true, 1, false, 'Vì A đúng', ['a']]);
  await submit('qs', { selectedOptionIds: ['a'] }, a, 409);
  const m1 = await submit('qm', { selectedOptionIds: ['a'] });
  assert.equal(m1.isCorrect, false);
  const m2 = await submit('qm', { selectedOptionIds: ['a', 'c'] });
  assert.equal(m2.isCorrect, true);
  const t1 = await submit('qt', { selectedOptionIds: ['false'] });
  assert.deepEqual([t1.isCorrect, t1.canRetry, t1.explanation, t1.correctOptionIds], [false, false, 'Đúng', ['true']]);
  await submit('qt', { selectedOptionIds: ['true'] }, a, 409);
  const sa1 = await submit('qa', { answerText: 'Huế' });
  assert.deepEqual([sa1.isCorrect, sa1.canRetry, sa1.acceptedAnswers], [false, true, null]);
  await submit('qa', { answerText: 'sài gòn' });
  await submit('qa', { answerText: 'đà nẵng' });
  const sa4 = await submit('qa', { answerText: '  hà   nội ' });
  assert.deepEqual([sa4.isCorrect, sa4.attemptsUsed, sa4.acceptedAnswers], [true, 4, ['Hà Nội']]);
  await submit('qs', {}, b, 400);
  await submit('qs', { selectedOptionIds: ['zzz'] }, b, 400);
  await submit('h1', { selectedOptionIds: ['a'] }, b, 404);
  await submit('nope', { selectedOptionIds: ['a'] }, b, 404);
  await submit('qs', { selectedOptionIds: ['a'] }, outsider, 403);
  const after = await call('GET', `/api/learn/lessons/${lesson.id}`, a);
  assert.equal(after.quickCheckState.qs.revealedExplanation, 'Vì A đúng');
  assert.deepEqual(after.quickCheckState.qs.revealedCorrectOptionIds, ['a']);
  assert.deepEqual(after.quickCheckState.qt.revealedCorrectOptionIds, ['true']);
  assert.deepEqual(after.quickCheckState.qa.revealedAcceptedAnswers, ['Hà Nội']);
  assert.equal(after.quickCheckState.qa.latestAttempt.isCorrect, true);
  assert.deepEqual(after.publishedBlocks.find((x: any) => x.id === 'qs').data.correctOptionIds, ['a']);
  const viewB = await call('GET', `/api/learn/lessons/${lesson.id}`, b);
  assert.ok(!JSON.stringify(viewB).includes('Vì A đúng'));
  assert.equal(await db.lessonQuickCheckAttempt.count({ where: { userId: a.id } }), 2 + 2 + 1 + 4);
  assert.equal(await db.examAttempt.count(), examBefore);
  assert.equal(await db.attemptAnswer.count(), answersBefore);
  pass('LB04 chấm 4 dạng Quick Check, lượt làm, hiện đáp án khi đúng/hết lượt, 0 ghi vào ExamAttempt');

  // 8. Sửa & công bố v2
  const blocksV2 = [...blocks.slice(0, 2), { id: 'cl', type: 'CALLOUT', order: 2, data: { tone: 'WARNING', title: 'Lưu ý', text: 'Bản 2' } }, ...blocks.slice(3)];
  await call('PUT', `${base}/builder`, teacher, { blocks: blocksV2 });
  const stillV1 = await call('GET', `/api/learn/lessons/${lesson.id}`, a);
  assert.equal(stillV1.publishedVersion, 1);
  assert.ok(stillV1.publishedBlocks.some((x: any) => x.id === 'att'));
  assert.equal((await call('GET', `${base}/builder`, teacher)).hasUnpublishedChanges, true);
  const pub2 = await call('POST', `${base}/publish`, teacher, { changeNote: 'Bản 2' });
  assert.equal(pub2.version.versionNo, 2);
  const v2view = await call('GET', `/api/learn/lessons/${lesson.id}`, a);
  assert.equal(v2view.publishedVersion, 2);
  assert.ok(v2view.publishedBlocks.some((x: any) => x.id === 'cl') && !v2view.publishedBlocks.some((x: any) => x.id === 'att'));
  assert.equal(v2view.quickCheckState.qs.attemptsUsed, 2);
  const versions = await call('GET', `${base}/versions`, teacher);
  assert.deepEqual(versions.versions.map((v: any) => v.versionNo), [2, 1]);
  assert.equal(versions.versions[0].createdByName, teacher.name);
  await call('GET', `${base}/versions`, otherTeacher, undefined, 403);
  pass('LB03 sửa & công bố v2, danh sách phiên bản');

  // 9. Khôi phục v1
  const v1 = versions.versions[1];
  await call('POST', `${base}/versions/${v1.id}/restore`, otherTeacher, {}, 403);
  await call('POST', `${base}/versions/not-exist/restore`, teacher, {}, 404);
  const rest = await call('POST', `${base}/versions/${v1.id}/restore`, teacher, { publishNow: false });
  assert.equal(rest.version.status, 'RESTORED');
  assert.equal(rest.version.versionNo, 3);
  assert.ok(rest.draftBlocks.some((x: any) => x.id === 'att'));
  assert.equal(rest.hasUnpublishedChanges, true);
  assert.equal((await call('GET', `/api/learn/lessons/${lesson.id}`, a)).publishedVersion, 2);
  const restNow = await call('POST', `${base}/versions/${v1.id}/restore`, teacher, { publishNow: true, changeNote: 'Quay về v1' });
  assert.equal(restNow.version.versionNo, 4);
  const v4view = await call('GET', `/api/learn/lessons/${lesson.id}`, a);
  assert.equal(v4view.publishedVersion, 4);
  assert.ok(v4view.publishedBlocks.some((x: any) => x.id === 'att'));
  const pub5 = await call('POST', `${base}/publish`, teacher, {});
  assert.equal(pub5.version.versionNo, 5);
  assert.deepEqual((await call('GET', `${base}/versions`, teacher)).versions.map((v: any) => v.versionNo), [5, 4, 3, 2, 1]);
  const lpAfter = await db.lessonProgress.findUniqueOrThrow({ where: { id: lp.id } });
  assert.deepEqual([lpAfter.progress, lpAfter.watchedSeconds, lpAfter.lastPositionSec, lpAfter.status], [40, 120, 120, 'IN_PROGRESS']);
  assert.equal(await db.assignmentSubmission.count({ where: { assignmentId: assignment.id, userId: a.id } }), 1);
  assert.equal(await db.examAttempt.count(), examBefore);
  pass('LB03 khôi phục v1 (nháp & công bố ngay), giữ lịch sử, bảo toàn LessonProgress/AssignmentSubmission');

  // 10. Nhân bản, nhập bài cũ
  await call('POST', `${base}/duplicate`, otherTeacher, {}, 403);
  const dup = await call('POST', `${base}/duplicate`, teacher, {}, 201);
  assert.equal(dup.lesson.title, 'Bài builder v1 (Bản sao)');
  const dupRow = await db.lesson.findUniqueOrThrow({ where: { id: dup.lesson.id } });
  assert.deepEqual([dupRow.status, dupRow.publishedBlocksJson, dupRow.publishedVersion, dupRow.currentVersion, dupRow.courseId], ['DRAFT', '[]', 0, 1, course.id]);
  assert.equal(dupRow.orderNo, 3);
  assert.equal(JSON.parse(dupRow.draftBlocksJson).length, 8);
  const dup2 = await call('POST', `${base}/duplicate`, teacher, {}, 201);
  assert.equal((await db.lesson.findUniqueOrThrow({ where: { id: dup2.lesson.id } })).orderNo, 4);
  const imp = await call('POST', `/api/admin/lessons/${legacyLesson.id}/import-legacy`, teacher, { legacyText: 'Mục giáo trình cũ\n\nĐoạn 2' });
  assert.deepEqual(imp.draftBlocks.map((x: any) => x.type), ['HEADING', 'RICH_TEXT', 'RICH_TEXT']);
  const imp2 = await call('POST', `${base.replace(lesson.id, lesson.id)}/import-legacy`, teacher, { replace: true });
  assert.deepEqual(imp2.draftBlocks.map((x: any) => x.type), ['HEADING', 'VIDEO', 'RICH_TEXT']);
  assert.ok(!JSON.stringify(imp2.draftBlocks).includes('<script'));
  const legacyRow = await db.lesson.findUniqueOrThrow({ where: { id: lesson.id } });
  assert.equal(legacyRow.content, 'Dòng 1\n\nDòng 2 <script>x</script>');
  assert.equal(legacyRow.videoUrl, 'https://example.test/v.mp4');
  await call('POST', `/api/admin/lessons/${otherLesson.id}/import-legacy`, teacher, {}, 403);
  pass('LB05 nhân bản bài (orderNo tránh trùng), nhập bài cũ giữ nguyên content/videoUrl');

  // 11. Mẫu
  const sys = await call('GET', `/api/admin/lesson-templates?courseId=${course.id}`, teacher);
  assert.ok(sys.templates.filter((x: any) => x.isSystem).length >= 3);
  await call('GET', `/api/admin/lesson-templates?courseId=${course.id}`, otherTeacher, undefined, 403);
  await call('GET', `/api/admin/lesson-templates?courseId=${course.id}`, a, undefined, 403);
  const tpl = (await call('POST', '/api/admin/lesson-templates', teacher, { title: 'Mẫu của tôi', courseId: course.id, blocks: blocks.slice(0, 4) }, 201)).template;
  assert.equal(tpl.blocks.length, 4);
  await call('POST', '/api/admin/lesson-templates', otherTeacher, { title: 'x', courseId: course.id, blocks }, 403);
  await call('POST', '/api/admin/lesson-templates', teacher, { title: 'x', courseId: course.id, blocks: [{ type: 'IMAGE', data: { url: 'javascript:1', alt: 'x' } }] }, 400);
  await call('POST', '/api/admin/lesson-templates', teacher, { title: '', courseId: course.id, blocks }, 400);
  const centerTpl = (await call('POST', '/api/admin/lesson-templates', admin, { title: 'Mẫu trung tâm', blocks: blocks.slice(0, 2) }, 201)).template;
  const listed = (await call('GET', `/api/admin/lesson-templates?courseId=${course.id}`, teacher)).templates.map((x: any) => x.id);
  assert.ok(listed.includes(tpl.id) && listed.includes(centerTpl.id));
  assert.ok(!(await call('GET', `/api/admin/lesson-templates?courseId=${other.id}`, otherTeacher)).templates.some((x: any) => x.id === tpl.id));
  await call('DELETE', `/api/admin/lesson-templates/${tpl.id}`, otherTeacher, undefined, 403);
  await call('DELETE', `/api/admin/lesson-templates/${centerTpl.id}`, teacher, undefined, 403);
  await call('DELETE', '/api/admin/lesson-templates/system:concept-lesson', admin, undefined, 403);
  await call('DELETE', `/api/admin/lesson-templates/${tpl.id}`, teacher);
  await call('DELETE', `/api/admin/lesson-templates/${tpl.id}`, teacher, undefined, 404);
  await call('DELETE', `/api/admin/lesson-templates/${centerTpl.id}`, admin);
  pass('LB05 mẫu hệ thống + mẫu tự lưu, phân quyền lưu/xóa');

  // 12. Câu hỏi tái sử dụng
  const mkQ = (courseId: string | null, key: string, status = 'PUBLISHED') => db.question.create({
    data: {
      bankKey: `${key}-${tag}`, type: 'SINGLE_CHOICE', prompt: `Câu hỏi ${key}`, explanation: 'Giải thích', status, courseId, answerKey: '',
      options: { create: [{ content: 'Đúng', isCorrect: true, orderNo: 1 }, { content: 'Sai', isCorrect: false, orderNo: 2 }] },
    },
  });
  const qOwn = await mkQ(course.id, 'own');
  await mkQ(course.id, 'draft', 'DRAFT');
  const qOther = await mkQ(other.id, 'other');
  const qShared = await mkQ(null, 'shared');
  const rq = await call('GET', `${base}/reusable-questions`, teacher);
  const ids = rq.questions.map((x: any) => x.id);
  assert.ok(ids.includes(qOwn.id) && !ids.includes(qOther.id) && !ids.includes(qShared.id));
  assert.ok(!rq.questions.some((x: any) => x.prompt.includes('draft')));
  assert.equal(rq.questions[0].options.length, 2);
  assert.equal(rq.questions[0].quickCheck.kind, 'SINGLE_CHOICE');
  assert.equal(rq.questions[0].quickCheck.correctOptionIds.length, 1);
  const rqAdmin = (await call('GET', `${base}/reusable-questions`, admin)).questions.map((x: any) => x.id);
  assert.ok(rqAdmin.includes(qShared.id) && !rqAdmin.includes(qOther.id));
  assert.deepEqual((await call('GET', `${base}/reusable-questions?q=own`, teacher)).questions.map((x: any) => x.id), [qOwn.id]);
  await call('GET', `${base}/reusable-questions`, otherTeacher, undefined, 403);
  await call('GET', `${base}/reusable-questions`, a, undefined, 403);
  pass('LB04 câu hỏi tái sử dụng chỉ đúng khóa, không lộ khóa khác');

  // 13. Thu hồi quyền học viên
  await db.enrollment.update({ where: { id: enrA.id }, data: { accessStatus: 'REVOKED', revokedAt: new Date() } });
  await db.user.update({ where: { id: a.id }, data: { role: 'GUEST' } });
  const guest = { id: a.id, role: 'GUEST' };
  const rev = await raw('POST', `/api/learn/lessons/${lesson.id}/quick-checks/qa/submit`, guest, { answerText: 'x' });
  assert.equal(rev.status, 403);
  await call('GET', `/api/learn/lessons/${lesson.id}`, guest as any, undefined, 403);
  assert.equal(await db.examAttempt.count(), examBefore);
  assert.equal(await db.attemptAnswer.count(), answersBefore);
  const lpEnd = await db.lessonProgress.findUniqueOrThrow({ where: { id: lp.id } });
  assert.equal(lpEnd.watchedSeconds, 120);
  assert.equal(await db.lessonQuickCheckAttempt.count({ where: { userId: a.id } }), 9);
  pass('Thu hồi quyền: 403 khi nộp Quick Check, dữ liệu cũ được giữ nguyên');
} finally {
  await t.close();
}
