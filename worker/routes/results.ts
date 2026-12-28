import { createApp } from '../app';
import { countPlays, getGame, hasPlay, insertPlay, listPlays, now } from '../lib/db';
import { aggregateResults, isValidRun, scorePlay } from '../lib/results';
import { CodeParam, ResultsQuery, SubmitResultsBody } from '../lib/schemas';
import { validate } from '../lib/validate';

const MAX_RESULTS = 1000;

export const results = createApp()
  // POST /api/games/:code/results — record a finished run
  .post(
    '/:code/results',
    validate('param', CodeParam, 'Invalid code'),
    async (c, next) => {
      const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
      const { success } = await c.env.RESULTS_LIMITER.limit({ key: ip });
      if (!success) return c.json({ error: 'Rate limit exceeded' }, 429);
      await next();
    },
    validate('json', SubmitResultsBody, 'Invalid results body'),
    async (c) => {
      const { code } = c.req.valid('param');
      const { sessionId, name, perTrack } = c.req.valid('json');

      const game = await getGame(c.env.DB, code);
      if (!game) return c.json({ error: 'Game not found' }, 404);

      if (!isValidRun(game, perTrack)) return c.json({ error: 'Results do not match this game' }, 400);

      // At the cap, report success so the player's flow is unaffected.
      if ((await countPlays(c.env.DB, code)) >= MAX_RESULTS && !(await hasPlay(c.env.DB, code, sessionId))) {
        return c.json({ ok: true });
      }

      // First finished run per player counts; replays are ignored, except to name an anonymous run.
      const recorded = await insertPlay(c.env.DB, code, {
        sessionId,
        name: name ?? null,
        completedAt: now(),
        perTrack,
        ...scorePlay(perTrack),
      });
      return c.json({ ok: true, recorded });
    },
  )
  // GET /api/games/:code/results — dashboard and leaderboard, for the creator or a player who
  // finished. The token (creator token or player session id) goes in `Authorization: Bearer`.
  .get(
    '/:code/results',
    validate('param', CodeParam, 'Invalid code'),
    validate('query', ResultsQuery, 'Invalid query'),
    async (c) => {
      const { code } = c.req.valid('param');
      const query = c.req.valid('query');
      const bearer = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '')?.[1];
      const token = bearer ?? query.token ?? '';

      const game = await getGame(c.env.DB, code);
      if (!game) return c.json({ error: 'Game not found' }, 404);

      const isCreator = token.length > 0 && token === game.creatorToken;
      const isPlayer = !isCreator && token.length > 0 && (await hasPlay(c.env.DB, code, token));
      if (!isCreator && !isPlayer) return c.json({ error: 'Complete the game to view results.' }, 403);

      const viewer = { role: isCreator ? ('creator' as const) : ('player' as const), sessionId: isCreator ? query.me : token };
      return c.json(aggregateResults(game, await listPlays(c.env.DB, code), viewer), 200, {
        'Cache-Control': 'private, no-store',
      });
    },
  );
