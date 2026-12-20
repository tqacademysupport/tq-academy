'use client'

import React, { createContext, useContext, useState, useEffect } from 'react'
import { fetchPublicSettings, invalidateClientCache } from '@/lib/clientCache'
import { getClientSiteSurface, getLmsOrigin, getStorefrontOrigin, isDualSurfaceEnabled } from '@/lib/siteSurface'

export type UserRole = 'GUEST' | 'HOC_VIEN' | 'INSTRUCTOR' | 'ADMIN' | 'TECHNICIAN'

interface UserData {
  id: string
  studentCode?: string | null
  name: string
  email: string
  role: UserRole
  hasLmsAccess?: boolean
  enrollmentCount?: number
  phone?: string
  isTwoFactorEnabled?: boolean
  isEmailVerified?: boolean
  createdAt: string
}

interface RoleContextType {
  role: UserRole
  setRole: (role: UserRole) => void
  user: UserData | null
  hasLmsAccess: boolean
  isLoading: boolean
  refreshUser: () => Promise<void>
  logout: () => void
  settings: any
  settingsLoaded: boolean
}

const RoleContext = createContext<RoleContextType | undefined>(undefined)

export const RoleProvider = ({ children }: { children: React.ReactNode }) => {
  const [role, setRole] = useState<UserRole>('GUEST')
  const [user, setUser] = useState<UserData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [settings, setSettings] = useState<any>({})
  const [settingsLoaded, setSettingsLoaded] = useState<boolean>(false)

  const logout = () => {
    invalidateClientCache()
    localStorage.removeItem('tq_token')
    localStorage.removeItem('tq_user')
    setUser(null)
    setRole('GUEST')
    const currentSurface = getClientSiteSurface()
    const dualSurface = isDualSurfaceEnabled()
    const destination =
      currentSurface === 'lms'
        ? dualSurface
          ? `${getStorefrontOrigin()}/sso?logout=1&from=lms`
          : '/login'
        : currentSurface === 'storefront'
        ? `${getLmsOrigin()}/sso?logout=1&from=storefront`
        : typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard')
        ? '/login'
        : '/'

    // Chờ tối đa 800ms để xóa cookie SSO `tq_session` trên `.tqacademy.click` trước khi chuyển trang.
    const clearCookieReq = fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
    }).catch(() => {})
    const cap = new Promise<void>((resolve) => window.setTimeout(resolve, 800))
    void Promise.race([clearCookieReq, cap]).finally(() => {
      window.location.href = destination
    })
  }

  const fetchUser = async (silent = false) => {
    const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 12000) => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(url, { ...options, signal: controller.signal });
      } finally {
        window.clearTimeout(timer);
      }
    };

    try {
      if (!silent) setIsLoading(true);
      const token = localStorage.getItem('tq_token');

      // Fetch public settings (deduplicated + 30s cached) and current user in parallel
      const [settingsData, userRes] = await Promise.all([
        fetchPublicSettings({ timeoutMs: 12000 }).catch(() => null),
        // Luôn gọi kèm cookie SSO; có tq_token thì gửi thêm Bearer.
        fetchWithTimeout('/api/auth/me', {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          cache: 'no-store',
        }).catch(() => null),
      ]);

      let currentSettings: any = {};
      if (settingsData && typeof settingsData === 'object') {
        currentSettings = { ...settingsData };
        const formatUrl = (url: string) => {
          if (!url) return '';
          if (!url.startsWith('http://') && !url.startsWith('https://')) {
            return `https://${url}`;
          }
          return url;
        };
        currentSettings.contact_zalo = formatUrl(currentSettings.contact_zalo);
        currentSettings.contact_facebook = formatUrl(currentSettings.contact_facebook);
        currentSettings.contact_telegram = formatUrl(currentSettings.contact_telegram);
        setSettings(currentSettings);
      }
      setSettingsLoaded(true);

      let currentRole = 'GUEST';

      let unauthenticated = false;
      if (userRes?.ok) {
        const userData = await userRes.json().catch(() => null);
        if (userData && userData.role) {
          currentRole = userData.role;
          setRole(currentRole as UserRole);
          setUser(userData);
        } else {
          unauthenticated = true;
        }
      } else if (userRes && (userRes.status === 401 || userRes.status === 403 || userRes.status === 404)) {
        unauthenticated = true;
        invalidateClientCache();
        if (token) localStorage.removeItem('tq_token');
        setUser(null);
        setRole('GUEST');
      }

      // 2. Check maintenance mode
      if (currentSettings.maintenance_mode === 'true' && currentRole !== 'ADMIN') {
        if (window.location.pathname !== '/maintenance' && window.location.pathname !== '/login') {
          window.location.href = '/maintenance';
        }
        return;
      }

      // 3. Chỉ ép đăng nhập khi /api/auth/me xác nhận chưa đăng nhập (không dựa vào localStorage trống)
      if (unauthenticated && window.location.pathname.startsWith('/dashboard')) {
        window.location.href = '/login';
        return;
      }

    } catch (err) {
      console.error('Failed to fetch user data', err);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchUser()
  }, [])

  const handleSetRole = async (newRole: UserRole) => {
    setRole(newRole)
    // Thường sẽ gọi API để đổi role, nhưng tạm thời fake UI
  }

  const hasLmsAccess = Boolean(
    user &&
      (user.role === 'ADMIN' ||
        user.role === 'INSTRUCTOR' ||
        user.hasLmsAccess === true)
  )

  return (
    <RoleContext.Provider value={{ 
      role, 
      setRole: handleSetRole, 
      user, 
      hasLmsAccess,
      isLoading,
      refreshUser: fetchUser, 
      logout,
      settings,
      settingsLoaded
    }}>
      {children}
    </RoleContext.Provider>
  )
}


export const useRole = () => {
  const context = useContext(RoleContext)
  if (context === undefined) {
    throw new Error('useRole must be used within a RoleProvider')
  }
  return context
}
