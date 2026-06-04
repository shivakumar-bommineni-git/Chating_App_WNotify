'use client'

import { useEffect, useRef, useState } from 'react'

const MUTE_OPTIONS = [
  { label: '1 hour', ms: 60 * 60 * 1000 },
  { label: '8 hours', ms: 8 * 60 * 60 * 1000 },
  { label: '1 week', ms: 7 * 24 * 60 * 60 * 1000 },
  { label: 'Permanently', ms: null },
]

function formatLastSeen(lastSeen) {
  if (!lastSeen) return 'Offline'
  const date = new Date(lastSeen)
  const diffMs = Date.now() - date
  const diffMins = Math.floor(diffMs / 60_000)
  const diffHours = Math.floor(diffMs / 3_600_000)
  if (diffMins < 1) return 'Last seen just now'
  if (diffMins < 60) return `Last seen ${diffMins}m ago`
  if (diffHours < 24)
    return `Last seen today at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  if (diffHours < 48)
    return `Last seen yesterday`
  return `Last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`
}

export default function UserList({ users, selectedUserId, onSelectUser, mutedUsers, onMuteUser, onUnmuteUser }) {
  const [menuFor, setMenuFor] = useState(null)
  const menuRef = useRef(null)
  const totalUnread = users.reduce((sum, u) => sum + u.unreadCount, 0)

  // Close menu when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuFor(null)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-800 flex items-center gap-2">
        <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Chats</h2>
        {totalUnread > 0 && (
          <span className="inline-flex items-center justify-center w-5 h-5 bg-blue-600 text-white text-xs font-bold rounded-full">
            {totalUnread > 99 ? '99+' : totalUnread}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {users.length === 0 ? (
          <p className="p-4 text-center text-gray-600 text-sm">No other users yet</p>
        ) : (
          users.map((user) => (
            <UserItem
              key={user.id}
              user={user}
              isSelected={selectedUserId === user.id}
              isMuted={!!mutedUsers[user.id]}
              menuOpen={menuFor === user.id}
              menuRef={menuFor === user.id ? menuRef : null}
              onSelect={() => onSelectUser(user.id)}
              onOpenMenu={(e) => { e.stopPropagation(); setMenuFor(menuFor === user.id ? null : user.id) }}
              onMute={(ms) => { onMuteUser(user.id, ms); setMenuFor(null) }}
              onUnmute={() => { onUnmuteUser(user.id); setMenuFor(null) }}
            />
          ))
        )}
      </div>
    </div>
  )
}

function UserItem({ user, isSelected, isMuted, menuOpen, menuRef, onSelect, onOpenMenu, onMute, onUnmute }) {
  const subtext = user.isOnline
    ? 'Online'
    : user.status
    ? user.status
    : formatLastSeen(user.lastSeen)

  return (
    <div className="relative">
      <button
        onClick={onSelect}
        className={`w-full flex items-center gap-3 px-4 py-3.5 hover:bg-gray-800/60 transition-colors text-left border-b border-gray-800/50 ${
          isSelected ? 'bg-gray-800 border-r-2 border-r-blue-500' : ''
        }`}
      >
        {/* Avatar */}
        <div className="relative flex-shrink-0">
          <div className={`w-11 h-11 rounded-full flex items-center justify-center text-white font-semibold text-sm ${isSelected ? 'bg-blue-600' : 'bg-gray-700'}`}>
            {user.username.slice(0, 2).toUpperCase()}
          </div>
          {user.isOnline && (
            <span className="absolute bottom-0 right-0 block w-3 h-3 bg-green-500 rounded-full ring-2 ring-gray-900" />
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <span className={`font-medium text-sm truncate ${isSelected ? 'text-white' : 'text-gray-200'}`}>
              {user.username}
              {isMuted && <span className="ml-1 text-gray-500 text-xs">🔇</span>}
            </span>
            {user.unreadCount > 0 && (
              <span className="ml-2 flex-shrink-0 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 bg-blue-600 text-white text-xs font-bold rounded-full">
                {user.unreadCount > 99 ? '99+' : user.unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center mt-0.5 gap-1.5">
            <span className={`text-xs flex-shrink-0 truncate ${user.isOnline ? 'text-green-400' : 'text-gray-500'}`}>
              {subtext}
            </span>
          </div>
          {user.lastMessage && (
            <p className="text-xs text-gray-600 truncate mt-0.5">{user.lastMessage}</p>
          )}
        </div>

        {/* Mute menu button */}
        <button
          onClick={onOpenMenu}
          className="flex-shrink-0 p-1 text-gray-600 hover:text-gray-300 rounded transition-colors"
          title="Mute options"
        >
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
          </svg>
        </button>
      </button>

      {/* Mute dropdown */}
      {menuOpen && (
        <div ref={menuRef} className="absolute right-2 top-12 z-50 w-48 bg-gray-800 border border-gray-700 rounded-xl shadow-2xl overflow-hidden">
          {isMuted ? (
            <button
              onClick={onUnmute}
              className="w-full text-left px-4 py-2.5 text-sm text-green-400 hover:bg-gray-700 transition-colors flex items-center gap-2"
            >
              🔊 Unmute
            </button>
          ) : (
            <>
              <p className="px-4 py-2 text-xs text-gray-500 font-semibold uppercase tracking-wider border-b border-gray-700">
                Mute notifications
              </p>
              {MUTE_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  onClick={() => onMute(opt.ms)}
                  className="w-full text-left px-4 py-2.5 text-sm text-gray-300 hover:bg-gray-700 transition-colors flex items-center gap-2"
                >
                  🔇 {opt.label}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}
