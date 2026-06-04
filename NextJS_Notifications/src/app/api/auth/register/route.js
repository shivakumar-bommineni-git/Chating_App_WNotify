import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'

export async function POST(request) {
  try {
    const { username, email, password } = await request.json()

    if (!username?.trim() || !email?.trim() || !password) {
      return NextResponse.json({ error: 'Username, email and password are required' }, { status: 400 })
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 })
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: email.trim().toLowerCase() }, { username: username.trim() }] },
    })
    if (existing) {
      return NextResponse.json(
        { error: existing.email === email.trim().toLowerCase() ? 'Email already in use' : 'Username already taken' },
        { status: 409 }
      )
    }

    const hashedPassword = await bcrypt.hash(password, 10)
    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase()
    const isAdmin = adminEmail && email.trim().toLowerCase() === adminEmail

    const user = await prisma.user.create({
      data: {
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password: hashedPassword,
        role: isAdmin ? 'ADMIN' : 'USER',
        accountStatus: isAdmin ? 'APPROVED' : 'PENDING',
      },
      select: { id: true, username: true, email: true, role: true, accountStatus: true },
    })

    // Notify admin via socket (handled in server.js via broadcast)
    // The socket event 'new_join_request' is emitted from the client after successful register

    return NextResponse.json({
      user,
      message: isAdmin
        ? 'Admin account created. You can now login.'
        : 'Registration successful! Your request has been sent to the admin for approval.',
      isAdmin,
    }, { status: 201 })
  } catch (error) {
    console.error('Register error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
