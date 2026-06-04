import { NextResponse } from 'next/server'
import { getCurrentUser, requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET() {
  const user = getCurrentUser()
  if (!user || !requireAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const [total, pending, approved, rejected, suspended, messages] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { accountStatus: 'PENDING' } }),
    prisma.user.count({ where: { accountStatus: 'APPROVED' } }),
    prisma.user.count({ where: { accountStatus: 'REJECTED' } }),
    prisma.user.count({ where: { accountStatus: 'SUSPENDED' } }),
    prisma.message.count(),
  ])

  return NextResponse.json({ total, pending, approved, rejected, suspended, messages })
}
