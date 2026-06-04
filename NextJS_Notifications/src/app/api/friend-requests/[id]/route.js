import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// PATCH — accept or reject a received request
export async function PATCH(request, { params }) {
  const me = getCurrentUser()
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { status } = await request.json() // 'ACCEPTED' | 'REJECTED'
  if (!['ACCEPTED', 'REJECTED'].includes(status)) {
    return NextResponse.json({ error: 'status must be ACCEPTED or REJECTED' }, { status: 400 })
  }

  const fr = await prisma.friendRequest.findUnique({ where: { id: params.id } })
  if (!fr) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (fr.receiverId !== me.userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const updated = await prisma.friendRequest.update({
    where: { id: params.id },
    data: { status },
    include: {
      sender: { select: { id: true, username: true } },
      receiver: { select: { id: true, username: true } },
    },
  })

  return NextResponse.json({ request: updated })
}

// DELETE — cancel a sent request
export async function DELETE(request, { params }) {
  const me = getCurrentUser()
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const fr = await prisma.friendRequest.findUnique({ where: { id: params.id } })
  if (!fr) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (fr.senderId !== me.userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  await prisma.friendRequest.delete({ where: { id: params.id } })
  return NextResponse.json({ success: true })
}
