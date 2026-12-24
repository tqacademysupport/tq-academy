import assert from 'node:assert/strict';
import { gradeKnowledgeCheck, isIsoDate, normalizePollOptions, validatePollInput } from '../src/routes/lms32TeachingCockpitRoutes.js';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms32:w3 (bản sao tạm của dev.db, không đụng DB thật/Supabase)

// 0. Unit thuần
{
  assert.ok(isIsoDate('2026-12-21') && !isIsoDate('2026-02-30') && !isIsoDate('21/12/2026') && !isIsoDate(undefined));
  assert.equal(normalizePollOptions([{ label: '<b>A</b>' }, { id: 'x', label: 'B' }, { id: 'x', label: 'C' }]).options.length, 3);
  assert.equal(new Set(normalizePollOptions([{ id: 'x', label: 'B' }, { id: 'x', label: 'C' }]).options.map((o) => o.id)).size, 2);
  assert.ok(normalizePollOptions([{ label: '' }]).error);
  assert.ok(validatePollInput({ type: 'WEIRD', prompt: 'x' }).error);
  assert.ok(validatePollInput({ type: 'POLL', prompt: '  ', options: [{ label: 'a' }, { label: 'b' }] }).error);
  assert.ok(validatePollInput({ type: 'POLL', prompt: 'q', options: [{ label: 'a' }] }).error);
  assert.ok(validatePollInput({ type: 'KNOWLEDGE_CHECK', prompt: 'q', options: [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }] }).error);
  assert.ok(validatePollInput({ type: 'KNOWLEDGE_CHECK', prompt: 'q', options: [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }], correctOptionIds: ['zzz'] }).error);
  assert.ok(validatePollInput({ type: 'KNOWLEDGE_CHECK', prompt: 'q', options: [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }], correctOptionIds: ['a'] }).data);
  assert.ok(validatePollInput({ type: 'QUICK_QUESTION', prompt: 'q' }).data);
  assert.ok(validatePollInput({ type: 'FEEDBACK', prompt: 'q' }).data);
  assert.equal(gradeKnowledgeCheck(['a', 'c'], ['c', 'a']), true);
  assert.equal(gradeKnowledgeCheck(['a', 'c'], ['a']), false);
  process.stdout.write('PASS Unit: validatePollInput, normalizePollOptions, gradeKnowledgeCheck, isIsoDate\n');
}

const t = await bootLms3('lms32w3');
const { db, call, raw, actor, pass } = t;

try {
  const [admin, teacher, otherTeacher, a, b, c, outsider, revoked] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor('HOC_VIEN'), actor('HOC_VIEN'), actor('HOC_VIEN'), actor('HOC_VIEN'), actor('HOC_VIEN'),
  ]);
  const tag = Date.now();
  const mkCourse = (title: string, instructor: typeof teacher) => db.course.create({
    data: { title, instructor: instructor.name, instructorId: instructor.id, type: 'single', deliveryMode: 'BLENDED', tag: 'w3', tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]' },
  });
  const course = await mkCourse('Cockpit W3', teacher);
  const other = await mkCourse('Khóa khác W3', otherTeacher);
  const schedule = await db.schedule.create({ data: { courseId: course.id, name: 'Lớp W3', code: `W3-${tag}`, days: 'T2', time: '19:00 - 20:30', meetLink: 'https://meet.google.com/w3', teacherId: teacher.id, maxStudents: 30, isPublished: true, startDate: '2026-12-01', endDate: '2027-01-31' } });
  const otherSchedule = await db.schedule.create({ data: { courseId: other.id, name: 'Lớp khác W3', code: `W3O-${tag}`, days: 'T3', time: '19:00 - 20:30', meetLink: 'https://meet.google.com/w3o', teacherId: otherTeacher.id, maxStudents: 30, isPublished: true } });
  const enroll = (user: typeof a, extra: Record<string, unknown> = {}) => db.enrollment.create({
    data: { courseId: course.id, userId: user.id, completedCurriculumIndexes: '[]', registeredScheduleId: schedule.id, registeredScheduleIds: JSON.stringify([schedule.id]), ...extra },
  });
  await enroll(a); await enroll(b); await enroll(c);
  await enroll(revoked, { accessStatus: 'REVOKED' });
  await db.enrollment.create({ data: { courseId: course.id, userId: outsider.id, completedCurriculumIndexes: '[]' } }); // chưa được xếp vào lớp
  const chapter = await db.chapter.create({ data: { courseId: course.id, title: 'Chương 1', orderNo: 1 } });
  const l1 = await db.lesson.create({ data: { courseId: course.id, chapterId: chapter.id, title: 'Bài 1', orderNo: 1, status: 'PUBLISHED', durationMinutes: 30 } });
  const l2 = await db.lesson.create({ data: { courseId: course.id, chapterId: chapter.id, title: 'Bài 2', orderNo: 2, status: 'PUBLISHED' } });
  const lOther = await db.lesson.create({ data: { courseId: other.id, title: 'Bài khóa khác', orderNo: 1, status: 'PUBLISHED' } });
  const day1 = '2026-12-14'; const day2 = '2026-12-21'; const day3 = '2026-12-28';
  await db.classSession.create({ data: { scheduleId: schedule.id, sessionNumber: 2, title: 'Buổi 2', sessionDate: day2, startTime: '19:00', endTime: '20:30' } });
  await db.classSession.create({ data: { scheduleId: schedule.id, sessionNumber: 1, title: 'Buổi 1', sessionDate: day1, startTime: '19:00', endTime: '20:30' } });
  const mkAssign = (title: string) => db.classAssignment.create({ data: { courseId: course.id, scheduleId: schedule.id, title, dueAt: new Date(Date.now() + 5 * 86400_000), maxScore: 10 } });
  const as1 = await mkAssign('BT 1'); const as2 = await mkAssign('BT 2');
  await db.classAssignment.create({ data: { courseId: course.id, scheduleId: schedule.id, title: 'BT nháp', dueAt: new Date(), isPublished: false, status: 'DRAFT' } });
  const subA = await db.assignmentSubmission.create({ data: { assignmentId: as1.id, userId: a.id, scheduleId: schedule.id, status: 'SUBMITTED' } });
  await db.assignmentSubmission.create({ data: { assignmentId: as1.id, userId: b.id, scheduleId: schedule.id, status: 'GRADED', score: 3, maxScore: 10 } });
  const cp = (p: string) => `/api/instructor/cockpit/${schedule.id}${p}`;

  // 1. Phân quyền
  await call('GET', cp(''), otherTeacher, undefined, 403);
  await call('GET', cp(''), a, undefined, 403);
  await call('GET', cp(''), null, undefined, 401);
  await call('PUT', cp('/attendance'), otherTeacher, { sessionDate: day2, entries: [{ userId: a.id, status: 'PRESENT' }] }, 403);
  await call('PUT', cp('/attendance'), a, { sessionDate: day2, entries: [{ userId: a.id, status: 'PRESENT' }] }, 403);
  await call('PUT', cp('/notes'), otherTeacher, { sessionDate: day2, summaryNotes: 'x' }, 403);
  await call('POST', cp('/polls'), otherTeacher, { sessionDate: day2, type: 'QUICK_QUESTION', prompt: 'x' }, 403);
  await call('GET', cp(`/report?sessionDate=${day2}`), otherTeacher, undefined, 403);
  await call('GET', cp(`/report?sessionDate=${day2}`), a, undefined, 403);
  await call('GET', `/api/instructor/cockpit/${otherSchedule.id}`, teacher, undefined, 403);
  await call('GET', cp(''), admin);
  await call('GET', cp(''), teacher);
  await call('GET', `/api/instructor/cockpit/not-exist`, admin, undefined, 404);
  pass('Phân quyền: ADMIN/giảng viên đúng lớp; giảng viên lớp khác & học viên 403; chưa đăng nhập 401');

  // 2. TC01 Cockpit mặc định + roster đúng
  await call('GET', cp('?sessionDate=21-12-2026'), teacher, undefined, 400);
  const first = await call('GET', cp(`?sessionDate=${day2}`), teacher);
  assert.equal(first.schedule.id, schedule.id);
  assert.equal(first.schedule.courseTitle, 'Cockpit W3');
  assert.equal(first.sessionInfo.sessionNumber, 2);
  assert.deepEqual(first.availableSessionDates.map((s: any) => s.sessionDate), [day1, day2]);
  assert.deepEqual(first.roster.map((r: any) => r.userId).sort(), [a.id, b.id, c.id].sort());
  assert.ok(!first.roster.some((r: any) => r.userId === outsider.id || r.userId === revoked.id));
  assert.ok(first.roster.every((r: any) => r.attendance.status === 'UNMARKED'));
  assert.deepEqual(first.attendanceSummary, { total: 3, present: 0, late: 0, excused: 0, absent: 0, unmarked: 3, attendanceRate: 0 });
  assert.deepEqual(first.lessonPlanTopics.map((x: any) => x.id), [l1.id, l2.id]);
  assert.equal(first.lessonPlanTopics[0].chapterTitle, 'Chương 1');
  assert.equal(first.sessionNote.id, null);
  const rb = first.roster.find((r: any) => r.userId === b.id);
  assert.equal(rb.avgScore, 3);
  assert.equal(rb.atRisk, true);
  assert.ok(rb.atRiskReasons.length >= 1);
  const ra = first.roster.find((r: any) => r.userId === a.id);
  assert.equal(ra.pendingAssignments, 1);
  assert.equal(first.assignments.length, 3);
  assert.deepEqual(first.gradingQueue.map((x: any) => x.submissionId), [subA.id]);
  assert.equal(first.gradingQueue[0].assignmentTitle, 'BT 1');
  const dflt = await call('GET', cp(''), teacher);
  assert.match(dflt.sessionDate, /^\d{4}-\d{2}-\d{2}$/);
  pass('TC01 Cockpit 1 màn hình: roster ACTIVE đúng lớp, buổi học, chủ đề, hàng chờ chấm, atRisk, mặc định sessionDate');

  // 3. TC02 Điểm danh + audit log
  const att = (entries: any[], date = day2, user = teacher, expect = 200) => call('PUT', cp('/attendance'), user, { sessionDate: date, entries }, expect);
  await att([{ userId: a.id, status: 'MEETING' }], day2, teacher, 400);
  await att([{ userId: a.id, status: 'PRESENT' }], '2026-13-01', teacher, 400);
  await att([], day2, teacher, 400);
  await att([{ userId: outsider.id, status: 'PRESENT' }], day2, teacher, 400);
  await att([{ userId: revoked.id, status: 'PRESENT' }], day2, teacher, 400);
  await att([{ userId: otherTeacher.id, status: 'PRESENT' }], day2, teacher, 400);
  assert.equal(await db.sessionAttendance.count({ where: { scheduleId: schedule.id } }), 0);
  assert.equal(await db.attendanceAuditLog.count({ where: { scheduleId: schedule.id } }), 0);
  const r1 = await att([{ userId: a.id, status: 'PRESENT' }, { userId: b.id, status: 'LATE', note: '<b>Trễ</b> 10 phút' }, { userId: c.id, status: 'ABSENT' }]);
  assert.equal(r1.updatedCount, 3);
  assert.deepEqual(r1.attendanceSummary, { total: 3, present: 1, late: 1, excused: 0, absent: 1, unmarked: 0, attendanceRate: 66.7 });
  assert.equal(r1.attendanceAuditLogs.length, 3);
  assert.ok(r1.attendanceAuditLogs.every((l: any) => l.previousStatus === '' && l.changedByName === teacher.name));
  const noteRow = await db.sessionAttendance.findUniqueOrThrow({ where: { scheduleId_sessionDate_userId: { scheduleId: schedule.id, sessionDate: day2, userId: b.id } } });
  assert.ok(!noteRow.note.includes('<') && noteRow.note.includes('Trễ 10 phút'));
  assert.equal(noteRow.markedById, teacher.id);
  const same = await att([{ userId: a.id, status: 'PRESENT' }]);
  assert.equal(same.updatedCount, 0);
  assert.equal(await db.attendanceAuditLog.count({ where: { scheduleId: schedule.id } }), 3);
  const r2 = await att([{ userId: c.id, status: 'EXCUSED', note: 'Có phép' }], day2, admin);
  assert.equal(r2.updatedCount, 1);
  assert.equal(r2.attendanceAuditLogs[0].previousStatus, 'ABSENT');
  assert.equal(r2.attendanceAuditLogs[0].newStatus, 'EXCUSED');
  assert.equal(r2.attendanceAuditLogs[0].newNote, 'Có phép');
  assert.equal(r2.attendanceAuditLogs[0].changedByName, admin.name);
  assert.equal(r2.attendanceAuditLogs[0].studentName, c.name);
  assert.deepEqual([r2.attendanceSummary.excused, r2.attendanceSummary.attendanceRate], [1, 66.7]);
  const after = await call('GET', cp(`?sessionDate=${day2}`), teacher);
  assert.equal(after.roster.find((r: any) => r.userId === b.id).attendance.status, 'LATE');
  assert.equal(after.attendanceAuditLogs.length, 4);
  // Điểm danh ngày khác không lẫn
  await att([{ userId: a.id, status: 'ABSENT' }], day1);
  await att([{ userId: a.id, status: 'ABSENT' }], day3);
  const afterDay = await call('GET', cp(`?sessionDate=${day2}`), teacher);
  assert.equal(afterDay.attendanceAuditLogs.length, 4);
  const aRow = afterDay.roster.find((r: any) => r.userId === a.id);
  assert.equal(aRow.attendance.status, 'PRESENT');
  assert.equal(aRow.absentCount, 2);
  assert.equal(aRow.atRisk, true);
  assert.ok(aRow.atRiskReasons.length >= 1);
  assert.ok(afterDay.atRiskStudents.some((s: any) => s.userId === a.id && s.reasons.length));
  assert.equal(await db.attendanceAuditLog.count({ where: { scheduleId: schedule.id } }), 6);
  pass('TC02 điểm danh 4 trạng thái thủ công, chặn người ngoài lớp/thu hồi, AttendanceAuditLog chỉ ghi khi đổi, không auto-Meet');

  // 4. Ghi chú / lưu trữ / chia sẻ
  const note = (body: any, user = teacher, expect = 200) => call('PUT', cp('/notes'), user, { sessionDate: day2, ...body }, expect);
  await note({ completedTopicIds: [lOther.id] }, teacher, 400);
  await note({ completedTopicIds: 'x' }, teacher, 400);
  await note({ sharedWithStudents: 'yes' }, teacher, 400);
  await call('PUT', cp('/notes'), teacher, { sessionDate: 'bad', summaryNotes: 'x' }, 400);
  const n1 = await note({ lessonPlanNotes: 'Kế hoạch <script>alert(1)</script>', teachingNotes: '<img src=x onerror=alert(1)>Ghi chú', summaryNotes: 'Tổng kết buổi 2', completedTopicIds: [l1.id] });
  assert.ok(!JSON.stringify(n1).includes('<script') && !JSON.stringify(n1).includes('<img') && !JSON.stringify(n1.sessionNote.teachingNotes).includes('onerror'));
  assert.equal(n1.sessionNote.summaryNotes, 'Tổng kết buổi 2');
  assert.deepEqual(n1.sessionNote.completedTopicIds, [l1.id]);
  assert.equal(n1.sessionNote.sharedWithStudents, false);
  assert.equal(n1.sessionNote.archivedAt, null);
  const n2 = await note({ archive: true, sharedWithStudents: true });
  assert.ok(n2.sessionNote.archivedAt);
  assert.equal(n2.sessionNote.summaryNotes, 'Tổng kết buổi 2'); // không ghi đè trường không gửi
  assert.equal((await note({ archive: false })).sessionNote.archivedAt, null);
  assert.equal(await db.liveSessionNote.count({ where: { scheduleId: schedule.id } }), 1);
  pass('Ghi chú buổi dạy: làm sạch HTML, lưu trữ/bỏ lưu trữ, chia sẻ, upsert theo ngày');

  // 5. TC03 Poll 4 loại
  const mk = (body: any, user = teacher, expect = 201) => call('POST', cp('/polls'), user, { sessionDate: day2, ...body }, expect);
  await mk({ type: 'QUICK_QUESTION', prompt: '   ' }, teacher, 400);
  await mk({ type: 'POLL', prompt: 'q', options: [{ label: 'chỉ một' }] }, teacher, 400);
  await mk({ type: 'KNOWLEDGE_CHECK', prompt: 'q', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }, teacher, 400);
  await mk({ type: 'KNOWLEDGE_CHECK', prompt: 'q', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], correctOptionIds: ['z'] }, teacher, 400);
  await mk({ type: 'NOPE', prompt: 'q' }, teacher, 400);
  const quick = (await mk({ type: 'QUICK_QUESTION', prompt: 'Em hiểu chưa?' })).poll;
  const poll = (await mk({ type: 'POLL', prompt: 'Chọn chủ đề', options: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }, { id: 'z', label: 'Z' }], allowMultiple: true })).poll;
  const kc = (await mk({ type: 'KNOWLEDGE_CHECK', prompt: '1+1=?', options: [{ id: 'a', label: '1' }, { id: 'b', label: '2' }], correctOptionIds: ['b'] })).poll;
  const fb = (await mk({ type: 'FEEDBACK', prompt: 'Góp ý buổi học' })).poll;
  assert.deepEqual(kc.correctOptionIds, ['b']);
  assert.equal(await db.liveSessionPoll.count({ where: { scheduleId: schedule.id } }), 4);
  const lp = (id: string) => `/api/learn/polls/${id}/respond`;
  const lg = (u: any, date = day2) => call('GET', `/api/learn/schedules/${schedule.id}/polls?sessionDate=${date}`, u);

  // học viên ngoài lớp / thu hồi / lớp khác: 403
  await call('GET', `/api/learn/schedules/${schedule.id}/polls?sessionDate=${day2}`, outsider, undefined, 403);
  await call('GET', `/api/learn/schedules/${schedule.id}/polls?sessionDate=${day2}`, revoked, undefined, 403);
  await call('GET', `/api/learn/schedules/${schedule.id}/polls?sessionDate=${day2}`, null, undefined, 401);
  const forbidden = await t.raw('POST', lp(kc.id), outsider, { selectedOptionIds: ['b'] });
  assert.equal(forbidden.status, 403);
  assert.equal((await forbidden.json() as any).code, 'LMS_ACCESS_REQUIRED');
  await call('POST', lp(kc.id), revoked, { selectedOptionIds: ['b'] }, 403);
  assert.equal(await db.liveSessionPollResponse.count(), 0);

  // học viên xem: ẩn đáp án KNOWLEDGE_CHECK khi OPEN và chưa trả lời
  const viewA0 = await lg(a);
  assert.equal(viewA0.polls.length, 4);
  const kcA0 = viewA0.polls.find((p: any) => p.id === kc.id);
  assert.deepEqual(kcA0.correctOptionIds, []);
  assert.equal(kcA0.myResponse, null);
  assert.ok(!JSON.stringify(viewA0).includes('textResponses'));
  assert.deepEqual((await lg(a, day1)).polls, []);

  // trả lời
  await call('POST', lp(kc.id), a, {}, 400);
  await call('POST', lp(kc.id), a, { selectedOptionIds: ['zzz'] }, 400);
  await call('POST', lp(kc.id), a, { selectedOptionIds: ['a', 'b'] }, 400);
  await call('POST', lp('nope'), a, { selectedOptionIds: ['a'] }, 404);
  const ra1 = await call('POST', lp(kc.id), a, { selectedOptionIds: ['b'] });
  assert.equal(ra1.isCorrect, true);
  assert.deepEqual(ra1.stats.optionCounts, { a: 0, b: 1 });
  const rb1 = await call('POST', lp(kc.id), b, { selectedOptionIds: ['a'] });
  assert.equal(rb1.isCorrect, false);
  const rb2 = await call('POST', lp(kc.id), b, { selectedOptionIds: ['b'] }); // upsert, không tạo bản ghi mới
  assert.equal(rb2.isCorrect, true);
  assert.equal(await db.liveSessionPollResponse.count({ where: { pollId: kc.id } }), 2);
  assert.equal(rb2.stats.totalResponses, 2);
  assert.ok(!('textResponses' in rb2.stats) && !JSON.stringify(rb2).includes(a.id));
  const rp = await call('POST', lp(poll.id), a, { selectedOptionIds: ['x', 'z'] });
  assert.equal(rp.isCorrect, null);
  assert.deepEqual(rp.stats.optionCounts, { x: 1, y: 0, z: 1 });
  await call('POST', lp(quick.id), a, { textResponse: '  Rồi ạ  ' });
  await call('POST', lp(quick.id), b, {}, 400);
  await call('POST', lp(fb.id), c, { textResponse: 'Buổi học hay' });
  const viewA1 = await lg(a);
  const kcA1 = viewA1.polls.find((p: any) => p.id === kc.id);
  assert.deepEqual(kcA1.correctOptionIds, ['b']);
  assert.deepEqual(kcA1.myResponse.selectedOptionIds, ['b']);
  assert.ok(!JSON.stringify(viewA1).includes(b.id) && !JSON.stringify(viewA1).includes('Buổi học hay'));
  assert.equal(viewA1.polls.find((p: any) => p.id === quick.id).myResponse.textResponse, 'Rồi ạ');
  const viewC = await lg(c);
  assert.deepEqual(viewC.polls.find((p: any) => p.id === kc.id).correctOptionIds, []);

  // Đóng poll → 409
  await call('PATCH', `/api/instructor/cockpit/polls/${kc.id}/status`, otherTeacher, { status: 'CLOSED' }, 403);
  await call('PATCH', `/api/instructor/cockpit/polls/${kc.id}/status`, a, { status: 'CLOSED' }, 403);
  await call('PATCH', `/api/instructor/cockpit/polls/${kc.id}/status`, teacher, { status: 'WHAT' }, 400);
  await call('PATCH', `/api/instructor/cockpit/polls/nope/status`, teacher, { status: 'CLOSED' }, 404);
  const closed = await call('PATCH', `/api/instructor/cockpit/polls/${kc.id}/status`, teacher, { status: 'CLOSED' });
  assert.equal(closed.poll.status, 'CLOSED');
  assert.ok(closed.poll.closedAt);
  await call('POST', lp(kc.id), c, { selectedOptionIds: ['b'] }, 409);
  assert.deepEqual((await lg(c)).polls.find((p: any) => p.id === kc.id).correctOptionIds, ['b']);
  assert.equal((await call('PATCH', `/api/instructor/cockpit/polls/${kc.id}/status`, admin, { status: 'OPEN' })).poll.closedAt, null);

  // thống kê cho giảng viên có danh tính + thống kê lớp
  const ck = await call('GET', cp(`?sessionDate=${day2}`), teacher);
  assert.equal(ck.polls.length, 4);
  const kcT = ck.polls.find((p: any) => p.id === kc.id);
  assert.deepEqual([kcT.stats.totalResponses, kcT.stats.correctCount, kcT.stats.responseRate], [2, 2, 66.7]);
  const qT = ck.polls.find((p: any) => p.id === quick.id);
  assert.deepEqual(qT.stats.textResponses.map((x: any) => [x.studentName, x.textResponse]), [[a.name, 'Rồi ạ']]);
  assert.ok(ck.polls.every((p: any, i: number, arr: any[]) => i === 0 || new Date(arr[i - 1].createdAt) >= new Date(p.createdAt)));
  pass('TC03 4 loại poll, ẩn đáp án khi OPEN, tự chấm KNOWLEDGE_CHECK, upsert, đóng poll 409, 403 ngoài lớp/thu hồi, không lộ danh tính');

  // 6. TC04 Kho nhận xét mẫu
  const rc = '/api/admin/rubric-comments';
  await call('GET', rc, a, undefined, 403);
  await call('POST', rc, a, { content: 'x' }, 403);
  await call('POST', rc, teacher, { content: '   ' }, 400);
  await call('POST', rc, teacher, { content: 'x', courseId: other.id }, 403);
  const c1 = (await call('POST', rc, teacher, { courseId: course.id, tag: 'Ngữ pháp', content: 'Chú ý <b>dấu câu</b> nhé' }, 201)).comment;
  assert.ok(!c1.content.includes('<') && c1.content.includes('dấu câu'));
  const c2 = (await call('POST', rc, teacher, { content: 'Bài làm tốt' }, 201)).comment;
  assert.equal(c2.tag, 'Chung');
  assert.equal(c2.courseId, null);
  const c3 = (await call('POST', rc, otherTeacher, { courseId: other.id, tag: 'Riêng', content: 'Nhận xét khóa khác' }, 201)).comment;
  const c4 = (await call('POST', rc, otherTeacher, { content: 'Mẫu chung của giảng viên khác' }, 201)).comment;
  const list = await call('GET', rc, teacher);
  assert.equal(list.starterComments.length, 5);
  const ids = list.comments.map((x: any) => x.id);
  assert.ok(ids.includes(c1.id) && ids.includes(c2.id));
  assert.ok(!ids.includes(c3.id));
  assert.ok(ids.includes(c4.id)); // mẫu chung courseId = null
  assert.deepEqual((await call('GET', `${rc}?courseId=${course.id}`, teacher)).comments.map((x: any) => x.id).sort(), [c1.id, c2.id, c4.id].sort());
  await call('GET', `${rc}?courseId=${other.id}`, teacher, undefined, 403);
  assert.deepEqual((await call('GET', `${rc}?q=ngu%20phap`, teacher)).comments.map((x: any) => x.id), [c1.id]);
  assert.deepEqual((await call('GET', `${rc}?q=${encodeURIComponent('DẤU CÂU')}`, teacher)).comments.map((x: any) => x.id), [c1.id]);
  await call('POST', `${rc}/${c3.id}/use`, teacher, {}, 403);
  await call('POST', `${rc}/nope/use`, teacher, {}, 404);
  assert.equal((await call('POST', `${rc}/${c1.id}/use`, teacher, {})).comment.usageCount, 1);
  assert.equal((await call('POST', `${rc}/${c1.id}/use`, admin, {})).comment.usageCount, 2);
  const sorted = await call('GET', `${rc}?courseId=${course.id}`, teacher);
  assert.equal(sorted.comments[0].id, c1.id);
  assert.equal(sorted.comments[0].usageCount, 2);
  await call('DELETE', `${rc}/${c1.id}`, otherTeacher, undefined, 403);
  await call('DELETE', `${rc}/${c1.id}`, a, undefined, 403);
  await call('DELETE', `${rc}/nope`, teacher, undefined, 404);
  assert.equal((await call('DELETE', `${rc}/${c1.id}`, teacher)).success, true);
  assert.equal((await call('DELETE', `${rc}/${c3.id}`, admin)).success, true);
  assert.equal(await db.rubricCommentBank.count({ where: { id: { in: [c1.id, c3.id] } } }), 0);
  pass('TC04 RubricCommentBank: CRUD, lọc theo khóa/mẫu chung, tìm không dấu, usageCount, quyền xóa');

  // 7. TC05 Báo cáo tổng kết
  const report = await call('GET', cp(`/report?sessionDate=${day2}`), teacher);
  assert.equal(report.sessionDate, day2);
  assert.ok(report.generatedAt);
  assert.deepEqual(report.attendanceSummary, { total: 3, present: 1, late: 1, excused: 1, absent: 0, unmarked: 0, attendanceRate: 66.7 });
  assert.equal(report.rosterAttendance.length, 3);
  assert.deepEqual([report.contentCompletion.completedCount, report.contentCompletion.totalCount, report.contentCompletion.percent], [1, 2, 50]);
  assert.equal(report.contentCompletion.completedTopics[0].id, l1.id);
  assert.deepEqual([report.interactionSummary.totalPolls, report.interactionSummary.totalResponses], [4, 5]);
  assert.ok(report.interactionSummary.avgParticipationRate > 0);
  assert.ok(report.atRiskStudents.length >= 1);
  assert.equal(report.assignments.length, 3);
  assert.equal(report.sessionNote.summaryNotes, 'Tổng kết buổi 2');
  await call('GET', cp(`/report?sessionDate=nope`), teacher, undefined, 400);
  assert.equal(await db.attendanceAuditLog.count({ where: { scheduleId: schedule.id } }), 6); // báo cáo không ghi DB

  // Học viên: chưa chia sẻ → 404
  const sr = (u: any, date = day2, expect = 200) => call('GET', `/api/learn/schedules/${schedule.id}/session-report?sessionDate=${date}`, u, undefined, expect);
  await note({ sharedWithStudents: false });
  const hidden = await sr(a, day2, 404);
  assert.equal(hidden.error, 'Báo cáo buổi học chưa được giảng viên chia sẻ');
  await sr(a, day3, 404);
  await note({ sharedWithStudents: true });
  const mine = await sr(a);
  assert.equal(mine.myAttendance.status, 'PRESENT');
  assert.equal(mine.summaryNotes, 'Tổng kết buổi 2');
  assert.deepEqual(mine.completedTopics.map((x: any) => x.id), [l1.id]);
  assert.equal(mine.assignments.length, 2);
  assert.equal(mine.sessionInfo.sessionNumber, 2);
  const leak = JSON.stringify(mine);
  for (const secret of [b.id, c.id, b.email, c.email, b.name, c.name, 'atRisk', 'rosterAttendance', 'attendanceSummary', 'Có phép', 'Trễ 10 phút', 'Kế hoạch', 'teachingNotes', 'lessonPlanNotes']) assert.ok(!leak.includes(secret), `lộ ${secret}`);
  assert.equal((await sr(c)).myAttendance.status, 'EXCUSED');
  assert.equal((await sr(c)).myAttendance.note, 'Có phép'); // của chính học viên
  assert.equal((await sr(b)).myAttendance.status, 'LATE');
  await sr(outsider, day2, 403);
  await sr(revoked, day2, 403);
  await call('GET', `/api/learn/schedules/${schedule.id}/session-report?sessionDate=${day2}`, null, undefined, 401);
  // thu hồi giữa chừng → 403, dữ liệu cũ còn nguyên
  await db.enrollment.updateMany({ where: { userId: c.id }, data: { accessStatus: 'REVOKED' } });
  await sr(c, day2, 403);
  await call('POST', lp(poll.id), c, { selectedOptionIds: ['x'] }, 403);
  assert.equal(await db.sessionAttendance.count({ where: { scheduleId: schedule.id, userId: c.id } }), 1);
  const rosterAfter = await call('GET', cp(`?sessionDate=${day2}`), teacher);
  assert.ok(!rosterAfter.roster.some((r: any) => r.userId === c.id));
  await att([{ userId: c.id, status: 'PRESENT' }], day2, teacher, 400);
  pass('TC05 báo cáo giảng viên đầy đủ; học viên chỉ thấy bản rút gọn của chính mình, 404 khi chưa chia sẻ, 403 ngoài lớp/thu hồi');
} finally {
  await t.close();
}
