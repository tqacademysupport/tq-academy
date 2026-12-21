# LMS 3.2 — Wave 1: Smart Learning Room — Hợp đồng API (LR01–LR05)

Tương thích ngược 100% với LMS 3.0/3.1: mọi trường cũ được giữ nguyên, chỉ **bổ sung**. Mọi endpoint cần `Authorization: Bearer <JWT>` (thiếu → `401`).

Mã lỗi chung: `400` dữ liệu sai · `401` chưa đăng nhập · `403` không có quyền học/quản lý (học viên bị thu hồi mềm → Khách nhận `403`, riêng `PUT progress` kèm `code: "LMS_ACCESS_REQUIRED"`) · `404` không tồn tại (ghi chú của người khác cũng trả `404`, không lộ sự tồn tại).

## 1. Endpoint hiện có được nâng cấp

### `GET /api/learn/courses/:courseId`
Quyền: ACTIVE enrollment, hoặc admin/giảng viên phụ trách/giảng dạy khóa.

Mỗi `lesson` (trong `chapters[].lessons` và `ungroupedLessons`) có thêm:

| Trường | Kiểu |
|---|---|
| `chapters` | `{ id, timeSec, title, description? }[]` sắp xếp tăng theo `timeSec` |
| `subtitles` | `{ lang, label, src, isDefault? }[]` |
| `noteCount`, `bookmarkCount` | số ghi chú / bookmark của chính người dùng |
| `myProgress` | `status, progress, lastPositionSec, completedAt` + `watchedSeconds`, `watchedRanges: [number, number][]`, `playbackRate` (mặc định 1), `sessionRevision`, `lastHeartbeatAt: string \| null`, `lastDeviceLabel` |

Root có thêm:
- `courseAssignments`: bài tập đã công bố của lớp học viên đang theo học thuộc đúng `courseId`: `{ id, title, description, dueAt, maxScore, scheduleId, scheduleCode, scheduleName, submissionStatus, mySubmission: { id, status, score, maxScore, submittedAt } | null }`. Chưa xếp lớp hoặc khóa `SELF_PACED` → `[]`.
- `completionRule`: JSON đã parse của `Course.completionRule` hoặc `null`.
- `stats`: `totalLessons, completedLessons, percent` + `totalWatchedSeconds`, `totalNotes`.

### `GET /api/learn/lessons/:lessonId`
`lesson` có thêm `chapters`, `subtitles` (đã parse); `myProgress` có đầy đủ trường như trên.

### `PUT /api/learn/lessons/:lessonId/progress`
Yêu cầu `enrollment.accessStatus === 'ACTIVE'`, nếu không → `403 { code: "LMS_ACCESS_REQUIRED" }`.

Body (mọi trường tùy chọn):
```json
{ "completed": true, "progress": 0, "lastPositionSec": 0,
  "watchedInterval": [0, 60], "watchedIntervals": [[0, 60], [60, 90]],
  "durationSec": 600, "playbackRate": 1.5, "deviceLabel": "Desktop", "clientSentAt": "ISO" }
```
Quy tắc:
- **Hợp nhất đoạn xem** (`mergeWatchedRanges`): chỉ nhận đoạn `0 <= start < end`, kẹp `end <= durationSec`, bỏ đoạn âm/NaN/dài hơn `max(durationSec, 14400)`. Gộp đoạn trùng/kề (`next.start <= cur.end + 1`). `watchedSeconds = Σ(end − start)`. 3 tab cùng gửi `[0,60]` → `[[0,60]]`, `watchedSeconds = 60`.
- **Hoàn thành**: nếu có `durationSec > 0` (hoặc `videoDurationSec` của bài khi có đoạn xem) và `completed` không phải `true`: `progress = min(99, round(watched/duration·100))`; chỉ `COMPLETED` (progress 100) khi `watched/duration >= 0.85`. Tua tới cuối mà chưa xem đủ vẫn `IN_PROGRESS`. Bài đã `COMPLETED` không bị hạ trạng thái.
- Không gửi đoạn xem/`durationSec` (kiểu cũ `{ completed: true }`, `{ progress: 100 }`) → hành vi cũ.
- `playbackRate` hợp lệ trong `[0.5, 2]` mới được lưu, ngoài khoảng giữ giá trị cũ. `deviceLabel` tối đa 80 ký tự.
- Mỗi lần lưu: `sessionRevision + 1` (khóa lạc quan, tự thử lại khi nhiều tab ghi đồng thời), `lastHeartbeatAt = now`.
- Response: `{ success: true, progress: { ...LessonProgress, watchedRanges } }`.

## 2. Endpoint mới — Sổ tay cá nhân (LR03)
Quyền: ACTIVE enrollment hoặc quản lý/giảng dạy khóa. Chỉ thao tác trên ghi chú của chính mình.

| Method & path | Mô tả |
|---|---|
| `GET /api/learn/lessons/:lessonId/notes?q=&bookmarkedOnly=true` | `{ notes }` của bài. `q` tìm không dấu/không phân biệt hoa thường trên `content` + `tag`. Sắp xếp `timestampSec` tăng (null cuối), rồi `createdAt` giảm. |
| `GET /api/learn/courses/:courseId/notes?q=&bookmarkedOnly=true` | `{ notes }` toàn khóa, mỗi ghi chú kèm `lesson: { id, title, orderNo }`. |
| `POST /api/learn/lessons/:lessonId/notes` | Body `{ content (1..2000), timestampSec? (int >= 0 \| null), isBookmark?, tag? (<=40) }` → `201 { success, note }`. HTML bị loại bỏ. |
| `PUT /api/learn/notes/:noteId` | Sửa từng phần các trường trên → `{ success, note }`. Ghi chú người khác → `404`. |
| `DELETE /api/learn/notes/:noteId` | → `{ success: true }`. |

`note`: `{ id, userId, courseId, lessonId, timestampSec, content, isBookmark, tag, createdAt, updatedAt }`.

## 3. Mốc chương & phụ đề (LR01)
`PUT /api/admin/lessons/:lessonId/media-meta` — admin hoặc giảng viên phụ trách khóa (giảng viên khóa khác → `403`).

Body: `{ chapters?: [{ id?, timeSec, title, description? }], subtitles?: [{ lang, label, src, isDefault? }] }` (phải có ít nhất một trong hai; trường vắng mặt giữ nguyên).
- `chapters`: tối đa 100; `timeSec` nguyên `>= 0`; `title` 1..150; `description` <= 500; tự gán `id` nếu thiếu/trùng; sắp xếp tăng theo `timeSec`.
- `subtitles`: tối đa 10; `lang` 2..12; `label` 1..60; `src` chỉ `http://`, `https://` hoặc `/uploads/...` (chặn `javascript:`, `data:`, `vbscript:`, `..`, `//`); tối đa một `isDefault`.
- Vi phạm → `400 { error }`. Thành công: `{ success: true, lesson: { id, chapters, subtitles } }`.

## 4. Học liệu liên kết (LR04)
Không thêm endpoint: tài liệu bài học nằm trong `lesson.studyDocuments`, bài tập/`completionRule` trong `GET /api/learn/courses/:courseId`, hỏi đáp gắn bài học dùng `GET/POST /api/discussions` với `lessonId`.

## 5. Thu hồi mềm (LR05)
Học viên bị chuyển sang `GUEST` (enrollment `REVOKED`): mọi endpoint ở trên trả `403`. Dữ liệu `LessonNote`, `LessonProgress` (`watchedSeconds`, `watchedRanges`, `lastPositionSec`) được giữ nguyên và hiển thị lại đầy đủ khi cấp khóa lại.

## 6. Kiểm thử
`npm run test:lms32:w1` (backend). Mã nguồn: `backend/src/routes/lms32LearningRoomRoutes.ts`, nâng cấp trong `backend/src/server.ts`.

---

# LMS 3.2 — Wave 2: Interactive Lesson Builder — Hợp đồng API (LB01–LB05)

Tương thích ngược: mọi trường/endpoint cũ giữ nguyên, chỉ **bổ sung**. Bài giảng cũ (`publishedVersion = 0` hoặc `publishedBlocks = []`) vẫn học bình thường bằng `content`/`videoUrl`. Mọi endpoint cần `Authorization: Bearer <JWT>` (thiếu → `401`).

Mã lỗi: `400` dữ liệu sai/độc hại (kèm `validationErrors`) · `403` không phải `ADMIN` hoặc `INSTRUCTOR` phụ trách đúng khóa (học viên, giảng viên khóa khác); runtime: học viên bị thu hồi → `403 { code: "LMS_ACCESS_REQUIRED" }` · `404` không tồn tại · `409` hết lượt/đã đúng.

## 1. Khối nội dung chuẩn
Mỗi khối: `{ id: string, type: BlockType, order: number, data: object }`. Server tự sinh `id` nếu thiếu/trùng và đánh lại `order` = 0..n-1 theo thứ tự gửi. Tối đa 200 khối/bài. Khóa `data` lạ bị bỏ.

| type | data |
|---|---|
| `HEADING` | `{ level: 1\|2\|3, text, subtitle? }` |
| `RICH_TEXT` | `{ html }` — làm sạch phía server: chỉ giữ `p, br, strong, b, em, i, u, s, ul, ol, li, blockquote, code, pre, h3, h4, span, a[href]`; bỏ `script/style/iframe/object/svg`, mọi `on*`, URL `javascript:`/`data:`/`vbscript:`; `<a>` được thêm `rel="noopener noreferrer nofollow"` |
| `IMAGE` | `{ url, alt, caption?, width?: 'full'\|'wide'\|'center' }` |
| `VIDEO` | `{ url, title?, durationSec?, caption? }` |
| `ATTACHMENT` | `{ title, url, fileType?, sizeBytes?, mimeType?, documentId? }` — `fileType` ∈ PDF/DOC/DOCX/PPT/PPTX/XLS/XLSX/ZIP/PNG/JPG/MP4/VTT/LINK; `sizeBytes <= 52428800`; cấm `.exe .bat .sh .js .html` (và cmd/msi/ps1/svg...); `documentId` phải thuộc cùng khóa |
| `TABLE` | `{ caption?, headers: string[], rows: string[][] }` — HTML trong ô bị gỡ, hàng được đệm/cắt theo số cột |
| `CALLOUT` | `{ tone: 'INFO'\|'TIP'\|'WARNING'\|'DANGER', title, text }` |
| `EXAMPLE` | `{ title, scenario, codeOrSteps, language?, takeaway? }` — `codeOrSteps` là văn bản thuần, FE phải render dạng text |
| `QUICK_CHECK` | `{ question, kind: 'SINGLE_CHOICE'\|'MULTI_CHOICE'\|'TRUE_FALSE'\|'SHORT_ANSWER', options?: {id,label}[], correctOptionIds?, acceptedAnswers?, explanation?, points?=1, maxAttempts?=3 (0 = không giới hạn), sourceQuestionId? }`. `TRUE_FALSE` tự có `options` `true`/`false` nếu bỏ trống |
| `ASSIGNMENT` | `{ title, instructions, assignmentId?, dueHint?, submissionNote? }` — `assignmentId` phải thuộc cùng khóa |

URL hợp lệ: `https://`, `http://` hoặc `/uploads/...` (không chứa `..`, `//`, khoảng trắng). Lưu nháp **cho phép thiếu dữ liệu** (bài đang soạn dở) nhưng URL không rỗng mà độc hại, loại khối sai, tệp cấm/quá 50MB → `400`.

## 2. Admin / Giảng viên phụ trách (Nhóm A)
| Endpoint | Mô tả |
|---|---|
| `GET /api/admin/lessons/:lessonId/builder` | `{ lesson:{id,courseId,chapterId,title,summary,content,videoUrl,status,currentVersion,publishedVersion,builderUpdatedAt,courseTitle}, draftBlocks, publishedBlocks, hasUnpublishedChanges, versionsCount, courseAssignments, courseDocuments }` |
| `PUT .../builder` | Body `{ title?, summary?, blocks }` → lưu `draftBlocksJson` + `builderUpdatedAt`, **không** đụng bản công bố. Trả `{ lesson, draftBlocks, hasUnpublishedChanges }` |
| `GET .../preview` | `{ lesson, previewBlocks, quickCheckState:{}, publishIssues }` — bản nháp như học viên thấy (đáp án Quick Check đã ẩn), không ghi DB |
| `POST .../publish` | Body `{ changeNote? }`. Lỗi → `400 { error, validationErrors:[{blockId,index,type,message}] }` (bài rỗng, `HEADING` rỗng, `IMAGE/VIDEO/ATTACHMENT` thiếu URL, `TABLE` thiếu cột, `QUICK_CHECK` thiếu đáp án đúng...). Thành công (một `$transaction`): sao nháp → bản công bố, `status=PUBLISHED`, `versionNo = max(currentVersion, publishedVersion+1)` (và luôn lớn hơn mọi version đã có), tạo `LessonVersion(PUBLISHED)`. Trả `{ lesson, version, publishedBlocks, hasUnpublishedChanges:false }`. Không xóa/sửa `LessonProgress`, `AssignmentSubmission` |
| `GET .../versions` | `{ versions:[{id,versionNo,title,summary,status,changeNote,createdById,createdByName,createdAt,blocksCount,blocks,isPublished}], currentVersion, publishedVersion }` giảm dần theo `versionNo` |
| `POST .../versions/:versionId/restore` | Body `{ publishNow?, changeNote? }` → chép `blocksJson` về nháp (và bản công bố nếu `publishNow:true`, khi đó phải qua kiểm tra công bố), tạo `LessonVersion(status:'RESTORED')` với `versionNo` mới; lịch sử cũ giữ nguyên |
| `POST .../duplicate` | Tạo bài cùng khóa/chương: `title + ' (Bản sao)'`, `DRAFT`, `orderNo` kế tiếp, sao nháp, `publishedBlocksJson='[]'`, `publishedVersion=0`, `currentVersion=1`. `201 { lesson, draftBlocks }` |
| `POST .../import-legacy` | Body `{ legacyText?, replace? }` → thêm `HEADING` + `VIDEO` (từ `videoUrl`) + `RICH_TEXT` (từ `content`, và `legacyText`) vào nháp (mặc định **nối thêm**, `replace:true` để thay). Giữ nguyên cột `content`/`videoUrl`. Không có gì để nhập → `400` |
| `GET /api/admin/lesson-templates?courseId=&q=` | `{ templates:[{id,title,description,category,isSystem,courseId,createdById,createdAt,blocks}] }`: ≥3 mẫu hệ thống (`id` dạng `system:*`) + mẫu của khóa (đúng quyền) + mẫu trung tâm (do ADMIN lưu, không gắn khóa) + mẫu riêng của người gọi. `courseId` phải là khóa mình quản lý |
| `POST /api/admin/lesson-templates` | Body `{ title, description?, category?, courseId?, blocks }` → `201 { template }`. Không có `courseId`: ADMIN = mẫu trung tâm; giảng viên = mẫu riêng. Tham chiếu `assignmentId/documentId/sourceQuestionId` bị gỡ để dùng lại được |
| `DELETE /api/admin/lesson-templates/:templateId` | ADMIN, hoặc giảng viên phụ trách khóa của mẫu, hoặc người tạo mẫu riêng. Mẫu hệ thống → `403` |
| `GET .../reusable-questions?q=` | `{ questions:[{id,bankKey,type,prompt,explanation,difficulty,answerKey,courseId,options:[{id,content,isCorrect,orderNo}], quickCheck}] }` — chỉ câu `PUBLISHED`/`ACTIVE` chưa lưu trữ thuộc đúng khóa (ADMIN thấy thêm kho chung không gắn khóa). `quickCheck` là khối `data` dựng sẵn (null với `ESSAY/PRACTICAL`) để chèn nhanh |

## 3. Runtime học viên (Nhóm B)
### `GET /api/learn/courses/:courseId` và `GET /api/learn/lessons/:lessonId`
Mỗi bài giảng có thêm: `publishedVersion`, `publishedBlocks`, `quickCheckState` (với `/learn/lessons/:id` các trường này có cả ở gốc phản hồi và trong `lesson`). Các cột thô `draftBlocksJson`/`publishedBlocksJson` **không còn** trả về.
- `publishedVersion === 0` hoặc không có khối → `publishedBlocks: []`, `quickCheckState: {}`: FE dùng `content`/`videoUrl` như cũ.
- `QUICK_CHECK` trong `publishedBlocks` **không có** `correctOptionIds`, `acceptedAnswers`, `explanation` cho tới khi học viên làm đúng hoặc hết lượt.
- `quickCheckState[blockId] = { attemptsUsed, maxAttempts, canRetry, latestAttempt:{attemptNo,isCorrect,score,maxScore,answer,answeredAt}|null, revealedExplanation?, revealedCorrectOptionIds?, revealedAcceptedAnswers? }` (các trường `revealed*` chỉ có khi đã đúng/hết lượt).

### `POST /api/learn/lessons/:lessonId/quick-checks/:blockId/submit`
Cần quyền học `ACTIVE` (thu hồi → `403 LMS_ACCESS_REQUIRED`). Body theo dạng khối:
- `SINGLE_CHOICE`/`TRUE_FALSE`: `{ selectedOptionIds: [id] }` (`TRUE_FALSE` cũng nhận `{ value: boolean }`)
- `MULTI_CHOICE`: `{ selectedOptionIds: [id, ...] }` — đúng khi trùng khớp tuyệt đối tập đáp án đúng
- `SHORT_ANSWER`: `{ answerText }` — so khớp không phân biệt hoa/thường, gộp khoảng trắng thừa với `acceptedAnswers`

Phản hồi `200`: `{ attempt:{id,attemptNo,isCorrect,score,maxScore,answeredAt}, isCorrect, score, maxScore, attemptsUsed, maxAttempts, canRetry, explanation, correctOptionIds, acceptedAnswers }`. Ba trường cuối là `null` cho tới khi đúng/hết lượt. Lỗi: `400` đáp án rỗng/không hợp lệ · `404` không có khối Quick Check đó trong bản **đã công bố** · `409` (`ALREADY_SOLVED` | `ATTEMPTS_EXHAUSTED`). Chỉ ghi `LessonQuickCheckAttempt`; **không** ghi `ExamAttempt`/`AttemptAnswer`/Gradebook.

## 4. Kiểm thử
`npm run test:lms32:w2` (backend). Mã nguồn: `backend/src/routes/lms32LessonBuilderRoutes.ts`, nâng cấp `/api/learn/*` trong `backend/src/server.ts`.

---

# LMS 3.2 — Wave 3: Live Teaching Cockpit — Hợp đồng API (TC01–TC05)
Mã nguồn: `backend/src/routes/lms32TeachingCockpitRoutes.ts` (đăng ký trong `server.ts`). Kiểm thử: `npm run test:lms32:w3`.
**Phân quyền:** mọi `/api/instructor/cockpit/*` yêu cầu `ADMIN` hoặc giảng viên phụ trách đúng lớp (qua `getManagedSchedule`); giảng viên lớp/khóa khác và học viên → `403`. API `/api/learn/*` chỉ cho học viên `Enrollment ACTIVE` được trung tâm xếp vào **đúng lớp** (sai lớp/thu hồi → `403 { code:'LMS_ACCESS_REQUIRED' }`). Điểm danh **luôn thủ công** — không có tự động từ Google Meet; mỗi thay đổi ghi `AttendanceAuditLog`. Chuỗi nhập vào đã được làm sạch HTML. Không đổi quy tắc trung tâm xếp lớp; tái sử dụng `SessionAttendance`, `ClassAssignment`, `AssignmentSubmission`.

## 1. TC01 — `GET /api/instructor/cockpit/:scheduleId?sessionDate=YYYY-MM-DD`
`sessionDate` mặc định là hôm nay (Asia/Ho_Chi_Minh); sai định dạng → `400`. Trả:
`{ schedule:{id,courseId,courseTitle,name,code,days,time,room,meetLink,instructorName,teacherId,status,isPublished,startDate,endDate,maxStudents}, sessionDate, sessionInfo|null, availableSessionDates:[{sessionDate,sessionNumber,title,status}], roster, attendanceSummary, attendanceAuditLogs, lessonPlanTopics, sessionNote, polls, assignments, gradingQueue, atRiskStudents }`
- `roster[]`: `{ userId,name,email,studentCode,enrollmentId, attendance:{status:'PRESENT'|'LATE'|'EXCUSED'|'ABSENT'|'UNMARKED',note,updatedAt}, attendanceRate, absentCount, pendingAssignments, avgScore|null, atRisk, atRiskReasons[] }` — chỉ học viên `ACTIVE` thuộc lớp (`registeredScheduleId`/`registeredScheduleIds`). `atRisk` khi `attendanceRate<75` (có ≥1 buổi đã điểm danh) hoặc `absentCount>=2` hoặc `pendingAssignments>=2` hoặc `avgScore<5` (thang 10).
- `attendanceSummary`: `{ total, present, late, excused, absent, unmarked, attendanceRate }` — `(present+late)/(present+late+excused+absent)*100`, làm tròn 1 chữ số; `0` nếu chưa điểm danh.
- `attendanceAuditLogs`: 30 dòng gần nhất `{id,userId,studentName,previousStatus,newStatus,previousNote,newNote,changedByName,createdAt}`.
- `lessonPlanTopics`: `{id,chapterTitle,title,orderNo,durationMinutes,status}` theo chương/bài.
- `sessionNote`: `{ id|null, sessionDate, lessonPlanNotes, teachingNotes, summaryNotes, completedTopicIds[], sharedWithStudents, archivedAt, updatedAt }` (chưa có → `id:null`, chuỗi rỗng).
- `polls[]`: giảm dần theo `createdAt`; `{ id,type,prompt,options:[{id,label}],correctOptionIds,allowMultiple,status,createdAt,closedAt, stats:{totalResponses,responseRate,correctCount,optionCounts,textResponses:[{userId,studentName,textResponse,submittedAt}]} }`.
- `assignments[]`: `{ id,title,dueAt,status,isPublished,rubricId,maxScore,submittedCount,gradedCount,pendingCount }`.
- `gradingQueue[]`: bài chưa chấm/nháp (chưa chấm trước, nháp sau) `{ submissionId,assignmentId,assignmentTitle,maxScore,rubricId,userId,studentName,studentEmail,status,isDraftGrade,score,feedback,version,submittedAt }`.
- `atRiskStudents[]`: `{ userId,name,email,studentCode,attendanceRate,absentCount,pendingAssignments,avgScore,reasons[] }`.

## 2. TC02 — Điểm danh & ghi chú
### `PUT /api/instructor/cockpit/:scheduleId/attendance`
Body `{ sessionDate, entries:[{ userId, status:'PRESENT'|'LATE'|'EXCUSED'|'ABSENT', note? }] }` (1–500 dòng). `400`: sai ngày/status, hoặc có `userId` không phải học viên `ACTIVE` của lớp. Trong một `$transaction`: upsert `SessionAttendance` (`markedById`) + ghi `AttendanceAuditLog` (`changedById`, `changedByName`) **chỉ khi mới chấm hoặc đổi `status`/`note`**. Trả `{ success:true, updatedCount (số dòng thực sự thay đổi), attendanceSummary, attendanceAuditLogs }`.
### `PUT /api/instructor/cockpit/:scheduleId/notes`
Body `{ sessionDate, lessonPlanNotes?, teachingNotes?, summaryNotes?, completedTopicIds?:string[] (phải thuộc khóa), sharedWithStudents?:boolean, archive?:boolean }`. Chỉ cập nhật trường được gửi; `archive:true` → `archivedAt=now`, `false` → `null`. Trả `{ success:true, sessionNote }`.

## 3. TC03 — Poll / câu hỏi nhanh
- `POST /api/instructor/cockpit/:scheduleId/polls` — body `{ sessionDate, type:'QUICK_QUESTION'|'POLL'|'KNOWLEDGE_CHECK'|'FEEDBACK', prompt, options?:[{id?,label}], correctOptionIds?, allowMultiple? }`. `POLL`/`KNOWLEDGE_CHECK` cần ≥2 lựa chọn; `KNOWLEDGE_CHECK` cần ≥1 đáp án đúng nằm trong lựa chọn. `201 { poll }`.
- `PATCH /api/instructor/cockpit/polls/:pollId/status` — `{ status:'OPEN'|'CLOSED' }` → cập nhật `closedAt`, trả `{ poll }` (giảng viên lớp của poll, khác → `403`).
- `GET /api/learn/schedules/:scheduleId/polls?sessionDate=` → `{ polls:[{...poll, correctOptionIds, myResponse:{selectedOptionIds,textResponse,isCorrect,submittedAt}|null, stats:{totalResponses,responseRate,optionCounts}}] }`. `correctOptionIds` bị ẩn (`[]`) khi `KNOWLEDGE_CHECK` còn `OPEN` và học viên chưa trả lời. **Không** có danh tính/`textResponses` của học viên khác.
- `POST /api/learn/polls/:pollId/respond` — body `{ selectedOptionIds?, textResponse? }`; poll `CLOSED` → `409 { code:'POLL_CLOSED' }`; lựa chọn sai/nhiều đáp án khi không `allowMultiple`/rỗng → `400`. Upsert 1 phản hồi/học viên, tự chấm `isCorrect` cho `KNOWLEDGE_CHECK`. Trả `{ response, isCorrect, stats }`.

## 4. TC04 — Kho nhận xét mẫu Rubric (`ADMIN`/`INSTRUCTOR`)
- `GET /api/admin/rubric-comments?courseId=&q=` → `{ comments, starterComments }` — mẫu của khóa mình quản lý + mẫu chung (`courseId=null`) + mẫu do mình tạo (ADMIN thấy tất cả); `courseId` phải là khóa mình quản lý (khác → `403`); tìm không dấu theo `tag`/`content`; sắp `usageCount DESC, updatedAt DESC`; `starterComments` = 5 mẫu chuẩn `{tag,content}`.
- `POST /api/admin/rubric-comments` — `{ courseId?, tag?, content }` → `201 { comment }` (`tag` mặc định `Chung`; có `courseId` phải quản lý khóa đó).
- `DELETE /api/admin/rubric-comments/:id` — ADMIN hoặc người tạo, khác → `403`. `{ success:true }`.
- `POST /api/admin/rubric-comments/:id/use` — `usageCount + 1`, `{ comment }` (mẫu ngoài phạm vi nhìn thấy → `403`).

## 5. TC05 — Báo cáo tổng kết buổi giảng
- `GET /api/instructor/cockpit/:scheduleId/report?sessionDate=` → `{ schedule, sessionDate, generatedAt, attendanceSummary, rosterAttendance:[{userId,name,studentCode,status,note}], contentCompletion:{completedCount,totalCount,percent,completedTopics}, interactionSummary:{totalPolls,totalResponses,avgParticipationRate,polls}, atRiskStudents:[{userId,name,reasons}], assignments, sessionNote }`. Chỉ đọc, không ghi DB.
- `GET /api/learn/schedules/:scheduleId/session-report?sessionDate=` — học viên `ACTIVE` đúng lớp; chưa `sharedWithStudents` → `404` (`Báo cáo buổi học chưa được giảng viên chia sẻ`). Bản rút gọn: `{ schedule:{id,courseTitle,name,code,room,time}, sessionDate, sessionInfo|null, completedTopics:[{id,chapterTitle,title}], summaryNotes, assignments:[{id,title,dueAt,maxScore}], myAttendance:{status,note} }` — **không** chứa điểm danh, rủi ro hay ghi chú nội bộ (`lessonPlanNotes`/`teachingNotes`) của người khác.

## 6. Kiểm thử Wave 3
`npm run test:lms32:w3` bao phủ TC01–TC05: 403 giảng viên lớp khác & học viên, 403/`LMS_ACCESS_REQUIRED` học viên ngoài lớp/thu hồi, audit log điểm danh, poll 4 loại + đóng poll `409`, comment bank CRUD + `usageCount`, chia sẻ/ẩn báo cáo không lộ dữ liệu học viên khác.
