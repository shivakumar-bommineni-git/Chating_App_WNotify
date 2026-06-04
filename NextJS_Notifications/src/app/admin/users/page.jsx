'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { io } from 'socket.io-client'

const STATUS_COLORS = {
  PENDING: { bg: 'bg-yellow-900/40', text: 'text-yellow-400', border: 'border-yellow-700' },
  APPROVED: { bg: 'bg-green-900/40', text: 'text-green-400', border: 'border-green-700' },
  REJECTED: { bg: 'bg-red-900/40', text: 'text-red-400', border: 'border-red-700' },
  SUSPENDED: { bg: 'bg-orange-900/40', text: 'text-orange-400', border: 'border-orange-700' },
}

export default function AdminUsersPage() {
  const router = useRouter()
  const socketRef = useRef(null)
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')
  const [selectedUser, setSelectedUser] = useState(null)
  const [updatingId, setUpdatingId] = useState(null)
  const [editForm, setEditForm] = useState({})

  // Socket.io for real-time updates
  useEffect(() => {
    const socket = io(window.location.origin, { transports: ['websocket', 'polling'] })
    socketRef.current = socket

    socket.on('refresh_admin_users', () => {
      fetchUsers()
    })

    return () => { socket.disconnect() }
  }, [])

  useEffect(() => {
    fetchUsers()
  }, [filter])

  const fetchUsers = async () => {
    setLoading(true)
    setError(null)
    try {
      const url = filter === 'all' ? '/api/admin/users' : `/api/admin/users?status=${filter}`
      const r = await fetch(url)
      if (!r.ok) {
        setError(`Error: ${r.status} ${r.statusText}`)
        setUsers([])
        return
      }
      const d = await r.json()
      setUsers(d.users || [])
    } catch (err) {
      setError(`Error: ${err.message}`)
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  const updateUserStatus = async (userId, newStatus) => {
    setUpdatingId(userId)
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountStatus: newStatus }),
    })
    if (res.ok) {
      setUsers((prev) =>
        prev.map((u) => u.id === userId ? { ...u, accountStatus: newStatus } : u)
      )
      setSelectedUser(null)

      // Emit socket event to notify user in real-time
      if (newStatus === 'APPROVED') {
        socketRef.current?.emit('admin_approved_user', { userId })
      } else if (newStatus === 'REJECTED') {
        socketRef.current?.emit('admin_rejected_user', { userId })
      } else if (newStatus === 'SUSPENDED') {
        socketRef.current?.emit('admin_suspended_user', { userId })
      }
    }
    setUpdatingId(null)
  }

  const deleteUser = async (userId) => {
    if (!confirm('Are you sure? This action cannot be undone.')) return
    setUpdatingId(userId)
    const res = await fetch(`/api/admin/users/${userId}`, { method: 'DELETE' })
    if (res.ok) {
      setUsers((prev) => prev.filter((u) => u.id !== userId))
      setSelectedUser(null)
    }
    setUpdatingId(null)
  }

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Header */}
      <div className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Manage Users</h1>
          <p className="text-sm text-gray-500 mt-1">Total: {users.length} users</p>
        </div>
        <button
          onClick={() => router.push('/admin')}
          className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors text-sm"
        >
          ← Back
        </button>
      </div>

      {/* Filter tabs */}
      <div className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex gap-2 overflow-x-auto">
        {['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'all'].map((s) => (
          <button
            key={s}
            onClick={() => { setFilter(s); setLoading(true) }}
            className={`px-4 py-2 rounded-lg transition-colors whitespace-nowrap font-medium text-sm ${
              filter === s
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:text-gray-200'
            }`}
          >
            {s === 'all' ? 'All' : s}
          </button>
        ))}
      </div>

      <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* User list */}
        <div className="lg:col-span-2">
          {error && (
            <div className="bg-red-900/40 border border-red-700 rounded-xl p-4 mb-4 text-red-300 text-sm">
              {error}
            </div>
          )}
          {loading ? (
            <div className="text-center py-8 text-gray-500">Loading users...</div>
          ) : users.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <p className="mb-2">No users found with status: {filter.toUpperCase()}</p>
              <button
                onClick={() => setFilter('all')}
                className="text-blue-400 hover:text-blue-300 text-sm font-medium"
              >
                View all users
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {users.map((u) => (
                <button
                  key={u.id}
                  onClick={() => { setSelectedUser(u); setEditForm({ accountStatus: u.accountStatus }) }}
                  className={`w-full text-left p-4 bg-gray-900 border rounded-xl hover:border-blue-600 transition-colors ${
                    selectedUser?.id === u.id ? 'border-blue-600 bg-gray-800/50' : 'border-gray-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-white">{u.username}</p>
                      <p className="text-xs text-gray-500 mt-1">{u.email}</p>
                      <p className="text-xs text-gray-600 mt-1">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 rounded-lg text-xs font-bold ${STATUS_COLORS[u.accountStatus]?.text} ${STATUS_COLORS[u.accountStatus]?.bg}`}>
                        {u.accountStatus}
                      </span>
                      <span className="text-xs text-gray-600">{u._count?.sentMessages || 0} msgs</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details panel */}
        {selectedUser && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <h2 className="text-lg font-bold text-white mb-4">User Details</h2>

            <div className="space-y-4 mb-6">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Username</p>
                <p className="text-white font-medium">{selectedUser.username}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Email</p>
                <p className="text-white font-medium">{selectedUser.email}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Joined</p>
                <p className="text-white">{new Date(selectedUser.createdAt).toLocaleDateString()}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Messages</p>
                <p className="text-white">{selectedUser._count?.sentMessages || 0}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Current Status</p>
                <span className={`inline-block px-2 py-1 rounded-lg text-xs font-bold ${STATUS_COLORS[selectedUser.accountStatus]?.text} ${STATUS_COLORS[selectedUser.accountStatus]?.bg}`}>
                  {selectedUser.accountStatus}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 border-t border-gray-800 pt-6">
              {selectedUser.accountStatus === 'PENDING' && (
                <>
                  <button
                    onClick={() => updateUserStatus(selectedUser.id, 'APPROVED')}
                    disabled={updatingId === selectedUser.id}
                    className="w-full px-4 py-2 bg-green-900/40 hover:bg-green-900/60 border border-green-700 text-green-400 rounded-lg transition-colors font-medium text-sm disabled:opacity-50"
                  >
                    ✓ Approve
                  </button>
                  <button
                    onClick={() => updateUserStatus(selectedUser.id, 'REJECTED')}
                    disabled={updatingId === selectedUser.id}
                    className="w-full px-4 py-2 bg-red-900/40 hover:bg-red-900/60 border border-red-700 text-red-400 rounded-lg transition-colors font-medium text-sm disabled:opacity-50"
                  >
                    ✗ Reject
                  </button>
                </>
              )}

              {selectedUser.accountStatus === 'APPROVED' && (
                <button
                  onClick={() => updateUserStatus(selectedUser.id, 'SUSPENDED')}
                  disabled={updatingId === selectedUser.id}
                  className="w-full px-4 py-2 bg-orange-900/40 hover:bg-orange-900/60 border border-orange-700 text-orange-400 rounded-lg transition-colors font-medium text-sm disabled:opacity-50"
                >
                  🚫 Suspend
                </button>
              )}

              {selectedUser.accountStatus === 'SUSPENDED' && (
                <button
                  onClick={() => updateUserStatus(selectedUser.id, 'APPROVED')}
                  disabled={updatingId === selectedUser.id}
                  className="w-full px-4 py-2 bg-green-900/40 hover:bg-green-900/60 border border-green-700 text-green-400 rounded-lg transition-colors font-medium text-sm disabled:opacity-50"
                >
                  ✓ Unsuspend
                </button>
              )}

              <button
                onClick={() => deleteUser(selectedUser.id)}
                disabled={updatingId === selectedUser.id}
                className="w-full px-4 py-2 bg-red-900/40 hover:bg-red-900/60 border border-red-700 text-red-400 rounded-lg transition-colors font-medium text-sm disabled:opacity-50"
              >
                🗑 Delete User
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
