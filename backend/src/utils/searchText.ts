// Chuẩn hóa tìm kiếm tiếng Việt: bỏ dấu, chữ thường, bỏ toàn bộ khoảng trắng ("Tik Tok" = "tiktok").
// So khớp dạng compact đã bao gồm mọi trường hợp khớp dạng chỉ chuẩn hóa khoảng trắng.
export const compactSearchText = (value: string | null | undefined): string =>
  String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, '');

export const matchesSearch = (query: string, fields: (string | null | undefined)[]): boolean => {
  const needle = compactSearchText(query);
  return fields.some((field) => compactSearchText(field).includes(needle));
};
