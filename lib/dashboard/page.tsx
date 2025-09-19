'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

// --- Brand colors (exact per your request)
const BOOKS = ['dk', 'fd', 'cz', 'mgm'] as const;
const BOOK_LABEL: Record<string, string> = {
  dk: 'DraftKings',
  fd: 'FanDuel',
  cz: 'Caesars',
  mgm: 'BetMGM',
};
const BOOK_COLOR: Record<string, string> = {
  fd: '#1E90FF',  // FanDuel blue
  dk: '#84CC16',  // DraftKings light lime green
  cz: '#065F46',  // Caesars dark green
  mgm: '#B45309', // MGM bronze/brown
};

type Game = {
  game_id: string;
  home_team: string;
  away_team: string;
  start_time?: string | null;
};
type PlayerMeta = {
  player_id: string;
  full_name: string;
  team_id?: string | null;
  headshot?: string | null;
};
type SeriesRow = { t: string; [key: string]: number | string };

// helpful
const todayYYYYMMDD = () => new Date().toISOString().slice(0, 10);

export default function DashboardPage() {
  // Controls
  const [date, setDate] = useState<string>(todayYYYYMMDD());
  const [games, setGames] = useState<Game[]>([]);
  const [gameId, setGameId] = useState<string>('');
  const [activeBooks, setActiveBooks] = useState<string[]>(['dk', 'fd', 'cz', 'mgm']);

  // Data
  const [players, setPlayers] = useState<PlayerMeta[]>([]);
  const [selectedPlayers, setSelectedPlayers] = useState<Record<string, boolean>>({});
  const [rows, setRows] = useState<SeriesRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Load games when date changes
  useEffect(() => {
    (async () => {
      const r = await fetch(`/api/games?date=${date}`);
      const g: Game[] = await r.json();
      setGames(g || []);
      if (g?.length) {
        // if current gameId isn't on this date, pick the first
        const valid = g.find(x => x.game_id === gameId);
        setGameId(valid ? gameId : g[0].game_id);
      } else {
        setGameId('');
      }
    })();
  }, [date]);

  // Load players + series whenever game/books/date/selection changes
  useEffect(() => {
    if (!gameId) {
      setPlayers([]);
      setRows([]);
      return;
    }
    const load = async () => {
      setLoading(true);
      try {
        // 1) players in this game
        const pr = await fetch(`/api/players?game_id=${gameId}`);
        const pls: PlayerMeta[] = await pr.json();
        const sorted = (pls || []).sort((a, b) => a.full_name.localeCompare(b.full_name));
        setPlayers(sorted);

        // maintain selection: default to ALL if first load for this game
        setSelectedPlayers(prev => {
          // if prev has no keys or belongs to a different set, select all by default
          if (!Object.keys(prev).length) {
            const init: Record<string, boolean> = {};
            for (const p of sorted) init[p.player_id] = true;
            return init;
          }
          // make sure new players are represented
          const merged: Record<string, boolean> = {};
          for (const p of sorted) merged[p.player_id] = prev[p.player_id] ?? true;
          return merged;
        });

        // 2) series lines for selected players & active books
        const playerIds = sorted
          .filter(p => (selectedPlayers[p.player_id] ?? true))
          .map(p => p.player_id);

        const params = new URLSearchParams({
          game_id: gameId,
          books: activeBooks.join(','),
          date,
        });
        if (playerIds.length) params.set('players', playerIds.join(','));

        const sr = await fetch(`/api/series?${params.toString()}`);
        const series: SeriesRow[] = await sr.json();
        setRows(series || []);
      } catch {
        setRows([]);
      } finally {
        setLoading(false);
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, date, activeBooks.join(','), JSON.stringify(selectedPlayers)]);

  // All keys present in the series (each is `${player_id}|${book}`)
  const seriesKeys = useMemo(
    () => (rows.length ? Object.keys(rows[0]).filter(k => k !== 't') : []),
    [rows]
  );

  // Map each `${player_id}|${book}` to a color (by book)
  const keyColor = useMemo(() => {
    const map: Record<string, string> = {};
    for (const key of seriesKeys) {
      const [pid, book] = key.split('|');
      map[key] = BOOK_COLOR[book] || '#111827';
    }
    return map;
  }, [seriesKeys]);

  // Legend labels: "Player • Sportsbook"
  const keyLabel = (key: string) => {
    const [pid, book] = key.split('|');
    const name = players.find(p => p.player_id === pid)?.full_name || pid;
    return `${name} • ${BOOK_LABEL[book] || book}`;
  };

  // helpers
  const toggleBook = (book: string) => {
    setActiveBooks(prev =>
      prev.includes(book) ? prev.filter(b => b !== book) : [...prev, book]
    );
  };
  const setAllPlayers = (on: boolean) => {
    const next: Record<string, boolean> = {};
    for (const p of players) next[p.player_id] = on;
    setSelectedPlayers(next);
  };
  const togglePlayer = (pid: string) => {
    setSelectedPlayers(prev => ({ ...prev, [pid]: !(prev[pid] ?? true) }));
  };

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      {/* Header */}
      <header className="flex items-center gap-4">
        <div className="flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Today's Players</h1>
          <p className="text-sm text-gray-500">Every player × sportsbook line for this matchup, updated every hour.</p>
        </div>

        {/* Book toggles (top-right) */}
        <div className="flex items-center gap-2">
          {BOOKS.map(b => {
            const active = activeBooks.includes(b);
            return (
              <button
                key={b}
                className={`px-3 py-1.5 rounded-xl border text-sm font-medium flex items-center gap-2 ${
                  active ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300'
                }`}
                onClick={() => toggleBook(b)}
                title={BOOK_LABEL[b]}
              >
                <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: BOOK_COLOR[b] }} />
                {BOOK_LABEL[b]}
              </button>
            );
          })}
        </div>
      </header>

      {/* Controls */}
      <div className="card p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
        <label className="text-sm">
          Date
          <input
            type="date"
            className="ml-2 border rounded-md px-2 py-1 text-sm"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>

        <label className="text-sm">
          Game
          <select
            className="ml-2 border rounded-md px-2 py-1 text-sm w-[260px] max-w-full"
            value={gameId}
            onChange={(e) => setGameId(e.target.value)}
          >
            {games.map((g) => (
              <option key={g.game_id} value={g.game_id}>
                {g.away_team} @ {g.home_team}
              </option>
            ))}
          </select>
        </label>

        <div className="text-right">
          <button className="btn" onClick={() => setAllPlayers(true)}>Select all players</button>
          <button className="btn ml-2" onClick={() => setAllPlayers(false)}>Clear</button>
        </div>
      </div>

      {/* Content: player list (left) + chart (right) */}
      <div className="card overflow-hidden">
        <div className="flex">
          {/* Player checklist */}
          <aside className="w-72 border-r bg-gray-50/70 p-3 space-y-2">
            <div className="text-xs font-semibold text-gray-600 px-1">Players</div>
            <div className="max-h-[560px] overflow-auto pr-1">
              {players.map((p) => {
                const on = selectedPlayers[p.player_id] ?? true;
                return (
                  <label key={p.player_id} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-white cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-gray-900"
                      checked={on}
                      onChange={() => togglePlayer(p.player_id)}
                    />
                    <img
                      src={p.headshot || ''}
                      alt={p.full_name}
                      className="w-8 h-8 rounded-full ring-1 ring-gray-300 object-cover"
                    />
                    <div className="flex-1">
                      <div className="text-sm leading-tight">{p.full_name}</div>
                      {p.team_id ? (
                        <div className="text-[11px] leading-tight text-gray-500">{p.team_id}</div>
                      ) : null}
                    </div>
                  </label>
                );
              })}
              {!players.length && (
                <div className="text-sm text-gray-500 px-2 py-3">No players for this game yet.</div>
              )}
            </div>
          </aside>

          {/* Chart */}
          <section className="flex-1 p-3">
            <div className="h-[580px]">
              {loading ? (
                <div className="h-full grid place-items-center text-gray-500">Loading…</div>
              ) : rows.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rows} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                    <XAxis
                      dataKey="t"
                      tickFormatter={(v: any) =>
                        new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      }
                    />
                    <YAxis
                      tickFormatter={(v: any) => `${Number(v) > 0 ? '+' : ''}${v}`}
                      width={60}
                    />
                    <Tooltip
                      labelFormatter={(v: any) => new Date(v).toLocaleString()}
                      formatter={(val: any, name: any) => [
                        `${Number(val) > 0 ? '+' : ''}${val}`,
                        keyLabel(name),
                      ]}
                    />
                    <Legend
                      wrapperStyle={{ paddingTop: 8 }}
                      formatter={(value: any) => keyLabel(value)}
                    />
                    {seriesKeys.map((k) => (
                      <Line
                        key={k}
                        type="monotone"
                        dataKey={k}
                        dot={false}
                        strokeWidth={2}
                        stroke={keyColor[k]}
                        isAnimationActive={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full grid place-items-center text-gray-500">
                  No time series yet for this selection.
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      <p className="text-xs text-gray-500">
        Each colored line = <span className="font-medium">Player × Sportsbook</span>. Odds shown are American format (+/-). Toggle books top-right and players on the left. Created by ParlayParty, made possible by Subscribers like YOU.
      </p>
    </div>
  );
}
