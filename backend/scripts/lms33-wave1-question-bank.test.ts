import assert from 'node:assert/strict';
import { TEMPLATE_HEADERS, jaccard, normalizePromptText, promptHash } from '../src/routes/lms33QuestionBankRoutes.js';
import { crc32, guardFormula, parseCsvRecords, readCsvTable, readXlsxTable, unguardFormula, writeCsv, writeXlsx, zipRead, zipStore } from '../src/utils/questionBankSpreadsheets.js';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms33:w1 (bản sao tạm của dev.db, không đụng DB thật/Supabase)

// 0. Unit thuần: chuẩn hóa, Jaccard, CSV, ZIP/XLSX
{
  assert.equal(normalizePromptText('  Thủ ĐÔ của Việt-Nam?! '), 'thu do cua viet nam');
  assert.equal(promptHash('Thủ đô của Việt Nam?'), promptHash('thu do cua viet nam'));
  assert.notEqual(promptHash('a'), promptHash('b'));
  assert.equal(jaccard(new Set(['a', 'b']), new Set(['a', 'b'])), 1);
  assert.equal(jaccard(new Set(['a', 'b']), new Set(['c'])), 0);
  assert.equal(guardFormula('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(guardFormula('+84'), "'+84");
  assert.equal(guardFormula('bình thường'), 'bình thường');
  assert.equal(unguardFormula("'=SUM(A1)"), '=SUM(A1)');
  const csv = writeCsv(['a', 'b'], [['x,y', 'dòng "1"\nxuống dòng'], ['=cmd|calc', 'ok']]);
  assert.equal(csv[0], 0xef); // BOM UTF-8
  const parsed = parseCsvRecords(csv.toString('utf8'));
  assert.deepEqual(parsed[1], ['x,y', 'dòng "1"\nxuống dòng']);
  assert.equal(parsed[2][0], "'=cmd|calc");
  assert.equal(readCsvTable(csv).rows[1].cells.a, '=cmd|calc'); // đọc lại bỏ dấu nháy bảo vệ
  assert.deepEqual(parseCsvRecords('a;b\r\n1;2\r\n')[1], ['1', '2']); // CSV Excel kiểu VN dùng ;
  assert.throws(() => parseCsvRecords('a,b\n"chưa đóng'));
  const bigRows = Array.from({ length: 501 }, (_, i) => [`q${i}`]);
  assert.throws(() => readCsvTable(writeCsv(['prompt'], bigRows)), /tối đa 500/);
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  const zip = zipRead(zipStore([{ name: 'a.txt', data: Buffer.from('xin chào') }]));
  assert.equal(zip.get('a.txt')!.toString('utf8'), 'xin chào');
  const x = readXlsxTable(writeXlsx(['prompt', 'topic'], [['Câu <1> & "2"', 'Chủ đề'], ['', ''], ['Câu 3', '']]));
  assert.equal(x.rows.length, 2);
  assert.equal(x.rows[0].cells.prompt, 'Câu <1> & "2"');
  assert.equal(x.rows[1].rowNumber, 4);
  assert.throws(() => readXlsxTable(Buffer.from('không phải zip')), /xlsx/);
  process.stdout.write('PASS Unit: normalize/hash, Jaccard, CSV RFC-4180 + chống formula injection, ZIP + XLSX round-trip\n');
}

const t = await bootLms3('lms33w1');
const { db, call, raw, actor, pass } = t;

try {
  const [admin, teacher, otherTeacher, student, authorB] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN'),
  ]);
  const mkCourse = (title: string, instructor: typeof teacher) => db.course.create({
    data: { title, instructor: instructor.name, instructorId: instructor.id, type: 'single', deliveryMode: 'BLENDED', tag: 'w1', tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]' },
  });
  const course = await mkCourse('Ngân hàng W1', teacher);
  const other = await mkCourse('Khóa khác W1', otherTeacher);
  const ch1 = await db.chapter.create({ data: { courseId: course.id, title: 'Chương 1', orderNo: 1 } });
  const ch2 = await db.chapter.create({ data: { courseId: course.id, title: 'Chương 2', orderNo: 2 } });
  const chOther = await db.chapter.create({ data: { courseId: other.id, title: 'Chương khác', orderNo: 1 } });
  const bank = '/api/admin/question-bank';
  const opts = (...flags: boolean[]) => flags.map((f, i) => ({ content: `Lựa chọn ${i + 1}`, isCorrect: f }));
  const meta = { courseId: course.id, chapterId: ch1.id, topic: 'Ngữ pháp', learningObjective: 'Dùng đúng thì hiện tại', bloomLevel: 'APPLY', tags: ['t1', 'cơ bản'] };

  // 1. Phân quyền
  await call('GET', `${bank}/taxonomy`, student, undefined, 403);
  await call('GET', `${bank}/taxonomy`, null, undefined, 401);
  await call('GET', `${bank}/taxonomy?courseId=${course.id}`, otherTeacher, undefined, 403);
  await call('POST', bank, student, { ...meta, type: 'ESSAY', prompt: 'x' }, 403);
  await call('POST', bank, otherTeacher, { ...meta, type: 'ESSAY', prompt: 'x' }, 403);
  await call('POST', `${bank}/duplicates/check`, student, { prompt: 'x' }, 403);
  await call('GET', `${bank}/import/template?format=csv`, student, undefined, 403);
  await call('POST', `${bank}/import/preview`, otherTeacher, { courseId: course.id, format: 'json', questions: [{ prompt: 'x', questionType: 'ESSAY' }] }, 403);
  await call('POST', `${bank}/import/commit`, student, { courseId: course.id, format: 'json', questions: [] }, 403);
  pass('RBAC: học viên 403, giảng viên khóa khác 403, chưa đăng nhập 401');

  // 2. Tạo 6 dạng câu hỏi + version v1 + audit
  const mk = async (body: any, user = teacher, expect = 201) => call('POST', bank, user, { ...meta, ...body }, expect);
  await mk({ type: 'ESSAY', prompt: 'x', chapterId: chOther.id }, teacher, 400); // chương khác khóa
  await mk({ type: 'ESSAY', prompt: 'x', bloomLevel: 'GENIUS' }, teacher, 400);
  await mk({ type: 'ESSAY', prompt: 'x', points: 0 }, teacher, 400);
  await mk({ type: 'ESSAY', prompt: 'x', points: 101 }, teacher, 400);
  await mk({ type: 'ESSAY', prompt: 'x', status: 'ARCHIVED' }, teacher, 400);
  const single = (await mk({ type: 'SINGLE_CHOICE', prompt: 'Thì hiện tại đơn dùng khi nào?', difficulty: 'EASY', points: 2, options: [{ content: 'Thói quen', isCorrect: true }, { content: 'Quá khứ', isCorrect: false }, { content: 'Tương lai', isCorrect: false }] })).question;
  const multi = (await mk({ type: 'MULTI_CHOICE', prompt: 'Chọn các trợ động từ', difficulty: 'MEDIUM', bloomLevel: 'ANALYZE', options: opts(true, true, false) })).question;
  const tf = (await mk({ type: 'TRUE_FALSE', prompt: 'Động từ to be luôn chia theo chủ ngữ', answerKey: 'true', topic: 'To be', chapterId: ch2.id })).question;
  const short = (await mk({ type: 'SHORT_ANSWER', prompt: 'Quá khứ của go là gì?', answerKey: 'went', difficulty: 'HARD' })).question;
  const essay = (await mk({ type: 'ESSAY', prompt: 'Viết đoạn văn về kỳ nghỉ', rubricGuide: 'ý, bố cục', bloomLevel: 'CREATE', status: 'DRAFT' })).question;
  const practical = (await mk({ type: 'PRACTICAL', prompt: 'Nộp video thuyết trình', status: 'DRAFT' })).question;
  for (const q of [single, multi, tf, short, essay, practical]) {
    assert.equal(q.version, 1);
    assert.equal(q.normalizedPromptHash, promptHash(q.prompt));
    assert.ok(Array.isArray(q.tagsList) && q.tagsList.includes('cơ bản'));
    assert.equal(typeof q.tags, 'string'); // tương thích cũ
    assert.equal(q.chapter.id, q.chapterId);
    assert.equal(q.stats.attemptCount, 0);
    assert.equal(q.stats.correctRate, null);
    const versions = await db.questionVersion.findMany({ where: { questionId: q.id } });
    assert.deepEqual(versions.map((v) => v.version), [1]);
    const audits = await db.questionAuditLog.findMany({ where: { questionId: q.id } });
    assert.deepEqual(audits.map((a) => a.action), ['CREATE']);
  }
  assert.equal(single.status, 'PUBLISHED'); // mặc định tương thích LMS 3.0
  assert.equal(single.points, 2);
  assert.equal(essay.status, 'DRAFT');
  assert.equal(short.bloomLevel, 'APPLY');
  const defaulted = (await mk({ type: 'ESSAY', prompt: 'Mặc định bloom', bloomLevel: undefined, points: undefined, topic: undefined })).question;
  assert.equal(defaulted.bloomLevel, 'UNDERSTAND');
  assert.equal(defaulted.defaultPoints, 1);
  pass('Tạo 6 dạng + chapter/topic/LO/Bloom/tags → QuestionVersion v1 + QuestionAuditLog CREATE; mặc định PUBLISHED/UNDERSTAND/1 điểm');

  // 3. Sửa → v2 → khôi phục v1 → v3, không đụng đề đã công bố
  const exam = await db.exam.create({ data: { courseId: course.id, title: 'Đề đã đóng băng', durationMinutes: 30, status: 'PUBLISHED', snapshotJson: JSON.stringify({ questions: [{ questionId: single.id, prompt: single.prompt }] }) } });
  await db.examQuestion.create({ data: { examId: exam.id, questionId: single.id, orderNo: 1, points: 2 } });
  const frozen = (await db.exam.findUniqueOrThrow({ where: { id: exam.id } })).snapshotJson;
  await call('PUT', `${bank}/${single.id}`, otherTeacher, { prompt: 'hack' }, 403);
  await call('PUT', `${bank}/${single.id}`, teacher, { chapterId: chOther.id }, 400);
  const edited = (await call('PUT', `${bank}/${single.id}`, teacher, {
    prompt: 'Thì hiện tại đơn dùng để diễn tả điều gì?', bloomLevel: 'ANALYZE', changeSummary: 'Đổi cách hỏi',
    options: [{ id: single.options[0].id, content: 'Thói quen & sự thật', isCorrect: true }, { content: 'Hành động đã xảy ra', isCorrect: false }],
  })).question;
  assert.equal(edited.version, 2);
  assert.equal(edited.normalizedPromptHash, promptHash(edited.prompt));
  assert.equal(edited.options.length, 2);
  assert.equal(edited.options[0].id, single.options[0].id);
  const hist = await call('GET', `${bank}/${single.id}/versions`, teacher);
  assert.deepEqual(hist.versions.map((v: any) => v.version), [2, 1]);
  assert.equal(hist.versions[0].changeSummary, 'Đổi cách hỏi');
  assert.equal(hist.versions[1].options.length, 3);
  assert.deepEqual(hist.auditLogs.map((a: any) => a.action).sort(), ['CREATE', 'UPDATE']);
  assert.equal(hist.stats.usageCount, 1);
  await call('GET', `${bank}/${single.id}/versions`, otherTeacher, undefined, 403);
  await call('POST', `${bank}/${single.id}/versions/1/restore`, otherTeacher, undefined, 403);
  await call('POST', `${bank}/${single.id}/versions/9/restore`, teacher, undefined, 404);
  const restored = (await call('POST', `${bank}/${single.id}/versions/1/restore`, teacher)).question;
  assert.equal(restored.version, 3);
  assert.equal(restored.prompt, 'Thì hiện tại đơn dùng khi nào?');
  assert.equal(restored.bloomLevel, 'APPLY');
  assert.equal(restored.options.length, 3);
  assert.equal(restored.options.find((o: any) => o.isCorrect).content, 'Thói quen');
  const afterRestore = await call('GET', `${bank}/${single.id}/versions`, admin);
  assert.deepEqual(afterRestore.versions.map((v: any) => v.version), [3, 2, 1]);
  assert.ok(afterRestore.auditLogs.some((a: any) => a.action === 'RESTORE_VERSION'));
  assert.equal((await db.exam.findUniqueOrThrow({ where: { id: exam.id } })).snapshotJson, frozen);
  pass('Sửa → v2, khôi phục v1 → v3 (bản ghi mới + audit RESTORE_VERSION); snapshot đề đã công bố không đổi');

  // 4. Quy trình DRAFT → … → RESTORE
  const wf = (id: string, body: any, user = teacher, expect = 200) => call('PATCH', `${bank}/${id}/workflow`, user, body, expect);
  const flow = (await mk({ type: 'SHORT_ANSWER', prompt: 'Quy trình duyệt thử nghiệm', answerKey: 'ok', status: 'DRAFT' })).question;
  await wf(flow.id, { action: 'APPROVE' }, teacher, 400); // DRAFT chưa thể duyệt
  await wf(flow.id, { action: 'REJECT' }, teacher, 400);
  await wf(flow.id, { action: 'RESTORE' }, teacher, 400);
  await wf(flow.id, { action: 'WTF' }, teacher, 400);
  await wf(flow.id, { action: 'SUBMIT_REVIEW' }, otherTeacher, 403);
  await wf(flow.id, { action: 'SUBMIT_REVIEW' }, student, 403);
  assert.equal((await wf(flow.id, { action: 'SUBMIT_REVIEW' })).question.status, 'IN_REVIEW');
  await wf(flow.id, { action: 'SUBMIT_REVIEW' }, teacher, 400);
  await wf(flow.id, { action: 'APPROVE' }, otherTeacher, 403);
  const rejected = (await wf(flow.id, { action: 'REJECT', note: 'Thiếu đáp án phụ' })).question;
  assert.equal(rejected.status, 'DRAFT');
  assert.equal(rejected.reviewNote, 'Thiếu đáp án phụ');
  assert.equal(rejected.reviewedById, teacher.id);
  assert.ok(rejected.reviewedAt);
  await wf(flow.id, { action: 'SUBMIT_REVIEW' });
  const approved = (await wf(flow.id, { action: 'APPROVE', note: 'Đạt' }, admin)).question;
  assert.equal(approved.status, 'APPROVED');
  assert.equal(approved.reviewedById, admin.id);
  assert.equal((await wf(flow.id, { action: 'PUBLISH' })).question.status, 'PUBLISHED');
  await wf(flow.id, { action: 'PUBLISH' }, teacher, 400);
  const archived = (await wf(flow.id, { action: 'ARCHIVE', note: 'Hết dùng' })).question;
  assert.equal(archived.status, 'ARCHIVED');
  assert.ok(archived.archivedAt);
  await wf(flow.id, { action: 'ARCHIVE' }, teacher, 400);
  const back = (await wf(flow.id, { action: 'RESTORE' })).question;
  assert.equal(back.status, 'DRAFT');
  assert.equal(back.archivedAt, null);
  await wf(flow.id, { action: 'ARCHIVE' });
  assert.equal((await wf(flow.id, { action: 'RESTORE', targetStatus: 'PUBLISHED' })).question.status, 'PUBLISHED');
  await wf(flow.id, { action: 'RESTORE', targetStatus: 'BAD' }, teacher, 400);
  const trail = (await db.questionAuditLog.findMany({ where: { questionId: flow.id }, orderBy: { createdAt: 'asc' } })).map((a) => `${a.action}:${a.fromStatus}>${a.toStatus}`);
  assert.deepEqual(trail.slice(0, 6), ['CREATE:null>DRAFT', 'SUBMIT_REVIEW:DRAFT>IN_REVIEW', 'REJECT:IN_REVIEW>DRAFT', 'SUBMIT_REVIEW:DRAFT>IN_REVIEW', 'APPROVE:IN_REVIEW>APPROVED', 'PUBLISH:APPROVED>PUBLISHED']);
  assert.ok(trail.includes('ARCHIVE:PUBLISHED>ARCHIVED') && trail.includes('RESTORE:ARCHIVED>DRAFT'));
  // archive cũ vẫn tương thích + có audit
  const legacy = (await call('PATCH', `${bank}/${flow.id}/archive`, teacher)).question;
  assert.equal(legacy.status, 'ARCHIVED');
  assert.equal((await call('PATCH', `${bank}/${flow.id}/archive`, teacher, { restore: true })).question.status, 'PUBLISHED');
  assert.ok((await db.questionAuditLog.count({ where: { questionId: flow.id } })) === 12);
  pass('Workflow DRAFT→SUBMIT_REVIEW→REJECT→SUBMIT_REVIEW→APPROVE→PUBLISH→ARCHIVE→RESTORE + chặn chuyển sai (400/403) + archive cũ + audit');

  // 5. Tìm kiếm & lọc nâng cao
  const ids = async (qs: string, user = teacher) => (await call('GET', `${bank}?${qs}`, user)).questions.map((q: any) => q.id) as string[];
  assert.ok((await ids(`chapterId=${ch2.id}`)).includes(tf.id));
  assert.ok(!(await ids(`chapterId=${ch2.id}`)).includes(single.id));
  assert.deepEqual(await ids(`topic=${encodeURIComponent('To be')}`), [tf.id]);
  assert.ok((await ids(`learningObjective=${encodeURIComponent('thì hiện tại')}`)).length >= 5);
  assert.ok((await ids('bloomLevel=CREATE')).includes(essay.id));
  assert.ok((await ids('tag=' + encodeURIComponent('cơ bản'))).includes(short.id));
  assert.deepEqual(await ids('tag=khong-ton-tai'), []);
  assert.ok((await ids('status=DRAFT')).includes(practical.id));
  assert.ok(!(await ids('status=DRAFT')).includes(single.id));
  assert.ok((await ids('q=went')).length === 0 && (await ids(`q=${encodeURIComponent('Quá khứ của go')}`)).includes(short.id));
  assert.ok((await ids(`q=${encodeURIComponent('To be')}`)).includes(tf.id)); // khớp topic
  const bankKey = (await db.question.findUniqueOrThrow({ where: { id: practical.id } })).bankKey;
  assert.deepEqual(await ids(`q=${bankKey}`), [practical.id]);
  assert.ok((await ids(`authorId=${teacher.id}`)).length >= 6);
  assert.deepEqual(await ids(`authorId=${admin.id}`), []);
  const newest = await ids(`courseId=${course.id}&sort=newest&limit=200`);
  const oldest = await ids(`courseId=${course.id}&sort=oldest&limit=200`);
  assert.deepEqual(newest, [...oldest].reverse());
  const paged = await call('GET', `${bank}?courseId=${course.id}&limit=2&page=2`, teacher);
  assert.equal(paged.questions.length, 2);
  assert.ok(paged.total > 4);
  assert.ok(!(await ids('status=ALL')).every((id) => id !== flow.id)); // status=ALL gồm cả đã lưu trữ
  assert.equal((await ids(`status=ARCHIVED`)).includes(flow.id), false); // đã khôi phục ở bước 4
  pass('Lọc/tìm kiếm: chapter, topic, LO, Bloom, tag, status, author, q (prompt/topic/bankKey), sort, phân trang');

  // 6. Thống kê THẬT từ lượt thi
  const exam2 = await db.exam.create({ data: { courseId: course.id, title: 'Đề thống kê', durationMinutes: 30, status: 'PUBLISHED' } });
  await db.examQuestion.create({ data: { examId: exam2.id, questionId: single.id, orderNo: 1, points: 2 } });
  await db.examQuestion.create({ data: { examId: exam2.id, questionId: multi.id, orderNo: 2, points: 1 } });
  const sOpts = (await db.questionOption.findMany({ where: { questionId: single.id }, orderBy: { orderNo: 'asc' } }));
  const mOpts = (await db.questionOption.findMany({ where: { questionId: multi.id }, orderBy: { orderNo: 'asc' } }));
  const attempt = async (user: typeof student, no: number, status: string, answers: any[]) => {
    const a = await db.examAttempt.create({ data: { examId: exam2.id, userId: user.id, attemptNo: no, status, submittedAt: status === 'SUBMITTED' ? new Date() : null } });
    for (const ans of answers) await db.attemptAnswer.create({ data: { attemptId: a.id, ...ans } });
  };
  await attempt(student, 1, 'SUBMITTED', [
    { questionId: single.id, selectedOptionId: sOpts[0].id, isCorrect: true, score: 2 },
    { questionId: multi.id, selectedOptionIds: JSON.stringify([mOpts[0].id, mOpts[2].id]), isCorrect: false, score: 0 },
  ]);
  await attempt(authorB, 1, 'SUBMITTED', [
    { questionId: single.id, selectedOptionId: sOpts[1].id, isCorrect: false, score: 0 },
    { questionId: multi.id, selectedOptionIds: JSON.stringify([mOpts[0].id, mOpts[1].id]), isCorrect: true, score: 1 },
  ]);
  await attempt(admin, 1, 'SUBMITTED', [{ questionId: single.id, selectedOptionId: sOpts[0].id, isCorrect: true, score: 2 }]);
  await attempt(teacher, 1, 'IN_PROGRESS', [{ questionId: single.id, selectedOptionId: sOpts[2].id, isCorrect: false }]); // chưa nộp → không tính
  const listed = (await call('GET', `${bank}?courseId=${course.id}&limit=200`, teacher)).questions;
  const s = listed.find((q: any) => q.id === single.id).stats;
  assert.equal(s.usageCount, 2);
  assert.equal(s.attemptCount, 3);
  assert.equal(s.correctCount, 2);
  assert.equal(s.wrongCount, 1);
  assert.equal(s.correctRate, 0.6667);
  assert.equal(s.errorRate, 0.3333);
  assert.deepEqual(s.optionDistribution.map((o: any) => o.count), [2, 1, 0]);
  assert.equal(s.optionDistribution[0].isCorrect, true);
  assert.equal(s.optionDistribution[0].label, 'A');
  assert.equal(s.optionDistribution[0].rate, 0.667);
  const ms = listed.find((q: any) => q.id === multi.id).stats;
  assert.equal(ms.attemptCount, 2);
  assert.equal(ms.correctRate, 0.5);
  assert.deepEqual(ms.optionDistribution.map((o: any) => o.count), [2, 1, 1]);
  const none = listed.find((q: any) => q.id === tf.id).stats;
  assert.equal(none.attemptCount, 0);
  assert.equal(none.correctRate, null);
  assert.equal(none.errorRate, null);
  assert.ok(none.optionDistribution.every((o: any) => o.count === 0 && o.rate === null));
  const byUsage = await ids(`courseId=${course.id}&sort=usage&limit=200`);
  assert.equal(byUsage[0], single.id);
  const asc = await ids(`courseId=${course.id}&sort=accuracy_asc&limit=200`);
  assert.equal(asc[0], multi.id); // 0.5 < 0.667, null xếp cuối
  assert.equal(asc[1], single.id);
  assert.equal((await ids(`courseId=${course.id}&sort=accuracy_desc&limit=200`))[0], single.id);
  pass('Thống kê usageCount/attemptCount/correctRate/optionDistribution khớp dữ liệu thi thật; null khi 0 lượt; sort usage/accuracy');

  // 7. Taxonomy
  const parentCat = (await call('POST', '/api/admin/question-categories', teacher, { name: 'Ngữ pháp W1', courseId: course.id, description: 'Gốc' }, 201)).category;
  const childCat = (await call('POST', '/api/admin/question-categories', teacher, { name: 'Thì động từ W1', courseId: course.id, parentId: parentCat.id }, 201)).category;
  assert.equal(childCat.parentId, parentCat.id);
  await call('POST', '/api/admin/question-categories', teacher, { name: 'Ngữ pháp W1' }, 409);
  await call('POST', '/api/admin/question-categories', teacher, { name: 'Khóa khác', courseId: other.id }, 403);
  await call('POST', '/api/admin/question-categories', student, { name: 'x' }, 403);
  await call('POST', '/api/admin/question-categories', teacher, { name: 'Cha ma', parentId: 'nope' }, 404);
  await call('PUT', `${bank}/${tf.id}`, teacher, { categoryId: childCat.id });
  const tax = await call('GET', `${bank}/taxonomy?courseId=${course.id}`, teacher);
  assert.deepEqual(tax.courses.map((c: any) => c.id), [course.id]);
  assert.deepEqual(tax.chapters.map((c: any) => c.id), [ch1.id, ch2.id]);
  assert.equal(tax.categories.find((c: any) => c.id === childCat.id).questionCount, 1);
  assert.equal(tax.categories.find((c: any) => c.id === childCat.id).parentId, parentCat.id);
  assert.ok(tax.topics.some((x: any) => x.name === 'Ngữ pháp' && x.count >= 5));
  assert.ok(tax.tags.some((x: any) => x.name === 't1'));
  assert.deepEqual(Object.keys(tax.bloomCounts).sort(), ['ANALYZE', 'APPLY', 'CREATE', 'EVALUATE', 'REMEMBER', 'UNDERSTAND']);
  assert.ok(tax.bloomCounts.CREATE >= 1 && tax.bloomCounts.ANALYZE >= 1);
  assert.deepEqual(Object.keys(tax.statusCounts).sort(), ['APPROVED', 'ARCHIVED', 'DRAFT', 'IN_REVIEW', 'PUBLISHED']);
  assert.ok(tax.statusCounts.DRAFT >= 2 && tax.statusCounts.PUBLISHED >= 3);
  assert.deepEqual(tax.authors, [{ id: teacher.id, name: teacher.name }]);
  const taxAll = await call('GET', `${bank}/taxonomy`, admin);
  assert.ok(taxAll.courses.length >= 2 && taxAll.chapters.some((c: any) => c.id === chOther.id));
  assert.ok(!(await call('GET', `${bank}/taxonomy`, teacher)).courses.some((c: any) => c.id === other.id));
  await call('DELETE', `/api/admin/question-categories/${parentCat.id}`, otherTeacher, undefined, 403);
  await call('DELETE', `/api/admin/question-categories/${parentCat.id}`, student, undefined, 403);
  await call('DELETE', `/api/admin/question-categories/nope`, admin, undefined, 404);
  await call('DELETE', `/api/admin/question-categories/${parentCat.id}`, teacher);
  assert.equal((await db.questionCategory.findUniqueOrThrow({ where: { id: childCat.id } })).parentId, null);
  assert.equal((await call('DELETE', `/api/admin/question-categories/${childCat.id}`, admin)).detachedQuestions, 1);
  assert.equal((await db.question.findUniqueOrThrow({ where: { id: tf.id } })).categoryId, null);
  pass('Taxonomy: courses/chapters/categories(parent)/topics/tags/bloom/status/authors theo phạm vi; tạo + xóa chủ đề an toàn (SetNull)');

  // 8. Phát hiện trùng
  const dupBase = (await mk({ type: 'SHORT_ANSWER', prompt: 'Thủ đô của nước Việt Nam nằm ở thành phố nào?', answerKey: 'Hà Nội' })).question;
  const near = (await mk({ type: 'SHORT_ANSWER', prompt: 'thủ đô của nước Việt Nam nằm ở thành phố nào', answerKey: 'Hà Nội' })).question; // cùng hash
  await mk({ type: 'SHORT_ANSWER', prompt: 'Thủ đô của nước Việt Nam nằm ở thành phố nào của miền Bắc?', answerKey: 'Hà Nội' });
  const check = await call('POST', `${bank}/duplicates/check`, teacher, { prompt: 'THỦ ĐÔ của nước Việt Nam, nằm ở thành phố nào?!', courseId: course.id });
  assert.ok(check.matches.length >= 3);
  assert.ok(check.matches[0].exactMatch && check.matches[0].similarity === 1);
  assert.ok(check.matches.every((m: any, i: number, a: any[]) => i === 0 || a[i - 1].similarity >= m.similarity));
  assert.ok(check.matches.some((m: any) => !m.exactMatch && m.similarity >= 0.68 && m.similarity < 1));
  const excl = await call('POST', `${bank}/duplicates/check`, teacher, { prompt: dupBase.prompt, courseId: course.id, excludeQuestionId: dupBase.id });
  assert.ok(!excl.matches.some((m: any) => m.id === dupBase.id) && excl.matches.some((m: any) => m.id === near.id));
  assert.deepEqual((await call('POST', `${bank}/duplicates/check`, teacher, { prompt: 'Nội dung hoàn toàn khác biệt về vật lý hạt nhân', courseId: course.id })).matches, []);
  await call('POST', `${bank}/duplicates/check`, teacher, { prompt: '' }, 400);
  await call('POST', `${bank}/duplicates/check`, otherTeacher, { prompt: 'x', courseId: course.id }, 403);
  const scan = await call('POST', `${bank}/duplicates/check`, teacher, { mode: 'SCAN', courseId: course.id });
  assert.ok(scan.scannedCount === 11);
  assert.ok(scan.pairs.length >= 1 && scan.pairs.length <= 100);
  assert.equal(scan.pairs[0].similarity, 1);
  assert.ok(scan.pairs[0].exactMatch);
  assert.deepEqual([scan.pairs[0].a.id, scan.pairs[0].b.id].sort(), [dupBase.id, near.id].sort());
  assert.ok(scan.pairs.every((p: any, i: number, a: any[]) => i === 0 || a[i - 1].similarity >= p.similarity));
  assert.equal((await db.question.count({ where: { courseId: course.id } })), scan.scannedCount + (await db.question.count({ where: { courseId: course.id, status: 'ARCHIVED' } })));
  assert.ok(!(await call('POST', `${bank}/duplicates/check`, otherTeacher, { mode: 'SCAN' })).pairs.some((p: any) => p.a.courseId === course.id));
  pass('Trùng lặp: kiểm nháp (hash + Jaccard, excludeQuestionId) và quét ngân hàng (cặp giảm dần, theo phạm vi, không xóa gì)');

  // 9. Template + nhập .csv / .xlsx
  const tplCsv = await raw('GET', `${bank}/import/template?format=csv`, teacher);
  assert.equal(tplCsv.status, 200);
  assert.match(tplCsv.headers.get('content-type') || '', /text\/csv/);
  const csvBuf = Buffer.from(await tplCsv.arrayBuffer());
  assert.equal(csvBuf[0], 0xef);
  const csvTable = readCsvTable(csvBuf);
  assert.deepEqual(csvTable.headers, ['prompt', 'questionType', 'difficulty', 'bloomLevel', 'points', 'categoryName', 'topic', 'learningObjective', 'tags', 'optionA', 'optionB', 'optionC', 'optionD', 'correctOptions', 'answerKey', 'rubricGuide', 'explanation', 'status']);
  assert.deepEqual(csvTable.rows.map((r) => r.cells.questionType), ['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE', 'SHORT_ANSWER', 'ESSAY', 'PRACTICAL']);
  const tplXlsx = await raw('GET', `${bank}/import/template?format=xlsx`, teacher);
  assert.match(tplXlsx.headers.get('content-type') || '', /spreadsheetml/);
  const xlsxBuf = Buffer.from(await tplXlsx.arrayBuffer());
  assert.equal(xlsxBuf.subarray(0, 2).toString(), 'PK');
  assert.ok(zipRead(xlsxBuf).has('xl/worksheets/sheet1.xml'));
  assert.equal(readXlsxTable(xlsxBuf).rows.length, 6);

  // 9a. preview .csv: dòng lỗi + trùng, KHÔNG ghi DB
  const before = await db.question.count();
  const csvText = writeCsv(TEMPLATE_HEADERS, [
    ['Cách dùng thì hiện tại hoàn thành là gì', 'SINGLE_CHOICE', 'EASY', 'REMEMBER', '1', 'CSV Cat', 'Thì', 'LO', 'a;b', 'Một', 'Hai', '', '', 'A', '', '', '', 'DRAFT'],
    ['Dòng lỗi dạng', 'LOREM', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Dòng lỗi đáp án', 'SINGLE_CHOICE', '', '', '', '', '', '', '', 'X', 'Y', '', '', '', '', '', '', ''],
    ['Dòng lỗi điểm', 'ESSAY', 'EASY', 'REMEMBER', '500', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Dòng lỗi bloom', 'ESSAY', 'EASY', 'XYZ', '1', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Dòng lỗi độ khó', 'ESSAY', 'IMPOSSIBLE', 'APPLY', '1', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Quá khứ của go là gì?', 'SHORT_ANSWER', 'EASY', 'REMEMBER', '1', '', '', '', '', '', '', '', '', '', 'went', '', '', 'DRAFT'], // trùng ngân hàng
    ['Cách dùng thì hiện tại hoàn thành là gì?', 'SINGLE_CHOICE', 'EASY', 'REMEMBER', '1', '', '', '', '', 'Một', 'Hai', '', '', 'B', '', '', '', 'DRAFT'], // trùng nội bộ dòng 2
    ['=HYPERLINK("http://evil")', 'ESSAY', 'MEDIUM', 'CREATE', '3', '', '', '', '', '', '', '', '', '', '', 'Rubric', '', 'IN_REVIEW'],
    ['Câu đúng sai trong CSV', 'TRUE_FALSE', 'EASY', 'UNDERSTAND', '1', '', '', '', '', '', '', '', '', '', 'đúng', '', '', ''],
  ]);
  const pv = await call('POST', `${bank}/import/preview`, teacher, { courseId: course.id, chapterId: ch1.id, format: 'csv', content: csvText.toString('utf8') });
  assert.equal(pv.totalRows, 10);
  assert.equal(pv.validCount, 5);
  assert.equal(pv.errorCount, 5);
  assert.equal(pv.duplicateCount, 2);
  assert.equal(pv.rows[0].rowNumber, 2);
  assert.ok(pv.rows[0].valid && pv.rows[0].parsed.tags.join() === 'a,b' && pv.rows[0].parsed.options[0].isCorrect);
  assert.ok(pv.rows[1].errors[0].includes('Dạng câu hỏi'));
  assert.ok(pv.rows[2].errors.length >= 1 && !pv.rows[2].valid);
  assert.ok(pv.rows[3].errors.join().includes('Điểm'));
  assert.ok(pv.rows[4].errors.join().includes('Bloom'));
  assert.ok(pv.rows[5].errors.join().includes('Độ khó'));
  assert.equal(pv.rows[6].duplicateOf.source, 'BANK');
  assert.equal(pv.rows[6].duplicateOf.questionId, short.id);
  assert.equal(pv.rows[7].duplicateOf.source, 'FILE');
  assert.equal(pv.rows[7].duplicateOf.rowNumber, 2);
  assert.equal(pv.rows[8].parsed.prompt, '=HYPERLINK("http://evil")');
  assert.equal(await db.question.count(), before);
  await call('POST', `${bank}/import/preview`, teacher, { format: 'csv', content: csvText.toString('utf8') }, 400); // thiếu courseId
  await call('POST', `${bank}/import/preview`, teacher, { courseId: course.id, chapterId: chOther.id, format: 'csv', content: csvText.toString('utf8') }, 400);
  await call('POST', `${bank}/import/preview`, teacher, { courseId: course.id, format: 'csv', content: 'cột lạ\nx' }, 400);
  await call('POST', `${bank}/import/preview`, teacher, { courseId: course.id, format: 'xlsx', fileBase64: Buffer.from('rác').toString('base64') }, 400);
  await call('POST', `${bank}/import/preview`, teacher, { courseId: course.id, format: 'json', questions: Array.from({ length: 501 }, () => ({ prompt: 'x', questionType: 'ESSAY' })) }, 400);

  // 9b. commit .csv
  const cm = await call('POST', `${bank}/import/commit`, teacher, { courseId: course.id, chapterId: ch1.id, format: 'csv', content: csvText.toString('utf8'), skipDuplicates: true, initialStatus: 'DRAFT' });
  assert.equal(cm.importedCount, 3);
  assert.equal(cm.skippedDuplicates, 2);
  assert.equal(cm.errors.length, 5);
  assert.equal(cm.errors[0].rowNumber, 3);
  assert.equal(cm.questionIds.length, 3);
  const imported = await db.question.findMany({ where: { id: { in: cm.questionIds } }, include: { options: true } });
  assert.ok(imported.every((q) => q.status === 'DRAFT' && q.chapterId === ch1.id && q.courseId === course.id && q.source === 'IMPORT'));
  assert.ok(imported.some((q) => q.prompt.startsWith('=HYPERLINK')));
  for (const q of imported) {
    assert.equal((await db.questionVersion.count({ where: { questionId: q.id, version: 1 } })), 1);
    assert.equal((await db.questionAuditLog.findFirstOrThrow({ where: { questionId: q.id } })).action, 'IMPORT');
  }
  assert.equal((await db.questionCategory.findUniqueOrThrow({ where: { name: 'CSV Cat' } })).courseId, course.id);
  const noSkip = await call('POST', `${bank}/import/commit`, teacher, { courseId: course.id, format: 'json', questions: [{ prompt: 'Quá khứ của go là gì?', questionType: 'SHORT_ANSWER', answerKey: 'went' }] });
  assert.equal(noSkip.importedCount, 1); // không skipDuplicates → vẫn nhập
  assert.equal(noSkip.skippedDuplicates, 0);
  await call('POST', `${bank}/import/commit`, teacher, { courseId: course.id, format: 'json', questions: [], initialStatus: 'ARCHIVED' }, 400);
  await call('POST', `${bank}/import/commit`, otherTeacher, { courseId: course.id, format: 'csv', content: csvText.toString('utf8') }, 403);

  // 9c. xlsx thật: vòng khứ hồi từ template + file kiểu Excel (sharedStrings)
  const pvTpl = await call('POST', `${bank}/import/preview`, teacher, { courseId: course.id, format: 'xlsx', fileBase64: xlsxBuf.toString('base64') });
  assert.equal(pvTpl.totalRows, 6);
  assert.equal(pvTpl.errorCount, 0);
  assert.deepEqual(pvTpl.rows.map((r: any) => r.parsed.questionType), ['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE', 'SHORT_ANSWER', 'ESSAY', 'PRACTICAL']);
  assert.equal(pvTpl.rows[1].parsed.options.filter((o: any) => o.isCorrect).length, 2);
  const excelStyle = zipStore([
    { name: '[Content_Types].xml', data: Buffer.from('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>') },
    { name: 'xl/sharedStrings.xml', data: Buffer.from('<sst><si><t>prompt</t></si><si><t>questionType</t></si><si><t>points</t></si><si><t>correctOptions</t></si><si><t>optionA</t></si><si><t>optionB</t></si><si><r><t>Câu </t></r><r><t>Excel &amp; thật</t></r></si><si><t>SINGLE_CHOICE</t></si><si><t>Đúng</t></si><si><t>Sai</t></si><si><t>A</t></si></sst>', 'utf8') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c><c r="F1" t="s"><v>5</v></c></row><row r="2"><c r="A2" t="s"><v>6</v></c><c r="B2" t="s"><v>7</v></c><c r="C2"><v>2.5</v></c><c r="D2" t="s"><v>10</v></c><c r="E2" t="s"><v>8</v></c><c r="F2" t="s"><v>9</v></c></row></sheetData></worksheet>') },
  ]);
  const pvExcel = await call('POST', `${bank}/import/preview`, teacher, { courseId: course.id, format: 'xlsx', fileBase64: excelStyle.toString('base64') });
  assert.equal(pvExcel.validCount, 1);
  assert.equal(pvExcel.rows[0].parsed.prompt, 'Câu Excel & thật');
  assert.equal(pvExcel.rows[0].parsed.points, 2.5);
  const beforeX = await db.question.count();
  const cx = await call('POST', `${bank}/import/commit`, teacher, { courseId: course.id, chapterId: ch2.id, format: 'xlsx', fileBase64: xlsxBuf.toString('base64'), initialStatus: 'IN_REVIEW', skipDuplicates: true });
  assert.equal(cx.importedCount, 6);
  assert.equal(cx.errors.length, 0);
  assert.equal(await db.question.count(), beforeX + 6);
  assert.ok((await db.question.findMany({ where: { id: { in: cx.questionIds } } })).every((q) => q.status === 'IN_REVIEW' && q.chapterId === ch2.id));
  const again = await call('POST', `${bank}/import/commit`, teacher, { courseId: course.id, format: 'xlsx', fileBase64: xlsxBuf.toString('base64'), skipDuplicates: true });
  assert.equal(again.importedCount, 0); // nhập lại cùng tệp → toàn bộ bị bỏ qua vì trùng
  assert.equal(again.skippedDuplicates, 6);
  const cExcel = await call('POST', `${bank}/import/commit`, admin, { courseId: course.id, format: 'xlsx', fileBase64: excelStyle.toString('base64'), initialStatus: 'PUBLISHED' });
  assert.equal(cExcel.importedCount, 1);
  pass('Template .csv/.xlsx (6 dạng), preview không ghi DB (lỗi + trùng DB/file), commit .csv & .xlsx thật (v1 + audit IMPORT), skipDuplicates');

  // 10. RBAC thành công: admin và giảng viên đúng khóa
  await call('GET', bank, admin);
  await call('GET', bank, teacher);
  assert.ok(!(await call('GET', bank, otherTeacher)).questions.some((q: any) => q.courseId === course.id));
  await call('GET', `${bank}/${single.id}/versions`, admin);
  await call('PUT', `${bank}/${essay.id}`, admin, { topic: 'Admin sửa' });
  assert.equal((await db.question.findUniqueOrThrow({ where: { id: essay.id } })).topic, 'Admin sửa');
  pass('RBAC: Admin & giảng viên đúng khóa thành công; giảng viên khóa khác không thấy/không sửa được');
} finally {
  await t.close();
}
