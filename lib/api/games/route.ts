import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const date = url.searchParams.get('date') || new Date().toISOString().slice(0,10);
  const { data, error } = await supabaseAdmin
    .from('games')
    .select('*')
    .eq('game_date', date)
    .order('start_time', { ascending: true });
  if (error) return NextResponse.json([], { status: 200 });
  return NextResponse.json(data || []);
}
