import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);

  const game_id = url.searchParams.get('game_id');
  const books = (url.searchParams.get('books') || 'dk,fd,mgm,cz')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const players = (url.searchParams.get('players') || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  // NEW: date handling — default to "today" in UTC if not provided
  const date = url.searchParams.get('date') || new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const dayStart = new Date(`${date}T00:00:00Z`).toISOString();
  const dayEnd = new Date(new Date(dayStart).getTime() + 24 * 60 * 60 * 1000).toISOString();

  if (!game_id) {
    return NextResponse.json({ error: 'game_id required' }, { status: 400 });
  }

  let query = supabaseAdmin
    .from('hr_odds')
    .select('ts, player_id, sportsbook, american_price')
    .eq('game_id', game_id)
    .in('sportsbook', books)
    // NEW: use range on ts so we can index it (no ts::date)
    .gte('ts', dayStart)
    .lt('ts', dayEnd)
    .order('ts', { ascending: true });

  if (players.length) {
    query = query.in('player_id', players);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // reshape to chart-friendly rows
  const byTime: Record<string, any> = {};
  for (const r of data || []) {
    const t = new Date(r.ts as string).toISOString();
    const key = `${r.player_id}|${r.sportsbook}`;
    byTime[t] ||= { t };
    byTime[t][key] = r.american_price;
  }

  const rows = Object.entries(byTime)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => v);

  return NextResponse.json(rows);
}

