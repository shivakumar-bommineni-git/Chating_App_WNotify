import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// GET /api/users          → accepted friends only (Chats tab)
// GET /api/users?discover → all approved users with friend status (People tab)
export async function GET(request) {
  const me = getCurrentUser()
  if (!me) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const isDiscover = new URL(request.url).searchParams.has('discover')

  if (isDiscover) {
    // All approved users (not self) with friendship status
    const allUsers = await prisma.user.findMany({
      where: { id: { not: me.userId }, accountStatus: 'APPROVED', role: 'USER' },
      select: { id: true, username: true, email: true, status: true, lastSeen: true },
      orderBy: { username: 'asc' },
    })

    // Get all friend requests involving me
    const requests = await prisma.friendRequest.findMany({
      where: {
        OR: [{ senderId: me.userId }, { receiverId: me.userId }],
      },
    })

    const friendMap = new Map()
    for (const r of requests) {
      const otherId = r.senderId === me.userId ? r.receiverId : r.senderId
      friendMap.set(otherId, { requestId: r.id, status: r.status, isSender: r.senderId === me.userId })
    }

    const users = allUsers.map((u) => ({
      ...u,
      lastSeen: u.lastSeen?.toISOString() || null,
      isOnline: false,
      friendRequest: friendMap.get(u.id) || null,
    }))

    return NextResponse.json({ users })
  }

  // Chats tab: only accepted friends
  const acceptedRequests = await prisma.friendRequest.findMany({
    where: {
      status: 'ACCEPTED',
      OR: [{ senderId: me.userId }, { receiverId: me.userId }],
    },
  })

  const friendIds = acceptedRequests.map((r) =>
    r.senderId === me.userId ? r.receiverId : r.senderId
  )

  if (friendIds.length === 0) return NextResponse.json({ users: [] })

  const users = await prisma.user.findMany({
    where: { id: { in: friendIds } },
    select: { id: true, username: true, email: true, status: true, lastSeen: true, createdAt: true },
    orderBy: { username: 'asc' },
  })

  // Unread counts
  const unreadCounts = await prisma.message.groupBy({
    by: ['senderId'],
    where: { receiverId: me.userId, read: false, senderId: { in: friendIds } },
    _count: { id: true },
  })
  const unreadMap = new Map(unreadCounts.map((u) => [u.senderId, u._count.id]))

  // Last messages
  const lastMessages = await Promise.all(
    users.map(async (u) => {
      const msg = await prisma.message.findFirst({
        where: {
          OR: [
            { senderId: me.userId, receiverId: u.id },
            { senderId: u.id, receiverId: me.userId },
          ],
        },
        orderBy: { createdAt: 'desc' },
        select: { content: true, createdAt: true, deleted: true },
      })
      return { userId: u.id, msg }
    })
  )
  const lastMsgMap = new Map(lastMessages.map((lm) => [lm.userId, lm.msg]))

  const result = users.map((u) => {
    const last = lastMsgMap.get(u.id)
    return {
      ...u,
      lastSeen: u.lastSeen?.toISOString() || null,
      unreadCount: unreadMap.get(u.id) || 0,
      isOnline: false,
      lastMessage: last && !last.deleted ? last.content : null,
      lastMessageAt: last?.createdAt?.toISOString() || null,
    }
  })

  return NextResponse.json({ users: result })
}
