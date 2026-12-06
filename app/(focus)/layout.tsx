import { SessionProvider } from 'next-auth/react'
import { AppGuards } from '@/components/app-guards'
import { getSession } from '@/lib/auth-session'

export default async function FocusLayout({ children }: { children: React.ReactNode }) {
  // AM8: la sesión baja con la página (ver app/(app)/layout.tsx).
  const session = await getSession()
  return (
    <SessionProvider session={session}>
      <AppGuards>
        <div className="min-h-screen">{children}</div>
      </AppGuards>
    </SessionProvider>
  )
}
