'use client'

import { teachesClass } from '@/lib/courseDelivery'
import { isLearningNotice } from '@/lib/legacyPayments'
import { useEffect, useMemo, useState } from 'react'
import { getAcademicRoleMeta } from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import { fetchAdminStats, fetchNotifications } from '@/lib/clientCache'
import AdminCommandCenter from '@/components/dashboard/AdminCommandCenter'
import TeacherWorkspace from '@/components/dashboard/TeacherWorkspace'
import StudentLearningHome from '@/components/dashboard/StudentLearningHome'

export default function DashboardPage() {
  const { user, role } = useRole()
  const { courses, purchasedCourseIds, enrollments, isLoaded, coursesError, refreshCourses } = useCourses()
  const [notifications, setNotifications] = useState<any[]>([])
  const [adminStats, setAdminStats] = useState<any>(null)
  const [teaching, setTeaching] = useState<{
    todayClassesCount?: number
    pendingGradingCount?: number
    unresolvedQuestionsCount?: number
  } | null>(null)
  const [teachingState, setTeachingState] = useState<'loading' | 'ok' | 'error'>('loading')
  const [adminState, setAdminState] = useState<'loading' | 'ok' | 'error'>('loading')
  const [reloadKey, setReloadKey] = useState(0)

  const roleMeta = getAcademicRoleMeta(role)

  useEffect(() => {
    const loadDashboardData = async () => {
      if (role === 'ADMIN') setAdminState('loading')
      try {
        const token = localStorage.getItem('tq_token')

        const [notifsData, adminStatsData] = await Promise.all([
          fetchNotifications({ token }),
          role === 'ADMIN' ? fetchAdminStats(token, { force: true }) : Promise.resolve(null),
        ])

        if (Array.isArray(notifsData)) {
          setNotifications(notifsData.filter(isLearningNotice).slice(0, 5))
        }

        if (role === 'ADMIN') {
          setAdminStats(adminStatsData)
          setAdminState(adminStatsData ? 'ok' : 'error')
        }
      } catch (err) {
        console.error(err)
        if (role === 'ADMIN') setAdminState('error')
      }
    }
    loadDashboardData()
  }, [role, reloadKey])

  useEffect(() => {
    if (role !== 'INSTRUCTOR') return
    const token = localStorage.getItem('tq_token')
    setTeachingState('loading')
    fetch('/api/instructor/dashboard-summary', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => {
        setTeaching(data)
        setTeachingState('ok')
      })
      .catch(() => {
        setTeaching(null)
        setTeachingState('error')
      })
  }, [role, reloadKey])

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'active'),
    [courses]
  )

  const myEnrolledCourses = useMemo(() => {
    const byId = new Map<string, any>()
    for (const c of activeCourses) {
      if (purchasedCourseIds.has(c.id)) byId.set(c.id, c)
    }
    for (const enr of enrollments) {
      const ec = (enr as any)?.course
      if (ec && enr.courseId && !byId.has(enr.courseId)) {
        byId.set(enr.courseId, { ...ec, id: enr.courseId })
      }
    }
    return [...byId.values()]
  }, [activeCourses, purchasedCourseIds, enrollments])

  const studentProgress = useMemo(() => {
    let totalLessons = 0
    let completedLessons = 0
    for (const c of myEnrolledCourses) {
      const enr = enrollments.find((e) => e.courseId === c.id)
      totalLessons += enr?.totalProgressSessions ?? 0
      completedLessons += enr?.verifiedSessionsCount ?? 0
    }
    const percent =
      totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0
    return { totalLessons, completedLessons, percent }
  }, [myEnrolledCourses, enrollments])

  const instructorCourses = useMemo(() => {
    if (!user) return []
    return activeCourses.filter(
      (c) =>
        c.instructorId === user.id || (c.schedules || []).some((s) => teachesClass(s, c, user.id))
    )
  }, [activeCourses, user])

  const todaySchedules = useMemo(() => {
    const daysMap = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
    const todayStr = daysMap[new Date().getDay()]
    const now = new Date()
    const todayDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`

    const list: { course: any; schedule: any }[] = []
    for (const course of instructorCourses) {
      for (const sched of course.schedules || []) {
        if (!teachesClass(sched, course, user?.id)) continue
        if (!sched.days || sched.days.includes(todayStr) || sched.days === todayDateStr) {
          list.push({ course, schedule: sched })
        }
      }
    }
    return list
  }, [instructorCourses, user])

  const progressByCourse = useMemo(() => {
    const map: Record<string, { percent: number; completed?: number; total?: number }> = {}
    for (const enr of enrollments) {
      if (enr.progressPercent != null && (enr.totalProgressSessions ?? 0) > 0) {
        map[enr.courseId] = {
          percent: enr.progressPercent,
          completed: enr.verifiedSessionsCount,
          total: enr.totalProgressSessions,
        }
      }
    }
    return map
  }, [enrollments])

  if (roleMeta.key === 'ADMIN') {
    return (
      <AdminCommandCenter
        adminState={adminState}
        adminStats={adminStats}
        onRetryStats={() => setReloadKey((k) => k + 1)}
        activeCourseCount={activeCourses.length}
        totalLessons={activeCourses.reduce((sum, c) => sum + (c.curriculum?.length || c.lessons || 0), 0)}
        notifications={notifications}
      />
    )
  }

  if (roleMeta.key === 'INSTRUCTOR') {
    return (
      <TeacherWorkspace
        user={user}
        teachingState={teachingState}
        teaching={teaching}
        onRetrySummary={() => setReloadKey((k) => k + 1)}
        instructorCourses={instructorCourses}
        todaySchedules={todaySchedules}
        notifications={notifications}
      />
    )
  }

  return (
    <StudentLearningHome
      user={user}
      role={role}
      isLoaded={isLoaded}
      coursesError={coursesError}
      onRetryCourses={() => void refreshCourses(true)}
      myEnrolledCourses={myEnrolledCourses}
      enrollments={enrollments}
      studentProgress={studentProgress}
      progressByCourse={progressByCourse}
      notifications={notifications}
    />
  )
}
