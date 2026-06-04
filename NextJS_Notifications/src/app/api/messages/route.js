import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { checkRateLimit } from '@/lib/rateLimit'
import { prisma } from '@/lib/prisma'

const MSG_INCLUDE = {
  sender: { select: { id: true, username: true } },
  replyTo: {
    select: {
      id: true, content: true, deleted: true,
      sender: { select: { id: true, username: true } },
    },
  },
  reactions: { include: { user: { select: { id: true, username: true } } } },
}

// GET /api/messages?userId=xxx&before=<ISO timestamp>
export async function GET(request) {
  const tokenUser = getCurrentUser()
  if (!tokenUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const userId = searchParams.get('userId')
  const before = searchParams.get('before') // cursor: ISO timestamp of oldest loaded msg

  if (!userId) return NextResponse.json({ error: 'userId required' }, { status: 400 })

  const where = {
    AND: [
      {
        OR: [
          { senderId: tokenUser.userId, receiverId: userId },
          { senderId: userId, receiverId: tokenUser.userId },
        ],
      },
      ...(before ? [{ createdAt: { lt: new Date(before) } }] : []),
    ],
  }

  const messages = await prisma.message.findMany({
    where,
    include: MSG_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  const hasMore = messages.length === 50
  messages.reverse() // oldest first for display

  return NextResponse.json({ messages, hasMore })
}

// POST /api/messages — send message (rate limited)
export async function POST(request) {
  const tokenUser = getCurrentUser()
  if (!tokenUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const rl = checkRateLimit(tokenUser.userId)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Slow down — too many messages. Try again in ${rl.retryAfter}s.` },
      { status: 429 }
    )
  }

  const { content, receiverId, replyToId } = await request.json()
  if (!content?.trim() || !receiverId) {
    return NextResponse.json({ error: 'content and receiverId required' }, { status: 400 })
  }

  const receiver = await prisma.user.findUnique({ where: { id: receiverId } })
  if (!receiver) return NextResponse.json({ error: 'Receiver not found' }, { status: 404 })

  const message = await prisma.message.create({
    data: {
      content: content.trim(),
      senderId: tokenUser.userId,
      receiverId,
      ...(replyToId ? { replyToId } : {}),
    },
    include: MSG_INCLUDE,
  })

  return NextResponse.json({ message }, { status: 201 })
}

// PATCH /api/messages — mark messages from senderId as read
export async function PATCH(request) {
  const tokenUser = getCurrentUser()
  if (!tokenUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { senderId } = await request.json()
  if (!senderId) return NextResponse.json({ error: 'senderId required' }, { status: 400 })

  await prisma.message.updateMany({
    where: { senderId, receiverId: tokenUser.userId, read: false },
    data: { read: true },
  })

  return NextResponse.json({ success: true })
}
