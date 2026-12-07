'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { UserCheck, LayoutDashboard, Award } from 'lucide-react'
import LoadingScreen from '@/components/LoadingScreen'
import StaffShell from '@/components/StaffShell'

interface ExpertUser {
  id: number
  email: string
  firstName: string
  lastName: string
}

export default function ExpertShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [user, setUser] = useState<ExpertUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/auth/me?portal=expert')
      .then(res => {
        if (!res.ok) throw new Error('Not authenticated')
        return res.json()
      })
      .then(data => {
        if (data.role !== 'expert') {
          router.push('/expert/login')
          return
        }
        setUser(data)
        setLoading(false)
      })
      .catch(() => {
        router.push('/expert/login')
      })
  }, [router])

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/expert/login')
  }

  const navItems = [
    { href: '/expert', label: 'Tableau de bord', icon: LayoutDashboard },
    { href: '/expert/certifications', label: 'Audits terrain', icon: Award },
  ]

  if (loading) return <LoadingScreen theme="dark" label="Espace Expert" />

  return (
    <StaffShell portal="expert" home="/expert" subtitle="Espace Expert" logo={UserCheck} accent="blue" nav={navItems} user={user} onLogout={handleLogout}>
      {children}
    </StaffShell>
  )
}
