create or replace function insert_hr_odds_batch(rows jsonb)
returns void language plpgsql as $$
begin
  insert into hr_odds (ts, game_id, player_id, sportsbook, market_key, american_price, open_price)
  select (r->>'ts')::timestamptz,
         r->>'game_id', r->>'player_id', r->>'sportsbook', r->>'market_key',
         (r->>'american_price')::int,
         (r->>'open_price')::int
  from jsonb_array_elements(rows) as r
  on conflict (ts, game_id, player_id, sportsbook) do nothing;
end; $$;
