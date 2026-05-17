import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Short Video Manager',
  description: 'TikTok / YouTube Shorts 向けショート動画制作管理ツール',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ja">
      <body className="bg-gray-950 text-white antialiased">
        {children}
      </body>
    </html>
  )
}
