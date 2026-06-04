import { NextResponse } from 'next/server'
import { getCurrentUser, requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// PATCH /api/admin/users/:id — update accountStatus or role
export async function PATCH(request, { params }) {
  const user = getCurrentUser()
  if (!user || !requireAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (params.id === user.userId) return NextResponse.json({ error: 'Cannot modify your own account here' }, { status: 400 })

  const body = await request.json()
  const data = {}
  if (body.accountStatus) data.accountStatus = body.accountStatus
  if (body.role) data.role = body.role
  if (body.username) data.username = body.username.trim()

  const updated = await prisma.user.update({
    where: { id: params.id },
    data,
    select: { id: true, username: true, email: true, role: true, accountStatus: true },
  })

  return NextResponse.json({ user: updated })
}

// DELETE /api/admin/users/:id — remove user
export async function DELETE(request, { params }) {
  const user = getCurrentUser()
  if (!user || !requireAdmin(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (params.id === user.userId) return NextResponse.json({ error: 'Cannot delete your own account' }, { status: 400 })

  await prisma.user.delete({ where: { id: params.id } })
  return NextResponse.json({ success: true })
}
