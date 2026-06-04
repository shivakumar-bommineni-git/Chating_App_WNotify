import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

// DELETE /api/messages/:id — soft delete (only sender can delete)
export async function DELETE(request, { params }) {
  const tokenUser = getCurrentUser()
  if (!tokenUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const message = await prisma.message.findUnique({ where: { id: params.id } })
  if (!message) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (message.senderId !== tokenUser.userId) {
    return NextResponse.json({ error: 'You can only delete your own messages' }, { status: 403 })
  }

  await prisma.message.update({
    where: { id: params.id },
    data: { deleted: true, content: '' },
  })

  return NextResponse.json({ success: true })
}
