// app/api/players/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const game_id = url.searchParams.get('game_id');
  if (!game_id) return NextResponse.json([]);

  // Get distinct player_ids that actually have odds snapshots for this game,
  // then join to players for names/headshots.
  const { data, error } = await supabaseAdmin
    .from('hr_odds')
    .select('player_id')
    .eq('game_id', game_id);

  if (error || !data?.length) return NextResponse.json([]);

  const ids = Array.from(new Set(data.map((r: any) => r.player_id)));
  const { data: plist } = await supabaseAdmin
    .from('players')
    .select('player_id, full_name, team_id, headshot')
    .in('player_id', ids);

  const sorted = (plist || []).sort((a: any, b: any) =>
    String(a.full_name || a.player_id).localeCompare(String(b.full_name || b.player_id))
  );
  return NextResponse.json(sorted);
}
