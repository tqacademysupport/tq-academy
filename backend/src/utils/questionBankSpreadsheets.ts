import { deflateRawSync, inflateRawSync } from 'node:zlib';

// Đọc/ghi .csv (UTF-8 BOM, RFC-4180) và .xlsx (OOXML ZIP chuẩn) chỉ bằng Node built-in — không thêm package npm.

export const MAX_IMPORT_ROWS = 500;
const MAX_INFLATED_BYTES = 20 * 1024 * 1024;
const MAX_FILE_BYTES = 8 * 1024 * 1024;

export type SheetTable = { headers: string[]; rows: { rowNumber: number; cells: Record<string, string> }[] };

export class SpreadsheetError extends Error {}

// ---------------------------------------------------------------- CSV
const FORMULA_START = /^[=+\-@\t\r]/;

/** Chống CSV/formula injection: ô bắt đầu bằng = + - @ (hoặc tab/CR) được thêm dấu nháy đơn khi xuất. */
export const guardFormula = (value: string) => (FORMULA_START.test(value) ? `'${value}` : value);
/** Ngược lại khi nhập: bỏ dấu nháy bảo vệ để dữ liệu xuất ra rồi nhập lại không bị biến dạng. */
export const unguardFormula = (value: string) => (/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value);

const csvCell = (value: string) => {
  const safe = guardFormula(value);
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function writeCsv(headers: string[], rows: string[][]): Buffer {
  const lines = [headers, ...rows].map((row) => row.map((cell) => csvCell(String(cell ?? ''))).join(','));
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

export function parseCsvRecords(input: string): string[][] {
  const textValue = input.replace(/^\uFEFF/, '');
  const firstLine = textValue.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = !firstLine.includes(',') && firstLine.includes(';') ? ';' : ',';
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let touched = false;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c !== '') || touched) records.push(row);
    row = []; cell = ''; touched = false;
  };
  for (let i = 0; i < textValue.length; i += 1) {
    const ch = textValue[i];
    if (quoted) {
      if (ch === '"') {
        if (textValue[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') { quoted = true; touched = true; }
    else if (ch === delimiter) { row.push(cell); cell = ''; touched = true; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && textValue[i + 1] === '\n') i += 1;
      endRow();
    } else cell += ch;
  }
  if (quoted) throw new SpreadsheetError('Tệp CSV có dấu ngoặc kép chưa đóng.');
  if (cell !== '' || row.length > 0) endRow();
  return records;
}

// ---------------------------------------------------------------- bảng → đối tượng
function recordsToTable(records: string[][]): SheetTable {
  if (records.length === 0) throw new SpreadsheetError('Tệp không có dữ liệu.');
  const headers = records[0].map((h) => h.replace(/^\uFEFF/, '').trim());
  if (!headers.some(Boolean)) throw new SpreadsheetError('Dòng tiêu đề trống.');
  const rows: SheetTable['rows'] = [];
  for (let i = 1; i < records.length; i += 1) {
    const cells: Record<string, string> = {};
    let any = false;
    headers.forEach((h, c) => {
      if (!h) return;
      const value = unguardFormula(String(records[i][c] ?? '').trim());
      if (value) any = true;
      cells[h] = value;
    });
    if (any) rows.push({ rowNumber: i + 1, cells });
  }
  if (rows.length > MAX_IMPORT_ROWS) throw new SpreadsheetError(`Mỗi lần nhập tối đa ${MAX_IMPORT_ROWS} dòng.`);
  return { headers, rows };
}

export const readCsvTable = (data: string | Buffer): SheetTable =>
  recordsToTable(parseCsvRecords(typeof data === 'string' ? data : data.toString('utf8')));

// ---------------------------------------------------------------- ZIP tối giản
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function zipStore(files: { name: string; data: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const compressed = deflateRawSync(file.data);
    const crc = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(file.data.length, 22); local.writeUInt16LE(name.length, 26);
    locals.push(local, name, compressed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10); central.writeUInt16LE(dosTime, 12); central.writeUInt16LE(dosDate, 14); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(file.data.length, 24); central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + compressed.length;
  }
  const centralBuffer = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuffer, end]);
}

export function zipRead(buffer: Buffer): Map<string, Buffer> {
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 65535); i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new SpreadsheetError('Tệp không phải định dạng .xlsx hợp lệ.');
  const count = buffer.readUInt16LE(end + 10);
  let pointer = buffer.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  let total = 0;
  for (let n = 0; n < count; n += 1) {
    if (pointer + 46 > buffer.length || buffer.readUInt32LE(pointer) !== 0x02014b50) throw new SpreadsheetError('Tệp .xlsx bị hỏng.');
    const method = buffer.readUInt16LE(pointer + 10);
    const csize = buffer.readUInt32LE(pointer + 20);
    const nlen = buffer.readUInt16LE(pointer + 28);
    const elen = buffer.readUInt16LE(pointer + 30);
    const clen = buffer.readUInt16LE(pointer + 32);
    const localOffset = buffer.readUInt32LE(pointer + 42);
    const name = buffer.subarray(pointer + 46, pointer + 46 + nlen).toString('utf8');
    pointer += 46 + nlen + elen + clen;
    if (name.endsWith('/')) continue;
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new SpreadsheetError('Tệp .xlsx bị hỏng.');
    const start = localOffset + 30 + buffer.readUInt16LE(localOffset + 26) + buffer.readUInt16LE(localOffset + 28);
    const body = buffer.subarray(start, start + csize);
    let data: Buffer;
    if (method === 0) data = Buffer.from(body);
    else if (method === 8) data = inflateRawSync(body, { maxOutputLength: MAX_INFLATED_BYTES });
    else throw new SpreadsheetError('Tệp .xlsx dùng kiểu nén không được hỗ trợ.');
    total += data.length;
    if (total > MAX_INFLATED_BYTES) throw new SpreadsheetError('Tệp .xlsx giải nén quá lớn.');
    files.set(name, data);
  }
  return files;
}

// ---------------------------------------------------------------- XLSX
const xmlEscape = (value: string) => value
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xmlDecode = (value: string) => value
  .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const columnName = (index: number) => {
  let n = index + 1;
  let out = '';
  while (n > 0) { const m = (n - 1) % 26; out = String.fromCharCode(65 + m) + out; n = Math.floor((n - 1) / 26); }
  return out;
};
const columnIndex = (ref: string) => {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
};

export function writeXlsx(headers: string[], rows: string[][], sheetName = 'Questions'): Buffer {
  const cell = (value: string, col: number, row: number, bold = false) =>
    `<c r="${columnName(col)}${row}" t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
  const sheetRows = [headers, ...rows].map((r, i) =>
    `<row r="${i + 1}">${r.map((v, c) => cell(String(v ?? ''), c, i + 1, i === 0)).join('')}</row>`).join('');
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>';
  const safeName = xmlEscape(sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet1');
  const files = [
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${safeName}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
  ].map((f) => ({ name: f.name, data: Buffer.from(f.data, 'utf8') }));
  return zipStore(files);
}

export function readXlsxTable(buffer: Buffer): SheetTable {
  if (buffer.length > MAX_FILE_BYTES) throw new SpreadsheetError('Tệp quá lớn (tối đa 8MB).');
  const files = zipRead(buffer);
  const sheetName = [...files.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new SpreadsheetError('Không tìm thấy trang tính trong tệp .xlsx.');
  const shared: string[] = [];
  const sharedXml = files.get('xl/sharedStrings.xml')?.toString('utf8');
  if (sharedXml) {
    for (const si of sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      const withoutPhonetic = si[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
      shared.push(xmlDecode([...withoutPhonetic.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join('')));
    }
  }
  const xml = files.get(sheetName)!.toString('utf8');
  const records: string[][] = [];
  let autoRow = 0;
  for (const rowMatch of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    autoRow += 1;
    const rowNumber = Number(/\br="(\d+)"/.exec(rowMatch[1])?.[1]) || autoRow;
    const values: string[] = [];
    let autoCol = 0;
    for (const c of (rowMatch[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const col = /\br="([A-Z]+)\d+"/i.test(attrs) ? columnIndex(/\br="([A-Z]+\d+)"/i.exec(attrs)![1]) : autoCol;
      autoCol = col + 1;
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? 'n';
      const body = c[2] ?? '';
      let value = '';
      if (type === 'inlineStr') value = xmlDecode([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
      else {
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '';
        if (type === 's') value = shared[Number(v)] ?? '';
        else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE';
        else value = xmlDecode(v);
      }
      values[col] = value;
    }
    for (let i = 0; i < values.length; i += 1) values[i] ??= '';
    // Chèn dòng trống nếu Excel bỏ qua số dòng để rowNumber khớp số dòng thật.
    while (records.length + 1 < rowNumber) records.push([]);
    records.push(values);
  }
  return recordsToTable(records);
}

export function readSpreadsheet(format: string, data: Buffer): SheetTable {
  if (data.length === 0) throw new SpreadsheetError('Tệp trống.');
  if (data.length > MAX_FILE_BYTES) throw new SpreadsheetError('Tệp quá lớn (tối đa 8MB).');
  if (format === 'xlsx') return readXlsxTable(data);
  return readCsvTable(data);
}
