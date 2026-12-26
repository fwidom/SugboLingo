export default function App() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-slate-800">
      <div className="max-w-md w-full bg-white rounded-3xl border-2 border-slate-200 p-6 text-center space-y-3 shadow-sm">
        <h1 className="text-2xl font-black tracking-tight text-slate-900">SugboLingo</h1>
        <p className="text-sm text-slate-600">
          Standalone production trainer is ready at <code className="font-mono">public/index.html</code>{' '}
          with public Google Sign-In and private per-user Cloud Firestore sync.
        </p>
      </div>
    </main>
  );
}
