'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function AdminDashboard() {
  const router = useRouter()
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/admin/stats')
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d) setStats(d) })
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-950">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-500 text-sm">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Header */}
      <div className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
        <button
          onClick={() => { fetch('/api/auth/logout', { method: 'POST' }); router.push('/login'); router.refresh() }}
          className="px-4 py-2 bg-red-900/40 hover:bg-red-900/60 text-red-300 rounded-lg transition-colors text-sm font-medium"
        >
          Logout
        </button>
      </div>

      {/* Stats Grid */}
      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          {[
            { label: 'Total Users', value: stats?.total, color: 'blue' },
            { label: 'Pending Approval', value: stats?.pending, color: 'yellow', highlight: stats?.pending > 0 },
            { label: 'Approved', value: stats?.approved, color: 'green' },
            { label: 'Rejected', value: stats?.rejected, color: 'red' },
            { label: 'Suspended', value: stats?.suspended, color: 'orange' },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`bg-gray-900 border rounded-xl p-4 ${
                stat.highlight ? `border-${stat.color}-500/50` : 'border-gray-800'
              }`}
            >
              <p className={`text-xs font-semibold uppercase tracking-wider text-${stat.color}-400`}>
                {stat.label}
              </p>
              <p className="text-3xl font-bold text-white mt-2">{stat.value ?? '-'}</p>
            </div>
          ))}
        </div>

        {/* Navigation */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/admin/users"
            className="bg-gray-900 border border-gray-800 hover:border-blue-700 rounded-xl p-6 transition-all group"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white group-hover:text-blue-400 transition-colors">
                  Manage Users
                </h3>
                <p className="text-sm text-gray-500 mt-1">View, approve, or reject user requests</p>
              </div>
              <svg className="w-6 h-6 text-gray-600 group-hover:text-blue-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
          </Link>

          <Link
            href="/admin/stats"
            className="bg-gray-900 border border-gray-800 hover:border-green-700 rounded-xl p-6 transition-all group"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white group-hover:text-green-400 transition-colors">
                  Statistics
                </h3>
                <p className="text-sm text-gray-500 mt-1">View detailed analytics and reports</p>
              </div>
              <svg className="w-6 h-6 text-gray-600 group-hover:text-green-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
          </Link>

          <button
            onClick={() => router.push('/chat')}
            className="bg-gray-900 border border-gray-800 hover:border-purple-700 rounded-xl p-6 transition-all group"
          >
            <div className="flex items-center justify-between">
              <div className="text-left">
                <h3 className="text-lg font-semibold text-white group-hover:text-purple-400 transition-colors">
                  Go to Chat
                </h3>
                <p className="text-sm text-gray-500 mt-1">Use the chat app as a regular user</p>
              </div>
              <svg className="w-6 h-6 text-gray-600 group-hover:text-purple-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}
