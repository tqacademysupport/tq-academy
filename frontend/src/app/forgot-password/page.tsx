"use client";
import { useState } from 'react';
import Link from 'next/link';
import TqBrandLogo from '@/components/layout/TqBrandLogo';
import '@/components/store/store.css';
import AuthTurnstile, { authTurnstileError, useAuthTurnstile } from '@/components/AuthTurnstile';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const challenge = useAuthTurnstile();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError('Vui lòng nhập email');
      return;
    }
    
    if (loading) return;
    const turnstileToken = challenge.takeToken();
    if (!turnstileToken) return;

    setLoading(true);
    setError('');
    setMessage('');
    
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, turnstileToken })
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(authTurnstileError(data.error) || 'Lỗi hệ thống');
      }
      
      setMessage(data.message || 'Email khôi phục đã được gửi. Vui lòng kiểm tra hòm thư của bạn.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      challenge.reset();
      setLoading(false);
    }
  };

  return (
    <div className="tqs-auth min-h-screen flex items-center justify-center bg-background relative px-4 py-6">
      <div className="academy-auth-panel">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center justify-center mb-4">
            <TqBrandLogo variant="auto" size="md" />
          </Link>
          <h1 className="academy-page-title mb-2">Quên mật khẩu</h1>
          <p className="text-on-surface-variant text-sm">Nhập email của bạn để nhận link khôi phục</p>
        </div>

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
            <label className="text-sm font-medium text-on-surface-variant">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="academy-auth-input"
              placeholder="Nhập email của bạn..."
            />
          </div>

          <AuthTurnstile key={challenge.attempt} onToken={challenge.onToken} retry={challenge.reset} />

          <button
            type="submit"
            disabled={loading || !challenge.ready}
            className="btn-primary w-full rounded-lg px-4 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Đang gửi...' : 'Gửi link khôi phục'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <Link href="/login" className="text-sm text-primary hover:underline">
            Quay lại đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
}
