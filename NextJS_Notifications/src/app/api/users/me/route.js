import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// PATCH /api/users/me — update custom status
export async function PATCH(request) {
  const tokenUser = getCurrentUser()
  if (!tokenUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { status } = await request.json()

  await prisma.user.update({
    where: { id: tokenUser.userId },
    data: { status: (status ?? '').trim().slice(0, 80) },
  })

  return NextResponse.json({ success: true })
}
