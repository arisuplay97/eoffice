export default function AppLoading() {
  return (
    <div className="min-h-screen bg-[#0D0E11] flex items-center justify-center p-6">
      <div className="w-full max-w-5xl space-y-4">
        <div className="h-10 w-64 rounded-lg skeleton-dark" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 rounded-lg skeleton-dark" />
          ))}
        </div>
        <div className="h-64 rounded-lg skeleton-dark" />
      </div>
    </div>
  );
}
