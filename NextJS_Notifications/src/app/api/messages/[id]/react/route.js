import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// POST /api/messages/:id/react — toggle or change reaction (one per user per message)
export async function POST(request, { params }) {
  const tokenUser = getCurrentUser()
  if (!tokenUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { emoji } = await request.json()
  if (!emoji) return NextResponse.json({ error: 'emoji required' }, { status: 400 })

  const existing = await prisma.reaction.findUnique({
    where: { userId_messageId: { userId: tokenUser.userId, messageId: params.id } },
  })

  let action
  if (existing) {
    if (existing.emoji === emoji) {
      await prisma.reaction.delete({ where: { id: existing.id } })
      action = 'removed'
    } else {
      await prisma.reaction.update({ where: { id: existing.id }, data: { emoji } })
      action = 'changed'
    }
  } else {
    await prisma.reaction.create({
      data: { emoji, userId: tokenUser.userId, messageId: params.id },
    })
    action = 'added'
  }

  // Return full updated reaction list for this message
  const reactions = await prisma.reaction.findMany({
    where: { messageId: params.id },
    include: { user: { select: { id: true, username: true } } },
  })

  return NextResponse.json({ action, reactions })
}
