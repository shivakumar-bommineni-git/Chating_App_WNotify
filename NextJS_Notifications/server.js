const { createServer } = require('http')
const { parse } = require('url')
const next = require('next')
const { Server } = require('socket.io')
const { PrismaClient } = require('@prisma/client')

const dev = process.env.NODE_ENV !== 'production'
const hostname = '0.0.0.0'
const port = parseInt(process.env.PORT || '3000', 10)

const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()
const prisma = new PrismaClient()

// Online users: userId → socketId
const onlineUsers = new Map()

// Rate limit for socket send_message: userId → { count, resetAt }
const socketRateLimit = new Map()

function isSocketRateLimited(userId) {
  const now = Date.now()
  const entry = socketRateLimit.get(userId)
  if (!entry || now > entry.resetAt) {
    socketRateLimit.set(userId, { count: 1, resetAt: now + 60_000 })
    return false
  }
  if (entry.count >= 20) return true
  entry.count++
  return false
}

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true)
      await handle(req, res, parsedUrl)
    } catch (err) {
      console.error('Error handling request:', req.url, err)
      res.statusCode = 500
      res.end('internal server error')
    }
  })

  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
  })

  io.on('connection', (socket) => {
    console.log('[Socket] Client connected:', socket.id)

    // ── Register user online ──────────────────────────────────────────
    socket.on('user_connected', (userId) => {
      onlineUsers.set(userId, socket.id)
      socket.userId = userId
      io.emit('online_users', Array.from(onlineUsers.keys()))
      console.log(`[Socket] User ${userId} online (${onlineUsers.size} total)`)
    })

    // ── Send message (with rate limiting) ────────────────────────────
    socket.on('send_message', ({ message }) => {
      if (isSocketRateLimited(socket.userId)) {
        socket.emit('rate_limited', { message: 'Too many messages. Wait a minute.' })
        return
      }
      const receiverSocketId = onlineUsers.get(message.receiverId)
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('receive_message', message)
        io.to(receiverSocketId).emit('new_notification', {
          senderId: message.senderId,
          senderName: message.senderName,
          preview: message.content.length > 60
            ? message.content.substring(0, 60) + '...'
            : message.content,
        })
      }
      socket.emit('message_delivered', { messageId: message.id })
    })

    // ── Delete message ────────────────────────────────────────────────
    socket.on('delete_message', ({ messageId, partnerId }) => {
      const partnerSocketId = onlineUsers.get(partnerId)
      if (partnerSocketId) {
        io.to(partnerSocketId).emit('message_deleted', { messageId })
      }
    })

    // ── Reaction update ───────────────────────────────────────────────
    socket.on('message_reaction', ({ messageId, reactions, partnerId }) => {
      const partnerSocketId = onlineUsers.get(partnerId)
      if (partnerSocketId) {
        io.to(partnerSocketId).emit('reaction_updated', { messageId, reactions })
      }
    })

    // ── Friend request events ─────────────────────────────────────────
    socket.on('friend_request_sent', ({ receiverId, senderName }) => {
      const receiverSocketId = onlineUsers.get(receiverId)
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('friend_request_received', {
          senderId: socket.userId,
          senderName,
        })
      }
    })

    socket.on('friend_request_response', ({ senderId, status }) => {
      const senderSocketId = onlineUsers.get(senderId)
      if (senderSocketId) {
        io.to(senderSocketId).emit('friend_request_' + status.toLowerCase(), {
          responderId: socket.userId,
        })
      }
    })

    // ── User approval event ────────────────────────────────────────────
    socket.on('admin_approved_user', ({ userId }) => {
      const userSocketId = onlineUsers.get(userId)
      if (userSocketId) {
        io.to(userSocketId).emit('user_approved', { message: 'Your account has been approved!' })
      }
    })

    socket.on('admin_rejected_user', ({ userId }) => {
      const userSocketId = onlineUsers.get(userId)
      if (userSocketId) {
        io.to(userSocketId).emit('user_rejected', { message: 'Your account was rejected.' })
      }
    })

    socket.on('admin_suspended_user', ({ userId }) => {
      const userSocketId = onlineUsers.get(userId)
      if (userSocketId) {
        io.to(userSocketId).emit('user_suspended', { message: 'Your account has been suspended.' })
      }
    })

    // ── Broadcast admin dashboard updates ───────────────────────────────
    socket.on('admin_users_changed', () => {
      io.emit('refresh_admin_users')
    })

    // ── Custom status update ──────────────────────────────────────────
    socket.on('status_update', ({ status }) => {
      io.emit('user_status_update', { userId: socket.userId, status })
    })

    // ── Typing indicator ──────────────────────────────────────────────
    socket.on('typing', ({ receiverId, senderName, isTyping }) => {
      const receiverSocketId = onlineUsers.get(receiverId)
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('user_typing', {
          senderId: socket.userId,
          senderName,
          isTyping,
        })
      }
    })

    // ── Read receipts ─────────────────────────────────────────────────
    socket.on('messages_read', ({ senderId }) => {
      const senderSocketId = onlineUsers.get(senderId)
      if (senderSocketId) {
        io.to(senderSocketId).emit('messages_read_ack', { readBy: socket.userId })
      }
    })

    // ── Disconnect ────────────────────────────────────────────────────
    socket.on('disconnect', async () => {
      if (socket.userId) {
        onlineUsers.delete(socket.userId)
        io.emit('online_users', Array.from(onlineUsers.keys()))
        console.log(`[Socket] User ${socket.userId} offline (${onlineUsers.size} total)`)

        // Persist last seen timestamp
        try {
          await prisma.user.update({
            where: { id: socket.userId },
            data: { lastSeen: new Date() },
          })
        } catch {
          // User may have been deleted; ignore
        }
      }
    })
  })

  httpServer
    .once('error', (err) => { console.error('Server error:', err); process.exit(1) })
    .listen(port, hostname, () => {
      console.log(`\n> Local:   http://localhost:${port}`)
      console.log(`> Network: http://192.168.68.143:${port}`)
      console.log(`> Socket.io attached — rate limit: 20 msg/min`)
      console.log(`> Environment: ${dev ? 'development' : 'production'}\n`)
    })
})
