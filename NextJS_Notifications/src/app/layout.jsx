import './globals.css'

export const metadata = {
  title: 'Chat Notifications Test',
  description: 'Real-time chat notifications — Socket.io + Next.js',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="bg-gray-950 text-white h-screen overflow-hidden">{children}</body>
    </html>
  )
}
