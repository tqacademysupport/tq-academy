import assert from 'node:assert/strict';
import { bootLms3 } from './lms3-harness.js';

// Chạy từ backend/: npm run test:lms3:g5
const t = await bootLms3('lms3g5');
const { db, call, raw, actor, pass } = t;
try {
  const [admin, ownerInst, otherInst, stuA, stuB, stuC] = await Promise.all([
    actor('ADMIN'), actor('INSTRUCTOR'), actor('INSTRUCTOR'), actor(), actor(), actor(),
  ]);
  const course = await db.course.create({
    data: {
      title: 'Khóa G5', instructor: ownerInst.name, instructorId: ownerInst.id, type: 'single', deliveryMode: 'BLENDED',
      tag: 'g5', tagColor: '', originalPrice: 1, salePrice: 1, status: 'active', thumbnail: '', curriculum: '[]',
    },
  });
  const klass = await db.schedule.create({
    data: {
      courseId: course.id, name: 'Lớp G5', code: 'G5-A', days: 'T2', time: '19:00 - 20:30',
      meetLink: 'https://meet.google.com/g5g-5g5g-g5g', teacherId: ownerInst.id, maxStudents: 10, isPublished: true,
    },
  });
  for (const u of [stuA, stuB, stuC]) {
    await call('POST', '/api/academic/assign-student', admin, { userId: u.id, courseId: course.id, scheduleIds: [klass.id], notifyEmail: false });
  }

  // ---------- G5-02 Rubric ----------
  await call('POST', '/api/admin/rubrics', stuA, { title: 'x' }, 403);
  await call('POST', '/api/admin/rubrics', ownerInst, { title: '', criteria: [] }, 400);
  await call('POST', '/api/admin/rubrics', ownerInst, { title: 'Sai', courseId: course.id, criteria: [{ title: 'a', maxPoints: 0 }] }, 400);
  const rubric = (await call('POST', '/api/admin/rubrics', ownerInst, {
    title: 'Rubric Content', courseId: course.id,
    criteria: [
      { title: 'Ý tưởng', maxPoints: 3.333, weight: 1, orderNo: 1 },
      { title: 'Trình bày', maxPoints: 3.333, weight: 1, orderNo: 2 },
      { title: 'Số liệu', maxPoints: 3.334, weight: 1, orderNo: 3 },
    ],
  }, 201)).rubric;
  assert.equal(rubric.maxPoints, 10);
  assert.equal(rubric.criteria.length, 3);
  const [c1, c2, c3] = rubric.criteria;
  const list = await call('GET', '/api/admin/rubrics', ownerInst);
  assert.ok(list.rubrics.some((r: any) => r.id === rubric.id));
  await call('PUT', `/api/admin/rubrics/${rubric.id}`, otherInst, { title: 'hack' }, 403);

  const asg = (await call('POST', `/api/admin/schedules/${klass.id}/assignments`, ownerInst, {
    title: 'Bài rubric', dueAt: new Date(Date.now() + 86_400_000).toISOString().slice(0, 19),
    rubricId: rubric.id, weight: 2, maxAttempts: 3, submissionType: 'TEXT', status: 'PUBLISHED',
  }, 201)).assignment;
  assert.equal(asg.rubricId, rubric.id);
  assert.equal(asg.maxScore, 10);
  assert.equal(asg.weight, 2);
  assert.equal(asg.maxAttempts, 3);
  assert.equal(asg.submissionType, 'TEXT');
  await call('POST', `/api/admin/schedules/${klass.id}/assignments`, ownerInst, {
    title: 'Sai', dueAt: '2030-01-01T10:00:00', rubricId: 'khong-ton-tai',
  }, 400);
  await call('PUT', `/api/admin/assignments/${asg.id}`, ownerInst, { weight: -1 }, 400);
  await call('PUT', `/api/admin/assignments/${asg.id}`, ownerInst, { submissionType: 'ZIP' }, 400);
  const asgPlain = (await call('POST', `/api/admin/schedules/${klass.id}/assignments`, ownerInst, {
    title: 'Bài thường', dueAt: new Date(Date.now() + 86_400_000).toISOString().slice(0, 19), weight: 1,
  }, 201)).assignment;

  // ---------- Nộp bài + nộp lại: version & submissionHistory ----------
  await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuA, { contentText: 'Bản 1' });
  const second = (await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuA, { contentText: 'Bản 2' })).submission;
  assert.equal(second.contentText, 'Bản 2');
  const dbSub = await db.assignmentSubmission.findFirstOrThrow({ where: { assignmentId: asg.id, userId: stuA.id } });
  assert.equal(dbSub.version, 2);
  const hist = JSON.parse(dbSub.submissionHistory);
  assert.equal(hist.length, 1);
  assert.equal(hist[0].contentText, 'Bản 1');
  await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuA, { contentText: 'Bản 3' });
  await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuA, { contentText: 'Bản 4' }, 409); // maxAttempts=3
  await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuB, { submissionUrl: 'https://example.test/x' }, 400); // TEXT
  await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuB, { contentText: 'B bài' });
  await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuC, { contentText: 'C bài' });
  await call('POST', `/api/academic/assignments/${asgPlain.id}/submit`, stuA, { contentText: 'thường A' });
  await call('POST', `/api/academic/assignments/${asgPlain.id}/submit`, stuB, { contentText: 'thường B' });
  await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuB, { contentText: 'khác' }, 200); // resubmit allowed (2/3)
  pass('G5-02 Rubric CRUD, gắn bài tập, nộp lại tăng version + submissionHistory, giới hạn maxAttempts');

  const subA = dbSub.id;
  const subB = (await db.assignmentSubmission.findFirstOrThrow({ where: { assignmentId: asg.id, userId: stuB.id } })).id;
  const subC = (await db.assignmentSubmission.findFirstOrThrow({ where: { assignmentId: asg.id, userId: stuC.id } })).id;
  const subAplain = (await db.assignmentSubmission.findFirstOrThrow({ where: { assignmentId: asgPlain.id, userId: stuA.id } })).id;
  const subBplain = (await db.assignmentSubmission.findFirstOrThrow({ where: { assignmentId: asgPlain.id, userId: stuB.id } })).id;

  // ---------- G5-03/04 Chấm theo rubric, làm tròn, nháp không lộ ----------
  await call('PUT', `/api/admin/submissions/${subA}/grade`, otherInst, { rubricScores: [{ criterionId: c1.id, points: 1 }] }, 403);
  await call('PUT', `/api/admin/submissions/${subA}/grade`, ownerInst, { rubricScores: [{ criterionId: c1.id, points: 3.4 }] }, 400); // vượt max 3.333
  await call('PUT', `/api/admin/submissions/${subA}/grade`, ownerInst, { rubricScores: [{ criterionId: c1.id, points: -1 }] }, 400);
  await call('PUT', `/api/admin/submissions/${subA}/grade`, ownerInst, { rubricScores: [{ criterionId: c1.id, points: 3 }], publish: true }, 400); // thiếu tiêu chí
  const draft = await call('PUT', `/api/admin/submissions/${subA}/grade`, ownerInst, {
    rubricScores: [{ criterionId: c1.id, points: 3.333 }, { criterionId: c2.id, points: 2.111 }, { criterionId: c3.id, points: 3 }],
    publish: false, feedback: 'nháp',
  });
  assert.equal(draft.submission.score, 8.44); // 3.333+2.111+3 = 8.444 -> 8.44
  assert.equal(draft.submission.isDraftGrade, true);
  assert.notEqual(draft.submission.status, 'GRADED');
  const myDraft = await call('GET', '/api/my/grades', stuA);
  const draftItem = myDraft.items.find((i: any) => i.assignmentId === asg.id);
  assert.equal(draftItem.score, null);
  assert.equal(draftItem.feedback, '');
  assert.deepEqual(draftItem.rubricScores, []);
  assert.equal(myDraft.summary.gradedCount, 0);
  assert.equal(myDraft.summary.averageScore10, null);
  const myAsg = await call('GET', '/api/academic/my-assignments', stuA);
  assert.ok(!JSON.stringify(myAsg).includes('8.44'));
  assert.equal(await db.notification.count({ where: { userId: stuA.id, type: 'ASSIGNMENT_GRADED' } as any }).catch(() => 0), 0);

  const published = await call('PUT', `/api/admin/submissions/${subA}/grade`, ownerInst, {
    rubricScores: [{ criterionId: c1.id, points: 3.333 }, { criterionId: c2.id, points: 2.111 }, { criterionId: c3.id, points: 3 }],
    publish: true, feedback: 'Tốt',
  });
  assert.equal(published.submission.status, 'GRADED');
  assert.equal(published.submission.score, 8.44);
  assert.equal(published.submission.maxScore, 10);
  assert.equal(published.rubricScores.length, 3);
  await call('PUT', `/api/admin/submissions/${subA}/grade`, ownerInst, { score: 5, publish: false }, 409); // không về nháp
  const mine = await call('GET', '/api/my/grades', stuA);
  const mineItem = mine.items.find((i: any) => i.assignmentId === asg.id);
  assert.equal(mineItem.score, 8.44);
  assert.equal(mineItem.rubricScores.length, 3);
  assert.equal(mineItem.weight, 2);
  await call('POST', `/api/academic/assignments/${asg.id}/submit`, stuA, { contentText: 'đè' }, 409);
  pass('G5-03/04 Chấm rubric: tổng + làm tròn, 400 vượt max, nháp không lộ, công bố, chặn nộp đè');

  // ---------- GradeHistory ----------
  await call('PUT', `/api/admin/submissions/${subA}/grade`, ownerInst, {
    rubricScores: [{ criterionId: c1.id, points: 3 }, { criterionId: c2.id, points: 3 }, { criterionId: c3.id, points: 3 }],
    publish: true, reason: 'Phúc khảo: cộng điểm trình bày',
  });
  const hist2 = await call('GET', `/api/admin/submissions/${subA}/history`, ownerInst);
  assert.equal(hist2.history.length, 3); // nháp, công bố, sửa
  assert.equal(hist2.history[0].reason, 'Phúc khảo: cộng điểm trình bày');
  assert.equal(hist2.history[0].previousScore, 8.44);
  assert.equal(hist2.history[0].newScore, 9);
  assert.equal(hist2.version, 3);
  await call('GET', `/api/admin/submissions/${subA}/history`, otherInst, undefined, 403);
  await call('GET', `/api/admin/submissions/${subA}/history`, stuA, undefined, 403);
  pass('G5-05 GradeHistory ghi điểm cũ/mới + lý do, đúng quyền');

  // ---------- Sổ điểm: trung bình có trọng số, null khác 0 ----------
  // A: rubric 9/10 (w2) + thường chấm 5/10 (w1) => (9*2+5*1)/3 = 7.67
  await call('PUT', `/api/admin/submissions/${subAplain}/grade`, ownerInst, { score: 5, publish: true });
  // B: thường 0/10 đã chấm (w1), rubric chưa chấm => TB = 0 (không phải null)
  await call('PUT', `/api/admin/submissions/${subBplain}/grade`, ownerInst, { score: 0, publish: true });
  // B rubric: nháp => không tính
  await call('PUT', `/api/admin/submissions/${subB}/grade`, ownerInst, { rubricScores: [{ criterionId: c1.id, points: 1 }], publish: false });
  const gb = await call('GET', `/api/admin/schedules/${klass.id}/gradebook`, ownerInst);
  const rowOf = (id: string) => gb.students.find((s: any) => s.id === id);
  assert.equal(rowOf(stuA.id).averageScore10, 7.67);
  assert.equal(rowOf(stuB.id).averageScore10, 0);
  assert.equal(rowOf(stuC.id).averageScore10, null);
  assert.equal(rowOf(stuB.id).draftCount, 1);
  await call('GET', `/api/admin/schedules/${klass.id}/gradebook`, otherInst, undefined, 403);
  await call('GET', `/api/admin/schedules/${klass.id}/gradebook`, stuA, undefined, 403);
  const gradeOfA = (await call('GET', '/api/my/grades', stuA)).summary;
  assert.equal(gradeOfA.averageScore10, 7.67);
  pass('G5-04 Sổ điểm: TB có trọng số, tách null (chưa chấm) khỏi 0 (đã chấm), nháp không tính');

  // ---------- Xuất CSV ----------
  const csvRes = await raw('GET', `/api/admin/schedules/${klass.id}/gradebook/export`, ownerInst);
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get('content-type') || '', /text\/csv/);
  assert.match(csvRes.headers.get('content-disposition') || '', /attachment/);
  const bytes = Buffer.from(await csvRes.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]); // BOM UTF-8 cho Excel
  const csv = bytes.toString('utf8');
  assert.ok(csv.includes(stuA.email) && csv.includes('7.67'));
  assert.ok(csv.includes('Nháp'));
  assert.equal((await raw('GET', `/api/admin/schedules/${klass.id}/gradebook/export`, otherInst)).status, 403);
  assert.equal((await raw('GET', `/api/admin/schedules/${klass.id}/gradebook/export`, stuA)).status, 403);
  pass('G5-06 Xuất CSV có BOM, đúng phạm vi lớp, chặn người ngoài');

  // ---------- Rubric đang dùng ----------
  await call('PUT', `/api/admin/rubrics/${rubric.id}`, ownerInst, {
    criteria: [{ id: c1.id, title: 'Ý tưởng', maxPoints: 3.333 }, { id: c2.id, title: 'Trình bày', maxPoints: 3.333 }],
  }, 409).then((r) => assert.equal(r.code, 'RUBRIC_IN_USE'));
  const del = await call('DELETE', `/api/admin/rubrics/${rubric.id}`, ownerInst);
  assert.equal(del.archived, true);
  const unused = (await call('POST', '/api/admin/rubrics', ownerInst, {
    title: 'Chưa dùng', courseId: course.id, criteria: [{ title: 'k', maxPoints: 5 }],
  }, 201)).rubric;
  await call('PUT', `/api/admin/rubrics/${unused.id}`, ownerInst, { criteria: [{ title: 'k2', maxPoints: 4 }] });
  const del2 = await call('DELETE', `/api/admin/rubrics/${unused.id}`, ownerInst);
  assert.equal(del2.deleted, true);
  assert.equal(await db.rubric.count({ where: { id: unused.id } }), 0);
  pass('G5-02 Rubric đang dùng: 409 RUBRIC_IN_USE khi xóa tiêu chí đã chấm, DELETE lưu trữ; chưa dùng thì xóa thật');
} finally {
  await t.close();
}
process.exit(0);
