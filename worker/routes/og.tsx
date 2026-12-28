import { GoogleFont, ImageResponse, cache } from '@cf-wasm/og/workerd';
import { createApp } from '../app';
import { OgQuery } from '../lib/schemas';

const INK = '#17245c';

/** A white card taped to ruled paper: typed "SIDE A", the name in red marker, the title in ink over highlighter. */
function OgCard({ title, count }: { title: string; count: number }) {
  const label = `${count} track${count === 1 ? '' : 's'} · Name each song from a one-second clip`;
  return (
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        backgroundColor: '#fafaf5',
        backgroundImage: 'linear-gradient(to bottom, transparent 62px, #d5def5 62px)',
        backgroundSize: '100% 64px',
        padding: '52px 76px 64px 64px',
        fontFamily: 'Karla',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          backgroundColor: '#ffffff',
          border: `6px solid ${INK}`,
          boxShadow: `12px 12px 0 ${INK}`,
          padding: '40px 56px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span style={{ color: '#5d678f', fontSize: 26, fontWeight: 700, letterSpacing: '0.2em' }}>SIDE A ·</span>
          <span style={{ fontFamily: 'Permanent Marker', color: '#e0342b', fontSize: 46, marginLeft: 18 }}>
            mixtape
          </span>
        </div>
        <div
          style={{
            display: 'flex',
            alignSelf: 'flex-start',
            fontFamily: 'Permanent Marker',
            color: INK,
            fontSize: title.length > 40 ? 60 : 84,
            lineHeight: 1.12,
            margin: '18px 0 30px',
            borderBottom: '16px solid #ffe24a',
          }}
        >
          {title}
        </div>
        <p style={{ color: '#5d678f', fontSize: 30, margin: 0 }}>{label}</p>
      </div>
    </div>
  );
}

const SIZE = { width: 1200, height: 630 };

/** GET /api/og?title=&count= — 1200×630 PNG share card, edge-cached by URL. */
export const og = createApp().get('/', async (c) => {
  const parsed = OgQuery.safeParse(c.req.query());
  const title = (parsed.success && parsed.data.title) || 'A mixtape for you';
  const count = (parsed.success && parsed.data.count) || 0;

  const edgeCache = caches.default;
  const cacheKey = new Request(c.req.url, { method: 'GET' });
  const hit = await edgeCache.match(cacheKey);
  if (hit) return hit;

  cache.setExecutionContext(c.executionCtx);
  const element = <OgCard title={title} count={count} />;

  let image: Response;
  try {
    image = await ImageResponse.async(element, {
      ...SIZE,
      fonts: [new GoogleFont('Permanent Marker', { weight: 400 }), new GoogleFont('Karla', { weight: 700 })],
      defaultFont: new GoogleFont('Karla', { weight: 400 }),
    });
  } catch (err) {
    // Google Fonts unreachable: fall back to the bundled default font.
    console.warn('og: Google Fonts unavailable, using bundled font', err);
    image = await ImageResponse.async(element, SIZE);
  }

  const res = new Response(image.body, image);
  res.headers.set('Content-Type', 'image/png');
  res.headers.set('Cache-Control', 'public, max-age=86400, immutable');
  c.executionCtx.waitUntil(edgeCache.put(cacheKey, res.clone()));
  return res;
});
