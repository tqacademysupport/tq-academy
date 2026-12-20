"use client";
import { useState, Suspense } from 'react';
import AuthTurnstile, { authTurnstileError, useAuthTurnstile } from '@/components/AuthTurnstile';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import TqBrandLogo from '@/components/layout/TqBrandLogo';
import '@/components/store/store.css';


function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const router = useRouter();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const challenge = useAuthTurnstile();

  if (!token) {
    return (
      <div className="text-center">
        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/50 rounded-xl text-red-500 text-sm">
          Đường dẫn không hợp lệ hoặc đã thiếu mã Token.
        </div>
        <Link href="/login" className="text-primary hover:underline">
          Quay lại trang Đăng nhập
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp!');
      return;
    }

    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    
    if (loading) return;
    const turnstileToken = challenge.takeToken();
    if (!turnstileToken) return;

    setLoading(true);
    setError('');
    setMessage('');
    
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password, turnstileToken })
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(authTurnstileError(data.error) || 'Lỗi hệ thống');
      }
      
      setMessage('Đặt lại mật khẩu thành công! Chuyển hướng sau 3 giây...');
      setTimeout(() => {
        router.push('/login');
      }, 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      challenge.reset();
      setLoading(false);
    }
  };

  return (
    <>
      {error && (
        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/50 rounded-xl text-red-500 text-sm">
          {error}
        </div>
      )}

      {message && (
        <div className="mb-6 p-4 bg-green-500/10 border border-green-500/50 rounded-xl text-primary text-sm">
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-2">
          <label className="text-sm font-medium text-on-surface-variant">Mật khẩu mới</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="academy-auth-input"
            placeholder="Nhập mật khẩu mới..."
            required
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-on-surface-variant">Nhập lại mật khẩu mới</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="academy-auth-input"
            placeholder="Xác nhận mật khẩu..."
            required
          />
        </div>

        <AuthTurnstile key={challenge.attempt} onToken={challenge.onToken} retry={challenge.reset} />

        <button
          type="submit"
          disabled={loading || !!message || !challenge.ready}
          className="btn-primary w-full rounded-lg px-4 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Đang xử lý...' : 'Lưu mật khẩu mới'}
        </button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="tqs-auth min-h-screen flex items-center justify-center bg-background relative px-4 py-6">
      <div className="academy-auth-panel">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center justify-center mb-4">
            <TqBrandLogo variant="auto" size="md" />
          </Link>
          <h1 className="academy-page-title mb-2">Đặt lại mật khẩu</h1>
          <p className="text-on-surface-variant text-sm">Nhập mật khẩu mới cho tài khoản của bạn</p>
        </div>

        <Suspense fallback={<p role="status" className="text-on-surface-variant text-center">Đang tải…</p>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
