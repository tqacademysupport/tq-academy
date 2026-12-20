'use client'

import React, { createContext, useContext, useState, useEffect } from 'react'
import { fetchPublicSettings, invalidateClientCache } from '@/lib/clientCache'
import { getClientSiteSurface, getLmsOrigin, getStorefrontOrigin } from '@/lib/siteSurface'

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
    const dualSurface = process.env.NEXT_PUBLIC_DUAL_SURFACE === 'true'
    if (currentSurface === 'lms') {
      if (dualSurface) {
        window.location.href = `${getStorefrontOrigin()}/sso?logout=1&from=lms`
        return
      }
      window.location.href = '/login'
      return
    }
    if (currentSurface === 'storefront') {
      window.location.href = `${getLmsOrigin()}/sso?logout=1&from=storefront`
      return
    }
    window.location.href =
      typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard')
        ? '/login'
        : '/'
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
        token
          ? fetchWithTimeout('/api/auth/me', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }).catch(() => null)
          : Promise.resolve(null),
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

      if (token) {
        if (userRes?.ok) {
          const userData = await userRes.json();
          currentRole = userData.role || 'GUEST';
          setRole(currentRole as UserRole);
          setUser(userData);
        } else if (userRes && (userRes.status === 401 || userRes.status === 403 || userRes.status === 404)) {
          invalidateClientCache();
          localStorage.removeItem('tq_token');
          setUser(null);
          setRole('GUEST');
          if (window.location.pathname.startsWith('/dashboard')) {
            window.location.href = '/login';
            return;
          }
        }
      }

      // 2. Check maintenance mode
      if (currentSettings.maintenance_mode === 'true' && currentRole !== 'ADMIN') {
        if (window.location.pathname !== '/maintenance' && window.location.pathname !== '/login') {
          window.location.href = '/maintenance';
        }
        return;
      }

      // 3. Enforce login for dashboard
      if (!token && window.location.pathname.startsWith('/dashboard')) {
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
