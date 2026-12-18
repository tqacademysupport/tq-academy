// Tính năng đại lý đã bỏ. Tài khoản cũ còn mang DAI_LY_* trong DB được xử lý như học viên,
// không sửa dữ liệu.
export const isRetiredRole = (role: unknown): boolean =>
  typeof role === 'string' && role.startsWith('DAI_LY_')

export const effectiveRole = <T>(role: T): T | 'HOC_VIEN' =>
  isRetiredRole(role) ? 'HOC_VIEN' : role
