'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { io } from 'socket.io-client'
import UserList from '@/components/UserList'
import ChatWindow from '@/components/ChatWindow'
import NotificationToast from '@/components/NotificationToast'
import PeopleTab from '@/components/PeopleTab'

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window['webkitAudioContext'])()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain); gain.connect(ctx.destination)
    osc.type = 'sine'; osc.frequency.value = 880
    gain.gain.setValueAtTime(0.25, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3)
    osc.start(); osc.stop(ctx.currentTime + 0.3)
  } catch { }
}

function loadMuted() {
  try { return JSON.parse(localStorage.getItem('mutedUsers') || '{}') } catch { return {} }
}
function saveMuted(obj) {
  localStorage.setItem('mutedUsers', JSON.stringify(obj))
}
function isMutedNow(mutedUsers, userId) {
  const exp = mutedUsers[userId]
  if (exp === undefined) return false
  if (exp === null) return true
  if (Date.now() > exp) return false
  return true
}

export default function ChatPage() {
  const router = useRouter()
  const socketRef = useRef(null)
  const selectedUserIdRef = useRef(null)
  const currentUserRef = useRef(null)
  const replyingToRef = useRef(null)
  const notifPermRef = useRef('default')
  const dndRef = useRef(false)
  const mutedRef = useRef({})

  // ── Core state ──────────────────────────────────────────────────────────────
  const [currentUser, setCurrentUser] = useState(null)
  const [users, setUsers] = useState([])
  const [discover, setDiscover] = useState([])
  const [selectedUserId, setSelectedUserId] = useState(null)
  const [messages, setMessages] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [toasts, setToasts] = useState([])
  const [typingUsers, setTypingUsers] = useState({})
  const [onlineUsers, setOnlineUsers] = useState([])
  const [isConnected, setIsConnected] = useState(false)
  const [loading, setLoading] = useState(true)

  // ── Feature state ───────────────────────────────────────────────────────────
  const [replyingTo, setReplyingTo] = useState(null)
  const [mutedUsers, setMutedUsers] = useState(loadMuted)
  const [dndEnabled, setDndEnabled] = useState(() => localStorage.getItem('dnd') === 'true')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(true)
  const [activeTab, setActiveTab] = useState('chats') // 'chats' | 'people' | 'requests'
  const [friendRequests, setFriendRequests] = useState({ received: [], sent: [] })
  const [editingStatus, setEditingStatus] = useState(false)
  const [statusDraft, setStatusDraft] = useState('')

  // Keep refs in sync
  useEffect(() => { selectedUserIdRef.current = selectedUserId }, [selectedUserId])
  useEffect(() => { replyingToRef.current = replyingTo }, [replyingTo])
  useEffect(() => { dndRef.current = dndEnabled }, [dndEnabled])
  useEffect(() => { mutedRef.current = mutedUsers }, [mutedUsers])

  useEffect(() => {
    if (typeof Notification !== 'undefined') {
      Notification.requestPermission().then((p) => { notifPermRef.current = p })
    }
  }, [])

  // ── Auth check ──────────────────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => { if (!r.ok) { router.push('/login'); return null } return r.json() })
      .then((d) => { if (d) { setCurrentUser(d.user); currentUserRef.current = d.user } })
      .catch(() => router.push('/login'))
      .finally(() => setLoading(false))
  }, [router])

  // ── Fetch chats + discover ──────────────────────────────────────────────────
  const fetchUsers = useCallback(async () => {
    const [chatRes, discoverRes, requestRes] = await Promise.all([
      fetch('/api/users'),
      fetch('/api/users?discover'),
      fetch('/api/friend-requests'),
    ])

    if (chatRes.ok) {
      const d = await chatRes.json()
      setUsers(d.users)
    }

    if (discoverRes.ok) {
      const d = await discoverRes.json()
      setDiscover(d.users)
    }

    if (requestRes.ok) {
      const d = await requestRes.json()
      setFriendRequests(d)
    }
  }, [])

  useEffect(() => { if (currentUser) fetchUsers() }, [currentUser, fetchUsers])

  // ── Socket.io ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!currentUser) return

    const socket = io(window.location.origin, { transports: ['websocket', 'polling'] })
    socketRef.current = socket

    socket.on('connect', () => {
      setIsConnected(true)
      socket.emit('user_connected', currentUser.id)
    })
    socket.on('disconnect', () => setIsConnected(false))
    socket.on('online_users', (ids) => setOnlineUsers(ids))

    // Messages
    socket.on('receive_message', (msg) => {
      if (selectedUserIdRef.current === msg.senderId) {
        setMessages((prev) => [...prev, msg])
        fetch('/api/messages', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ senderId: msg.senderId }),
        })
        socket.emit('messages_read', { senderId: msg.senderId })
      } else {
        setUsers((prev) =>
          prev.map((u) => u.id === msg.senderId
            ? { ...u, unreadCount: u.unreadCount + 1, lastMessage: msg.content }
            : u)
        )
      }
    })

    socket.on('new_notification', (data) => {
      // Don't notify if already viewing this conversation
      if (selectedUserIdRef.current === data.senderId) return

      // Check if muted or in DND
      const isMuted = isMutedNow(mutedRef.current, data.senderId)
      const isDnd = dndRef.current

      // Always show toast notification
      setToasts((prev) => [...prev, {
        id: `${data.senderId}-${Date.now()}`,
        senderId: data.senderId,
        senderName: data.senderName,
        preview: data.preview,
      }])

      // Always show OS notification (even if tab is visible)
      if (notifPermRef.current === 'granted') {
        const n = new Notification(`💬 ${data.senderName}`, {
          body: data.preview,
          icon: '/favicon.ico',
          tag: `msg-${data.senderId}`,
          requireInteraction: false,
        })
        n.onclick = () => { window.focus(); n.close() }
        setTimeout(() => n.close(), 8000)
      }

      // Only beep if not muted or in DND
      if (!isMuted && !isDnd) {
        playBeep()
      }
    })

    socket.on('rate_limited', (data) => { alert(data.message) })

    socket.on('message_deleted', ({ messageId }) => {
      setMessages((prev) =>
        prev.map((m) => m.id === messageId ? { ...m, deleted: true, content: '' } : m)
      )
    })

    socket.on('reaction_updated', ({ messageId, reactions }) => {
      setMessages((prev) =>
        prev.map((m) => m.id === messageId ? { ...m, reactions } : m)
      )
    })

    socket.on('user_status_update', ({ userId, status }) => {
      setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, status } : u))
    })

    socket.on('user_typing', (data) => {
      setTypingUsers((prev) => {
        if (data.isTyping) return { ...prev, [data.senderId]: data.senderName }
        const next = { ...prev }; delete next[data.senderId]; return next
      })
    })

    socket.on('messages_read_ack', ({ readBy }) => {
      const me = currentUserRef.current
      if (!me || selectedUserIdRef.current !== readBy) return
      setMessages((prev) =>
        prev.map((m) => m.senderId === me.id && m.receiverId === readBy ? { ...m, read: true } : m)
      )
    })

    // Friend request events
    socket.on('friend_request_received', ({ senderId, senderName }) => {
      setFriendRequests((prev) => ({
        ...prev,
        received: [{ senderId, senderName, status: 'PENDING' }, ...prev.received],
      }))
      playBeep()
    })

    socket.on('friend_request_accepted', ({ responderId }) => {
      setFriendRequests((prev) => ({
        ...prev,
        sent: prev.sent.filter((r) => r.receiverId !== responderId),
      }))
      fetchUsers()
    })

    return () => { socket.disconnect(); socketRef.current = null }
  }, [currentUser, fetchUsers])

  useEffect(() => {
    setUsers((prev) => prev.map((u) => ({ ...u, isOnline: onlineUsers.includes(u.id) })))
    setDiscover((prev) => prev.map((u) => ({ ...u, isOnline: onlineUsers.includes(u.id) })))
  }, [onlineUsers])

  // Page title with unread count
  useEffect(() => {
    const total = users.reduce((s, u) => s + u.unreadCount, 0)
    document.title = total > 0 ? `(${total}) Chat App` : 'Chat App'
  }, [users])

  const handleSelectUser = useCallback(async (userId) => {
    setSelectedUserId(userId)
    setMessages([])
    setHasMore(false)
    setReplyingTo(null)
    setMobileSidebarOpen(false)
    setActiveTab('chats')

    const [msgRes] = await Promise.all([
      fetch(`/api/messages?userId=${userId}`),
      fetch('/api/messages', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId: userId }),
      }),
    ])

    if (msgRes.ok) {
      const d = await msgRes.json()
      setMessages(d.messages)
      setHasMore(d.hasMore)
    }

    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, unreadCount: 0 } : u)))
    socketRef.current?.emit('messages_read', { senderId: userId })
    setToasts((prev) => prev.filter((t) => t.senderId !== userId))
  }, [])

  const handleLoadMore = useCallback(async () => {
    if (loadingMore || !messages.length) return
    setLoadingMore(true)
    const oldest = messages[0]
    const res = await fetch(`/api/messages?userId=${selectedUserIdRef.current}&before=${encodeURIComponent(oldest.createdAt)}`)
    if (res.ok) {
      const d = await res.json()
      setMessages((prev) => [...d.messages, ...prev])
      setHasMore(d.hasMore)
    }
    setLoadingMore(false)
  }, [loadingMore, messages])

  const handleSendMessage = useCallback(async (content) => {
    const me = currentUserRef.current
    if (!selectedUserIdRef.current || !me) return

    const replyToId = replyingToRef.current?.id

    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, receiverId: selectedUserIdRef.current, replyToId }),
    })

    if (!res.ok) {
      const d = await res.json()
      if (res.status === 429) alert(d.error)
      return
    }

    const { message } = await res.json()
    setMessages((prev) => [...prev, message])
    setUsers((prev) =>
      prev.map((u) => u.id === selectedUserIdRef.current ? { ...u, lastMessage: content } : u)
    )
    setReplyingTo(null)

    socketRef.current?.emit('send_message', {
      message: { ...message, senderName: me.username },
    })
  }, [])

  const handleTyping = useCallback((isTyping) => {
    const me = currentUserRef.current
    if (!selectedUserIdRef.current || !me) return
    socketRef.current?.emit('typing', {
      receiverId: selectedUserIdRef.current,
      senderName: me.username,
      isTyping,
    })
  }, [])

  const handleDeleteMessage = useCallback(async (messageId) => {
    const res = await fetch(`/api/messages/${messageId}`, { method: 'DELETE' })
    if (res.ok) {
      setMessages((prev) => prev.map((m) => m.id === messageId ? { ...m, deleted: true, content: '' } : m))
      socketRef.current?.emit('delete_message', { messageId, partnerId: selectedUserIdRef.current })
    }
  }, [])

  const handleReactMessage = useCallback(async (messageId, emoji) => {
    const res = await fetch(`/api/messages/${messageId}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emoji }),
    })
    if (res.ok) {
      const { reactions } = await res.json()
      setMessages((prev) => prev.map((m) => m.id === messageId ? { ...m, reactions } : m))
      socketRef.current?.emit('message_reaction', {
        messageId, reactions, partnerId: selectedUserIdRef.current,
      })
    }
  }, [])

  const handleSaveStatus = async () => {
    const res = await fetch('/api/users/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: statusDraft }),
    })
    if (res.ok) {
      setCurrentUser((prev) => ({ ...prev, status: statusDraft }))
      socketRef.current?.emit('status_update', { status: statusDraft })
      setEditingStatus(false)
    }
  }

  const sendFriendRequest = async (receiverId) => {
    const res = await fetch('/api/friend-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receiverId }),
    })
    if (res.ok) {
      const { request } = await res.json()
      setFriendRequests((prev) => ({
        ...prev,
        sent: [{ ...request, receiverId }, ...prev.sent.filter((r) => r.receiverId !== receiverId)],
      }))
      socketRef.current?.emit('friend_request_sent', { receiverId, senderName: currentUser.username })
    }
  }

  const respondFriendRequest = async (requestId, status) => {
    const res = await fetch(`/api/friend-requests/${requestId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (res.ok) {
      const { request } = await res.json()
      setFriendRequests((prev) => ({
        ...prev,
        received: prev.received.filter((r) => r.id !== requestId),
      }))
      if (status === 'ACCEPTED') {
        fetchUsers()
        socketRef.current?.emit('friend_request_response', { senderId: request.senderId, status })
      }
    }
  }

  const muteUser = useCallback((userId, ms) => {
    const updated = { ...mutedRef.current, [userId]: ms ? Date.now() + ms : null }
    setMutedUsers(updated); saveMuted(updated)
  }, [])

  const unmuteUser = useCallback((userId) => {
    const updated = { ...mutedRef.current }
    delete updated[userId]
    setMutedUsers(updated); saveMuted(updated)
  }, [])

  const toggleDnd = () => {
    const next = !dndEnabled
    setDndEnabled(next)
    localStorage.setItem('dnd', String(next))
  }

  const handleLogout = async () => {
    socketRef.current?.disconnect()
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login'); router.refresh()
  }

  const dismissToast = useCallback((id) => setToasts((p) => p.filter((t) => t.id !== id)), [])
  const clickToast = useCallback((senderId) => handleSelectUser(senderId), [handleSelectUser])

  const selectedUser = users.find((u) => u.id === selectedUserId) || null
  const totalUnread = users.reduce((s, u) => s + u.unreadCount, 0)
  const totalRequests = friendRequests.received.length + friendRequests.sent.length

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-950">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-500 text-sm">Loading…</p>
        </div>
      </div>
    )
  }

  if (!currentUser) return null

  return (
    <div className="flex h-screen bg-gray-950 overflow-hidden">
      <NotificationToast notifications={toasts} onDismiss={dismissToast} onClickNotification={clickToast} />

      {/* ── Sidebar ──────────────────────────────────────────────────────────── */}
      <aside className={`${mobileSidebarOpen ? 'flex' : 'hidden'} md:flex w-full md:w-72 flex-shrink-0 bg-gray-900 border-r border-gray-800 flex-col`}>

        {/* Current user header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-800">
          <div className="w-9 h-9 bg-green-600 rounded-full flex items-center justify-center text-white font-bold text-xs flex-shrink-0">
            {currentUser.username.slice(0, 2).toUpperCase()}
          </div>

          <div className="flex-1 min-w-0">
            <p className="font-semibold text-white text-sm truncate">{currentUser.username}</p>

            {editingStatus ? (
              <div className="flex items-center gap-1 mt-0.5">
                <input
                  autoFocus
                  value={statusDraft}
                  onChange={(e) => setStatusDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSaveStatus(); if (e.key === 'Escape') setEditingStatus(false) }}
                  maxLength={80}
                  placeholder="Set a status…"
                  className="flex-1 bg-gray-800 text-xs text-white rounded px-2 py-0.5 outline-none focus:ring-1 focus:ring-blue-500 min-w-0"
                />
                <button onClick={handleSaveStatus} className="text-green-400 hover:text-green-300 text-xs font-bold">✓</button>
                <button onClick={() => setEditingStatus(false)} className="text-gray-500 hover:text-gray-300 text-xs">✕</button>
              </div>
            ) : (
              <button
                onClick={() => { setStatusDraft(currentUser.status || ''); setEditingStatus(true) }}
                className="flex items-center gap-1 mt-0.5 group"
              >
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isConnected ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'}`} />
                <span className="text-xs text-gray-500 truncate group-hover:text-gray-300 transition-colors">
                  {currentUser.status || (isConnected ? 'Set a status…' : 'Connecting…')}
                </span>
              </button>
            )}
          </div>

          {/* Notification bell */}
          {toasts.length > 0 && (
            <button
              onClick={() => setToasts([])}
              className="relative p-1.5 text-green-400 bg-green-900/30 hover:bg-green-900/50 rounded-lg transition-colors flex-shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {toasts.length}
              </span>
            </button>
          )}

          {/* DND toggle */}
          <button
            onClick={toggleDnd}
            className={`p-1.5 rounded-lg transition-colors flex-shrink-0 ${dndEnabled ? 'text-red-400 bg-red-900/30' : 'text-gray-600 hover:text-gray-300 hover:bg-gray-800'}`}
          >
            {dndEnabled ? (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            )}
          </button>

          {/* Logout */}
          <button
            onClick={handleLogout}
            className="p-1.5 text-gray-600 hover:text-red-400 hover:bg-gray-800 rounded-lg transition-colors flex-shrink-0"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>

        {/* Warnings + Test button */}
        {dndEnabled && (
          <div className="mx-3 mt-2 px-3 py-2 bg-red-900/40 border border-red-700/60 rounded-xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-red-400 text-base flex-shrink-0">🔕</span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-red-300">Do Not Disturb is ON</p>
              </div>
            </div>
            <button
              onClick={toggleDnd}
              className="flex-shrink-0 text-xs bg-red-700 hover:bg-red-600 text-white px-2 py-1 rounded-lg transition-colors font-medium"
            >
              Off
            </button>
          </div>
        )}

        {totalUnread > 0 && !dndEnabled && (
          <div className="mx-3 mt-2 px-3 py-2 bg-green-900/30 border border-green-700/40 rounded-xl flex items-center gap-2">
            <span className="text-green-400 text-base flex-shrink-0">💬</span>
            <p className="text-xs text-green-300 font-medium">
              {totalUnread} unread message{totalUnread > 1 ? 's' : ''}
            </p>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 px-3 py-3 border-b border-gray-800 bg-gray-800/30">
          <button
            onClick={() => setActiveTab('chats')}
            className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeTab === 'chats'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:text-gray-200'
            }`}
          >
            Chats {users.length > 0 && `(${users.length})`}
          </button>
          <button
            onClick={() => setActiveTab('people')}
            className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeTab === 'people'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:text-gray-200'
            }`}
          >
            People {discover.length > 0 && `(${discover.length})`}
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors relative ${
              activeTab === 'requests'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:text-gray-200'
            }`}
          >
            Requests
            {totalRequests > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {totalRequests}
              </span>
            )}
          </button>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden">
          {activeTab === 'chats' && (
            <UserList
              users={users}
              selectedUserId={selectedUserId}
              onSelectUser={handleSelectUser}
              mutedUsers={mutedUsers}
              onMuteUser={muteUser}
              onUnmuteUser={unmuteUser}
            />
          )}

          {activeTab === 'people' && (
            <PeopleTab
              users={discover}
              friendRequests={friendRequests.sent}
              onSendRequest={sendFriendRequest}
            />
          )}

          {activeTab === 'requests' && (
            <div className="flex flex-col h-full overflow-hidden p-3">
              {friendRequests.received.length === 0 && friendRequests.sent.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-gray-600 text-xs text-center">
                  No friend requests
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-2">
                  {/* Received requests */}
                  {friendRequests.received.length > 0 && (
                    <>
                      <p className="text-xs text-gray-500 font-bold px-2">INCOMING</p>
                      {friendRequests.received.map((req) => (
                        <div key={req.id} className="bg-gray-800 rounded-lg p-2">
                          <p className="text-sm font-semibold text-white truncate">{req.sender?.username}</p>
                          <div className="flex gap-2 mt-2">
                            <button
                              onClick={() => respondFriendRequest(req.id, 'ACCEPTED')}
                              className="flex-1 px-2 py-1 bg-green-600 hover:bg-green-700 text-white text-xs rounded transition-colors"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => respondFriendRequest(req.id, 'REJECTED')}
                              className="flex-1 px-2 py-1 bg-red-600 hover:bg-red-700 text-white text-xs rounded transition-colors"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </>
                  )}

                  {/* Sent requests */}
                  {friendRequests.sent.length > 0 && (
                    <>
                      <p className="text-xs text-gray-500 font-bold px-2 mt-3">OUTGOING</p>
                      {friendRequests.sent.map((req) => (
                        <div key={req.id} className="bg-gray-800 rounded-lg p-2">
                          <p className="text-sm font-semibold text-white truncate">{req.receiver?.username}</p>
                          <p className="text-xs text-gray-500 mt-1">Pending...</p>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* ── Main chat area ───────────────────────────────────────────────────── */}
      <main className={`${!mobileSidebarOpen ? 'flex' : 'hidden'} md:flex flex-1 flex-col min-w-0`}>
        {selectedUser ? (
          <ChatWindow
            selectedUser={selectedUser}
            currentUser={currentUser}
            messages={messages}
            typingUsers={typingUsers}
            replyingTo={replyingTo}
            hasMore={hasMore}
            loadingMore={loadingMore}
            onSendMessage={handleSendMessage}
            onTyping={handleTyping}
            onLoadMore={handleLoadMore}
            onDeleteMessage={handleDeleteMessage}
            onReactMessage={handleReactMessage}
            onReply={setReplyingTo}
            onCancelReply={() => setReplyingTo(null)}
            onBack={() => setMobileSidebarOpen(true)}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
            <div className="w-20 h-20 bg-gray-800 rounded-full flex items-center justify-center mb-4">
              <svg className="w-10 h-10 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-white mb-2">Select a conversation</h2>
            <p className="text-gray-600 text-sm max-w-xs">
              Start chatting with friends or discover new people to connect with.
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
