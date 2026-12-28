import { createExecutionContext, createScheduledController, env, waitOnExecutionContext } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import worker from '../index';

const BASE = 'https://oneshot.test';
const api = (path: string, init?: RequestInit) => exports.default.fetch(new Request(`${BASE}${path}`, init));
const postJson = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  api(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

const SESSION = '11111111-2222-3333-4444-555555555555';

async function createGame(body: Record<string, unknown> = {}) {
  const res = await postJson('/api/games', {
    trackIds: [101, 202, 303],
    title: 'Road trip',
    tracks: [{ id: 101, title: 'Song A', artist: 'Artist A', artUrl: 'https://img/a' }],
    ...body,
  });
  expect(res.status).toBe(201);
  return (await res.json()) as { code: string; creatorToken: string };
}

describe('POST /api/games', () => {
  it('creates a game with a 7-char code and a creator token', async () => {
    const { code, creatorToken } = await createGame();
    expect(code).toMatch(/^[a-z0-9]{7}$/);
    expect(creatorToken).toMatch(/^[a-z0-9]{32}$/);
  });

  it.each([
    [{ trackIds: [] }],
    [{ trackIds: [1.5] }],
    [{ trackIds: [-1] }],
    [{ trackIds: Array.from({ length: 101 }, (_, i) => i + 1) }],
    [{ trackIds: [1], title: 'x'.repeat(121) }],
    [{}],
  ])('rejects invalid body %j', async (body) => {
    const res = await postJson('/api/games', body);
    expect(res.status).toBe(400);
    expect(await res.json()).toHaveProperty('error');
  });

  it('drops malformed track metadata instead of failing', async () => {
    const { code, creatorToken } = await createGame({ tracks: [{ id: 'nope' }] });
    const res = await api(`/api/games/${code}/results`, { headers: { Authorization: `Bearer ${creatorToken}` } });
    const data = (await res.json()) as { perTrack: Array<{ title: string | null }> };
    expect(data.perTrack.every((t) => t.title === null)).toBe(true);
  });
});

describe('GET /api/games/:code', () => {
  it('returns public game data without server-only fields', async () => {
    const { code } = await createGame();
    const res = await api(`/api/games/${code}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ trackIds: [101, 202, 303], title: 'Road trip', playCount: 0 });
  });

  it('400s on a malformed code and 404s on an unknown one', async () => {
    expect((await api('/api/games/BAD')).status).toBe(400);
    expect((await api('/api/games/zzzzzzz')).status).toBe(404);
  });

  it('treats expired games as missing', async () => {
    const { code } = await createGame();
    await env.DB.prepare('UPDATE games SET expires_at = unixepoch() - 1 WHERE code = ?').bind(code).run();
    expect((await api(`/api/games/${code}`)).status).toBe(404);
  });
});

describe('results', () => {
  const OTHER = '99999999-8888-7777-6666-555555555555';
  const run = (o1 = 'won', a1 = 2, o2 = 'lost', a2 = 6, o3 = 'unplayable', a3 = 0) => [
    { trackId: 101, outcome: o1, attemptsUsed: a1 },
    { trackId: 202, outcome: o2, attemptsUsed: a2 },
    { trackId: 303, outcome: o3, attemptsUsed: a3 },
  ];
  // A fresh IP per call by default, so the per-IP rate limit only bites in its own test.
  let ipSeq = 0;
  const submit = (code: string, perTrack: unknown[], extra: Record<string, unknown> = {}, ip = `203.0.113.${++ipSeq}`) =>
    postJson(`/api/games/${code}/results`, { sessionId: SESSION, perTrack, ...extra }, { 'CF-Connecting-IP': ip });
  const getResults = (code: string, token: string, query = '') =>
    api(`/api/games/${code}/results${query}`, { headers: { Authorization: `Bearer ${token}` } });

  it('records a play and aggregates it for the creator and the player', async () => {
    const { code, creatorToken } = await createGame();
    const res = await submit(code, run());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, recorded: true });

    expect(((await (await api(`/api/games/${code}`)).json()) as { playCount: number }).playCount).toBe(1);

    for (const [token, viewer] of [[creatorToken, 'creator'], [SESSION, 'player']] as const) {
      const r = await getResults(code, token);
      expect(r.status).toBe(200);
      expect(r.headers.get('Cache-Control')).toContain('no-store');
      const data = (await r.json()) as Record<string, unknown>;
      expect(data).toMatchObject({
        gameTitle: 'Road trip',
        trackCount: 3,
        totalPlays: 1,
        avgScore: 0.5,
        viewer,
        scoreDistribution: [{ pct: 50, count: 1 }],
        leaderboard: [{ name: null, wonTracks: 1, playableTracks: 2, points: 5, isYou: viewer === 'player' }],
      });
      expect(JSON.stringify(data)).not.toContain(SESSION);
      // Hardest first; unplayed tracks last.
      expect(data.perTrack).toEqual([
        { trackId: 202, title: null, artist: null, artUrl: null, winRate: 0, avgAttemptsUsed: null },
        { trackId: 101, title: 'Song A', artist: 'Artist A', artUrl: 'https://img/a', winRate: 1, avgAttemptsUsed: 2 },
        { trackId: 303, title: null, artist: null, artUrl: null, winRate: null, avgAttemptsUsed: null },
      ]);
    }
  });

  it('ranks the leaderboard by songs, then points, and cleans up names', async () => {
    const { code, creatorToken } = await createGame();
    const third = '33333333-3333-3333-3333-333333333333';
    const post = (sessionId: string, name: string, perTrack: unknown[], ip: string) =>
      postJson(`/api/games/${code}/results`, { sessionId, name, perTrack }, { 'CF-Connecting-IP': ip });
    await post(SESSION, '  Slow \n  Sam  ', run('won', 5, 'won', 6, 'lost', 6), '198.51.100.11');
    await post(OTHER, 'Quick Quinn', run('won', 1, 'won', 2, 'lost', 6), '198.51.100.12');
    await post(third, '   ', run('won', 1, 'lost', 6, 'lost', 6), '198.51.100.13');

    const data = (await (await getResults(code, creatorToken, `?me=${OTHER}`)).json()) as {
      maxPoints: number;
      leaderboard: Array<{ name: string | null; points: number; isYou: boolean }>;
    };
    expect(data.maxPoints).toBe(18);
    expect(data.leaderboard.map((p) => [p.name, p.points, p.isYou])).toEqual([
      ['Quick Quinn', 11, true],
      ['Slow Sam', 3, false],
      [null, 6, false],
    ]);
  });

  it('counts tracks skipped by ending early against the score, but not against the track', async () => {
    const { code } = await createGame();
    await submit(code, run('won', 1, 'skipped', 0, 'skipped', 0));
    const data = (await (await getResults(code, SESSION)).json()) as {
      avgScore: number;
      perTrack: Array<{ trackId: number; winRate: number | null }>;
    };
    expect(data.avgScore).toBeCloseTo(1 / 3);
    expect(data.perTrack.find((t) => t.trackId === 202)?.winRate).toBeNull();
  });

  it('keeps the first run when the same player submits again', async () => {
    const { code } = await createGame();
    await submit(code, run('lost', 6), { name: 'First' });
    const again = await submit(code, run('won', 1, 'won', 1, 'won', 1), { name: 'Second' });
    expect(await again.json()).toEqual({ ok: true, recorded: false });

    const data = (await (await getResults(code, SESSION)).json()) as {
      totalPlays: number;
      leaderboard: Array<{ name: string; wonTracks: number }>;
    };
    expect(data.totalPlays).toBe(1);
    expect(data.leaderboard).toMatchObject([{ name: 'First', wonTracks: 0 }]);
  });

  it('lets a player name their recorded run afterwards, once, without changing the score', async () => {
    const { code } = await createGame();
    const board = async () =>
      ((await (await getResults(code, SESSION)).json()) as { leaderboard: Array<{ name: string | null; wonTracks: number }> })
        .leaderboard;

    await submit(code, run('lost', 6));
    await submit(code, run('lost', 6), { sessionId: OTHER });
    expect(await (await submit(code, run('won', 1), { name: 'Late Lee' })).json()).toEqual({ ok: true, recorded: false });
    await submit(code, run('lost', 6), { name: 'Changed' });
    await submit(code, run('lost', 6));

    const rows = await board();
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.name).sort()).toEqual(['Late Lee', null].sort());
    expect(rows.every((r) => r.wonTracks === 0)).toBe(true);
  });

  it('403s without a valid token and still accepts the legacy query token', async () => {
    const { code, creatorToken } = await createGame();
    expect((await api(`/api/games/${code}/results`)).status).toBe(403);
    expect((await getResults(code, 'wrong')).status).toBe(403);
    expect((await api(`/api/games/${code}/results?token=wrong`)).status).toBe(403);
    expect((await api(`/api/games/${code}/results?token=${creatorToken}`)).status).toBe(200);
  });

  it('validates the submission body and the game', async () => {
    const { code } = await createGame();
    expect((await postJson(`/api/games/${code}/results`, { sessionId: 'x', perTrack: [] })).status).toBe(400);
    expect((await submit(code, run('cheated'))).status).toBe(400);
    expect((await submit('zzzzzzz', run())).status).toBe(404);
  });

  it.each([
    ['a partial run', [{ trackId: 101, outcome: 'won', attemptsUsed: 1 }]],
    ['tracks from another game', [1, 2, 3].map((trackId) => ({ trackId, outcome: 'won', attemptsUsed: 1 }))],
    ['tracks out of order', [202, 101, 303].map((trackId) => ({ trackId, outcome: 'won', attemptsUsed: 1 }))],
    ['a win with no attempts', [101, 202, 303].map((trackId) => ({ trackId, outcome: 'won', attemptsUsed: 0 }))],
    ['too many attempts', [101, 202, 303].map((trackId) => ({ trackId, outcome: 'won', attemptsUsed: 7 }))],
    ['a loss in fewer than six', [101, 202, 303].map((trackId) => ({ trackId, outcome: 'lost', attemptsUsed: 2 }))],
  ])('rejects %s', async (_label, perTrack) => {
    const { code } = await createGame();
    expect((await submit(code, perTrack)).status).toBe(400);
    expect(((await (await api(`/api/games/${code}`)).json()) as { playCount: number }).playCount).toBe(0);
  });

  it('rejects oversized request bodies', async () => {
    const { code } = await createGame();
    const res = await submit(code, run(), { name: 'x'.repeat(200 * 1024) });
    expect(res.status).toBe(413);
  });

  it('rate limits submissions per IP', async () => {
    const { code } = await createGame();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await submit(code, run(), {}, '198.51.100.7')).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('GET /g/:code', () => {
  it('injects per-game Open Graph tags into the SPA shell', async () => {
    const { code } = await createGame({ title: 'Quiz <night> & "more"' });
    const res = await api(`/g/${code}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('<meta property="og:title" content="Quiz &lt;night&gt; &amp; &quot;more&quot;" />');
    expect(html).toContain(`<meta property="og:url" content="${BASE}/g/${code}" />`);
    expect(html).toContain('3 tracks · Guess each song');
    expect(html).not.toContain('content="/api/og?title=mixtape"'); // generic tags removed
    expect(html.match(/property="og:title"/g)).toHaveLength(1);
    expect(html).toContain('<div id="root">');
  });

  it('falls back to generic tags for unknown codes', async () => {
    const html = await (await api('/g/zzzzzzz')).text();
    expect(html).toContain('<meta property="og:title" content="A mixtape for you" />');
  });
});

describe('scheduled cleanup', () => {
  it('deletes expired games and their plays, keeping live ones', async () => {
    const live = await createGame();
    const dead = await createGame();
    await postJson(`/api/games/${dead.code}/results`, {
      sessionId: SESSION,
      perTrack: [101, 202, 303].map((trackId) => ({ trackId, outcome: 'won', attemptsUsed: 1 })),
    }, { 'CF-Connecting-IP': '192.0.2.50' });
    const before = await env.DB.prepare('SELECT COUNT(*) AS n FROM plays WHERE game_code = ?').bind(dead.code).first<{ n: number }>();
    expect(before?.n).toBe(1);
    await env.DB.prepare('UPDATE games SET expires_at = unixepoch() - 1 WHERE code = ?').bind(dead.code).run();

    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController(), env, ctx);
    await waitOnExecutionContext(ctx);

    const codes = await env.DB.prepare('SELECT code FROM games').all<{ code: string }>();
    expect(codes.results.map((r) => r.code)).toContain(live.code);
    expect(codes.results.map((r) => r.code)).not.toContain(dead.code);
    const plays = await env.DB.prepare('SELECT COUNT(*) AS n FROM plays WHERE game_code = ?').bind(dead.code).first<{ n: number }>();
    expect(plays?.n).toBe(0);
  });
});
