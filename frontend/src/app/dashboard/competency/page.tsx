'use client'

import { useRole } from '@/context/RoleContext'
import Spinner from '@/components/ui/Spinner'
import CompetencyStaffView from '@/components/assessment/CompetencyStaffView'
import CompetencyStudentView from '@/components/assessment/CompetencyStudentView'

export default function CompetencyPage() {
  const { role, isLoading } = useRole()

  if (isLoading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center">
        <Spinner size={28} className="text-[#0A54C2] dark:text-[#8EC5FF]" label="Đang tải không gian Năng lực & Khảo thí" />
      </div>
    )
  }

  if (role === 'ADMIN' || role === 'INSTRUCTOR') {
    return <CompetencyStaffView />
  }

  return <CompetencyStudentView />
}
