'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'

// Loaded client-side only — emoji picker uses browser APIs
const EmojiPicker = dynamic(() => import('emoji-picker-react'), { ssr: false })

const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏']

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
  if (diffHours < 48) return 'Last seen yesterday'
  return `Last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`
}

export default function ChatWindow({
  selectedUser,
  currentUser,
  messages,
  typingUsers,
  replyingTo,
  hasMore,
  loadingMore,
  onSendMessage,
  onTyping,
  onLoadMore,
  onDeleteMessage,
  onReactMessage,
  onReply,
  onCancelReply,
  onBack,
}) {
  const [input, setInput] = useState('')
  const [localTyping, setLocalTyping] = useState(false)
  const [hoverMsgId, setHoverMsgId] = useState(null)
  const [emojiPickerFor, setEmojiPickerFor] = useState(null)
  const [showInputEmoji, setShowInputEmoji] = useState(false)
  const messagesEndRef = useRef(null)
  const messagesTopRef = useRef(null)
  const typingTimerRef = useRef(null)
  const textareaRef = useRef(null)
  const prevScrollHeightRef = useRef(0)
  const containerRef = useRef(null)
  const inputEmojiRef = useRef(null)

  // Close input emoji picker when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (inputEmojiRef.current && !inputEmojiRef.current.contains(e.target)) {
        setShowInputEmoji(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Scroll to bottom on new messages (but not when loading older ones)
  useEffect(() => {
    if (!loadingMore) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, loadingMore])

  // Preserve scroll position when loading older messages
  useEffect(() => {
    if (loadingMore && containerRef.current) {
      prevScrollHeightRef.current = containerRef.current.scrollHeight
    }
  }, [loadingMore])

  useEffect(() => {
    if (!loadingMore && prevScrollHeightRef.current && containerRef.current) {
      const newScrollHeight = containerRef.current.scrollHeight
      containerRef.current.scrollTop = newScrollHeight - prevScrollHeightRef.current
      prevScrollHeightRef.current = 0
    }
  }, [messages.length, loadingMore])

  useEffect(() => {
    setInput('')
    textareaRef.current?.focus()
  }, [selectedUser.id])

  // Close emoji picker when hovering away
  const handleMsgMouseLeave = (msgId) => {
    setHoverMsgId(null)
    if (emojiPickerFor === msgId) {
      // Keep picker open briefly so user can click
    }
  }

  const handleInputChange = (e) => {
    setInput(e.target.value)
    if (!localTyping) { setLocalTyping(true); onTyping(true) }
    clearTimeout(typingTimerRef.current)
    typingTimerRef.current = setTimeout(() => { setLocalTyping(false); onTyping(false) }, 2000)
  }

  const handleSend = () => {
    const content = input.trim()
    if (!content) return
    onSendMessage(content)
    setInput('')
    clearTimeout(typingTimerRef.current)
    setLocalTyping(false)
    onTyping(false)
    textareaRef.current?.focus()
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const handleReact = async (msgId, emoji) => {
    setEmojiPickerFor(null)
    onReactMessage(msgId, emoji)
  }

  // Insert emoji at cursor position in the message input
  const onInputEmojiClick = (emojiData) => {
    const emoji = emojiData.emoji
    const el = textareaRef.current
    const start = el?.selectionStart ?? input.length
    const end = el?.selectionEnd ?? input.length
    const newText = input.slice(0, start) + emoji + input.slice(end)
    setInput(newText)
    // Move cursor right after the inserted emoji
    setTimeout(() => {
      if (el) {
        el.focus()
        const pos = start + emoji.length
        el.setSelectionRange(pos, pos)
      }
    }, 0)
  }

  const isTyping = !!typingUsers[selectedUser.id]
  const subline = isTyping
    ? <span className="text-green-400 italic text-xs">typing...</span>
    : selectedUser.isOnline
    ? <span className="text-green-400 text-xs">Online</span>
    : <span className="text-gray-500 text-xs">{formatLastSeen(selectedUser.lastSeen)}</span>

  return (
    <div className="flex flex-col h-full">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-800 bg-gray-900 flex-shrink-0">
        {/* Mobile back button */}
        <button
          onClick={onBack}
          className="md:hidden flex-shrink-0 p-1.5 text-gray-400 hover:text-white rounded-lg transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="relative flex-shrink-0">
          <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold text-sm">
            {selectedUser.username.slice(0, 2).toUpperCase()}
          </div>
          {selectedUser.isOnline && (
            <span className="absolute bottom-0 right-0 block w-3 h-3 bg-green-500 rounded-full ring-2 ring-gray-900" />
          )}
        </div>

        <div className="min-w-0">
          <h3 className="font-semibold text-white leading-tight">{selectedUser.username}</h3>
          {selectedUser.status && !selectedUser.isOnline && (
            <p className="text-xs text-gray-400 truncate">{selectedUser.status}</p>
          )}
          <p className="leading-none">{subline}</p>
        </div>
      </div>

      {/* ── Messages ────────────────────────────────────────────────── */}
      <div ref={containerRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-1">

        {/* Load earlier button */}
        {hasMore && (
          <div className="flex justify-center py-2">
            <button
              onClick={onLoadMore}
              disabled={loadingMore}
              className="text-xs text-blue-400 hover:text-blue-300 bg-gray-800 hover:bg-gray-700 px-4 py-1.5 rounded-full transition-colors disabled:opacity-50"
            >
              {loadingMore ? 'Loading...' : 'Load earlier messages'}
            </button>
          </div>
        )}

        {messages.length === 0 && !loadingMore && (
          <div className="flex items-center justify-center h-full text-gray-600 text-sm">
            No messages yet — say hello!
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`group flex flex-col ${msg.senderId === currentUser.id ? 'items-end' : 'items-start'}`}
            onMouseEnter={() => setHoverMsgId(msg.id)}
            onMouseLeave={() => handleMsgMouseLeave(msg.id)}
          >
            <div className="relative flex items-end gap-1.5 max-w-[80%] lg:max-w-[65%]">
              {/* Action bar — appears on hover for non-deleted messages */}
              {hoverMsgId === msg.id && !msg.deleted && (
                <div className={`flex items-center gap-0.5 flex-shrink-0 ${msg.senderId === currentUser.id ? 'order-first' : 'order-last'}`}>
                  {/* Reply */}
                  <ActionBtn title="Reply" onClick={() => onReply(msg)}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                    </svg>
                  </ActionBtn>
                  {/* React */}
                  <ActionBtn title="React" onClick={() => setEmojiPickerFor(emojiPickerFor === msg.id ? null : msg.id)}>
                    <span className="text-xs">😊</span>
                  </ActionBtn>
                  {/* Delete — own messages only */}
                  {msg.senderId === currentUser.id && (
                    <ActionBtn title="Delete" onClick={() => onDeleteMessage(msg.id)} danger>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </ActionBtn>
                  )}
                </div>
              )}

              {/* Message bubble */}
              <MessageBubble msg={msg} isOwn={msg.senderId === currentUser.id} />
            </div>

            {/* Emoji picker */}
            {emojiPickerFor === msg.id && (
              <div className={`flex gap-1 mt-1 bg-gray-800 border border-gray-700 rounded-2xl px-2 py-1.5 shadow-xl ${msg.senderId === currentUser.id ? 'mr-2' : 'ml-2'}`}>
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    onClick={() => handleReact(msg.id, e)}
                    className="text-lg hover:scale-125 transition-transform leading-none p-0.5"
                  >
                    {e}
                  </button>
                ))}
              </div>
            )}

            {/* Reactions */}
            {msg.reactions?.length > 0 && (
              <ReactionBar
                reactions={msg.reactions}
                currentUserId={currentUser.id}
                isOwn={msg.senderId === currentUser.id}
                onToggle={(emoji) => onReactMessage(msg.id, emoji)}
              />
            )}
          </div>
        ))}

        {/* Typing indicator */}
        {isTyping && (
          <div className="flex items-end gap-2 pt-1">
            <div className="w-8 h-8 bg-gray-700 rounded-full flex items-center justify-center text-white text-xs flex-shrink-0">
              {selectedUser.username.charAt(0).toUpperCase()}
            </div>
            <div className="bg-gray-800 rounded-2xl rounded-bl-sm px-4 py-3">
              <div className="flex gap-1 items-center">
                {[0, 150, 300].map((delay) => (
                  <span key={delay} className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Reply preview bar ────────────────────────────────────────── */}
      {replyingTo && (
        <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 border-t border-gray-700 flex-shrink-0">
          <div className="w-0.5 h-8 bg-blue-500 rounded-full flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-blue-400 font-semibold">{replyingTo.sender?.username}</p>
            <p className="text-xs text-gray-400 truncate">
              {replyingTo.deleted ? 'Deleted message' : replyingTo.content}
            </p>
          </div>
          <button onClick={onCancelReply} className="text-gray-500 hover:text-white p-1 rounded transition-colors flex-shrink-0">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* ── Input bar ────────────────────────────────────────────────── */}
      <div className="px-3 py-3 border-t border-gray-800 bg-gray-900 flex-shrink-0">
        <div className="relative flex items-end gap-2">

          {/* Emoji picker popup — anchored above the 😊 button */}
          {showInputEmoji && (
            <div ref={inputEmojiRef} className="absolute bottom-full left-0 mb-2 z-50">
              <EmojiPicker
                onEmojiClick={onInputEmojiClick}
                theme="dark"
                width={320}
                height={400}
                searchDisabled={false}
                skinTonesDisabled
                previewConfig={{ showPreview: false }}
              />
            </div>
          )}

          {/* 😊 Emoji toggle button */}
          <button
            onClick={() => setShowInputEmoji((v) => !v)}
            title="Emoji"
            className={`flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-full transition-colors text-xl ${
              showInputEmoji
                ? 'bg-yellow-500/20 text-yellow-400'
                : 'text-gray-500 hover:text-yellow-400 hover:bg-gray-800'
            }`}
          >
            😊
          </button>

          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={`Message ${selectedUser.username}…`}
            rows={1}
            className="flex-1 bg-gray-800 text-white placeholder-gray-600 rounded-2xl px-4 py-3 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 max-h-32 text-sm"
          />

          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="flex-shrink-0 w-11 h-11 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed rounded-full flex items-center justify-center transition-colors"
          >
            <svg className="w-5 h-5 text-white rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </button>
        </div>
        <p className="text-xs text-gray-700 mt-1.5 text-right">Enter to send · Shift+Enter for new line</p>
      </div>
    </div>
  )
}

// ── Small icon action button ─────────────────────────────────────────────────
function ActionBtn({ children, onClick, title, danger }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
        danger
          ? 'bg-gray-700 hover:bg-red-900/60 text-gray-400 hover:text-red-400'
          : 'bg-gray-700 hover:bg-gray-600 text-gray-400 hover:text-white'
      }`}
    >
      {children}
    </button>
  )
}

// ── Message bubble ───────────────────────────────────────────────────────────
function MessageBubble({ msg, isOwn }) {
  const time = new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <div className={`px-3.5 py-2.5 rounded-2xl ${isOwn ? 'bg-blue-600 text-white rounded-br-sm' : 'bg-gray-800 text-white rounded-bl-sm'}`}>
      {/* Reply context */}
      {msg.replyTo && (
        <div className={`border-l-2 pl-2 mb-2 rounded-sm ${isOwn ? 'border-blue-300/60 bg-blue-700/40' : 'border-gray-500 bg-gray-700/50'}`}>
          <p className={`text-xs font-semibold ${isOwn ? 'text-blue-200' : 'text-gray-300'}`}>
            {msg.replyTo.sender?.username}
          </p>
          <p className={`text-xs truncate ${isOwn ? 'text-blue-200/80' : 'text-gray-400'}`}>
            {msg.replyTo.deleted ? '🚫 Deleted message' : msg.replyTo.content}
          </p>
        </div>
      )}

      {/* Content */}
      {msg.deleted ? (
        <p className="text-sm italic opacity-50">🚫 This message was deleted</p>
      ) : (
        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
      )}

      {/* Timestamp + read tick */}
      <div className={`flex items-center gap-1 mt-1 ${isOwn ? 'justify-end' : 'justify-start'}`}>
        <span className={`text-xs ${isOwn ? 'text-blue-200' : 'text-gray-500'}`}>{time}</span>
        {isOwn && !msg.deleted && (
          <svg className={`w-3.5 h-3.5 ${msg.read ? 'text-blue-200' : 'text-blue-400'}`} fill="currentColor" viewBox="0 0 16 16">
            {msg.read ? (
              <path d="M12.354 4.354a.5.5 0 0 0-.708-.708L5 10.293 1.854 7.146a.5.5 0 1 0-.708.708l3.5 3.5a.5.5 0 0 0 .708 0l7-7zm-4.208 7.93a.5.5 0 0 1-.707 0L3.5 8.339a.5.5 0 0 1 .707-.707L7.5 10.925l5.854-5.855a.5.5 0 0 1 .707.708l-5.915 5.915z" />
            ) : (
              <path d="M10.97 4.97a.75.75 0 0 1 1.07 1.05l-3.99 4.99a.75.75 0 0 1-1.08.02L4.324 8.384a.75.75 0 1 1 1.06-1.06l2.094 2.093 3.473-4.425a.267.267 0 0 1 .02-.022z" />
            )}
          </svg>
        )}
      </div>
    </div>
  )
}

// ── Grouped reaction pills ───────────────────────────────────────────────────
function ReactionBar({ reactions, currentUserId, isOwn, onToggle }) {
  const grouped = reactions.reduce((acc, r) => {
    if (!acc[r.emoji]) acc[r.emoji] = { count: 0, users: [], isMine: false }
    acc[r.emoji].count++
    acc[r.emoji].users.push(r.user.username)
    if (r.user.id === currentUserId) acc[r.emoji].isMine = true
    return acc
  }, {})

  return (
    <div className={`flex flex-wrap gap-1 mt-1 ${isOwn ? 'justify-end mr-2' : 'ml-2'}`}>
      {Object.entries(grouped).map(([emoji, data]) => (
        <button
          key={emoji}
          onClick={() => onToggle(emoji)}
          title={data.users.join(', ')}
          className={`flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs border transition-colors ${
            data.isMine
              ? 'bg-blue-600/30 border-blue-500 text-blue-300'
              : 'bg-gray-800 border-gray-700 text-gray-300 hover:border-gray-500'
          }`}
        >
          {emoji} {data.count > 1 && <span>{data.count}</span>}
        </button>
      ))}
    </div>
  )
}
