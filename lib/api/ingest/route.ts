// app/api/ingest/route.ts
// Ingest flow:
//   1) /events (by date) → upsert games
//   2) /events/{id}/participants → upsert players (so the UI lists players even if odds lag)
//   3) /events/{id}/odds (HR markets, DK/FD/MGM/CZ) → insert time-series snapshots (Over/Yes only)

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import {
  fetchMlbEventsForDate,
  fetchEventParticipants,
  fetchHrPropsForEvent,
  HROutcomeRow,
} from '@/lib/provider';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    if (!process.env.ODDS_API_KEY) {
      return NextResponse.json({ ok: true, inserted: 0, note: 'missing_api_key' });
    }

    const url = new URL(req.url);
    const date = url.searchParams.get('date') || new Date().toISOString().slice(0, 10);
    const eventId = url.searchParams.get('event_id'); // optional single-event mode

    // Helper to upsert players from participants
    async function upsertParticipants(eid: string) {
      const parts = await fetchEventParticipants(eid); // players + possibly teams
      const playerParts = parts.filter(p => !p.type || p.type.toLowerCase() === 'player');
      if (!playerParts.length) return 0;

      const rows = playerParts.map(p => ({
        player_id: slugSafe(p.name),
        full_name: p.name,
      }));
      const { error } = await supabaseAdmin.from('players').upsert(rows, { onConflict: 'player_id' });
      if (error) throw error;
      return rows.length;
    }
    const slugSafe = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    // Single-event debug/seed path
    if (eventId) {
      // ensure game exists (light touch)
      await supabaseAdmin.from('games').upsert([{ game_id: eventId, game_date: date }], { onConflict: 'game_id' });

      await upsertParticipants(eventId);

      const rows = await fetchHrPropsForEvent(eventId);
      if (!rows.length) {
        return NextResponse.json({ ok: true, inserted: 0, note: 'provider_returned_empty_for_event' });
      }

      const payload = rows.map(r => ({
        ts: r.ts || new Date().toISOString(),
        game_id: r.game_id,
        player_id: r.player_id,
        sportsbook: r.sportsbook,
        market_key: 'batter_home_run',
        american_price: r.american_price,
        open_price: r.american_price,
      }));
      const { error: hErr, count } = await supabaseAdmin.from('hr_odds').insert(payload, { count: 'exact' });
      if (hErr) throw hErr;

      return NextResponse.json({ ok: true, inserted: count ?? payload.length, mode: 'single_event' });
    }

    // Full-day mode
    const events = await fetchMlbEventsForDate(date);
    if (!events.length) {
      return NextResponse.json({ ok: true, inserted: 0, note: 'no_events_today' });
    }

    // Upsert games
    const gamesRows = events.map(e => ({
      game_id: e.id,
      game_date: date,
      start_time: e.commence_time,
      home_team: e.home_team,
      away_team: e.away_team,
    }));
    const { error: gErr } = await supabaseAdmin.from('games').upsert(gamesRows, { onConflict: 'game_id' });
    if (gErr) throw gErr;

    // Upsert players per event (from participants)
    for (const e of events) {
      await upsertParticipants(e.id);
    }

    // Collect HR odds rows
    const all: HROutcomeRow[] = [];
    for (const e of events) {
      const rows = await fetchHrPropsForEvent(e.id);
      if (rows.length) all.push(...rows);
    }
    if (!all.length) {
      return NextResponse.json({ ok: true, inserted: 0, note: 'provider_returned_empty' });
    }

    // Insert time-series snapshots
    const payload = all.map(r => ({
      ts: r.ts || new Date().toISOString(),
      game_id: r.game_id,
      player_id: r.player_id,
      sportsbook: r.sportsbook,
      market_key: 'batter_home_run',
      american_price: r.american_price,
      open_price: r.american_price,
    }));
    const { error: hErr, count } = await supabaseAdmin.from('hr_odds').insert(payload, { count: 'exact' });
    if (hErr) throw hErr;

    return NextResponse.json({ ok: true, inserted: count ?? payload.length, mode: 'full_day' });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: String(e?.message || e) }, { status: 500 });
  }
}
