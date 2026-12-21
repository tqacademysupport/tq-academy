import { randomUUID } from 'node:crypto';
import type { Express, Response } from 'express';
import { matchesSearch } from '../utils/searchText.js';
import { parseJson, type Lms3Deps, type Lms3Register } from './lms3Deps.js';

// LMS 3.2 — Wave 2: Interactive Lesson Builder (LB01–LB05).
// Các hàm thuần (sanitizeRichHtml, validateAndSanitizeBlocks, validateBlocksForPublish, stripQuickCheckSecrets, gradeQuickCheck)
// được export để unit test và để server.ts tái sử dụng.

export const BLOCK_TYPES = ['HEADING', 'RICH_TEXT', 'IMAGE', 'VIDEO', 'ATTACHMENT', 'TABLE', 'CALLOUT', 'EXAMPLE', 'QUICK_CHECK', 'ASSIGNMENT'] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];
export type LessonBlock = { id: string; type: BlockType; order: number; data: Record<string, any> };
export type BlockIssue = { blockId: string; index: number; type: string; message: string };

export const MAX_BLOCKS = 200;
export const MAX_ATTACHMENT_BYTES = 52_428_800;
const QUICK_CHECK_KINDS = ['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE', 'SHORT_ANSWER'] as const;
const DEFAULT_MAX_ATTEMPTS = 3;
const ALLOWED_FILE_TYPES = new Set(['PDF', 'DOC', 'DOCX', 'PPT', 'PPTX', 'XLS', 'XLSX', 'ZIP', 'PNG', 'JPG', 'MP4', 'VTT', 'LINK']);
const FORBIDDEN_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'com', 'sh', 'js', 'mjs', 'html', 'htm', 'msi', 'ps1', 'vbs', 'jar', 'scr', 'svg', 'php']);
const FORBIDDEN_MIME = /(x-msdownload|x-sh|x-msdos-program|text\/html|javascript|x-httpd-php|svg\+xml|java-archive)/i;
const ALLOWED_TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'h3', 'h4', 'span', 'a']);
const VOID_TAGS = new Set(['br']);
const DROP_WITH_CONTENT = 'script|style|iframe|object|svg|embed|noscript|template|math|frame|frameset|applet|link|meta|head|title';

const str = (value: unknown) => (typeof value === 'string' ? value : '');

/** Gỡ thẻ HTML và ký tự điều khiển; dùng cho mọi trường văn bản thuần. */
export const cleanText = (value: unknown, max = 5000): string => {
  if (typeof value !== 'string') return '';
  let out = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  for (let i = 0; i < 4; i += 1) {
    const next = out.replace(new RegExp(`<(${DROP_WITH_CONTENT})\\b[\\s\\S]*?(</\\1\\s*>|$)`, 'gi'), '').replace(/<!--[\s\S]*?(-->|$)/g, '').replace(/<[^>]*>/g, '');
    if (next === out) break;
    out = next;
  }
  return out.replace(/</g, '').trim().slice(0, max);
};

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const decodeEntities = (value: string) => value
  .replace(/&#x([0-9a-f]+);?/gi, (_m, h) => { const n = parseInt(h, 16); return Number.isFinite(n) && n < 0x110000 ? String.fromCodePoint(n) : ''; })
  .replace(/&#(\d+);?/g, (_m, d) => { const n = parseInt(d, 10); return Number.isFinite(n) && n < 0x110000 ? String.fromCodePoint(n) : ''; })
  .replace(/&colon;/gi, ':').replace(/&tab;/gi, '\t').replace(/&newline;/gi, '\n').replace(/&amp;/gi, '&');

/** URL an toàn: https://, http:// hoặc /uploads/... (không chứa ".."). Trả null nếu không hợp lệ. */
export function safeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > 2000 || /[\u0000-\u001F\s\\<>"'`]/.test(value)) return null;
  if (value.startsWith('/uploads/')) return value.includes('..') || value.includes('//') ? null : value;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname ? url.toString() : null;
  } catch { return null; }
}

function safeHref(raw: string): string | null {
  const decoded = decodeEntities(raw).replace(/[\u0000-\u0020\u007F-\u009F]/g, '');
  if (!decoded || decoded.length > 2000) return null;
  if (decoded.startsWith('#')) return decoded;
  if (/^mailto:[^\s<>"']+$/i.test(decoded)) return decoded;
  if (decoded.startsWith('/') && !decoded.startsWith('//') && !decoded.includes('\\')) return decoded.includes('..') ? null : decoded;
  return safeUrl(decoded);
}

/** Làm sạch HTML nghiêm ngặt: chỉ giữ các thẻ trong danh sách trắng, thuộc tính duy nhất được giữ là a[href] an toàn. */
export function sanitizeRichHtml(input: unknown, maxLength = 100_000): string {
  let html = str(input).slice(0, maxLength * 2).replace(/\u0000/g, '');
  for (let i = 0; i < 6; i += 1) {
    const next = html
      .replace(/<!--[\s\S]*?(-->|$)/g, '')
      .replace(new RegExp(`<(${DROP_WITH_CONTENT})\\b[\\s\\S]*?(</\\1\\s*>|$)`, 'gi'), '');
    if (next === html) break;
    html = next;
  }
  const tag = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let out = '';
  let last = 0;
  const open: string[] = [];
  const text = (chunk: string) => chunk.replace(/<!?[^>]*$/g, '').replace(/&(?!(?:[a-zA-Z]{2,8}|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    out += text(html.slice(last, m.index));
    last = m.index + m[0].length;
    const closing = m[1] === '/';
    const name = m[2].toLowerCase();
    if (!ALLOWED_TAGS.has(name)) continue;
    if (closing) {
      const at = open.lastIndexOf(name);
      if (at === -1) continue;
      while (open.length > at) out += `</${open.pop()}>`;
      continue;
    }
    if (name === 'a') {
      const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[3]);
      const safe = href ? safeHref(href[1] ?? href[2] ?? href[3] ?? '') : null;
      out += safe ? `<a href="${escapeHtml(safe)}" rel="noopener noreferrer nofollow">` : '<a>';
    } else {
      out += `<${name}>`;
    }
    if (!VOID_TAGS.has(name)) open.push(name);
  }
  out += text(html.slice(last));
  while (open.length) out += `</${open.pop()}>`;
  return out.slice(0, maxLength);
}

const htmlToPlain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

type Ctx = { errors: string[]; label: string };
const fail = (ctx: Ctx, message: string) => { ctx.errors.push(`${ctx.label}: ${message}`); };

const sanitizeUrlField = (ctx: Ctx, raw: unknown, field: string): string => {
  if (raw === undefined || raw === null || raw === '') return '';
  const url = safeUrl(raw);
  if (!url) { fail(ctx, `${field} không hợp lệ (chỉ chấp nhận https://, http:// hoặc /uploads/...).`); return ''; }
  return url;
};

const extensionOf = (value: string): string => {
  let path = value;
  try { path = value.startsWith('/') ? value : new URL(value).pathname; } catch { /* giữ nguyên */ }
  const m = /\.([a-z0-9]{1,6})$/i.exec(path.split('?')[0]);
  return m ? m[1].toLowerCase() : '';
};

const optionalInt = (ctx: Ctx, raw: unknown, field: string, min: number, max: number): number | undefined => {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) { fail(ctx, `${field} phải là số nguyên trong khoảng ${min}–${max}.`); return undefined; }
  return n;
};

const idOf = (raw: unknown, used: Set<string>): string => {
  let id = typeof raw === 'string' ? raw.replace(/[^A-Za-z0-9_\-:.]/g, '').slice(0, 60) : '';
  if (!id || used.has(id)) id = `b_${randomUUID().slice(0, 12)}`;
  used.add(id);
  return id;
};

function sanitizeAttachment(ctx: Ctx, d: any) {
  const url = sanitizeUrlField(ctx, d.url, 'url');
  const title = cleanText(d.title, 200);
  const out: Record<string, any> = { title, url };
  const ext = url ? extensionOf(url) : '';
  const declaredRaw = cleanText(d.fileType, 20).toUpperCase().replace(/^JPEG$/, 'JPG');
  const titleExt = extensionOf(title);
  if (ext && FORBIDDEN_EXTENSIONS.has(ext)) fail(ctx, `loại tệp .${ext} bị cấm.`);
  if (titleExt && FORBIDDEN_EXTENSIONS.has(titleExt)) fail(ctx, `loại tệp .${titleExt} bị cấm.`);
  if (declaredRaw) {
    if (FORBIDDEN_EXTENSIONS.has(declaredRaw.toLowerCase()) || !ALLOWED_FILE_TYPES.has(declaredRaw)) fail(ctx, `fileType ${declaredRaw} không được phép.`);
    else out.fileType = declaredRaw;
  }
  const effective = (out.fileType as string | undefined) ?? '';
  if (ext && !FORBIDDEN_EXTENSIONS.has(ext)) {
    const normalizedExt = (ext === 'jpeg' ? 'jpg' : ext).toUpperCase();
    if (!ALLOWED_FILE_TYPES.has(normalizedExt) && effective !== 'LINK') fail(ctx, `định dạng .${ext} không được hỗ trợ.`);
    else if (!effective && ALLOWED_FILE_TYPES.has(normalizedExt)) out.fileType = normalizedExt;
  }
  if (!out.fileType && url) out.fileType = 'LINK';
  const size = d.sizeBytes;
  if (size !== undefined && size !== null && size !== '') {
    const n = typeof size === 'string' ? Number(size) : size;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > MAX_ATTACHMENT_BYTES) fail(ctx, 'sizeBytes vượt quá 50MB hoặc không hợp lệ.');
    else out.sizeBytes = Math.floor(n);
  }
  const mime = cleanText(d.mimeType, 100);
  if (mime) { if (FORBIDDEN_MIME.test(mime)) fail(ctx, `mimeType ${mime} bị cấm.`); else out.mimeType = mime; }
  const docId = cleanText(d.documentId, 80);
  if (docId) out.documentId = docId;
  return out;
}

function sanitizeQuickCheck(ctx: Ctx, d: any) {
  const kind = QUICK_CHECK_KINDS.includes(d.kind) ? (d.kind as (typeof QUICK_CHECK_KINDS)[number]) : null;
  if (!kind) fail(ctx, `kind phải là một trong ${QUICK_CHECK_KINDS.join(', ')}.`);
  const out: Record<string, any> = { question: cleanText(d.question, 1000), kind: kind ?? 'SINGLE_CHOICE' };
  const used = new Set<string>();
  let options: Array<{ id: string; label: string }> = [];
  if (Array.isArray(d.options)) {
    if (d.options.length > 10) fail(ctx, 'tối đa 10 lựa chọn.');
    options = d.options.slice(0, 10).map((o: any) => ({ id: idOf(o?.id, used).replace(/^b_/, 'o_'), label: cleanText(o?.label, 300) }));
  }
  if (out.kind === 'TRUE_FALSE' && options.length === 0) options = [{ id: 'true', label: 'Đúng' }, { id: 'false', label: 'Sai' }];
  if (out.kind !== 'SHORT_ANSWER') out.options = options;
  if (out.kind === 'SHORT_ANSWER') {
    const list = Array.isArray(d.acceptedAnswers) ? d.acceptedAnswers : [];
    if (list.length > 20) fail(ctx, 'tối đa 20 đáp án chấp nhận.');
    out.acceptedAnswers = list.slice(0, 20).map((a: unknown) => cleanText(a, 300)).filter(Boolean);
  } else {
    const ids = new Set(options.map((o) => o.id));
    const picked: string[] = Array.isArray(d.correctOptionIds) ? d.correctOptionIds.map((x: unknown) => cleanText(x, 60)).filter(Boolean) : [];
    if (picked.some((id) => !ids.has(id))) fail(ctx, 'correctOptionIds tham chiếu lựa chọn không tồn tại.');
    out.correctOptionIds = [...new Set(picked.filter((id) => ids.has(id)))];
  }
  const explanation = cleanText(d.explanation, 2000);
  if (explanation) out.explanation = explanation;
  if (d.points !== undefined && d.points !== null && d.points !== '') {
    const p = typeof d.points === 'string' ? Number(d.points) : d.points;
    if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > 100) fail(ctx, 'points phải trong khoảng 0–100.');
    else out.points = p;
  } else out.points = 1;
  out.maxAttempts = optionalInt(ctx, d.maxAttempts, 'maxAttempts', 0, 20) ?? DEFAULT_MAX_ATTEMPTS;
  const source = cleanText(d.sourceQuestionId, 80);
  if (source) out.sourceQuestionId = source;
  return out;
}

function sanitizeBlockData(type: BlockType, raw: any, ctx: Ctx): Record<string, any> {
  const d = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  switch (type) {
    case 'HEADING': {
      const level = d.level === undefined ? 2 : typeof d.level === 'string' ? Number(d.level) : d.level;
      if (![1, 2, 3].includes(level)) fail(ctx, 'level phải là 1, 2 hoặc 3.');
      const out: Record<string, any> = { level: [1, 2, 3].includes(level) ? level : 2, text: cleanText(d.text, 300) };
      const subtitle = cleanText(d.subtitle, 300);
      if (subtitle) out.subtitle = subtitle;
      return out;
    }
    case 'RICH_TEXT': return { html: sanitizeRichHtml(d.html) };
    case 'IMAGE': {
      const out: Record<string, any> = { url: sanitizeUrlField(ctx, d.url, 'url'), alt: cleanText(d.alt, 300) };
      const caption = cleanText(d.caption, 500);
      if (caption) out.caption = caption;
      if (d.width !== undefined && d.width !== null && d.width !== '') {
        if (['full', 'wide', 'center'].includes(d.width)) out.width = d.width; else fail(ctx, "width phải là 'full', 'wide' hoặc 'center'.");
      }
      return out;
    }
    case 'VIDEO': {
      const out: Record<string, any> = { url: sanitizeUrlField(ctx, d.url, 'url') };
      const title = cleanText(d.title, 200); if (title) out.title = title;
      const caption = cleanText(d.caption, 500); if (caption) out.caption = caption;
      const dur = optionalInt(ctx, d.durationSec, 'durationSec', 0, 864000); if (dur !== undefined) out.durationSec = dur;
      return out;
    }
    case 'ATTACHMENT': return sanitizeAttachment(ctx, d);
    case 'TABLE': {
      const headersRaw = Array.isArray(d.headers) ? d.headers : [];
      const rowsRaw = Array.isArray(d.rows) ? d.rows : [];
      if (headersRaw.length > 20) fail(ctx, 'tối đa 20 cột.');
      if (rowsRaw.length > 200) fail(ctx, 'tối đa 200 hàng.');
      const headers = headersRaw.slice(0, 20).map((h: unknown) => cleanText(h, 200));
      const rows = rowsRaw.slice(0, 200).map((row: unknown) => {
        const cells = Array.isArray(row) ? row.map((c: unknown) => cleanText(typeof c === 'number' ? String(c) : c, 500)) : [];
        if (headers.length) { while (cells.length < headers.length) cells.push(''); return cells.slice(0, headers.length); }
        return cells;
      });
      const out: Record<string, any> = { headers, rows };
      const caption = cleanText(d.caption, 300); if (caption) out.caption = caption;
      return out;
    }
    case 'CALLOUT': {
      const tone = d.tone === undefined ? 'INFO' : d.tone;
      if (!['INFO', 'TIP', 'WARNING', 'DANGER'].includes(tone)) fail(ctx, 'tone phải là INFO, TIP, WARNING hoặc DANGER.');
      return { tone: ['INFO', 'TIP', 'WARNING', 'DANGER'].includes(tone) ? tone : 'INFO', title: cleanText(d.title, 200), text: cleanText(d.text, 2000) };
    }
    case 'EXAMPLE': {
      const out: Record<string, any> = {
        title: cleanText(d.title, 200), scenario: cleanText(d.scenario, 3000),
        codeOrSteps: str(d.codeOrSteps).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, 20000),
      };
      const language = cleanText(d.language, 40); if (language) out.language = language;
      const takeaway = cleanText(d.takeaway, 1000); if (takeaway) out.takeaway = takeaway;
      return out;
    }
    case 'QUICK_CHECK': return sanitizeQuickCheck(ctx, d);
    case 'ASSIGNMENT': {
      const out: Record<string, any> = { title: cleanText(d.title, 200), instructions: cleanText(d.instructions, 3000) };
      const assignmentId = cleanText(d.assignmentId, 80); if (assignmentId) out.assignmentId = assignmentId;
      const dueHint = cleanText(d.dueHint, 200); if (dueHint) out.dueHint = dueHint;
      const note = cleanText(d.submissionNote, 1000); if (note) out.submissionNote = note;
      return out;
    }
  }
}

/** Kiểm tra cấu trúc + làm sạch toàn bộ khối (cho lưu nháp). Không yêu cầu đủ dữ liệu bắt buộc: việc đó thuộc validateBlocksForPublish. */
export function validateAndSanitizeBlocks(input: unknown): { blocks: LessonBlock[]; errors: string[] } {
  const errors: string[] = [];
  if (!Array.isArray(input)) return { blocks: [], errors: ['blocks phải là một mảng.'] };
  if (input.length > MAX_BLOCKS) return { blocks: [], errors: [`Một bài giảng tối đa ${MAX_BLOCKS} khối.`] };
  const used = new Set<string>();
  const ordered = input
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ao = typeof a.item?.order === 'number' ? a.item.order : a.index;
      const bo = typeof b.item?.order === 'number' ? b.item.order : b.index;
      return ao - bo || a.index - b.index;
    });
  const blocks: LessonBlock[] = [];
  ordered.forEach(({ item, index }) => {
    const label = `Khối #${index + 1}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) { errors.push(`${label}: không hợp lệ.`); return; }
    if (!BLOCK_TYPES.includes(item.type)) { errors.push(`${label}: loại khối "${cleanText(String(item.type), 40)}" không hợp lệ.`); return; }
    const ctx: Ctx = { errors, label: `${label} (${item.type})` };
    const data = sanitizeBlockData(item.type as BlockType, item.data, ctx);
    blocks.push({ id: idOf(item.id, used), type: item.type, order: blocks.length, data });
  });
  return { blocks, errors };
}

/** Điều kiện công bố: không rỗng và mọi khối đủ dữ liệu bắt buộc. */
export function validateBlocksForPublish(blocks: unknown): { ok: boolean; validationErrors: BlockIssue[] } {
  const issues: BlockIssue[] = [];
  const list = Array.isArray(blocks) ? (blocks as LessonBlock[]) : [];
  if (list.length === 0) return { ok: false, validationErrors: [{ blockId: '', index: -1, type: '', message: 'Bài giảng chưa có khối nội dung nào.' }] };
  list.forEach((block, index) => {
    const d = block?.data ?? {};
    const add = (message: string) => issues.push({ blockId: String(block?.id ?? ''), index, type: String(block?.type ?? ''), message });
    switch (block?.type) {
      case 'HEADING': if (!str(d.text).trim()) add('Tiêu đề không được để trống.'); break;
      case 'RICH_TEXT': if (!htmlToPlain(str(d.html))) add('Nội dung văn bản không được để trống.'); break;
      case 'IMAGE': if (!safeUrl(d.url)) add('Ảnh thiếu URL hợp lệ.'); break;
      case 'VIDEO': if (!safeUrl(d.url)) add('Video thiếu URL hợp lệ.'); break;
      case 'ATTACHMENT':
        if (!safeUrl(d.url)) add('Tệp đính kèm thiếu URL hợp lệ.');
        if (!str(d.title).trim()) add('Tệp đính kèm thiếu tên hiển thị.');
        break;
      case 'TABLE':
        if (!Array.isArray(d.headers) || d.headers.length === 0 || d.headers.every((h: unknown) => !str(h).trim())) add('Bảng cần ít nhất một cột có tiêu đề.');
        break;
      case 'CALLOUT': if (!str(d.title).trim() && !str(d.text).trim()) add('Ghi chú nổi bật cần tiêu đề hoặc nội dung.'); break;
      case 'EXAMPLE': if (!str(d.title).trim() || (!str(d.scenario).trim() && !str(d.codeOrSteps).trim())) add('Ví dụ cần tiêu đề và tình huống hoặc các bước.'); break;
      case 'ASSIGNMENT': if (!str(d.title).trim() || !str(d.instructions).trim()) add('Bài tập cần tiêu đề và hướng dẫn.'); break;
      case 'QUICK_CHECK': {
        if (!str(d.question).trim()) add('Quick Check thiếu câu hỏi.');
        const options = Array.isArray(d.options) ? d.options : [];
        const correct = Array.isArray(d.correctOptionIds) ? d.correctOptionIds : [];
        if (d.kind === 'SHORT_ANSWER') {
          if (!Array.isArray(d.acceptedAnswers) || d.acceptedAnswers.filter((a: unknown) => str(a).trim()).length === 0) add('Quick Check tự luận ngắn thiếu đáp án chấp nhận.');
        } else if (d.kind === 'TRUE_FALSE') {
          if (correct.length !== 1) add('Quick Check Đúng/Sai cần chọn đúng 1 đáp án đúng.');
        } else {
          if (options.length < 2 || options.some((o: any) => !str(o?.label).trim())) add('Quick Check cần ít nhất 2 lựa chọn có nội dung.');
          if (d.kind === 'SINGLE_CHOICE' && correct.length !== 1) add('Quick Check một đáp án cần đúng 1 đáp án đúng.');
          if (d.kind === 'MULTI_CHOICE' && correct.length < 1) add('Quick Check nhiều đáp án cần ít nhất 1 đáp án đúng.');
          if (d.kind !== 'SINGLE_CHOICE' && d.kind !== 'MULTI_CHOICE') add('Quick Check có kind không hợp lệ.');
        }
        break;
      }
      default: add('Loại khối không hợp lệ.');
    }
  });
  return { ok: issues.length === 0, validationErrors: issues };
}

export type QuickCheckAnswer = { selectedOptionIds?: unknown; answerText?: unknown; value?: unknown };

const normalizeAnswerText = (value: string) => value.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Chấm Quick Check (4 dạng). MULTI_CHOICE: đúng khi trùng khớp tuyệt đối tập đáp án đúng. */
export function gradeQuickCheck(block: Pick<LessonBlock, 'data'> | Record<string, any>, answer: QuickCheckAnswer): {
  valid: boolean; isCorrect: boolean; score: number; maxScore: number; normalized: { selectedOptionIds?: string[]; answerText?: string };
} {
  const d = (block as any).data ?? block;
  const maxScore = typeof d.points === 'number' && d.points >= 0 ? d.points : 1;
  const invalid = { valid: false, isCorrect: false, score: 0, maxScore, normalized: {} };
  const result = (isCorrect: boolean, normalized: any) => ({ valid: true, isCorrect, score: isCorrect ? maxScore : 0, maxScore, normalized });
  if (d.kind === 'SHORT_ANSWER') {
    const text = typeof answer?.answerText === 'string' ? answer.answerText : '';
    if (!normalizeAnswerText(text)) return invalid;
    const accepted = (Array.isArray(d.acceptedAnswers) ? d.acceptedAnswers : []).map((a: unknown) => normalizeAnswerText(str(a))).filter(Boolean);
    return result(accepted.includes(normalizeAnswerText(text)), { answerText: text.slice(0, 500) });
  }
  let selected: string[] = [];
  if (Array.isArray(answer?.selectedOptionIds)) selected = answer.selectedOptionIds.filter((x): x is string => typeof x === 'string');
  else if (typeof answer?.selectedOptionIds === 'string') selected = [answer.selectedOptionIds];
  else if (d.kind === 'TRUE_FALSE' && typeof answer?.value === 'boolean') selected = [answer.value ? 'true' : 'false'];
  selected = [...new Set(selected)];
  const optionIds = new Set((Array.isArray(d.options) ? d.options : []).map((o: any) => o.id));
  if (selected.length === 0 || selected.some((id) => !optionIds.has(id))) return invalid;
  if (d.kind !== 'MULTI_CHOICE' && selected.length !== 1) return invalid;
  const correct = new Set<string>(Array.isArray(d.correctOptionIds) ? d.correctOptionIds : []);
  const isCorrect = correct.size > 0 && selected.length === correct.size && selected.every((id) => correct.has(id));
  return result(isCorrect, { selectedOptionIds: selected });
}

export type QuickCheckState = {
  attemptsUsed: number; maxAttempts: number; canRetry: boolean;
  latestAttempt: null | { attemptNo: number; isCorrect: boolean; score: number; maxScore: number; answer: unknown; answeredAt: Date };
  revealedExplanation?: string; revealedCorrectOptionIds?: string[]; revealedAcceptedAnswers?: string[];
};

type AttemptRow = { blockId: string; attemptNo: number; isCorrect: boolean; score: number; maxScore: number; answerJson: string; answeredAt: Date };

const isRevealed = (used: number, max: number, correct: boolean) => correct || (max > 0 && used >= max);

/** Ẩn đáp án/giải thích của mọi QUICK_CHECK, trừ các khối trong `revealed` (đã đúng hoặc hết lượt). */
export function stripQuickCheckSecrets(blocks: LessonBlock[], revealed: Set<string> = new Set()): LessonBlock[] {
  return blocks.map((block) => {
    if (block.type !== 'QUICK_CHECK') return block;
    if (revealed.has(block.id)) return block;
    const { correctOptionIds: _c, acceptedAnswers: _a, explanation: _e, ...rest } = block.data;
    return { ...block, data: rest };
  });
}

export function computeQuickCheckState(blocks: LessonBlock[], attempts: AttemptRow[]): { state: Record<string, QuickCheckState>; revealed: Set<string> } {
  const state: Record<string, QuickCheckState> = {};
  const revealed = new Set<string>();
  for (const block of blocks) {
    if (block.type !== 'QUICK_CHECK') continue;
    const mine = attempts.filter((a) => a.blockId === block.id).sort((a, b) => a.attemptNo - b.attemptNo);
    const max = typeof block.data.maxAttempts === 'number' ? block.data.maxAttempts : DEFAULT_MAX_ATTEMPTS;
    const latest = mine[mine.length - 1] ?? null;
    const solved = mine.some((a) => a.isCorrect);
    const entry: QuickCheckState = {
      attemptsUsed: mine.length, maxAttempts: max,
      canRetry: !solved && (max === 0 || mine.length < max),
      latestAttempt: latest ? { attemptNo: latest.attemptNo, isCorrect: latest.isCorrect, score: latest.score, maxScore: latest.maxScore, answer: parseJson(latest.answerJson, {}), answeredAt: latest.answeredAt } : null,
    };
    if (mine.length > 0 && isRevealed(mine.length, max, solved)) {
      revealed.add(block.id);
      if (block.data.explanation) entry.revealedExplanation = block.data.explanation;
      if (Array.isArray(block.data.correctOptionIds)) entry.revealedCorrectOptionIds = block.data.correctOptionIds;
      if (Array.isArray(block.data.acceptedAnswers)) entry.revealedAcceptedAnswers = block.data.acceptedAnswers;
    }
    state[block.id] = entry;
  }
  return { state, revealed };
}

/** Phần bổ sung cho mỗi bài giảng ở /api/learn/*: publishedVersion, publishedBlocks (đã ẩn đáp án), quickCheckState. */
export function buildLearnerBlocksView(lesson: { publishedVersion: number; publishedBlocksJson: string }, attempts: AttemptRow[]) {
  const parsed = parseJson<unknown>(lesson.publishedBlocksJson, []);
  const blocks = Array.isArray(parsed) ? (parsed as LessonBlock[]) : [];
  if (!lesson.publishedVersion || blocks.length === 0) return { publishedVersion: lesson.publishedVersion || 0, publishedBlocks: [] as LessonBlock[], quickCheckState: {} as Record<string, QuickCheckState> };
  const { state, revealed } = computeQuickCheckState(blocks, attempts);
  return { publishedVersion: lesson.publishedVersion, publishedBlocks: stripQuickCheckSecrets(blocks, revealed), quickCheckState: state };
}

/** Loại các cột thô khỏi phản hồi cho học viên (chứa đáp án chưa ẩn). */
export function omitBuilderColumns<T extends Record<string, any>>(lesson: T): Omit<T, 'draftBlocksJson' | 'publishedBlocksJson'> {
  const { draftBlocksJson: _d, publishedBlocksJson: _p, ...rest } = lesson;
  return rest;
}

const block = (type: BlockType, data: Record<string, any>, id: string, order: number): LessonBlock => ({ id, type, order, data });

export const SYSTEM_TEMPLATES = [
  {
    id: 'system:concept-lesson', title: 'Bài giảng khái niệm', category: 'GENERAL',
    description: 'Mở đầu, giải thích khái niệm, ví dụ và kiểm tra nhanh.',
    blocks: [
      block('HEADING', { level: 1, text: 'Tên bài học', subtitle: 'Mục tiêu bài học' }, 't1-h', 0),
      block('RICH_TEXT', { html: '<p>Giải thích khái niệm chính tại đây.</p>' }, 't1-t', 1),
      block('CALLOUT', { tone: 'TIP', title: 'Ghi nhớ', text: 'Điểm quan trọng học viên cần nhớ.' }, 't1-c', 2),
      block('EXAMPLE', { title: 'Ví dụ minh họa', scenario: 'Mô tả tình huống.', codeOrSteps: 'Bước 1\nBước 2', takeaway: 'Bài học rút ra.' }, 't1-e', 3),
      block('QUICK_CHECK', { question: 'Câu hỏi kiểm tra nhanh?', kind: 'SINGLE_CHOICE', options: [{ id: 'a', label: 'Đáp án A' }, { id: 'b', label: 'Đáp án B' }], correctOptionIds: ['a'], explanation: 'Giải thích đáp án.', points: 1, maxAttempts: 3 }, 't1-q', 4),
    ],
  },
  {
    id: 'system:practice-lesson', title: 'Bài thực hành có bài tập', category: 'PRACTICE',
    description: 'Hướng dẫn thực hành, tài liệu đính kèm và bài tập nộp.',
    blocks: [
      block('HEADING', { level: 1, text: 'Bài thực hành' }, 't2-h', 0),
      block('VIDEO', { url: 'https://example.com/video.mp4', title: 'Video hướng dẫn' }, 't2-v', 1),
      block('RICH_TEXT', { html: '<p>Các bước thực hiện.</p><ol><li>Bước 1</li><li>Bước 2</li></ol>' }, 't2-t', 2),
      block('ATTACHMENT', { title: 'Tài liệu thực hành', url: 'https://example.com/tai-lieu.pdf', fileType: 'PDF' }, 't2-a', 3),
      block('ASSIGNMENT', { title: 'Bài tập thực hành', instructions: 'Hoàn thành và nộp bài theo hướng dẫn.', submissionNote: 'Nộp trước hạn.' }, 't2-s', 4),
    ],
  },
  {
    id: 'system:review-lesson', title: 'Bài ôn tập', category: 'REVIEW',
    description: 'Tổng hợp kiến thức bằng bảng và nhiều Quick Check.',
    blocks: [
      block('HEADING', { level: 1, text: 'Ôn tập chương' }, 't3-h', 0),
      block('TABLE', { caption: 'Tổng hợp kiến thức', headers: ['Khái niệm', 'Ý nghĩa'], rows: [['A', 'Mô tả A'], ['B', 'Mô tả B']] }, 't3-b', 1),
      block('QUICK_CHECK', { question: 'Khẳng định này đúng hay sai?', kind: 'TRUE_FALSE', options: [{ id: 'true', label: 'Đúng' }, { id: 'false', label: 'Sai' }], correctOptionIds: ['true'], points: 1, maxAttempts: 2 }, 't3-q1', 2),
      block('QUICK_CHECK', { question: 'Điền thuật ngữ còn thiếu.', kind: 'SHORT_ANSWER', acceptedAnswers: ['đáp án'], points: 1, maxAttempts: 3 }, 't3-q2', 3),
      block('CALLOUT', { tone: 'WARNING', title: 'Lưu ý', text: 'Những lỗi thường gặp.' }, 't3-c', 4),
    ],
  },
];

export const register: Lms3Register = (app: Express, deps: () => Lms3Deps) => {
  const err = (res: Response, status: number, error: string, extra: Record<string, unknown> = {}) => res.status(status).json({ error, ...extra });

  const loadLesson = async (res: Response, lessonId: string) => {
    const { prisma, assertCourseManageAccess } = deps();
    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, include: { course: { select: { title: true } } } });
    if (!lesson) { err(res, 404, 'Không tìm thấy bài học.'); return null; }
    await assertCourseManageAccess(lesson.courseId, res.locals);
    return lesson;
  };

  const parseBlocks = (raw: string | null | undefined): LessonBlock[] => {
    const v = parseJson<unknown>(raw, []);
    return Array.isArray(v) ? (v as LessonBlock[]) : [];
  };
  const canonical = (raw: string | null | undefined) => JSON.stringify(parseBlocks(raw));

  /** Kiểm tra assignmentId / documentId trong khối thuộc đúng khóa học. */
  const checkReferences = async (blocks: LessonBlock[], courseId: string): Promise<string[]> => {
    const { prisma } = deps();
    const problems: string[] = [];
    const assignmentIds = [...new Set(blocks.filter((b) => b.type === 'ASSIGNMENT' && b.data.assignmentId).map((b) => b.data.assignmentId as string))];
    const documentIds = [...new Set(blocks.filter((b) => b.type === 'ATTACHMENT' && b.data.documentId).map((b) => b.data.documentId as string))];
    if (assignmentIds.length) {
      const found = await prisma.classAssignment.findMany({ where: { id: { in: assignmentIds }, courseId }, select: { id: true } });
      const ok = new Set(found.map((a) => a.id));
      assignmentIds.filter((id) => !ok.has(id)).forEach((id) => problems.push(`assignmentId ${id} không thuộc khóa học này.`));
    }
    if (documentIds.length) {
      const found = await prisma.studyDocument.findMany({ where: { id: { in: documentIds }, courseId }, select: { id: true } });
      const ok = new Set(found.map((a) => a.id));
      documentIds.filter((id) => !ok.has(id)).forEach((id) => problems.push(`documentId ${id} không thuộc khóa học này.`));
    }
    return problems;
  };

  const nextVersionNo = async (tx: any, lesson: { id: string; currentVersion: number; publishedVersion: number }, publishing: boolean) => {
    const agg = await tx.lessonVersion.aggregate({ where: { lessonId: lesson.id }, _max: { versionNo: true } });
    const floor = (agg._max.versionNo ?? 0) + 1;
    const base = publishing ? Math.max(lesson.currentVersion, lesson.publishedVersion + 1) : Math.max(lesson.currentVersion, lesson.publishedVersion) + 1;
    return Math.max(base, floor);
  };

  const lessonHeader = (lesson: any, courseTitle: string) => ({
    id: lesson.id, courseId: lesson.courseId, chapterId: lesson.chapterId, title: lesson.title, summary: lesson.summary,
    content: lesson.content, videoUrl: lesson.videoUrl, status: lesson.status, currentVersion: lesson.currentVersion,
    publishedVersion: lesson.publishedVersion, builderUpdatedAt: lesson.builderUpdatedAt, courseTitle,
  });

  // ---- A1. GET builder
  app.get('/api/admin/lessons/:lessonId/builder', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      const [versionsCount, courseAssignments, courseDocuments] = await Promise.all([
        prisma.lessonVersion.count({ where: { lessonId: lesson.id } }),
        prisma.classAssignment.findMany({ where: { courseId: lesson.courseId }, select: { id: true, title: true, dueAt: true, scheduleId: true }, orderBy: { dueAt: 'asc' }, take: 200 }),
        prisma.studyDocument.findMany({ where: { courseId: lesson.courseId, status: 'ACTIVE' }, select: { id: true, title: true, fileUrl: true, fileType: true, category: true, lessonId: true }, orderBy: { createdAt: 'desc' }, take: 200 }),
      ]);
      res.json({
        lesson: lessonHeader(lesson, lesson.course.title),
        draftBlocks: parseBlocks(lesson.draftBlocksJson),
        publishedBlocks: parseBlocks(lesson.publishedBlocksJson),
        hasUnpublishedChanges: canonical(lesson.draftBlocksJson) !== canonical(lesson.publishedBlocksJson),
        versionsCount, courseAssignments, courseDocuments,
      });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A2. PUT builder (lưu nháp)
  app.put('/api/admin/lessons/:lessonId/builder', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      const body = req.body ?? {};
      const { blocks, errors } = validateAndSanitizeBlocks(body.blocks);
      const data: Record<string, any> = {};
      if (body.title !== undefined) {
        const title = cleanText(body.title, 200);
        if (!title) errors.push('Tiêu đề bài học không được để trống.'); else data.title = title;
      }
      if (body.summary !== undefined) data.summary = cleanText(body.summary, 1000) || null;
      if (errors.length === 0) errors.push(...(await checkReferences(blocks, lesson.courseId)));
      if (errors.length) return err(res, 400, errors[0], { validationErrors: errors });
      const updated = await prisma.lesson.update({
        where: { id: lesson.id },
        data: { ...data, draftBlocksJson: JSON.stringify(blocks), builderUpdatedAt: new Date() },
      });
      res.json({
        lesson: lessonHeader(updated, lesson.course.title), draftBlocks: blocks,
        hasUnpublishedChanges: canonical(updated.draftBlocksJson) !== canonical(updated.publishedBlocksJson),
      });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A3. Preview (không ghi DB)
  app.get('/api/admin/lessons/:lessonId/preview', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      const { blocks } = validateAndSanitizeBlocks(parseBlocks(lesson.draftBlocksJson));
      res.json({
        lesson: { id: lesson.id, courseId: lesson.courseId, title: lesson.title, summary: lesson.summary, videoUrl: lesson.videoUrl },
        previewBlocks: stripQuickCheckSecrets(blocks), quickCheckState: {}, publishIssues: validateBlocksForPublish(blocks).validationErrors,
      });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A4. Publish
  app.post('/api/admin/lessons/:lessonId/publish', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      const { blocks, errors } = validateAndSanitizeBlocks(parseBlocks(lesson.draftBlocksJson));
      const check = validateBlocksForPublish(blocks);
      const refs = await checkReferences(blocks, lesson.courseId);
      if (errors.length || !check.ok || refs.length) {
        const validationErrors = [...check.validationErrors, ...[...errors, ...refs].map((message) => ({ blockId: '', index: -1, type: '', message }))];
        return err(res, 400, 'Bài giảng chưa đủ điều kiện công bố.', { validationErrors });
      }
      const changeNote = cleanText(req.body?.changeNote, 500);
      const json = JSON.stringify(blocks);
      const result = await prisma.$transaction(async (tx) => {
        const fresh = await tx.lesson.findUniqueOrThrow({ where: { id: lesson.id } });
        const versionNo = await nextVersionNo(tx, fresh, true);
        const updated = await tx.lesson.update({
          where: { id: lesson.id },
          data: {
            draftBlocksJson: json, publishedBlocksJson: json, status: 'PUBLISHED', publishedAt: fresh.publishedAt ?? new Date(),
            publishedVersion: versionNo, currentVersion: versionNo, builderUpdatedAt: new Date(),
          },
        });
        const version = await tx.lessonVersion.create({
          data: { lessonId: lesson.id, versionNo, title: updated.title, summary: updated.summary, blocksJson: json, status: 'PUBLISHED', changeNote, createdById: res.locals.userId },
        });
        return { updated, version };
      });
      res.json({ lesson: lessonHeader(result.updated, lesson.course.title), version: result.version, publishedBlocks: blocks, hasUnpublishedChanges: false });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A5. Versions
  app.get('/api/admin/lessons/:lessonId/versions', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      const rows = await prisma.lessonVersion.findMany({ where: { lessonId: lesson.id }, orderBy: { versionNo: 'desc' }, include: { createdBy: { select: { name: true } } }, take: 200 });
      res.json({
        versions: rows.map(({ createdBy, blocksJson, ...v }) => ({ ...v, createdByName: createdBy?.name ?? null, blocksCount: parseBlocks(blocksJson).length, blocks: parseBlocks(blocksJson), isPublished: v.versionNo === lesson.publishedVersion })),
        currentVersion: lesson.currentVersion, publishedVersion: lesson.publishedVersion,
      });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A6. Restore
  app.post('/api/admin/lessons/:lessonId/versions/:versionId/restore', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      const version = await prisma.lessonVersion.findFirst({ where: { id: String(req.params.versionId), lessonId: lesson.id } });
      if (!version) return err(res, 404, 'Không tìm thấy phiên bản.');
      const publishNow = req.body?.publishNow === true;
      const { blocks, errors } = validateAndSanitizeBlocks(parseBlocks(version.blocksJson));
      if (errors.length) return err(res, 400, 'Phiên bản này chứa dữ liệu không còn hợp lệ.', { validationErrors: errors });
      if (publishNow) {
        const check = validateBlocksForPublish(blocks);
        if (!check.ok) return err(res, 400, 'Phiên bản này chưa đủ điều kiện công bố.', { validationErrors: check.validationErrors });
      }
      const json = JSON.stringify(blocks);
      const changeNote = cleanText(req.body?.changeNote, 500) || `Khôi phục từ phiên bản ${version.versionNo}`;
      const result = await prisma.$transaction(async (tx) => {
        const fresh = await tx.lesson.findUniqueOrThrow({ where: { id: lesson.id } });
        const versionNo = await nextVersionNo(tx, fresh, false);
        const updated = await tx.lesson.update({
          where: { id: lesson.id },
          data: {
            draftBlocksJson: json, builderUpdatedAt: new Date(), currentVersion: versionNo,
            ...(publishNow ? { publishedBlocksJson: json, publishedVersion: versionNo, status: 'PUBLISHED', publishedAt: fresh.publishedAt ?? new Date() } : {}),
          },
        });
        const created = await tx.lessonVersion.create({
          data: { lessonId: lesson.id, versionNo, title: version.title, summary: version.summary, blocksJson: json, status: 'RESTORED', changeNote, createdById: res.locals.userId },
        });
        return { updated, created };
      });
      res.json({
        lesson: lessonHeader(result.updated, lesson.course.title), version: result.created, draftBlocks: blocks,
        hasUnpublishedChanges: canonical(result.updated.draftBlocksJson) !== canonical(result.updated.publishedBlocksJson),
      });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A7. Duplicate
  app.post('/api/admin/lessons/:lessonId/duplicate', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      let created: any = null;
      for (let attempt = 0; attempt < 4 && !created; attempt += 1) {
        try {
          created = await prisma.$transaction(async (tx) => {
            const agg = await tx.lesson.aggregate({ where: { courseId: lesson.courseId }, _max: { orderNo: true } });
            return tx.lesson.create({
              data: {
                courseId: lesson.courseId, chapterId: lesson.chapterId, subjectId: lesson.subjectId, title: `${lesson.title} (Bản sao)`.slice(0, 220),
                summary: lesson.summary, content: lesson.content, videoUrl: lesson.videoUrl, videoDurationSec: lesson.videoDurationSec,
                chaptersJson: lesson.chaptersJson, subtitlesJson: lesson.subtitlesJson, durationMinutes: lesson.durationMinutes, isPreview: lesson.isPreview,
                orderNo: (agg._max.orderNo ?? 0) + 1, status: 'DRAFT', draftBlocksJson: lesson.draftBlocksJson, publishedBlocksJson: '[]',
                publishedVersion: 0, currentVersion: 1, builderUpdatedAt: new Date(),
              },
            });
          });
        } catch (error: any) {
          if (error?.code !== 'P2002' || attempt === 3) throw error;
        }
      }
      res.status(201).json({ lesson: lessonHeader(created, lesson.course.title), draftBlocks: parseBlocks(created.draftBlocksJson) });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A8. Import legacy
  const plainToHtml = (value: string) => value.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
  app.post('/api/admin/lessons/:lessonId/import-legacy', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma } = deps();
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      const legacyText = cleanText(req.body?.legacyText, 50_000);
      const bodyHtml = (raw: string) => (/<[a-z][\s\S]*>/i.test(raw) ? sanitizeRichHtml(raw) : plainToHtml(raw));
      const imported: any[] = [];
      const video = safeUrl(lesson.videoUrl);
      if (video) imported.push({ type: 'VIDEO', data: { url: video, title: lesson.title, ...(lesson.videoDurationSec ? { durationSec: lesson.videoDurationSec } : {}) } });
      if (lesson.content?.trim()) {
        const html = bodyHtml(lesson.content);
        if (htmlToPlain(html)) imported.push({ type: 'RICH_TEXT', data: { html } });
      }
      if (req.body?.legacyText !== undefined && legacyText) imported.push({ type: 'RICH_TEXT', data: { html: plainToHtml(legacyText) } });
      if (imported.length === 0) return err(res, 400, 'Bài học không có nội dung cũ để chuyển.');
      const existing = req.body?.replace === true ? [] : parseBlocks(lesson.draftBlocksJson);
      const all = [...existing, { type: 'HEADING', data: { level: 2, text: lesson.title } }, ...imported];
      const { blocks, errors } = validateAndSanitizeBlocks(all);
      if (errors.length) return err(res, 400, errors[0], { validationErrors: errors });
      const updated = await prisma.lesson.update({ where: { id: lesson.id }, data: { draftBlocksJson: JSON.stringify(blocks), builderUpdatedAt: new Date() } });
      res.json({
        lesson: lessonHeader(updated, lesson.course.title), draftBlocks: blocks, importedCount: imported.length + 1,
        hasUnpublishedChanges: canonical(updated.draftBlocksJson) !== canonical(updated.publishedBlocksJson),
      });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A9. Templates
  const shapeTemplate = (t: any) => ({
    id: t.id, title: t.title, description: t.description, category: t.category, isSystem: !!t.isSystem, courseId: t.courseId ?? null,
    createdById: t.createdById ?? null, createdAt: t.createdAt ?? null, blocks: Array.isArray(t.blocks) ? t.blocks : parseBlocks(t.blocksJson),
  });

  app.get('/api/admin/lesson-templates', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma, query, assertCourseManageAccess, instructorScope } = deps();
      const courseId = query(req.query.courseId).trim();
      if (courseId) await assertCourseManageAccess(courseId, res.locals);
      const isAdmin = res.locals.userRole === 'ADMIN';
      const scope = isAdmin ? null : await instructorScope(res.locals.userId, undefined);
      const courseFilter = courseId ? [courseId] : isAdmin ? null : [...scope!.courseIds];
      const stored = await prisma.lessonTemplate.findMany({
        where: {
          OR: [
            { isSystem: true },
            ...(courseFilter ? [{ courseId: { in: courseFilter } }] : [{ courseId: { not: null } }]),
            { courseId: null, createdById: res.locals.userId },
            { courseId: null, createdBy: { role: 'ADMIN' } },
          ],
        },
        orderBy: [{ isSystem: 'desc' }, { createdAt: 'desc' }], take: 200,
      });
      const codeIds = new Set(SYSTEM_TEMPLATES.map((t) => t.id));
      const q = query(req.query.q).trim();
      const templates = [
        ...SYSTEM_TEMPLATES.map((t) => shapeTemplate({ ...t, isSystem: true, courseId: null })),
        ...stored.filter((t) => !codeIds.has(t.id)).map(shapeTemplate),
      ].filter((t) => !q || matchesSearch(q, [t.title, t.description]));
      res.json({ templates });
    } catch (error) { deps().sendError(res, error); }
  });

  app.post('/api/admin/lesson-templates', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma, assertCourseManageAccess } = deps();
      const body = req.body ?? {};
      const title = cleanText(body.title, 150);
      if (!title) return err(res, 400, 'Tên mẫu không được để trống.');
      const courseId = cleanText(body.courseId, 80);
      if (courseId) await assertCourseManageAccess(courseId, res.locals);
      const { blocks, errors } = validateAndSanitizeBlocks(body.blocks);
      if (errors.length) return err(res, 400, errors[0], { validationErrors: errors });
      if (blocks.length === 0) return err(res, 400, 'Mẫu cần có ít nhất một khối.');
      // Mẫu dùng lại giữa các bài/khóa: gỡ tham chiếu riêng của khóa gốc.
      const portable = blocks.map((b) => {
        const data = { ...b.data };
        if (b.type === 'ASSIGNMENT') delete data.assignmentId;
        if (b.type === 'ATTACHMENT') delete data.documentId;
        if (b.type === 'QUICK_CHECK') delete data.sourceQuestionId;
        return { ...b, data };
      });
      const created = await prisma.lessonTemplate.create({
        data: {
          title, description: cleanText(body.description, 500), category: cleanText(body.category, 40).toUpperCase() || 'GENERAL',
          blocksJson: JSON.stringify(portable), isSystem: false, courseId: courseId || null, createdById: res.locals.userId,
        },
      });
      res.status(201).json({ template: shapeTemplate(created) });
    } catch (error) { deps().sendError(res, error); }
  });

  app.delete('/api/admin/lesson-templates/:templateId', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma, assertCourseManageAccess } = deps();
      const id = String(req.params.templateId);
      if (id.startsWith('system:')) return err(res, 403, 'Không thể xóa mẫu hệ thống.');
      const template = await prisma.lessonTemplate.findUnique({ where: { id } });
      if (!template) return err(res, 404, 'Không tìm thấy mẫu.');
      if (template.isSystem) return err(res, 403, 'Không thể xóa mẫu hệ thống.');
      if (res.locals.userRole !== 'ADMIN') {
        if (template.courseId) await assertCourseManageAccess(template.courseId, res.locals);
        else if (template.createdById !== res.locals.userId) return err(res, 403, 'Bạn chỉ có thể xóa mẫu do mình tạo.');
      }
      await prisma.lessonTemplate.delete({ where: { id } });
      res.json({ ok: true });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- A10. Reusable questions
  const questionToQuickCheck = (q: any) => {
    const options = [...q.options].sort((a: any, b: any) => a.orderNo - b.orderNo);
    const base = { question: q.prompt, explanation: q.explanation ?? undefined, points: 1, maxAttempts: DEFAULT_MAX_ATTEMPTS, sourceQuestionId: q.id };
    if (q.type === 'SHORT_ANSWER') return { ...base, kind: 'SHORT_ANSWER', acceptedAnswers: String(q.answerKey || '').split(/\r?\n|;/).map((s: string) => s.trim()).filter(Boolean) };
    if (!['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE'].includes(q.type)) return null;
    return {
      ...base, kind: q.type, options: options.map((o: any) => ({ id: o.id, label: o.content })),
      correctOptionIds: options.filter((o: any) => o.isCorrect).map((o: any) => o.id),
    };
  };

  app.get('/api/admin/lessons/:lessonId/reusable-questions', deps().auth, deps().adminOrInstructor, async (req, res) => {
    try {
      const { prisma, query } = deps();
      const lesson = await loadLesson(res, String(req.params.lessonId));
      if (!lesson) return;
      const isAdmin = res.locals.userRole === 'ADMIN';
      const rows = await prisma.question.findMany({
        where: { status: { in: ['PUBLISHED', 'ACTIVE'] }, archivedAt: null, OR: [{ courseId: lesson.courseId }, ...(isAdmin ? [{ courseId: null }] : [])] },
        include: { options: true }, orderBy: { updatedAt: 'desc' }, take: 300,
      });
      const q = query(req.query.q).trim();
      const questions = rows
        .filter((row) => !q || matchesSearch(q, [row.prompt, row.bankKey, row.tags]))
        .slice(0, 50)
        .map((row) => ({
          id: row.id, bankKey: row.bankKey, type: row.type, prompt: row.prompt, explanation: row.explanation, difficulty: row.difficulty, answerKey: row.answerKey,
          courseId: row.courseId,
          options: [...row.options].sort((a, b) => a.orderNo - b.orderNo).map((o) => ({ id: o.id, content: o.content, isCorrect: o.isCorrect, orderNo: o.orderNo })),
          quickCheck: questionToQuickCheck(row),
        }));
      res.json({ questions });
    } catch (error) { deps().sendError(res, error); }
  });

  // ---- B. Học viên nộp Quick Check (chỉ ghi LessonQuickCheckAttempt, không đụng ExamAttempt)
  app.post('/api/learn/lessons/:lessonId/quick-checks/:blockId/submit', deps().auth, async (req, res) => {
    try {
      const { prisma, resolveCourseLearnerAccess } = deps();
      const lesson = await prisma.lesson.findUnique({ where: { id: String(req.params.lessonId) }, select: { id: true, courseId: true, status: true, publishedBlocksJson: true, publishedVersion: true } });
      if (!lesson) return err(res, 404, 'Không tìm thấy bài học.');
      const access = await resolveCourseLearnerAccess(lesson.courseId, res.locals.userId);
      if (!access) return err(res, 404, 'Không tìm thấy khóa học.');
      if (!access.canLearn) return err(res, 403, 'Bạn cần có quyền học khóa này để làm Quick Check.', { code: 'LMS_ACCESS_REQUIRED' });
      const target = lesson.status === 'PUBLISHED' && lesson.publishedVersion > 0
        ? parseBlocks(lesson.publishedBlocksJson).find((b) => b.id === String(req.params.blockId) && b.type === 'QUICK_CHECK')
        : undefined;
      if (!target) return err(res, 404, 'Không tìm thấy Quick Check.');
      const userId = res.locals.userId as string;
      const max = typeof target.data.maxAttempts === 'number' ? target.data.maxAttempts : DEFAULT_MAX_ATTEMPTS;
      const graded = gradeQuickCheck(target, req.body ?? {});
      if (!graded.valid) return err(res, 400, 'Câu trả lời không hợp lệ.');
      let saved: any = null;
      let used = 0;
      let solved = false;
      for (let attempt = 0; attempt < 3 && !saved; attempt += 1) {
        const prior = await prisma.lessonQuickCheckAttempt.findMany({ where: { userId, lessonId: lesson.id, blockId: target.id }, orderBy: { attemptNo: 'asc' } });
        solved = prior.some((a) => a.isCorrect);
        if (solved) return err(res, 409, 'Bạn đã trả lời đúng câu này.', { code: 'ALREADY_SOLVED' });
        if (max > 0 && prior.length >= max) return err(res, 409, 'Bạn đã hết lượt làm câu này.', { code: 'ATTEMPTS_EXHAUSTED' });
        try {
          saved = await prisma.lessonQuickCheckAttempt.create({
            data: { lessonId: lesson.id, blockId: target.id, userId, attemptNo: prior.length + 1, answerJson: JSON.stringify(graded.normalized), isCorrect: graded.isCorrect, score: graded.score, maxScore: graded.maxScore },
          });
          used = prior.length + 1;
        } catch (error: any) {
          if (error?.code !== 'P2002') throw error;
        }
      }
      if (!saved) return err(res, 409, 'Không thể ghi nhận lượt làm, vui lòng thử lại.');
      const reveal = isRevealed(used, max, graded.isCorrect);
      res.json({
        attempt: { id: saved.id, attemptNo: saved.attemptNo, isCorrect: saved.isCorrect, score: saved.score, maxScore: saved.maxScore, answeredAt: saved.answeredAt },
        isCorrect: graded.isCorrect, score: graded.score, maxScore: graded.maxScore,
        attemptsUsed: used, maxAttempts: max, canRetry: !graded.isCorrect && (max === 0 || used < max),
        explanation: reveal ? target.data.explanation ?? null : null,
        correctOptionIds: reveal ? target.data.correctOptionIds ?? [] : null,
        acceptedAnswers: reveal ? target.data.acceptedAnswers ?? [] : null,
      });
    } catch (error) { deps().sendError(res, error); }
  });
};

export const registerLms32LessonBuilderRoutes = register;
