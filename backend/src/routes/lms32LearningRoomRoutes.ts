import { randomUUID } from 'node:crypto';
import type { Express, Response } from 'express';
import { matchesSearch } from '../utils/searchText.js';
import { parseJson, type Lms3Deps, type Lms3Register } from './lms3Deps.js';

// LMS 3.2 — Wave 1: Smart Learning Room (LR01–LR05).
// Hàm thuần (mergeWatchedRanges, parse*, shapeProgress) được export để unit test và để server.ts tái sử dụng.

export type Range = [number, number];
export type LessonChapterMark = { id: string; timeSec: number; title: string; description?: string };
export type LessonSubtitle = { lang: string; label: string; src: string; isDefault?: boolean };

export const COMPLETION_WATCH_RATIO = 0.85;
export const MIN_PLAYBACK_RATE = 0.5;
export const MAX_PLAYBACK_RATE = 2;
const MAX_JUMP_FLOOR_SEC = 14400;

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Chuẩn hóa một đoạn xem thành [start, end] số nguyên; trả null nếu không hợp lệ. */
export function normalizeInterval(raw: unknown, durationSec?: number | null): Range | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const a = typeof raw[0] === 'string' ? Number(raw[0]) : raw[0];
  const b = typeof raw[1] === 'string' ? Number(raw[1]) : raw[1];
  if (!finite(a) || !finite(b)) return null;
  const start = Math.floor(a);
  let end = Math.floor(b);
  if (start < 0) return null;
  const duration = finite(durationSec) && durationSec > 0 ? Math.floor(durationSec) : 0;
  if (duration > 0) end = Math.min(end, duration);
  if (!(start < end)) return null;
  if (end - start > Math.max(duration, MAX_JUMP_FLOOR_SEC)) return null;
  return [start, end];
}

/**
 * Hợp nhất (union) các đoạn đã xem: mọi đoạn trùng/kề nhau (next.start <= cur.end + 1) gộp làm một.
 * Gửi lặp cùng một đoạn từ nhiều tab không bao giờ làm watchedSeconds tăng thêm.
 */
export function mergeWatchedRanges(existing: unknown, incoming: unknown, durationSec?: number | null): { ranges: Range[]; watchedSeconds: number } {
  const collect = (source: unknown): Range[] => {
    if (!Array.isArray(source)) return [];
    const list = source.length === 2 && !Array.isArray(source[0]) ? [source] : source;
    return list.map((item) => normalizeInterval(item, durationSec)).filter((item): item is Range => item !== null);
  };
  const all = [...collect(existing), ...collect(incoming)].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const ranges: Range[] = [];
  for (const [start, end] of all) {
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1] + 1) last[1] = Math.max(last[1], end);
    else ranges.push([start, end]);
  }
  return { ranges, watchedSeconds: ranges.reduce((sum, [s, e]) => sum + (e - s), 0) };
}

export function parseChapters(raw: string | null | undefined): LessonChapterMark[] {
  const list = parseJson<unknown>(raw, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((item: any) => item && typeof item === 'object' && finite(item.timeSec) && typeof item.title === 'string')
    .map((item: any) => ({
      id: String(item.id ?? ''), timeSec: Math.max(0, Math.floor(item.timeSec)), title: item.title,
      ...(typeof item.description === 'string' && item.description ? { description: item.description } : {}),
    }))
    .sort((a, b) => a.timeSec - b.timeSec);
}

export function parseSubtitles(raw: string | null | undefined): LessonSubtitle[] {
  const list = parseJson<unknown>(raw, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((item: any) => item && typeof item === 'object' && typeof item.src === 'string' && typeof item.lang === 'string')
    .map((item: any) => ({
      lang: item.lang, label: typeof item.label === 'string' ? item.label : item.lang, src: item.src,
      ...(item.isDefault ? { isDefault: true } : {}),
    }));
}

type ProgressRow = {
  status?: string; progress?: number; lastPositionSec?: number; completedAt?: Date | null;
  watchedSeconds?: number; watchedRangesJson?: string; playbackRate?: number; sessionRevision?: number;
  lastHeartbeatAt?: Date | null; lastDeviceLabel?: string;
} & Record<string, unknown>;

/** Hình dạng myProgress chuẩn cho Frontend (giữ trường cũ + trường Wave 1). */
export function shapeProgress(row: ProgressRow | null | undefined) {
  const ranges = row ? parseJson<Range[]>(row.watchedRangesJson, []) : [];
  return {
    status: row?.status ?? 'NOT_STARTED',
    progress: row?.progress ?? 0,
    lastPositionSec: row?.lastPositionSec ?? 0,
    completedAt: row?.completedAt ?? null,
    watchedSeconds: row?.watchedSeconds ?? 0,
    watchedRanges: Array.isArray(ranges) ? ranges : [],
    playbackRate: row?.playbackRate ?? 1,
    sessionRevision: row?.sessionRevision ?? 0,
    lastHeartbeatAt: row?.lastHeartbeatAt ? new Date(row.lastHeartbeatAt).toISOString() : null,
    lastDeviceLabel: row?.lastDeviceLabel ?? '',
  };
}

export const cleanText = (value: unknown) => (typeof value === 'string' ? value.replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim() : '');

const safeSubtitleSrc = (raw: string): string | null => {
  const value = raw.trim();
  if (!value || value.length > 2000 || /[\u0000-\u001F\s\\]/.test(value)) return null;
  if (value.startsWith('/uploads/')) return value.includes('..') || value.includes('//') ? null : value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch { return null; }
};

export function validateMediaMeta(body: any): { chapters?: LessonChapterMark[]; subtitles?: LessonSubtitle[]; error?: string } {
  const out: { chapters?: LessonChapterMark[]; subtitles?: LessonSubtitle[] } = {};
  if (body?.chapters === undefined && body?.subtitles === undefined) return { error: 'Cần gửi chapters hoặc subtitles.' };
  if (body.chapters !== undefined) {
    if (!Array.isArray(body.chapters) || body.chapters.length > 100) return { error: 'Tối đa 100 mốc chương.' };
    const seen = new Set<string>();
    const chapters: LessonChapterMark[] = [];
    for (const item of body.chapters) {
      const timeSec = typeof item?.timeSec === 'string' ? Number(item.timeSec) : item?.timeSec;
      const title = cleanText(item?.title);
      const description = cleanText(item?.description);
      if (!Number.isInteger(timeSec) || timeSec < 0 || timeSec > 864000) return { error: 'timeSec của mốc chương phải là số nguyên >= 0.' };
      if (title.length < 1 || title.length > 150) return { error: 'Tiêu đề mốc chương phải dài 1–150 ký tự.' };
      if (description.length > 500) return { error: 'Mô tả mốc chương tối đa 500 ký tự.' };
      let id = cleanText(item?.id).slice(0, 60);
      if (!id || seen.has(id)) id = `ch-${randomUUID().slice(0, 8)}`;
      seen.add(id);
      chapters.push({ id, timeSec, title, ...(description ? { description } : {}) });
    }
    out.chapters = chapters.sort((a, b) => a.timeSec - b.timeSec);
  }
  if (body.subtitles !== undefined) {
    if (!Array.isArray(body.subtitles) || body.subtitles.length > 10) return { error: 'Tối đa 10 track phụ đề.' };
    const subtitles: LessonSubtitle[] = [];
    let hasDefault = false;
    for (const item of body.subtitles) {
      const lang = cleanText(item?.lang);
      const label = cleanText(item?.label);
      if (lang.length < 2 || lang.length > 12) return { error: 'Mã ngôn ngữ phụ đề phải dài 2–12 ký tự.' };
      if (label.length < 1 || label.length > 60) return { error: 'Nhãn phụ đề phải dài 1–60 ký tự.' };
      const src = typeof item?.src === 'string' ? safeSubtitleSrc(item.src) : null;
      if (!src) return { error: 'Đường dẫn phụ đề chỉ được là URL http(s) hoặc /uploads/... hợp lệ.' };
      const isDefault = item?.isDefault === true && !hasDefault;
      if (isDefault) hasDefault = true;
      subtitles.push({ lang, label, src, ...(isDefault ? { isDefault: true } : {}) });
    }
    out.subtitles = subtitles;
  }
  return out;
}

type NoteInput = { content?: string; timestampSec?: number | null; isBookmark?: boolean; tag?: string };

function validateNote(body: any, partial: boolean): { data?: NoteInput; error?: string } {
  const data: NoteInput = {};
  if (!partial || body?.content !== undefined) {
    const content = cleanText(body?.content);
    if (content.length < 1 || content.length > 2000) return { error: 'Nội dung ghi chú phải dài 1–2000 ký tự.' };
    data.content = content;
  }
  if (body?.timestampSec !== undefined) {
    const raw = body.timestampSec;
    if (raw === null) data.timestampSec = null;
    else if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 864000) data.timestampSec = raw;
    else return { error: 'timestampSec phải là số nguyên >= 0 hoặc null.' };
  }
  if (body?.isBookmark !== undefined) {
    if (typeof body.isBookmark !== 'boolean') return { error: 'isBookmark phải là boolean.' };
    data.isBookmark = body.isBookmark;
  }
  if (body?.tag !== undefined) {
    const tag = cleanText(body.tag);
    if (tag.length > 40) return { error: 'Nhãn ghi chú tối đa 40 ký tự.' };
    data.tag = tag;
  }
  return { data };
}

const noteOrder = (a: { timestampSec: number | null; createdAt: Date }, b: { timestampSec: number | null; createdAt: Date }) => {
  if (a.timestampSec === null && b.timestampSec !== null) return 1;
  if (a.timestampSec !== null && b.timestampSec === null) return -1;
  if (a.timestampSec !== null && b.timestampSec !== null && a.timestampSec !== b.timestampSec) return a.timestampSec - b.timestampSec;
  return b.createdAt.getTime() - a.createdAt.getTime();
};

export const registerLms32LearningRoomRoutes: Lms3Register = (app: Express, depsFn: () => Lms3Deps) => {
  const deps = () => depsFn();

  /** Quyền học: ACTIVE enrollment hoặc quản lý/giảng dạy khóa. Học viên đã bị thu hồi sang GUEST nhận 403. */
  const requireLearn = async (res: Response, courseId: string) => {
    const access = await deps().resolveCourseLearnerAccess(courseId, res.locals.userId);
    if (!access) { res.status(404).json({ error: 'Không tìm thấy khóa học.' }); return null; }
    if (!access.canLearn) {
      res.status(403).json({ code: 'LMS_ACCESS_REQUIRED', error: 'Bạn cần có quyền học khóa này để dùng sổ tay bài giảng.' });
      return null;
    }
    return access;
  };

  const filterNotes = <T extends { content: string; tag: string }>(notes: T[], query: any) => {
    const q = deps().query(query.q).trim();
    return notes.filter((n) => (!q || matchesSearch(q, [n.content, n.tag])));
  };

  app.get('/api/learn/lessons/:lessonId/notes', deps().auth, async (req, res) => {
    try {
      const { prisma, query } = deps();
      const lesson = await prisma.lesson.findUnique({ where: { id: String(req.params.lessonId) }, select: { id: true, courseId: true } });
      if (!lesson) return res.status(404).json({ error: 'Không tìm thấy bài học.' });
      if (!(await requireLearn(res, lesson.courseId))) return;
      const rows = await prisma.lessonNote.findMany({
        where: { userId: res.locals.userId, lessonId: lesson.id, ...(query(req.query.bookmarkedOnly) === 'true' ? { isBookmark: true } : {}) },
      });
      res.json({ notes: filterNotes(rows, req.query).sort(noteOrder) });
    } catch (error) { deps().sendError(res, error); }
  });

  app.get('/api/learn/courses/:courseId/notes', deps().auth, async (req, res) => {
    try {
      const { prisma, query } = deps();
      const courseId = String(req.params.courseId);
      if (!(await requireLearn(res, courseId))) return;
      const rows = await prisma.lessonNote.findMany({
        where: { userId: res.locals.userId, courseId, ...(query(req.query.bookmarkedOnly) === 'true' ? { isBookmark: true } : {}) },
        include: { lesson: { select: { id: true, title: true, orderNo: true } } },
      });
      const notes = filterNotes(rows, req.query).sort((a, b) => a.lesson.orderNo - b.lesson.orderNo || noteOrder(a, b));
      res.json({ notes });
    } catch (error) { deps().sendError(res, error); }
  });

  app.post('/api/learn/lessons/:lessonId/notes', deps().auth, async (req, res) => {
    try {
      const { prisma } = deps();
      const lesson = await prisma.lesson.findUnique({ where: { id: String(req.params.lessonId) }, select: { id: true, courseId: true } });
      if (!lesson) return res.status(404).json({ error: 'Không tìm thấy bài học.' });
      if (!(await requireLearn(res, lesson.courseId))) return;
      const { data, error } = validateNote(req.body, false);
      if (!data) return res.status(400).json({ error });
      const note = await prisma.lessonNote.create({
        data: {
          userId: res.locals.userId, courseId: lesson.courseId, lessonId: lesson.id,
          content: data.content!, timestampSec: data.timestampSec ?? null, isBookmark: data.isBookmark ?? false, tag: data.tag ?? '',
        },
      });
      res.status(201).json({ success: true, note });
    } catch (error) { deps().sendError(res, error); }
  });

  app.put('/api/learn/notes/:noteId', deps().auth, async (req, res) => {
    try {
      const { prisma } = deps();
      const note = await prisma.lessonNote.findUnique({ where: { id: String(req.params.noteId) } });
      if (!note || note.userId !== res.locals.userId) return res.status(404).json({ error: 'Không tìm thấy ghi chú.' });
      if (!(await requireLearn(res, note.courseId))) return;
      const { data, error } = validateNote(req.body, true);
      if (!data) return res.status(400).json({ error });
      const updated = await prisma.lessonNote.update({ where: { id: note.id }, data });
      res.json({ success: true, note: updated });
    } catch (error) { deps().sendError(res, error); }
  });

  app.delete('/api/learn/notes/:noteId', deps().auth, async (req, res) => {
    try {
      const { prisma } = deps();
      const note = await prisma.lessonNote.findUnique({ where: { id: String(req.params.noteId) } });
      if (!note || note.userId !== res.locals.userId) return res.status(404).json({ error: 'Không tìm thấy ghi chú.' });
      if (!(await requireLearn(res, note.courseId))) return;
      await prisma.lessonNote.delete({ where: { id: note.id } });
      res.json({ success: true });
    } catch (error) { deps().sendError(res, error); }
  });

  app.put('/api/admin/lessons/:lessonId/media-meta', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma, assertCourseManageAccess } = deps();
      const lesson = await prisma.lesson.findUnique({ where: { id: String(req.params.lessonId) } });
      if (!lesson) return res.status(404).json({ error: 'Không tìm thấy bài học.' });
      await assertCourseManageAccess(lesson.courseId, res.locals);
      const parsed = validateMediaMeta(req.body);
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      const saved = await prisma.lesson.update({
        where: { id: lesson.id },
        data: {
          ...(parsed.chapters ? { chaptersJson: JSON.stringify(parsed.chapters) } : {}),
          ...(parsed.subtitles ? { subtitlesJson: JSON.stringify(parsed.subtitles) } : {}),
        },
      });
      res.json({ success: true, lesson: { id: saved.id, chapters: parseChapters(saved.chaptersJson), subtitles: parseSubtitles(saved.subtitlesJson) } });
    } catch (error) { deps().sendError(res, error); }
  });
};
