-- Players
create table if not exists players (
  player_id text primary key,
  full_name text not null,
  team_id   text not null,
  headshot  text
);

-- Games
create table if not exists games (
  game_id    text primary key,
  game_date  date not null,
  home_team  text not null,
  away_team  text not null,
  start_time timestamptz
);

-- Odds snapshots (10‑min cadence)
create table if not exists hr_odds (
  ts              timestamptz not null,
  game_id         text not null references games(game_id) on delete cascade,
  player_id       text not null references players(player_id) on delete cascade,
  sportsbook      text not null check (sportsbook in ('dk','fd','mgm','cz')),
  market_key      text not null default 'batter_home_run',
  american_price  int  not null,
  open_price      int,
  primary key (ts, game_id, player_id, sportsbook)
);

-- Helpful indexes
create index if not exists hr_idx_player_time on hr_odds (player_id, ts);
create index if not exists hr_idx_game_time   on hr_odds (game_id, ts);
create index if not exists hr_idx_date        on hr_odds ((ts::date));

-- Subscriptions (simple MVP)
create table if not exists subscriptions (
  user_id uuid primary key,
  status  text not null check (status in ('active','past_due','canceled')),
  current_period_end timestamptz
);
