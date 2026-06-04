import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// Checks live DB status (not cached JWT) — used by pending page to poll approval
export async function GET() {
  const tokenUser = getCurrentUser()
  if (!tokenUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = await prisma.user.findUnique({
    where: { id: tokenUser.userId },
    select: { accountStatus: true, role: true },
  })

  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ accountStatus: user.accountStatus, role: user.role })
}
