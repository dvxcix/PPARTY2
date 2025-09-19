// lib/provider.ts
// Odds API v4 — Events, Participants (players), and per-event HR odds for DK/FD/MGM/CZ.
// We only keep "to hit a HR" (Over 0.5 / Yes). Under/No are ignored.

const API_HOST = 'https://api.the-odds-api.com/v4';
const SPORT = 'baseball_mlb';

// Only these 4 books
const BOOKMAKERS = 'draftkings,fanduel,betmgm,caesars';
const REGIONS = 'us,us2';

// Market variants & fuzzy title check
const HR_MARKET_KEYS = [
  'batter_home_runs',
  'player_home_runs',
  'player_home_run',
  'to_hit_a_home_run',
];

const BOOK_TO_SHORT: Record<string, 'dk' | 'fd' | 'mgm' | 'cz' | 'other'> = {
  draftkings: 'dk',
  fanduel:    'fd',
  betmgm:     'mgm',
  caesars:    'cz',
};

function getApiKey() {
  const k = process.env.ODDS_API_KEY;
  if (!k) throw new Error('ODDS_API_KEY not set');
  return k;
}

export type EventSummary = {
  id: string;
  commence_time: string; // ISO
  home_team: string;
  away_team: string;
};

export type Participant = {
  participant_id?: string;
  name: string;
  type?: string; // "player" (mostly), sometimes "team"
};

export type HROutcomeRow = {
  ts: string;
  game_id: string;
  player_id: string;   // slug(name)
  player_name: string;
  sportsbook: 'dk'|'fd'|'mgm'|'cz'|'other';
  american_price: number;
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const todayUTC = () => new Date().toISOString().slice(0, 10);
/** EXACT format required by /events filters (no millis) */
function dayRangeUTC(dateStr: string) {
  return { from: `${dateStr}T00:00:00Z`, to: `${dateStr}T23:59:59Z` };
}

export async function fetchMlbEventsForDate(dateISO?: string): Promise<EventSummary[]> {
  const apiKey = getApiKey();
  const date = dateISO || todayUTC();
  const { from, to } = dayRangeUTC(date);

  const url = new URL(`${API_HOST}/sports/${SPORT}/events`);
  url.searchParams.set('apiKey', apiKey);
  url.searchParams.set('commenceTimeFrom', from);
  url.searchParams.set('commenceTimeTo', to);

  const res = await fetch(url.toString(), { cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data.map((e: any) => ({
    id: e.id,
    commence_time: e.commence_time,
    home_team: e.home_team,
    away_team: e.away_team,
  }));
}

// ---- participants ----
export async function fetchEventParticipants(eventId: string): Promise<Participant[]> {
  const apiKey = getApiKey();
  const url = new URL(`${API_HOST}/sports/${SPORT}/events/${eventId}/participants`);
  url.searchParams.set('apiKey', apiKey);

  const res = await fetch(url.toString(), { cache: 'no-store' });
  if (!res.ok) return [];

  const arr = await res.json();
  if (!Array.isArray(arr)) return [];
  return arr
    .map((p: any) => ({
      participant_id: p.id,
      name: String(p.name || '').trim(),
      type: p.type ? String(p.type) : undefined,
    }))
    .filter(p => p.name);
}

// ---- HR odds parsing helpers ----
function isHrMarketKeyOrTitle(m: any): boolean {
  const k = String(m?.key ?? '').toLowerCase();
  const t = String(m?.title ?? '').toLowerCase();
  return HR_MARKET_KEYS.includes(k) || t.includes('home run');
}

function parseAmericanPrice(p: any): number | undefined {
  if (typeof p === 'number') return Math.trunc(p);
  if (typeof p === 'string') {
    const s = p.trim();
    if (!s) return undefined;
    const neg = s.startsWith('-');
    const n = Number(s.replace(/[+ -]/g, ''));
    if (Number.isFinite(n)) return neg ? -n : n;
  }
  return undefined;
}

function acceptOverYesOutcome(raw: any): { ok: boolean; playerName?: string; price?: number } {
  // Books differ: player can be in 'name' or in 'player'/'participant'
  const nameField   = String(raw?.name ?? '').trim();              // player name OR 'Yes'/'No'
  const playerField = String(raw?.player ?? raw?.participant ?? '').trim();
  const desc        = String(raw?.description ?? raw?.label ?? '').toLowerCase();
  const point       = typeof raw?.point === 'number' ? raw.point : undefined;
  const price       = parseAmericanPrice(raw?.price) ?? parseAmericanPrice(raw?.american);

  // A) Over 0.5
  const isOver05 =
    !!nameField &&
    (desc === 'over' || desc.includes('over')) &&
    (point === 0.5 || (typeof point === 'number' && Math.abs(point - 0.5) < 1e-9));
  if (isOver05 && typeof price === 'number') {
    return { ok: true, playerName: nameField, price };
  }

  // B) Yes/No — keep only YES
  const descIsYes = (desc === 'yes' || desc.includes('yes'));
  const nameIsYes = nameField.toLowerCase() === 'yes';
  const yesPlayer = (descIsYes && (nameField || playerField)) || (nameIsYes && playerField) || '';
  if ((descIsYes || nameIsYes) && yesPlayer && typeof price === 'number') {
    const playerName = playerField || nameField; // prefer explicit player
    if (playerName) return { ok: true, playerName, price };
  }

  // C) Fallback: clearly HR market + player + price and not explicitly 'under'/'no'
  if ((nameField || playerField) && typeof price === 'number' && !/under|no/.test(desc)) {
    return { ok: true, playerName: playerField || nameField, price };
  }

  return { ok: false };
}

function mapBookKeyToShort(bk: any): 'dk'|'fd'|'mgm'|'cz'|'other' {
  const key = String(bk?.key ?? bk?.title ?? '').toLowerCase();
  return BOOK_TO_SHORT[key] || 'other';
}

function extractHrRowsFromGameObj(game: any, eventId: string): HROutcomeRow[] {
  const out: HROutcomeRow[] = [];
  if (!game || !Array.isArray(game.bookmakers)) return out;

  // Keep only DK/FD/MGM/CZ
  const bks = game.bookmakers.filter((bk: any) => mapBookKeyToShort(bk) !== 'other');

  for (const bk of bks) {
    const short = mapBookKeyToShort(bk);
    const markets = Array.isArray(bk.markets) ? bk.markets : [];
    for (const m of markets) {
      if (!isHrMarketKeyOrTitle(m)) continue;
      const ts = m.last_update || bk.last_update || new Date().toISOString();

      for (const raw of (m.outcomes || [])) {
        const a = acceptOverYesOutcome(raw);
        if (!a.ok || !a.playerName) continue;
        out.push({
          ts,
          game_id: eventId,
          player_id: slug(a.playerName),
          player_name: a.playerName,
          sportsbook: short,
          american_price: a.price!,
        });
      }
    }
  }
  return out;
}

// ---- per-event HR odds (books scoped) ----
export async function fetchHrPropsForEvent(eventId: string): Promise<HROutcomeRow[]> {
  const apiKey = getApiKey();
  const url = new URL(`${API_HOST}/sports/${SPORT}/events/${eventId}/odds`);
  url.searchParams.set('apiKey', apiKey);
  url.searchParams.set('regions', REGIONS);
  url.searchParams.set('bookmakers', BOOKMAKERS);
  url.searchParams.set('markets', HR_MARKET_KEYS.join(','));
  url.searchParams.set('oddsFormat', 'american');
  url.searchParams.set('dateFormat', 'iso');

  const res = await fetch(url.toString(), { cache: 'no-store' });
  if (!res.ok) return [];

  const game = await res.json();
  return extractHrRowsFromGameObj(game, eventId);
}
