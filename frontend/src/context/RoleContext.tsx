'use client'

import React, { createContext, useContext, useState, useEffect } from 'react'
import { fetchPublicSettings, invalidateClientCache } from '@/lib/clientCache'

export type UserRole = 'GUEST' | 'HOC_VIEN' | 'DAI_LY_1' | 'DAI_LY_2' | 'DAI_LY_3' | 'DAI_LY_4' | 'INSTRUCTOR' | 'ADMIN' | 'TECHNICIAN'

interface UserData {
  agencyDiscounts?: any[];
  id: string
  studentCode?: string | null
  name: string
  email: string
  role: UserRole
  agencyLevel: number
  phone?: string
  isTwoFactorEnabled?: boolean
  isEmailVerified?: boolean
  createdAt: string
}

interface RoleContextType {
  role: UserRole
  setRole: (role: UserRole) => void
  user: UserData | null
  isLoading: boolean
  refreshUser: () => Promise<void>
  getDiscountPercentage: () => number
  getDiscountFor: (itemType: string, itemIds: string | string[]) => number
  logout: () => void
  settings: any
}

const RoleContext = createContext<RoleContextType | undefined>(undefined)

export const RoleProvider = ({ children }: { children: React.ReactNode }) => {
  const [role, setRole] = useState<UserRole>('GUEST')
  const [user, setUser] = useState<UserData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [settings, setSettings] = useState<any>({})

  const logout = () => {
    invalidateClientCache()
    localStorage.removeItem('tq_token')
    setUser(null)
    setRole('GUEST')
    window.location.href = '/login'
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

  const getDiscountPercentage = () => {
    switch (role) {
      case 'ADMIN': return 100 // Miễn phí hoặc tuỳ chỉnh
      case 'DAI_LY_4': return parseInt(settings.discount_DAI_LY_4) || 30
      case 'DAI_LY_3': return parseInt(settings.discount_DAI_LY_3) || 25
      case 'DAI_LY_2': return parseInt(settings.discount_DAI_LY_2) || 20
      case 'DAI_LY_1': return parseInt(settings.discount_DAI_LY_1) || 15
      case 'HOC_VIEN': return parseInt(settings.discount_HOC_VIEN) || 10
      case 'GUEST':
      default: return 0
    }
  }

  const getDiscountFor = (itemType: string, itemIds: string | string[]) => {
    if (role === 'ADMIN') return 100;
    
    let maxPercent = -1;
    
    // 1. Check specific Agency Discounts if they exist
    if (user?.agencyDiscounts && user.agencyDiscounts.length > 0) {
      const ids = Array.isArray(itemIds) ? itemIds : [itemIds];
      for (const id of ids) {
        const specific = user.agencyDiscounts.find((d: any) => d.itemType === itemType && d.itemId === id);
        if (specific && specific.discountPercent > maxPercent) {
          maxPercent = specific.discountPercent;
        }
      }
      
      const all = user.agencyDiscounts.find((d: any) => d.itemType === itemType && d.itemId === 'ALL');
      if (all && all.discountPercent > maxPercent) {
        maxPercent = all.discountPercent;
      }
    }
    
    if (maxPercent > -1) return maxPercent;
    
    // 2. Fallback to global settings discount for the user's role
    const globalDiscountKey = `discount_${role}`;
    if (settings && settings[globalDiscountKey]) {
      return parseFloat(settings[globalDiscountKey]) || 0;
    }
    
    return 0;
  }

  return (
    <RoleContext.Provider value={{ 
      role, 
      setRole: handleSetRole, 
      user, 
      isLoading,
      refreshUser: fetchUser, 
      getDiscountPercentage,
      getDiscountFor,
      logout,
      settings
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
