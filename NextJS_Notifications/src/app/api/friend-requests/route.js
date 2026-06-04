import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// GET — all friend requests involving current user
export async function GET() {
  const me = getCurrentUser()
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [received, sent] = await Promise.all([
    prisma.friendRequest.findMany({
      where: { receiverId: me.userId, status: 'PENDING' },
      include: { sender: { select: { id: true, username: true, email: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.friendRequest.findMany({
      where: { senderId: me.userId, status: 'PENDING' },
      include: { receiver: { select: { id: true, username: true, email: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  return NextResponse.json({ received, sent })
}

// POST — send a friend request
export async function POST(request) {
  const me = getCurrentUser()
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { receiverId } = await request.json()
  if (!receiverId || receiverId === me.userId) {
    return NextResponse.json({ error: 'Invalid receiver' }, { status: 400 })
  }

  const existing = await prisma.friendRequest.findFirst({
    where: {
      OR: [
        { senderId: me.userId, receiverId },
        { senderId: receiverId, receiverId: me.userId },
      ],
    },
  })

  if (existing) {
    if (existing.status === 'ACCEPTED') return NextResponse.json({ error: 'Already friends' }, { status: 409 })
    if (existing.status === 'PENDING') return NextResponse.json({ error: 'Request already sent' }, { status: 409 })
    // REJECTED — allow re-sending by updating
    const updated = await prisma.friendRequest.update({
      where: { id: existing.id },
      data: { status: 'PENDING', senderId: me.userId, receiverId },
      include: { sender: { select: { id: true, username: true } } },
    })
    return NextResponse.json({ request: updated }, { status: 201 })
  }

  const friendRequest = await prisma.friendRequest.create({
    data: { senderId: me.userId, receiverId },
    include: { sender: { select: { id: true, username: true } } },
  })

  return NextResponse.json({ request: friendRequest }, { status: 201 })
}
