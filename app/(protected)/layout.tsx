import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

async function NavBar() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <nav className="h-14 border-b border-gray-800 flex items-center justify-between px-6">
      <a href="/projects" className="text-lg font-semibold text-white hover:text-gray-200">
        Short Video Manager
      </a>
      <div className="flex items-center gap-4">
        <a href="/templates" className="text-sm text-gray-400 hover:text-white transition-colors">
          テンプレ管理
        </a>
        <span className="text-xs text-gray-500">{user?.email}</span>
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="text-sm text-gray-400 hover:text-white transition-colors"
          >
            ログアウト
          </button>
        </form>
      </div>
    </nav>
  )
}

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  return (
    <div className="min-h-screen flex flex-col">
      <NavBar />
      <main className="flex-1 container mx-auto px-6 py-8 max-w-6xl">
        {children}
      </main>
    </div>
  )
}
