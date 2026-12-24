import type { Lms3Register } from './lms3Deps.js';
import { parseJson, round2, text } from './lms3Deps.js';
import { isAttemptReleased } from './lms3AssessmentRoutes.js';
import { writeCsv, writeXlsx } from '../utils/questionBankSpreadsheets.js';

const manual = (q: any) => ['ESSAY', 'PRACTICAL'].includes(q.type);
const ratio = (n: number, d: number) => d > 0 ? round2(n / d * 100) : null;
const average = (ns: number[]) => ns.length ? round2(ns.reduce((a, b) => a + b, 0) / ns.length) : null;
const warning = (n: number, threshold: number) => ({ active: n < threshold, sampleSize: n, threshold, message: n < threshold ? `Cỡ mẫu nhỏ (n = ${n} < ${threshold}): ${threshold === 15 ? 'chỉ số độ khó (p-value) và độ phân biệt (D)' : 'so sánh trước/sau'} chỉ mang tính tham khảo ban đầu.` : '' });
const latest = (rows: any[]) => { const m = new Map<string, any>(); for (const a of [...rows].sort((a,b) => +new Date(b.submittedAt) - +new Date(a.submittedAt) || b.attemptNo - a.attemptNo)) if (!m.has(a.userId)) m.set(a.userId, a); return [...m.values()]; };
const identity = (u: any) => ({ userId: u.id, name: u.name, studentCode: u.studentCode });

export const registerLms33CompetencyRoutes: Lms3Register = (app, d) => {
  const bad = (n: number, message: string, details = {}) => new (d().HttpError)(n, message, details);
  const route = (method: string, path: string, staff: boolean, fn: any) => (app as any)[method]('/api' + path, (req: any,res: any,next: any) => d().auth(req,res,next), (req: any,res: any,next: any) => (staff ? d().adminOrInstructor : d().lmsAccess)(req,res,next), async (req: any,res: any) => { try { await fn(req,res); } catch(e) { d().sendError(res,e); } });
  const access = async (cid: string, res: any, staff = true) => {
    if (!cid) throw bad(400, 'Cần chọn khóa học.');
    if (staff) return d().assertCourseManageAccess(cid,res.locals);
    if (res.locals.userRole !== 'HOC_VIEN' || !await d().prisma.enrollment.findFirst({where:{courseId:cid,userId:res.locals.userId,accessStatus:'ACTIVE'}})) throw bad(403,'Không có quyền học đang hoạt động.');
  };
  const exam = async (db: any,id: string,res: any) => { const e = await db.exam.findUnique({where:{id}}); if (!e) throw bad(404,'Không tìm thấy đề thi.'); await access(e.courseId,res); return e; };
  const attempt = async (db: any,id: string,res: any,staff = true) => { const a = await db.examAttempt.findUnique({where:{id},include:{exam:true,answers:{include:{rubricScores:true}},variant:true}}); if(!a) throw bad(404,'Không tìm thấy lượt thi.'); if (!staff && a.userId !== res.locals.userId) throw bad(403,'Không phải lượt thi của bạn.'); await access(a.exam.courseId,res,staff); return a; };
  // Frozen exam/variant points remain authoritative after question bank edits.
  const paper = async (db: any,e: any,variant?: any): Promise<any[]> => {
    const frozen = parseJson<any>(variant?.snapshotJson || e.snapshotJson,{}).questions;
    const rows = await db.examQuestion.findMany({where:{examId:e.id},include:{question:{include:{options:true,chapter:true}}},orderBy:{orderNo:'asc'}});
    const mapped = rows.map((r: any) => ({...r.question,questionId:r.questionId,points:r.points,orderNo:r.orderNo,chapterTitle:r.question.chapter?.title || null}));
    return Array.isArray(frozen) ? frozen.map((q: any) => ({...mapped.find((r: any) => r.questionId === q.questionId),...q,options:q.options || []})) : mapped;
  };
  const rubric = async (db: any,id: any,cid: string) => { const r = typeof id === 'string' ? await db.rubric.findUnique({where:{id},include:{criteria:{orderBy:{orderNo:'asc'}}}}) : null; if(!r || r.courseId && r.courseId !== cid) throw bad(400,'Rubric không hợp lệ cho khóa học.'); return r; };
  route('patch','/admin/exams/:id/assessment-meta',true,async(req: any,res: any) => {
    const e = await exam(d().prisma,req.params.id,res); const b = req.body || {}; const data: any = {};
    if(b.assessmentStage !== undefined) { if(!['PRE_TEST','POST_TEST','REGULAR'].includes(b.assessmentStage)) throw bad(400,'Giai đoạn không hợp lệ.'); data.assessmentStage = b.assessmentStage; }
    if(b.rubricId !== undefined) { if(b.rubricId !== null) await rubric(d().prisma,b.rubricId,e.courseId); data.rubricId=b.rubricId; }
    const updated = await d().prisma.exam.update({where:{id:e.id},data,select:{id:true,title:true,rubricId:true,assessmentStage:true}}); res.json({success:true,exam:updated});
  });
  route('get','/admin/exam-attempts/:id/rubric-scores',true,async(req: any,res: any) => {
    const a = await attempt(d().prisma,req.params.id,res); const rid = text(req.query.rubricId) || a.exam.rubricId;
    const r = rid ? await rubric(d().prisma,rid,a.exam.courseId) : null;
    const qs = await paper(d().prisma,a.exam,a.variant);
    const scoresByAnswer = a.answers.map((ans: any) => ({attemptAnswerId:ans.id,questionId:ans.questionId,manualScore:ans.manualScore,scores:ans.rubricScores.filter((s: any) => r?.criteria.some((c: any) => c.id === s.criterionId))}));
    const questions = qs.filter(manual).map(q=>{const ans=a.answers.find((x: any)=>x.questionId===q.questionId);return {questionId:q.questionId,prompt:q.prompt,questionType:q.type,points:q.points,attemptAnswerId:ans?.id||null,textAnswer:ans?.textAnswer||'',manualScore:ans?.manualScore??null,manualFeedback:ans?.manualFeedback||'',scores:scoresByAnswer.find((x: any)=>x.questionId===q.questionId)?.scores||[]};});
    res.json({attemptId:a.id,examId:a.examId,rubric:r,scoresByAnswer,questions,gradingStatus:a.gradingStatus,score:a.score,totalPoints:qs.reduce((s,q)=>s+q.points,0)});
  });
  route('put','/admin/exam-attempts/:id/rubric-grade',true,async(req: any,res: any) => {
    const result = await d().scheduleTransaction(async (tx: any) => {
      const a = await attempt(tx,req.params.id,res); if(a.status !== 'SUBMITTED') throw bad(409,'Lượt thi chưa nộp.');
      const b=req.body || {}; const r=await rubric(tx,b.rubricId,a.exam.courseId); const qs=await paper(tx,a.exam,a.variant); const q=qs.find(q=>q.questionId === b.questionId);
      if(!q || !manual(q)) throw bad(400,'Chỉ chấm rubric câu tự luận/thực hành thuộc đề.');
      if(!Array.isArray(b.scores) || b.scores.length !== r.criteria.length || new Set(b.scores.map((s: any)=>s.criterionId)).size !== b.scores.length) throw bad(400,'Cần đủ mỗi tiêu chí một lần.');
      for(const s of b.scores) { const c=r.criteria.find((c: any)=>c.id===s.criterionId); if(!c || typeof s.points !== 'number' || !Number.isFinite(s.points) || s.points<0 || s.points>c.maxPoints || s.comment !== undefined && typeof s.comment !== 'string') throw bad(400,'Điểm tiêu chí không hợp lệ.'); }
      const released=isAttemptReleased(a,a.exam); if(released && !text(b.reason)) throw bad(400,'Sửa điểm đã công bố cần lý do.');
      const rubricTotal=b.scores.reduce((n: number,s: any)=>n+s.points,0); const rubricMaxPoints=r.criteria.reduce((n: number,c: any)=>n+c.maxPoints,0);
      const manualScore=Math.max(0,Math.min(q.points,rubricMaxPoints>0?round2(rubricTotal/rubricMaxPoints*q.points):0));
      const data={manualScore,score:manualScore,manualFeedback:text(b.feedback),gradedById:res.locals.userId,gradedAt:new Date()};
      const ans=await tx.attemptAnswer.upsert({where:{attemptId_questionId:{attemptId:a.id,questionId:q.questionId}},create:{...data,attemptId:a.id,questionId:q.questionId},update:data});
      await tx.examAnswerRubricScore.deleteMany({where:{attemptAnswerId:ans.id,criterionId:{notIn:r.criteria.map((c: any)=>c.id)}}});
      for(const s of b.scores) await tx.examAnswerRubricScore.upsert({where:{attemptAnswerId_criterionId:{attemptAnswerId:ans.id,criterionId:s.criterionId}},create:{attemptAnswerId:ans.id,criterionId:s.criterionId,points:s.points,comment:s.comment || '',gradedById:res.locals.userId},update:{points:s.points,comment:s.comment || '',gradedById:res.locals.userId}});
      const answers=await tx.attemptAnswer.findMany({where:{attemptId:a.id}}); const pending=qs.some(q=>manual(q) && answers.find((x: any)=>x.questionId===q.questionId)?.manualScore==null);
      const attemptScore=round2(qs.reduce((n,q)=>n+(answers.find((x: any)=>x.questionId===q.questionId)?.score ?? 0),0)); const gradingStatus=released?'RELEASED':pending?'PENDING_MANUAL':'GRADED';
      const passed=pending?null:attemptScore>=a.exam.passingScore;
      await tx.examAttempt.update({where:{id:a.id},data:{score:attemptScore,passed,gradingStatus}});
      await tx.assessmentAuditLog.create({data:{attemptId:a.id,actorId:res.locals.userId,action:released || a.answers.find((x: any)=>x.questionId===q.questionId)?.manualScore!=null?'REGRADE':'GRADE',beforeValue:JSON.stringify({score:a.score,gradingStatus:a.gradingStatus}),afterValue:JSON.stringify({score:attemptScore,gradingStatus,manualScore}),reason:text(b.reason) || null}});
      return {success:true,attemptId:a.id,questionId:q.questionId,manualScore,rubricTotal,rubricMaxPoints,attemptScore,gradingStatus,rubricScores:await tx.examAnswerRubricScore.findMany({where:{attemptAnswerId:ans.id}})};
    },true); res.json(result);
  });
  route('post','/exam-attempts/:id/appeals',false,async(req: any,res: any)=>{
    const appeal=await d().scheduleTransaction(async(tx: any)=>{
      const a=await attempt(tx,req.params.id,res,false); if(!isAttemptReleased(a,a.exam)) throw bad(400,'Chưa công bố kết quả.',{code:'ATTEMPT_NOT_RELEASED'});
      if(await tx.examAppeal.findFirst({where:{attemptId:a.id,status:{in:['PENDING','IN_REVIEW']}}})) throw bad(409,'Đang có phúc khảo mở.',{code:'APPEAL_ALREADY_OPEN'});
      const reason=text(req.body?.reason); const ids=req.body?.questionIds ?? []; const qs=await paper(tx,a.exam,a.variant);
      if(reason.length<5 || reason.length>1000 || !Array.isArray(ids) || ids.some(id=>typeof id!=='string' || !qs.some(q=>q.questionId===id))) throw bad(400,'Nội dung phúc khảo không hợp lệ.');
      const appeal=await tx.examAppeal.create({data:{attemptId:a.id,examId:a.examId,userId:a.userId,reason,questionIdsJson:JSON.stringify(ids),previousScore:a.score}});
      await tx.assessmentAuditLog.create({data:{attemptId:a.id,actorId:res.locals.userId,action:'APPEAL_SUBMITTED',reason}}); return appeal;
    },true); res.status(201).json({success:true,appeal});
  });
  const appeals = (db: any,where: any)=>db.examAppeal.findMany({where,include:{exam:{select:{id:true,title:true,courseId:true,course:{select:{id:true,title:true}}}},user:{select:{id:true,name:true,studentCode:true}}},orderBy:{createdAt:'desc'}});
  route('get','/my/exam-appeals',false,async(req: any,res: any)=>res.json({appeals:await appeals(d().prisma,{userId:res.locals.userId,exam:{course:{enrollments:{some:{userId:res.locals.userId,accessStatus:'ACTIVE'}}}}})}));
  route('patch','/admin/exam-appeals/:id',true,async(req: any,res: any)=>{
    const result=await d().scheduleTransaction(async(tx: any)=>{
      const ap=await tx.examAppeal.findUnique({where:{id:req.params.id}}); if(!ap) throw bad(404,'Không tìm thấy phúc khảo.'); const a=await attempt(tx,ap.attemptId,res);
      const b=req.body || {}; const terminal=['RESOLVED','REJECTED'].includes(b.status); if(!['IN_REVIEW','RESOLVED','REJECTED'].includes(b.status) || terminal && text(b.resolutionNote).length<3) throw bad(400,'Trạng thái hoặc ghi chú không hợp lệ.');
      if(['RESOLVED','REJECTED'].includes(ap.status)) throw bad(409,'Phúc khảo đã đóng.');
      const qs=await paper(tx,a.exam,a.variant); const total=qs.reduce((s,q)=>s+q.points,0); let attemptScore=a.score;
      if(b.revisedScore!==undefined && (b.status!=='RESOLVED' || typeof b.revisedScore!=='number' || !Number.isFinite(b.revisedScore) || b.revisedScore<0 || b.revisedScore>total)) throw bad(400,'Điểm sửa không hợp lệ.');
      if(b.status==='RESOLVED' && b.revisedScore!==undefined) { attemptScore=b.revisedScore; await tx.examAttempt.update({where:{id:a.id},data:{score:attemptScore,passed:attemptScore>=a.exam.passingScore,gradingStatus:'RELEASED'}}); await tx.assessmentAuditLog.create({data:{attemptId:a.id,actorId:res.locals.userId,action:'REGRADE',beforeValue:JSON.stringify({score:a.score}),afterValue:JSON.stringify({score:attemptScore}),reason:text(b.resolutionNote)}}); }
      const appeal=await tx.examAppeal.update({where:{id:ap.id},data:{status:b.status,revisedScore:b.revisedScore,resolutionNote:text(b.resolutionNote),resolvedById:terminal?res.locals.userId:null,resolvedAt:terminal?new Date():null}}); return {success:true,appeal,attemptScore};
    },true); res.json(result);
  });
  const courseList=async(res: any,student=false)=>{ const db=d().prisma; if(student) return db.course.findMany({where:{enrollments:{some:{userId:res.locals.userId,accessStatus:'ACTIVE'}}},select:{id:true,title:true}}); const ids=res.locals.userRole==='ADMIN'?null:[...(await d().instructorScope(res.locals.userId)).courseIds]; return db.course.findMany({where:ids?{id:{in:ids}}:{},select:{id:true,title:true}}); };
  route('get','/admin/grading-queue',true,async(req: any,res: any)=>{
    const db=d().prisma; const cid=text(req.query.courseId); const eid=text(req.query.examId); if(cid) await access(cid,res); if(eid) {const e=await exam(db,eid,res); if(cid && e.courseId!==cid) throw bad(400,'Đề không thuộc khóa.');}
    const ids=cid?[cid]:(await courseList(res)).map(c=>c.id); const type=text(req.query.type)||'ALL'; if(!['ALL','GRADING','APPEALS'].includes(type)) throw bad(400,'Loại hàng chờ không hợp lệ.');
    const where={courseId:{in:ids},...(eid?{id:eid}:{})};
    const eq=await db.examAttempt.findMany({where:{status:'SUBMITTED',gradingStatus:{in:['PENDING_MANUAL','AUTO_GRADED','GRADED']},exam:where},include:{exam:{select:{id:true,title:true,courseId:true}},user:{select:{id:true,name:true,studentCode:true}}},orderBy:{submittedAt:'asc'}});
    const ap=await appeals(db,{exam:where}); ap.sort((a: any,b: any)=>Number(!['PENDING','IN_REVIEW'].includes(a.status))-Number(!['PENDING','IN_REVIEW'].includes(b.status)));
    const aq=eid?[]:await db.assignmentSubmission.findMany({where:{assignment:{courseId:{in:ids}},OR:[{status:{in:['SUBMITTED','LATE']}},{isDraftGrade:true}]},include:{assignment:{select:{id:true,title:true,courseId:true}},user:{select:{id:true,name:true,studentCode:true}}},orderBy:{submittedAt:'asc'}});
    res.json({summary:{pendingManualCount:eq.filter(a=>a.gradingStatus==='PENDING_MANUAL').length,readyToReleaseCount:eq.filter(a=>a.gradingStatus!=='PENDING_MANUAL').length,openAppealsCount:ap.filter((a: any)=>['PENDING','IN_REVIEW'].includes(a.status)).length,pendingAssignmentCount:aq.length},examQueue:type==='APPEALS'?[]:eq,appeals:type==='GRADING'?[]:ap,assignmentQueue:type==='APPEALS'?[]:aq});
  });
  const analysis=async(e: any)=>{
    const db=d().prisma; let qs=await paper(db,e); const attempts=latest(await db.examAttempt.findMany({where:{examId:e.id,status:'SUBMITTED'},include:{answers:true,variant:true}})); const n=attempts.length; const totalPoints=round2(qs.reduce((s,q)=>s+q.points,0));
    const attemptPapers = new Map<string, any[]>();
    for (const a of attempts) attemptPapers.set(a.id, await paper(db,e,a.variant));
    // A generated variant may contain questions absent from the primary paper.
    qs = [...new Map([...qs,...[...attemptPapers.values()].flat()].map(q=>[q.questionId,q])).values()];
    const scored = attempts.filter(a=>a.score!==null && a.answers.some((x: any)=>x.score!==null || x.isCorrect!==null));
    const values = scored.map(a=>a.score!).sort((a,b)=>a-b);
    const mean=average(values);
    const rawMean=values.length?values.reduce((sum,v)=>sum+v,0)/values.length:0;
    const stats={sampleSize:n,totalPoints,passingScore:e.passingScore,mean,median:values.length?round2((values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2):null,min:values.length?values[0]:null,max:values.length?values.at(-1):null,stdDev:values.length?round2(Math.sqrt(values.reduce((s,v)=>s+(v-rawMean)**2,0)/values.length)):null,passRate:values.length?ratio(values.filter(v=>v>=e.passingScore).length,values.length):null};
    const bounds=[0,2,4,5,6.5,8,9,10]; const scoreDistribution=bounds.slice(0,-1).map((min,i)=>{const max=bounds[i+1]; const count=scored.filter(a=>{const maxPoints=attemptPapers.get(a.id)!.reduce((sum,q)=>sum+q.points,0); const x=maxPoints>0?a.score!/maxPoints*10:0; return x>=min && (i===6?x<=max:x<max);}).length;return {label:`${min}–${max}`,min,max,count,rate:values.length?round2(count/values.length):null,percent:ratio(count,values.length)};});
    const ranked=[...attempts].filter(a=>a.score!==null).sort((a,b)=>b.score-a.score);
    const items=qs.map(q=>{
      const eligible=attempts.filter(a=>attemptPapers.get(a.id)!.some(x=>x.questionId===q.questionId));
      const answer=(a: any)=>a.answers.find((x: any)=>x.questionId===q.questionId); const graded=eligible.filter(a=>{const x=answer(a);return x && (x.isCorrect!==null || x.score!==null);});
      const correct=(a: any)=>{const x=answer(a);return !!x && (manual(q)?x.score!=null && x.score>=(attemptPapers.get(a.id)!.find(p=>p.questionId===q.questionId)?.points ?? q.points):x.isCorrect===true);};
      const correctCount=graded.filter(correct).length; const difficultyIndex=graded.length?round2(correctCount/graded.length):null;
      const rank=ranked.filter(a=>graded.some(g=>g.id===a.id)); const g=Math.max(1,Math.floor(rank.length*.27));
      const discriminationIndex=rank.length>=4?round2(rank.slice(0,g).filter(correct).length/g-rank.slice(-g).filter(correct).length/g):null;
      return {questionId:q.questionId,orderNo:q.orderNo,prompt:q.prompt,questionType:q.type,topic:q.topic ?? null,difficulty:q.difficulty ?? null,bloomLevel:q.bloomLevel ?? null,points:q.points,attemptCount:graded.length,correctCount,difficultyIndex,discriminationIndex,qualityFlag:difficultyIndex===null || discriminationIndex===null?'INSUFFICIENT_DATA':difficultyIndex>.9?'TOO_EASY':difficultyIndex<.2?'TOO_HARD':discriminationIndex<.2?'LOW_DISCRIMINATION':'GOOD',optionDistribution:(q.options || []).map((o: any)=>{const count=graded.filter(a=>{const x=answer(a);return x.selectedOptionId===o.id || parseJson<string[]>(x.selectedOptionIds,[]).includes(o.id);}).length;return {optionId:o.id,content:o.content,isCorrect:o.isCorrect,count,rate:graded.length?round2(count/graded.length):null,percent:ratio(count,graded.length)};})};
    });
    return {samplingPolicy:'LATEST_SUBMITTED_PER_STUDENT',sampleSize:n,smallSampleWarning:warning(n,15),scoreDistribution,stats,items};
  };
  route('get','/admin/competency/item-analysis',true,async(req: any,res: any)=>res.json(await analysis(await exam(d().prisma,text(req.query.examId),res))));
  const overview=async(req: any,res: any,student=false): Promise<any>=>{
    const db=d().prisma; const courses=await courseList(res,student); const cid=text(req.query.courseId)||courses[0]?.id;
    if(!cid) { if(student) throw bad(403,'Không có quyền học đang hoạt động.'); throw bad(400,'Cần chọn khóa học.'); } await access(cid,res,!student);
    const uid=student?res.locals.userId:undefined; const exams=await db.exam.findMany({where:{courseId:cid},orderBy:{createdAt:'asc'}});
    const all=await db.examAttempt.findMany({where:{exam:{courseId:cid},status:'SUBMITTED',...(uid?{userId:uid}:{})},include:{exam:true,answers:true,user:{select:{id:true,name:true,studentCode:true}},variant:true},orderBy:{submittedAt:'desc'}});
    const released=all.filter(a=>isAttemptReleased(a,a.exam)); const byExam=new Map<string,any[]>();for(const e of exams) byExam.set(e.id,latest(released.filter(a=>a.examId===e.id)));
    const used=[...byExam.values()].flat(); const papers=new Map<string,any[]>(); const totals=new Map<string,number>();
    for(const a of used) {const p=await paper(db,a.exam,a.variant); papers.set(a.id,p); totals.set(a.id,p.reduce((s,q)=>s+q.points,0));}
    const pct=(a: any)=>a.score==null || !a.answers.some((x: any)=>x.score!==null || x.isCorrect!==null)?null:ratio(a.score,totals.get(a.id)||0);
    const catalog = (await Promise.all(exams.map(e=>paper(db,e)))).flat();
    const profile=(rows: any[])=>{
      const groups=new Map<string,any>();
      for(const q of catalog) {const key=JSON.stringify([q.chapterTitle||null,q.topic||null,q.bloomLevel||null]); if(!groups.has(key)) groups.set(key,{key,label:q.topic||q.chapterTitle||'Chưa phân loại',chapterTitle:q.chapterTitle||null,topic:q.topic||null,bloomLevel:q.bloomLevel||null,attemptCount:0,correctCount:0});}
      for(const a of rows) for(const q of papers.get(a.id)||[]) {const key=JSON.stringify([q.chapterTitle||null,q.topic||null,q.bloomLevel||null]); if(!groups.has(key)) groups.set(key,{key,label:q.topic||q.chapterTitle||'Chưa phân loại',chapterTitle:q.chapterTitle||null,topic:q.topic||null,bloomLevel:q.bloomLevel||null,attemptCount:0,correctCount:0}); const g=groups.get(key); const ans=a.answers.find((x: any)=>x.questionId===q.questionId); if(ans && (ans.isCorrect!==null || ans.score!==null)) {g.attemptCount++;if(manual(q)?ans.score>=q.points:ans.isCorrect===true) g.correctCount++;} }
      return [...groups.values()].map(g=>{const accuracyPercent=ratio(g.correctCount,g.attemptCount);return {...g,accuracyPercent,level:accuracyPercent===null?'NOT_STARTED':accuracyPercent<60?'NEEDS_SUPPORT':accuracyPercent<80?'DEVELOPING':'PROFICIENT'};});
    };
    const choose=(param: any,stage: string)=>{const e=param?exams.find(e=>e.id===param):exams.find(e=>e.assessmentStage===stage);if(param && !e) throw bad(403,'Đề không thuộc khóa học.');return e || null;};
    const preExam=choose(text(req.query.preExamId),'PRE_TEST'); const postExam=choose(text(req.query.postExamId),'POST_TEST'); const pre=byExam.get(preExam?.id)||[]; const post=byExam.get(postExam?.id)||[];
    const students=pre.flatMap(a=>{const b=post.find(b=>b.userId===a.userId); const prePercent=pct(a);const postPercent=b?pct(b):null;return prePercent===null || postPercent===null?[]:[{...identity(a.user),prePercent,postPercent,deltaPercent:round2(postPercent-prePercent)}];}); const matchedStudents=students.length;
    const prePostComparison={preExam:preExam?{id:preExam.id,title:preExam.title}:null,postExam:postExam?{id:postExam.id,title:postExam.title}:null,matchedStudents,smallSampleWarning:warning(matchedStudents,10),preAvgPercent:average(students.map(s=>s.prePercent)),postAvgPercent:average(students.map(s=>s.postPercent)),deltaPercent:average(students.map(s=>s.deltaPercent)),improvedCount:students.filter(s=>s.deltaPercent>0).length,unchangedCount:students.filter(s=>s.deltaPercent===0).length,declinedCount:students.filter(s=>s.deltaPercent<0).length,students};
    const enrolled=await db.enrollment.findMany({where:{courseId:cid,accessStatus:'ACTIVE',...(uid?{userId:uid}:{})},include:{user:{select:{id:true,name:true,studentCode:true}}}});
    const atRiskStudents=enrolled.flatMap(e=>{const rows=used.filter(a=>a.userId===e.userId); const avgPercent=average(rows.map(pct).filter((x):x is number=>x!==null));const failedExamsCount=rows.filter(a=>a.score!==null && a.score<a.exam.passingScore).length; const weakTopics=profile(rows).filter(t=>t.accuracyPercent!==null && t.accuracyPercent<60);const reasons=[];if(avgPercent!==null && avgPercent<60) reasons.push('Điểm trung bình dưới 60%.');if(failedExamsCount) reasons.push('Có bài thi chưa đạt.');if(weakTopics.length>=2) reasons.push('Có ít nhất 2 chủ đề dưới 60%.');return reasons.length?[{...identity(e.user),avgPercent,failedExamsCount,weakTopics,reasons}]:[];});
    const logs=await db.assessmentAuditLog.findMany({where:{attempt:{exam:{courseId:cid},...(uid?{userId:uid}:{})}},include:{actor:{select:{name:true}},attempt:{include:{exam:{select:{title:true}},user:{select:{name:true}}}}},orderBy:{createdAt:'desc'},take:100});
    const gh=await db.gradeHistory.findMany({where:{submission:{assignment:{courseId:cid},...(uid?{userId:uid,isDraftGrade:false}:{})}},include:{submission:{include:{assignment:{select:{title:true}},user:{select:{name:true}}}}},orderBy:{createdAt:'desc'},take:100});
    const scoreHistory=[...logs.filter(l=>!student || used.some(a=>a.id===l.attemptId)).map(l=>({id:l.id,source:'EXAM',title:l.attempt.exam.title,studentName:l.attempt.user.name,action:l.action,previousScore:parseJson<any>(l.beforeValue,{}).score??null,newScore:parseJson<any>(l.afterValue,{}).score??null,reason:l.reason,actorName:l.actor?.name||null,createdAt:l.createdAt})),...gh.map(l=>({id:l.id,source:'ASSIGNMENT',title:l.submission.assignment.title,studentName:l.submission.user.name,action:l.newStatus,previousScore:l.previousScore,newScore:l.newScore,reason:l.reason,actorName:l.changedByName,createdAt:l.createdAt}))].sort((a,b)=>+b.createdAt-+a.createdAt).slice(0,100);
    const ap=await appeals(db,{exam:{courseId:cid},...(uid?{userId:uid}:{})}); const vals=used.map(pct).filter((v):v is number=>v!==null);
    const result={selectedCourseId:cid,courses,exams:exams.map(e=>({id:e.id,title:e.title,rubricId:e.rubricId,assessmentStage:e.assessmentStage})),summary:{enrolledStudents:enrolled.length,evaluatedStudents:new Set(used.filter(a=>pct(a)!==null).map(a=>a.userId)).size,avgExamPercent:average(vals),passRate:ratio(used.filter(a=>a.score!==null && a.score>=a.exam.passingScore).length,vals.length),atRiskCount:atRiskStudents.length,openAppealsCount:ap.filter((a: any)=>['PENDING','IN_REVIEW'].includes(a.status)).length},competencyProfile:profile(used),prePostComparison,atRiskStudents,scoreHistory,appeals:ap};
    if(student) {const {exams,atRiskStudents,...own}=result; return own;} return result;
  };
  route('get','/admin/competency/overview',true,async(req: any,res: any)=>res.json(await overview(req,res)));
  route('get','/my/competency',false,async(req: any,res: any)=>res.json(await overview(req,res,true)));
  route('get','/admin/competency/export',true,async(req: any,res: any)=>{
    const format=text(req.query.format)||'xlsx'; const dataset=text(req.query.dataset)||'competency';if(!['csv','xlsx'].includes(format)||!['competency','item-analysis','at-risk'].includes(dataset)) throw bad(400,'Định dạng hoặc dữ liệu không hợp lệ.');
    let records: any[]; if(dataset==='item-analysis') {const e=await exam(d().prisma,text(req.query.examId),res);if(req.query.courseId && req.query.courseId!==e.courseId) throw bad(403,'Đề không thuộc khóa.');records=(await analysis(e)).items;} else {if(req.query.examId) {const e=await exam(d().prisma,text(req.query.examId),res);if(req.query.courseId && req.query.courseId!==e.courseId) throw bad(403,'Đề không thuộc khóa.');req={...req,query:{...req.query,courseId:e.courseId}};} const o=await overview(req,res);records=dataset==='at-risk'?o.atRiskStudents!:o.competencyProfile;}
    const headers=records.length?Object.keys(records[0]):['Dữ liệu'];const rows=records.map(r=>headers.map(h=>r[h]==null?'':typeof r[h]==='object'?JSON.stringify(r[h]):String(r[h])));
    res.setHeader('Content-Type',format==='csv'?'text/csv; charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition',`attachment; filename="${dataset}.${format}"`);res.send(format==='csv'?writeCsv(headers,rows):writeXlsx(headers,rows,'Competency'));
  });
};
