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
