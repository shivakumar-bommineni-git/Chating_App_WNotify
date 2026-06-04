'use client'

import { useEffect, useState } from 'react'

export default function NotificationToast({ notifications, onDismiss, onClickNotification }) {
  return (
    <div
      className="fixed top-4 right-4 z-50 flex flex-col gap-3 pointer-events-none"
      style={{ maxWidth: '380px', width: 'calc(100vw - 2rem)' }}
    >
      {notifications.map((n) => (
        <Toast key={n.id} notification={n} onDismiss={onDismiss} onClick={onClickNotification} />
      ))}
    </div>
  )
}

function Toast({ notification, onDismiss, onClick }) {
  const [visible, setVisible] = useState(false)

  // Slide in — NO auto-dismiss, stays until user clicks or closes
  useEffect(() => {
    const show = setTimeout(() => setVisible(true), 20)
    return () => clearTimeout(show)
  }, [])

  const dismiss = (e) => {
    e.stopPropagation()
    setVisible(false)
    setTimeout(() => onDismiss(notification.id), 350)
  }

  const handleClick = () => {
    setVisible(false)
    setTimeout(() => {
      onDismiss(notification.id)
      onClick(notification.senderId)
    }, 200)
  }

  return (
    <div
      onClick={handleClick}
      className={`pointer-events-auto w-full cursor-pointer rounded-2xl shadow-2xl overflow-hidden border transition-all duration-350 ${
        visible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-full'
      } bg-gray-900 border-green-500/70`}
      style={{ borderLeftWidth: '4px' }}
    >
      <div className="flex items-start gap-3 px-4 py-4">
        {/* Avatar */}
        <div className="flex-shrink-0 relative">
          <div className="w-12 h-12 bg-green-600 rounded-full flex items-center justify-center text-white font-bold text-lg select-none">
            {notification.senderName.charAt(0).toUpperCase()}
          </div>
          <span className="absolute bottom-0 right-0 block w-3.5 h-3.5 bg-green-400 rounded-full ring-2 ring-gray-900" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-white text-sm">{notification.senderName}</span>
                <span className="text-xs text-green-400 bg-green-900/50 px-2 py-0.5 rounded-full font-medium whitespace-nowrap">
                  New message
                </span>
              </div>
              <p className="text-gray-200 text-sm mt-1 leading-snug">{notification.preview}</p>
              <p className="text-xs text-gray-500 mt-1.5">Click to open · stays until dismissed</p>
            </div>
            {/* Close button */}
            <button
              onClick={dismiss}
              className="flex-shrink-0 w-6 h-6 flex items-center justify-center text-gray-600 hover:text-white hover:bg-gray-700 rounded-full transition-colors mt-0.5"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Static green bottom strip (not animated — toast doesn't auto-dismiss) */}
      <div className="h-0.5 bg-green-600/40" />
    </div>
  )
}
