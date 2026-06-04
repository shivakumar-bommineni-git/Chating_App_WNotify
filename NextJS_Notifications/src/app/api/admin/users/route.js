import { NextResponse } from 'next/server'
import { getCurrentUser, requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET(request) {
  const user = getCurrentUser()
  if (!user || !requireAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const filter = searchParams.get('status') // PENDING | APPROVED | REJECTED | SUSPENDED | all

  const where = filter && filter !== 'all' ? { accountStatus: filter } : {}

  const users = await prisma.user.findMany({
    where,
    select: {
      id: true, username: true, email: true,
      role: true, accountStatus: true, status: true,
      lastSeen: true, createdAt: true,
      _count: { select: { sentMessages: true } },
    },
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json({ users })
}
