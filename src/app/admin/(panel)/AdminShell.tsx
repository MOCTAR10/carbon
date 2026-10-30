'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  LayoutDashboard, Building2, Users, Award, Leaf, UserCheck, CalendarDays, Library,
} from 'lucide-react'
import LoadingScreen from '@/components/LoadingScreen'
import StaffShell from '@/components/StaffShell'

interface AdminUser {
  id: number
  email: string
  firstName: string
  lastName: string
  role: string
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [user, setUser] = useState<AdminUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/auth/me?portal=admin')
      .then(res => {
        if (!res.ok) throw new Error('Not authenticated')
        return res.json()
      })
      .then(data => {
        if (data.role !== 'admin') {
          router.push('/admin/login')
          return
        }
        setUser(data)
        setLoading(false)
      })
      .catch(() => {
        router.push('/admin/login')
      })
  }, [router])

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/admin/login')
  }

  const navItems = [
    { href: '/admin', label: 'Tableau de bord', icon: LayoutDashboard },
    { href: '/admin/companies', label: 'Entreprises', icon: Building2 },
    { href: '/admin/users', label: 'Utilisateurs', icon: Users },
    { href: '/admin/certifications', label: 'Certifications', icon: Award },
    { href: '/admin/inspections',   label: 'Inspections',    icon: CalendarDays },
    { href: '/admin/experts', label: 'Experts', icon: UserCheck },
    { href: '/admin/factors', label: 'Facteurs d’émission', icon: Library },
  ]

  if (loading) return <LoadingScreen theme="dark" label="Espace Administration" />

  return (
    <StaffShell portal="admin" home="/admin" subtitle="Administration" logo={Leaf} accent="brand" nav={navItems} user={user} onLogout={handleLogout}>
      {children}
    </StaffShell>
  )
}
