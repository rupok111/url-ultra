const { redis } = require('./_db');

const RESERVED = ['api', 'index.html', 'favicon.ico', 'robots.txt'];

function rnd(n) {
  const c = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}

function isHttp(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:';
  } catch (e) {
    return false;
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    const targetUrl = String(b.targetUrl || '').trim();
    const imageUrl = String(b.imageUrl || '').trim();
    const videoUrl = String(b.videoUrl || '').trim();
    const title = String(b.title || '').slice(0, 200);
    const owner = String(b.owner || '').slice(0, 100);
    const ending = ['.mp4', '.stream'].includes(b.ending) ? b.ending : '';

    if (!isHttp(targetUrl)) return res.status(400).json({ error: 'Invalid target URL' });
    if (!imageUrl.startsWith('https://')) return res.status(400).json({ error: 'Invalid image URL' });
    if (!owner) return res.status(400).json({ error: 'Missing owner' });

    if (videoUrl) {
      let ok = false;
      try {
        const h = new URL(videoUrl);
        ok = h.protocol === 'https:' && h.hostname === 'res.cloudinary.com';
      } catch (e) {}
      if (!ok) return res.status(400).json({ error: 'Invalid video URL' });
    }

    const alias = String(b.alias || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    const record = JSON.stringify({ targetUrl, imageUrl, videoUrl, title, owner, createdAt: Date.now() });

    let slug = null;

    if (alias) {
      const s = alias + ending;
      if (RESERVED.includes(s)) return res.status(400).json({ error: 'This alias is reserved' });
      const [ok] = await redis([['SET', 'link:' + s, record, 'NX']]);
      if (!ok) return res.status(409).json({ error: 'This alias is already taken' });
      slug = s;
    } else {
      for (let i = 0; i < 5; i++) {
        const s = rnd(7) + ending;
        const [ok] = await redis([['SET', 'link:' + s, record, 'NX']]);
        if (ok) { slug = s; break; }
      }
      if (!slug) return res.status(500).json({ error: 'Could not generate a link, try again' });
    }

    await redis([['SADD', 'owner:' + owner, slug]]);
    return res.status(200).json({ slug });
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Server error' });
  }
};
