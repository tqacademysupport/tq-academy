export function publicCourseTitle(title: string) {
  return title
    .normalize('NFC')
    .replace(/(?:tặng\s+kèm\s+)?(?:\(\s*dịch\s+vụ\s+mxh\s*\)|dịch\s+vụ\s+mxh)/giu, '')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:–—-]+|[\s:–—-]+$/g, '')
}
