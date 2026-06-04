'use client'

export default function PeopleTab({ users, friendRequests, onSendRequest }) {
  const sentTo = new Set(friendRequests.map((r) => r.receiverId))

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-800">
        <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Discover</h2>
        <p className="text-xs text-gray-600 mt-1">{users.length} approved users</p>
      </div>

      <div className="flex-1 overflow-y-auto">
        {users.length === 0 ? (
          <p className="p-4 text-center text-gray-600 text-sm">No other users yet</p>
        ) : (
          users.map((user) => (
            <div
              key={user.id}
              className="flex items-center gap-3 px-4 py-3.5 hover:bg-gray-800/60 transition-colors border-b border-gray-800/50"
            >
              <div className="relative flex-shrink-0">
                <div className="w-11 h-11 rounded-full flex items-center justify-center text-white font-semibold text-sm bg-gray-700">
                  {user.username.slice(0, 2).toUpperCase()}
                </div>
                {user.isOnline && (
                  <span className="absolute bottom-0 right-0 block w-3 h-3 bg-green-500 rounded-full ring-2 ring-gray-900" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate text-gray-200">{user.username}</p>
                {user.status && (
                  <p className="text-xs text-gray-600 truncate">{user.status}</p>
                )}
              </div>

              {/* Request button */}
              {user.friendRequest ? (
                <span className={`text-xs px-2.5 py-1.5 rounded-lg font-medium flex-shrink-0 ${
                  user.friendRequest.status === 'PENDING'
                    ? 'bg-yellow-900/40 text-yellow-400'
                    : user.friendRequest.status === 'ACCEPTED'
                    ? 'bg-green-900/40 text-green-400'
                    : 'bg-red-900/40 text-red-400'
                }`}>
                  {user.friendRequest.status}
                </span>
              ) : (
                <button
                  onClick={() => onSendRequest(user.id)}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors flex-shrink-0"
                >
                  + Add
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
