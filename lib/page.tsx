export default function Home() {
  return (
    <main className="max-w-5xl mx-auto p-8">
      <div className="card p-8">
        <h1 className="text-3xl font-semibold mb-2">PlayerParty by ParlayParty</h1>
        <p className="text-gray-600 mb-6">See home-run markets drift in real time by matchup & sportsbook.</p>
        <div className="flex gap-3">
          <a className="btn btn-primary" href="/dashboard">Open Dashboard</a>
          <a className="btn" href="https://playerparty-mu.vercel.app/api/ingest" target="_blank">Update</a>
        </div>
      </div>
    </main>
  );
}
