export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="text-center p-8">
        <h1 className="text-2xl font-bold text-white mb-4">アクセス拒否</h1>
        <p className="text-gray-400">
          このメールアドレスはアクセスが許可されていません。
        </p>
        <a
          href="/login"
          className="inline-block mt-6 text-indigo-400 hover:text-indigo-300 underline text-sm"
        >
          ログインページに戻る
        </a>
      </div>
    </div>
  )
}
