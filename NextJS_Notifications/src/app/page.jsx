import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'

export default function Home() {
  const user = getCurrentUser()
  if (user) redirect('/chat')
  else redirect('/login')
}
