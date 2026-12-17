export interface NormalizedMatch {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeAbbr: string;
  awayAbbr: string;
  homeScore: string;
  awayScore: string;
  status: 'LIVE' | 'FINAL' | 'SCHEDULED';
  statusDetail: string;
  startTime: string;
  summaryStats?: string;
}

export interface NormalizedStanding {
  rank: number;
  team: string;
  abbr: string;
  played?: number;
  wins: number;
  draws?: number;
  losses: number;
  points?: number;
  record: string;
}

export interface SportsUpdateResult {
  available: boolean;
  sport: 'nba' | 'football';
  league: string;
  query_type: 'scores' | 'standings' | 'schedule';
  query: string;
  matches: NormalizedMatch[];
  standings?: NormalizedStanding[];
  fetchedAt: string;
  message?: string;
}

const FOOTBALL_LEAGUE_MAP: Array<{ keywords: string[]; slug: string; label: string }> = [
  {
    keywords: ['champions league', 'ucl', 'uefa'],
    slug: 'uefa.champions',
    label: 'UEFA Champions League',
  },
  {
    keywords: [
      'premier league',
      'epl',
      'inggris',
      'arsenal',
      'chelsea',
      'liverpool',
      'manchester',
      'man city',
      'man united',
      'tottenham',
      'spurs',
      'newcastle',
      'aston villa',
    ],
    slug: 'eng.1',
    label: 'English Premier League',
  },
  {
    keywords: ['la liga', 'laliga', 'spanyol', 'real madrid', 'barcelona', 'barca', 'atletico'],
    slug: 'esp.1',
    label: 'La Liga',
  },
  {
    keywords: ['serie a', 'italia', 'inter', 'milan', 'juventus', 'juve', 'napoli', 'roma'],
    slug: 'ita.1',
    label: 'Serie A',
  },
  {
    keywords: ['bundesliga', 'jerman', 'bayern', 'dortmund', 'leverkusen'],
    slug: 'ger.1',
    label: 'Bundesliga',
  },
  {
    keywords: ['ligue 1', 'prancis', 'psg', 'paris'],
    slug: 'fra.1',
    label: 'Ligue 1',
  },
  {
    keywords: ['liga 1', 'indonesia', 'persib', 'persija', 'persebaya', 'bali united', 'arema'],
    slug: 'idn.1',
    label: 'Liga 1 Indonesia',
  },
];

function resolveFootballLeague(teamOrLeague: string): { slug: string; label: string } {
  const q = teamOrLeague.toLowerCase();
  for (const entry of FOOTBALL_LEAGUE_MAP) {
    if (entry.keywords.some((kw) => q.includes(kw))) {
      return { slug: entry.slug, label: entry.label };
    }
  }
  return { slug: 'eng.1', label: 'English Premier League' };
}

interface EspnTeamInfo {
  displayName?: string;
  name?: string;
  abbreviation?: string;
}

interface EspnCompetitor {
  homeAway?: string;
  score?: string | number;
  team?: EspnTeamInfo;
  leaders?: Array<{ leaders?: Array<{ displayValue?: string }> }>;
}

interface EspnStatus {
  type?: {
    state?: string;
    shortDetail?: string;
    detail?: string;
  };
}

interface EspnEvent {
  id?: string;
  date?: string;
  status?: EspnStatus;
  competitions?: Array<{
    competitors?: EspnCompetitor[];
    status?: EspnStatus;
  }>;
}

interface EspnScoreboardResponse {
  events?: EspnEvent[];
}

interface EspnStat {
  name?: string;
  abbreviation?: string;
  value?: number;
}

interface EspnStandingEntry {
  team?: EspnTeamInfo;
  stats?: EspnStat[];
}

interface EspnStandingsResponse {
  children?: Array<{ standings?: { entries?: EspnStandingEntry[] } }>;
  standings?: { entries?: EspnStandingEntry[] };
}

function mapEspnState(state?: string): 'LIVE' | 'FINAL' | 'SCHEDULED' {
  if (state === 'in') return 'LIVE';
  if (state === 'post') return 'FINAL';
  return 'SCHEDULED';
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5000): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`Sports API returned HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

function parseEspnScoreboard(
  data: EspnScoreboardResponse,
  filterQuery: string
): NormalizedMatch[] {
  const events: EspnEvent[] = Array.isArray(data?.events) ? data.events : [];
  const q = filterQuery.trim().toLowerCase();

  const matches: NormalizedMatch[] = events.map((event) => {
    const comp = event?.competitions?.[0];
    const competitors: EspnCompetitor[] = Array.isArray(comp?.competitors)
      ? comp.competitors
      : [];
    const home = competitors.find((c) => c.homeAway === 'home') ?? competitors[0] ?? {};
    const away = competitors.find((c) => c.homeAway === 'away') ?? competitors[1] ?? {};

    const state = comp?.status?.type?.state ?? event?.status?.type?.state;
    const statusDetail =
      comp?.status?.type?.shortDetail ??
      comp?.status?.type?.detail ??
      event?.status?.type?.shortDetail ??
      'Scheduled';

    const homeLeader = home?.leaders?.[0]?.leaders?.[0]?.displayValue;
    const awayLeader = away?.leaders?.[0]?.leaders?.[0]?.displayValue;
    const summaryStats = [
      homeLeader ? `${home?.team?.abbreviation ?? 'HOME'}: ${homeLeader}` : '',
      awayLeader ? `${away?.team?.abbreviation ?? 'AWAY'}: ${awayLeader}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    return {
      id: String(event?.id ?? ''),
      homeTeam: String(home?.team?.displayName ?? home?.team?.name ?? 'Home'),
      awayTeam: String(away?.team?.displayName ?? away?.team?.name ?? 'Away'),
      homeAbbr: String(home?.team?.abbreviation ?? 'HME'),
      awayAbbr: String(away?.team?.abbreviation ?? 'AWY'),
      homeScore: String(home?.score ?? '0'),
      awayScore: String(away?.score ?? '0'),
      status: mapEspnState(state),
      statusDetail: String(statusDetail),
      startTime: String(event?.date ?? ''),
      summaryStats: summaryStats || undefined,
    };
  });

  // Prioritize matches mentioning the specific team if query is not just the league name
  const teamFiltered = matches.filter((m) => {
    const haystack = `${m.homeTeam} ${m.awayTeam} ${m.homeAbbr} ${m.awayAbbr}`.toLowerCase();
    return q.split(/\s+/).some((token) => token.length >= 2 && haystack.includes(token));
  });

  return (teamFiltered.length > 0 ? teamFiltered : matches).slice(0, 6);
}

function parseEspnStandings(data: EspnStandingsResponse): NormalizedStanding[] {
  const children = Array.isArray(data?.children) ? data.children : [];
  const entries: EspnStandingEntry[] =
    children[0]?.standings?.entries ?? data?.standings?.entries ?? [];

  return entries.slice(0, 10).map((entry, idx) => {
    const stats: EspnStat[] = Array.isArray(entry?.stats) ? entry.stats : [];
    const getStat = (name: string): number | undefined => {
      const found = stats.find((s) => s.name === name || s.abbreviation === name);
      return typeof found?.value === 'number' ? found.value : undefined;
    };

    const wins = getStat('wins') ?? 0;
    const losses = getStat('losses') ?? 0;
    const draws = getStat('ties');
    const played = getStat('gamesPlayed');
    const points = getStat('points');
    const rank = getStat('rank') ?? idx + 1;

    return {
      rank,
      team: String(entry?.team?.displayName ?? entry?.team?.name ?? 'Team'),
      abbr: String(entry?.team?.abbreviation ?? 'TM'),
      played,
      wins,
      draws,
      losses,
      points,
      record: draws !== undefined ? `${wins}-${draws}-${losses}` : `${wins}-${losses}`,
    };
  });
}

export async function fetchSportsUpdate(params: {
  sport: 'nba' | 'football';
  team_or_league: string;
  query_type: 'scores' | 'standings' | 'schedule';
}): Promise<SportsUpdateResult> {
  const nowIso = new Date().toISOString();
  const isNba = params.sport === 'nba';
  const leagueInfo = isNba
    ? { slug: 'nba', label: 'NBA' }
    : resolveFootballLeague(params.team_or_league);

  try {
    if (params.query_type === 'standings') {
      const url = isNba
        ? 'https://site.api.espn.com/apis/v2/sports/basketball/nba/standings'
        : `https://site.api.espn.com/apis/v2/sports/soccer/${leagueInfo.slug}/standings`;

      const data = await fetchJsonWithTimeout<EspnStandingsResponse>(url);
      const standings = parseEspnStandings(data);
      return {
        available: true,
        sport: params.sport,
        league: leagueInfo.label,
        query_type: params.query_type,
        query: params.team_or_league,
        matches: [],
        standings,
        fetchedAt: nowIso,
      };
    }

    const url = isNba
      ? 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard'
      : `https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueInfo.slug}/scoreboard`;

    const data = await fetchJsonWithTimeout<EspnScoreboardResponse>(url);
    let matches = parseEspnScoreboard(data, params.team_or_league);

    if (params.query_type === 'schedule') {
      const scheduled = matches.filter((m) => m.status === 'SCHEDULED');
      if (scheduled.length > 0) {
        matches = scheduled;
      }
    }

    return {
      available: true,
      sport: params.sport,
      league: leagueInfo.label,
      query_type: params.query_type,
      query: params.team_or_league,
      matches,
      fetchedAt: nowIso,
      message: matches.length === 0 ? 'Belum ada pertandingan terdekat yang ditemukan.' : undefined,
    };
  } catch (error) {
    return {
      available: false,
      sport: params.sport,
      league: leagueInfo.label,
      query_type: params.query_type,
      query: params.team_or_league,
      matches: [],
      fetchedAt: nowIso,
      message:
        error instanceof Error
          ? `Gagal mengambil data olahraga (${error.message}).`
          : 'Gagal mengambil data olahraga saat ini.',
    };
  }
}
