'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { io } from 'socket.io-client'

export default function PendingPage() {
  const router = useRouter()
  const socketRef = useRef(null)
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [polling, setPolling] = useState(true)
  const [user, setUser] = useState(null)

  // Socket.io for real-time approval/rejection
  useEffect(() => {
    const socket = io(window.location.origin, { transports: ['websocket', 'polling'] })
    socketRef.current = socket

    socket.on('user_approved', () => {
      setStatus('APPROVED')
      setTimeout(() => router.push('/chat'), 1000)
    })

    socket.on('user_rejected', () => {
      setStatus('REJECTED')
      setPolling(false)
    })

    socket.on('user_suspended', () => {
      setStatus('SUSPENDED')
      setPolling(false)
    })

    return () => { socket.disconnect() }
  }, [router])

  useEffect(() => {
    const checkStatus = async () => {
      const res = await fetch('/api/auth/status')
      if (!res.ok) { router.push('/login'); return }
      const d = await res.json()
      setStatus(d.accountStatus)

      if (d.accountStatus === 'APPROVED') {
        router.push('/chat')
      } else if (d.accountStatus === 'REJECTED') {
        setPolling(false)
      }

      // Get user info
      const meRes = await fetch('/api/auth/me')
      if (meRes.ok) {
        const meData = await meRes.json()
        setUser(meData.user)
      }

      setLoading(false)
    }

    checkStatus()

    // Poll every 3 seconds if still pending
    const interval = setInterval(() => {
      if (polling) checkStatus()
    }, 3000)

    return () => clearInterval(interval)
  }, [router, polling])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-950">
        <div className="text-center">
          <div className="w-12 h-12 border-3 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-500">Checking your status...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-center h-screen bg-gray-950 p-4">
      <div className="w-full max-w-md">

        {status === 'PENDING' && (
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-yellow-900/40 rounded-full mb-6">
              <svg className="w-10 h-10 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>

            <h1 className="text-2xl font-bold text-white mb-2">Awaiting Approval</h1>
            <p className="text-gray-400 mb-6">
              Your registration request has been sent to the admin. You'll be able to access the chat once approved.
            </p>

            {user && (
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-6 text-left">
                <div className="space-y-2">
                  <div>
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Username</p>
                    <p className="text-white font-medium">{user.username}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Email</p>
                    <p className="text-white font-medium">{user.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Status</p>
                    <p className="text-yellow-400 font-medium flex items-center gap-2">
                      <span className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse" />
                      Pending
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="bg-blue-900/30 border border-blue-700/50 rounded-xl p-4 mb-6">
              <p className="text-sm text-blue-300">
                This page will automatically refresh when the admin approves your request. You can close this tab and return later.
              </p>
            </div>

            <button
              onClick={() => router.push('/login')}
              className="w-full px-4 py-3 bg-gray-800 hover:bg-gray-700 text-white font-medium rounded-xl transition-colors"
            >
              Back to Login
            </button>
          </div>
        )}

        {status === 'REJECTED' && (
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-red-900/40 rounded-full mb-6">
              <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>

            <h1 className="text-2xl font-bold text-white mb-2">Request Rejected</h1>
            <p className="text-gray-400 mb-6">
              Your registration request was not approved by the admin. Please contact the administrator or try registering again with different information.
            </p>

            <div className="space-y-3">
              <button
                onClick={() => router.push('/register')}
                className="w-full px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-colors"
              >
                Try Again
              </button>
              <button
                onClick={() => router.push('/login')}
                className="w-full px-4 py-3 bg-gray-800 hover:bg-gray-700 text-white font-medium rounded-xl transition-colors"
              >
                Back to Login
              </button>
            </div>
          </div>
        )}

        {status === 'SUSPENDED' && (
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-red-900/40 rounded-full mb-6">
              <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
              </svg>
            </div>

            <h1 className="text-2xl font-bold text-white mb-2">Account Suspended</h1>
            <p className="text-gray-400 mb-6">
              Your account has been suspended by the admin. Please contact the administrator to learn more.
            </p>

            <button
              onClick={() => router.push('/login')}
              className="w-full px-4 py-3 bg-gray-800 hover:bg-gray-700 text-white font-medium rounded-xl transition-colors"
            >
              Back to Login
            </button>
          </div>
        )}

      </div>
    </div>
  )
}
