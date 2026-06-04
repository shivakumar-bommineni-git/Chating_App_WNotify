import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { signToken } from '@/lib/auth'

export async function POST(request) {
  try {
    const { email, password } = await request.json()
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 })
    }

    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } })
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    // Auto-promote ADMIN_EMAIL to admin if no admin exists yet
    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase()
    if (adminEmail && user.email === adminEmail && user.role !== 'ADMIN') {
      const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } })
      if (adminCount === 0) {
        await prisma.user.update({
          where: { id: user.id },
          data: { role: 'ADMIN', accountStatus: 'APPROVED' },
        })
        user.role = 'ADMIN'
        user.accountStatus = 'APPROVED'
      }
    }

    // Block non-approved accounts
    if (user.role !== 'ADMIN') {
      if (user.accountStatus === 'PENDING') {
        return NextResponse.json({ error: 'Your account is pending admin approval. Please wait.' }, { status: 403 })
      }
      if (user.accountStatus === 'REJECTED') {
        return NextResponse.json({ error: 'Your account request was rejected. Contact the admin.' }, { status: 403 })
      }
      if (user.accountStatus === 'SUSPENDED') {
        return NextResponse.json({ error: 'Your account has been suspended. Contact the admin.' }, { status: 403 })
      }
    }

    const token = signToken({
      userId: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
    })

    const response = NextResponse.json({
      user: {
        id: user.id, username: user.username, email: user.email,
        role: user.role, accountStatus: user.accountStatus, createdAt: user.createdAt,
      },
    })

    response.cookies.set('auth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7,
      path: '/',
    })

    return response
  } catch (error) {
    console.error('Login error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
