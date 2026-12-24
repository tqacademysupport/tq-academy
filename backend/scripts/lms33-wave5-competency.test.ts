import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bootLms3 } from './lms3-harness.js';
import { readCsvTable, readXlsxTable } from '../src/utils/questionBankSpreadsheets.js';
const t=await bootLms3('lms33w5');const {db,actor,call,raw,pass}=t;
try {
  const [teacher,otherTeacher,s1,s2,s3,s4]=await Promise.all([actor('INSTRUCTOR'),actor('INSTRUCTOR'),actor(),actor(),actor(),actor()]);
  const course=await db.course.create({data:{title:'W5 Analytics',instructor:teacher.name,instructorId:teacher.id,type:'single',deliveryMode:'BLENDED',tag:'w5',tagColor:'',originalPrice:1,salePrice:1,status:'active',thumbnail:'',curriculum:'[]'}});
  const cid=course.id;for(const s of [s1,s2,s3,s4]) await db.enrollment.create({data:{userId:s.id,courseId:cid,completedCurriculumIndexes:'[]'}});
  const chapter=await db.chapter.create({data:{courseId:cid,title:'W5 Chapter',orderNo:1}});
  const q=await db.question.create({data:{courseId:cid,chapterId:chapter.id,bankKey:randomUUID(),type:'SINGLE_CHOICE',prompt:'=1+1',topic:'=SUM(1,2)',status:'PUBLISHED',options:{create:[{content:'Correct',isCorrect:true,orderNo:1},{content:'Wrong',isCorrect:false,orderNo:2}]}},include:{options:true}});
  const essay=await db.question.create({data:{courseId:cid,bankKey:randomUUID(),type:'ESSAY',prompt:'Essay',topic:'Essay topic',status:'PUBLISHED'}});
  const rubric=await db.rubric.create({data:{courseId:cid,title:'W5 Rubric',criteria:{create:[{title:'Content',maxPoints:6,orderNo:1},{title:'Reasoning',maxPoints:4,orderNo:2}]}},include:{criteria:true}});
  const makeExam=(title: string)=>db.exam.create({data:{courseId:cid,title,durationMinutes:30,passingScore:6,releasePolicy:'MANUAL',questions:{create:[{questionId:q.id,points:4,orderNo:1},{questionId:essay.id,points:6,orderNo:2}]}}});
  const pre=await makeExam('W5 Pre');const post=await makeExam('W5 Post');const empty=await makeExam('W5 Empty');
  const meta=(e: any,b: any,u=teacher,status=200)=>call('PATCH',`/api/admin/exams/${e.id}/assessment-meta`,u,b,status);
  await meta(pre,{rubricId:rubric.id,assessmentStage:'PRE_TEST'});await meta(post,{rubricId:rubric.id,assessmentStage:'POST_TEST'});
  await meta(pre,{assessmentStage:'INVALID'},teacher,400);
  const foreignCourse=await db.course.create({data:{title:'Other',instructor:otherTeacher.name,instructorId:otherTeacher.id,type:'single',tag:'x',status:'active',tagColor:'',originalPrice:1,salePrice:1,thumbnail:'',curriculum:'[]'}});
  const foreignRubric=await db.rubric.create({data:{courseId:foreignCourse.id,title:'Foreign'}});await meta(pre,{rubricId:foreignRubric.id},teacher,400);
  const shared=await db.rubric.create({data:{title:'Shared'}});await meta(empty,{rubricId:shared.id});await meta(empty,{rubricId:null});
  pass('Metadata: PRE_TEST/POST_TEST, rubric chung/đúng khóa, chặn rubric khóa khác');
  const item=(e=pre,u=teacher)=>call('GET',`/api/admin/competency/item-analysis?examId=${e.id}`,u);
  let ia=await item(empty);assert.equal(ia.sampleSize,0);for(const k of ['mean','median','min','max','stdDev','passRate']) assert.equal(ia.stats[k],null);assert.equal(ia.smallSampleWarning.active,true);for(const x of ia.items) {assert.equal(x.difficultyIndex,null);assert.equal(x.discriminationIndex,null);assert.equal(x.qualityFlag,'INSUFFICIENT_DATA');}
  const ov=()=>call('GET',`/api/admin/competency/overview?courseId=${cid}`,teacher);
  let o=await ov();assert.equal(o.summary.avgExamPercent,null);assert.equal(o.prePostComparison.deltaPercent,null);assert.ok(o.competencyProfile.every((x: any)=>x.accuracyPercent===null));
  pass('Không mẫu: chỉ số null và cảnh báo tiếng Việt, hồ sơ NOT_STARTED');
  const noAnswers=await db.examAttempt.create({data:{examId:empty.id,userId:s1.id,attemptNo:1,status:'SUBMITTED',gradingStatus:'RELEASED',score:0,submittedAt:new Date()}});
  ia=await item(empty);assert.equal(ia.sampleSize,1);for(const k of ['mean','median','min','max','stdDev','passRate']) assert.equal(ia.stats[k],null);assert.ok(ia.items.every((x: any)=>x.difficultyIndex===null));assert.equal((await ov()).summary.avgExamPercent,null);await db.examAttempt.delete({where:{id:noAnswers.id}});
  const klass=await db.schedule.create({data:{courseId:cid,name:'W5 Class',meetLink:'',code:randomUUID(),days:'T2',time:'19:00',teacherId:teacher.id,maxStudents:20,isPublished:true}});
  const assignment=await db.classAssignment.create({data:{courseId:cid,scheduleId:klass.id,title:'W5 Assignment',dueAt:new Date(Date.now()+86400000)}});
  const submission=await db.assignmentSubmission.create({data:{assignmentId:assignment.id,scheduleId:klass.id,userId:s1.id,status:'SUBMITTED'}});
  let assignmentQueue=await call('GET',`/api/admin/grading-queue?courseId=${cid}`,teacher);assert.equal(assignmentQueue.summary.pendingAssignmentCount,1);assert.equal(assignmentQueue.assignmentQueue[0].id,submission.id);
  await db.assignmentSubmission.update({where:{id:submission.id},data:{status:'GRADED',score:8,maxScore:10,isDraftGrade:true}});
  assignmentQueue=await call('GET',`/api/admin/grading-queue?courseId=${cid}`,teacher);assert.equal(assignmentQueue.summary.pendingAssignmentCount,1);
  await db.gradeHistory.create({data:{submissionId:submission.id,newScore:8,previousScore:6,newStatus:'GRADED',reason:'Assignment review',changedById:teacher.id,changedByName:teacher.name}});
  assert.ok((await ov()).scoreHistory.some((x: any)=>x.source==='ASSIGNMENT' && x.newScore===8));
  assert.ok(!(await call('GET',`/api/my/competency?courseId=${cid}`,s1)).scoreHistory.some((x: any)=>x.source==='ASSIGNMENT'));
  await db.assignmentSubmission.update({where:{id:submission.id},data:{isDraftGrade:false}});
  assert.ok((await call('GET',`/api/my/competency?courseId=${cid}`,s1)).scoreHistory.some((x: any)=>x.source==='ASSIGNMENT'));
  pass('Lượt nộp không đáp án vẫn null; hàng chờ bài tập, lịch sử điểm và ẩn điểm nháp');
  const attempt=async(e: any,s: any,score: number,correct: boolean,manualScore: number|null=null,status='RELEASED',attemptNo=1)=>db.examAttempt.create({data:{examId:e.id,userId:s.id,attemptNo,status:'SUBMITTED',gradingStatus:status,score,passed:score>=6,submittedAt:new Date(),answers:{create:[{questionId:q.id,selectedOptionId:q.options.find(x=>x.isCorrect===correct)!.id,isCorrect:correct,score:correct?4:0},{questionId:essay.id,textAnswer:'Response',manualScore,score:manualScore}]}},include:{answers:true}});
  const a1=await attempt(pre,s1,4,true,null,'PENDING_MANUAL');
  const gradePath=`/api/admin/exam-attempts/${a1.id}/rubric-grade`;
  const scores=rubric.criteria.map(c=>({criterionId:c.id,points:c.maxPoints/2,comment:'Checked'}));
  await call('PUT',gradePath,teacher,{rubricId:rubric.id,questionId:essay.id,scores:[{...scores[0],points:7},scores[1]]},400);
  await call('PUT',gradePath,teacher,{rubricId:rubric.id,questionId:essay.id,scores:[{...scores[0],points:-1},scores[1]]},400);
  await call('PUT',gradePath,teacher,{rubricId:rubric.id,questionId:q.id,scores},400);
  await call('PUT',gradePath,teacher,{rubricId:rubric.id,questionId:essay.id,scores:[scores[0],scores[0]]},400);
  const g=await call('PUT',gradePath,teacher,{rubricId:rubric.id,questionId:essay.id,scores,feedback:'Review'});assert.equal(g.manualScore,3);assert.equal(g.rubricTotal,5);assert.equal(g.rubricMaxPoints,10);assert.equal(g.attemptScore,7);assert.equal(g.gradingStatus,'GRADED');
  assert.equal(await db.examAnswerRubricScore.count({where:{attemptAnswerId:a1.answers.find(x=>x.questionId===essay.id)!.id}}),2);
  assert.equal((await db.assessmentAuditLog.findFirst({where:{attemptId:a1.id,action:'GRADE'}}))?.action,'GRADE');
  const rs=await call('GET',`/api/admin/exam-attempts/${a1.id}/rubric-scores`,teacher);assert.equal(rs.rubric.id,rubric.id);assert.equal(rs.questions[0].questionId,essay.id);assert.equal(rs.questions[0].points,6);assert.equal(rs.questions[0].textAnswer,'Response');assert.equal(rs.scoresByAnswer.find((x: any)=>x.questionId===essay.id).scores.length,2);
  pass('Rubric: validate tiêu chí, quy đổi 5/10 × 6 = 3; lưu điểm và audit');
  const appealPath=`/api/exam-attempts/${a1.id}/appeals`;assert.equal((await call('POST',appealPath,s1,{reason:'Please review'},400)).code,'ATTEMPT_NOT_RELEASED');
  let queue=await call('GET',`/api/admin/grading-queue?courseId=${cid}`,teacher);assert.equal(queue.summary.readyToReleaseCount,1);
  await call('POST',`/api/admin/exam-attempts/${a1.id}/release`,teacher,{});
  const ap=(await call('POST',appealPath,s1,{reason:'Please review',questionIds:[essay.id]},201)).appeal;
  assert.equal((await call('POST',appealPath,s1,{reason:'Duplicate'},409)).code,'APPEAL_ALREADY_OPEN');
  assert.equal((await call('GET','/api/my/exam-appeals',s1)).appeals.length,1);assert.equal((await call('GET','/api/my/exam-appeals',s2)).appeals.length,0);
  queue=await call('GET',`/api/admin/grading-queue?courseId=${cid}&type=APPEALS`,teacher);assert.equal(queue.summary.openAppealsCount,1);assert.equal(queue.appeals[0].user.id,s1.id);assert.equal(queue.examQueue.length,0);
  await call('PATCH',`/api/admin/exam-appeals/${ap.id}`,teacher,{status:'RESOLVED',revisedScore:8},400);
  await call('PATCH',`/api/admin/exam-appeals/${ap.id}`,teacher,{status:'RESOLVED',revisedScore:11,resolutionNote:'Review'},400);
  await call('PATCH',`/api/admin/exam-appeals/${ap.id}`,teacher,{status:'IN_REVIEW'});
  assert.equal((await call('PATCH',`/api/admin/exam-appeals/${ap.id}`,teacher,{status:'RESOLVED',revisedScore:8,resolutionNote:'Accepted review'})).attemptScore,8);
  assert.equal((await db.examAttempt.findUniqueOrThrow({where:{id:a1.id}})).gradingStatus,'RELEASED');assert.ok(await db.assessmentAuditLog.findFirst({where:{attemptId:a1.id,action:'REGRADE',reason:'Accepted review'}}));
  pass('Phúc khảo: chưa công bố 400, tạo 201, trùng 409, hàng chờ, điều chỉnh + audit REGRADE');
  // Reset score through a genuine rubric regrade so per-answer and attempt scores agree.
  await call('PUT',gradePath,teacher,{rubricId:rubric.id,questionId:essay.id,scores,reason:'Normalize rubric scores'});
  await attempt(pre,s2,0,false,0);await attempt(pre,s3,10,true,6);await attempt(pre,s4,2,false,2);
  ia=await item();assert.equal(ia.sampleSize,4);assert.equal(ia.stats.mean,4.75);assert.equal(ia.stats.median,4.5);assert.equal(ia.stats.stdDev,3.96);assert.equal(ia.stats.min,0);assert.equal(ia.stats.max,10);assert.equal(ia.stats.passRate,50);
  const qi=ia.items.find((x: any)=>x.questionId===q.id);assert.equal(qi.difficultyIndex,.5);assert.equal(qi.discriminationIndex,1);assert.equal(qi.optionDistribution.find((x: any)=>x.isCorrect).count,2);assert.equal(qi.optionDistribution.find((x: any)=>x.isCorrect).rate,.5);assert.equal(ia.scoreDistribution.reduce((n: number,x: any)=>n+x.count,0),4);assert.deepEqual(ia.scoreDistribution.map((x: any)=>x.count),[1,1,0,0,1,0,1]);assert.equal(ia.smallSampleWarning.active,true);assert.match(ia.smallSampleWarning.message,/Cỡ mẫu nhỏ/);
  // Latest submitted attempt per learner, no repeated student weighting.
  await attempt(pre,s4,3,false,3,'RELEASED',2);ia=await item();assert.equal(ia.sampleSize,4);assert.equal(ia.stats.mean,5);
  pass('Item analysis: số thật, nhóm 27%, option distribution, 7 khoảng; lấy lượt gần nhất');
  await attempt(post,s1,10,true,6);await attempt(post,s2,4,true,0);await attempt(post,s3,8,true,4);await attempt(post,s4,3,false,3);
  o=await ov();assert.equal(o.prePostComparison.matchedStudents,4);assert.equal(o.prePostComparison.preAvgPercent,50);assert.equal(o.prePostComparison.postAvgPercent,62.5);assert.equal(o.prePostComparison.deltaPercent,12.5);assert.equal(o.prePostComparison.improvedCount,2);assert.equal(o.prePostComparison.unchangedCount,1);assert.equal(o.prePostComparison.declinedCount,1);assert.equal(o.prePostComparison.smallSampleWarning.active,true);
  assert.ok(o.atRiskStudents.some((s: any)=>s.userId===s2.id));assert.ok(o.atRiskStudents.some((s: any)=>s.userId===s4.id));assert.ok(!o.atRiskStudents.some((s: any)=>s.userId===s3.id));assert.ok(o.scoreHistory.some((x: any)=>x.action==='REGRADE'));assert.equal(o.summary.evaluatedStudents,4);
  const own=await call('GET',`/api/my/competency?courseId=${cid}`,s1);assert.equal(own.prePostComparison.students.length,1);assert.equal(own.prePostComparison.students[0].userId,s1.id);assert.equal(own.summary.enrolledStudents,1);assert.ok(!JSON.stringify(own).includes(s2.name));assert.ok(!JSON.stringify(own).includes(s2.id));assert.equal(own.prePostComparison.deltaPercent,30);
  await call('GET',`/api/my/competency?courseId=${foreignCourse.id}`,s1,undefined,403);
  pass('Hồ sơ, trước/sau + cảnh báo n<10, học viên cần hỗ trợ, cô lập dữ liệu cá nhân');
  for(const dataset of ['competency','item-analysis','at-risk']) for(const format of ['csv','xlsx']) {
    const response=await raw('GET',`/api/admin/competency/export?courseId=${cid}&examId=${pre.id}&dataset=${dataset}&format=${format}`,teacher);assert.equal(response.status,200);const data=Buffer.from(await response.arrayBuffer());
    assert.ok(response.headers.get('content-disposition')?.endsWith(`${dataset}.${format}"`));
    if(format==='csv') {assert.ok(data.subarray(0,3).equals(Buffer.from([239,187,191])));assert.match(response.headers.get('content-type')!,/text\/csv/);const table=readCsvTable(data);assert.ok(table.rows.length>0);if(dataset==='item-analysis') assert.ok(data.toString('utf8').includes("'=1+1"));}
    else {assert.equal(data.subarray(0,2).toString(),'PK');assert.match(response.headers.get('content-type')!,/spreadsheetml/);const table=readXlsxTable(data);assert.ok(table.rows.length>0);if(dataset==='item-analysis') assert.equal(table.rows[0].cells.questionId,q.id);}
  }
  pass('Xuất CSV BOM + chống công thức, XLSX ZIP và đọc lại dữ liệu cả 3 dataset');
  const endpoints: any[]=[['PATCH',`/api/admin/exams/${pre.id}/assessment-meta`,{assessmentStage:'REGULAR'}],['GET',`/api/admin/exam-attempts/${a1.id}/rubric-scores`],['PUT',gradePath,{rubricId:rubric.id,questionId:essay.id,scores}],['GET',`/api/admin/grading-queue?courseId=${cid}`],['GET',`/api/admin/grading-queue?examId=${pre.id}`],['PATCH',`/api/admin/exam-appeals/${ap.id}`,{status:'IN_REVIEW'}],['GET',`/api/admin/competency/item-analysis?examId=${pre.id}`],['GET',`/api/admin/competency/overview?courseId=${cid}`],...['competency','item-analysis','at-risk'].flatMap(dataset=>['csv','xlsx'].map(format=>['GET',`/api/admin/competency/export?courseId=${cid}&examId=${pre.id}&dataset=${dataset}&format=${format}`]))];
  for(const user of [s1,otherTeacher]) for(const [method,path,body] of endpoints) await call(method,path,user,body,403);
  await call('POST',appealPath,s2,{reason:'Not my attempt'},403);
  await db.enrollment.update({where:{courseId_userId:{userId:s1.id,courseId:cid}},data:{accessStatus:'REVOKED'}});await call('GET',`/api/my/competency?courseId=${cid}`,s1,undefined,403);await call('POST',appealPath,s1,{reason:'After revocation'},403);
  await db.user.update({where:{id:s1.id},data:{role:'GUEST'}});await call('GET',`/api/my/competency?courseId=${cid}`,{...s1,role:'GUEST'},undefined,403);
  pass('RBAC tất cả admin endpoints, sở hữu lượt thi, REVOKED/GUEST 403');
} finally {await t.close();}


