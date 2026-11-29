const { redis } = require('./_db');

module.exports = async (req, res) => {
  const owner = String(req.query.owner || '').slice(0, 100);
  if (!owner) return res.status(400).json({ error: 'Missing owner' });

  try {
    const [slugs] = await redis([['SMEMBERS', 'owner:' + owner]]);
    if (!slugs || !slugs.length) {
      return res.status(200).json({ links: [], totalClicks: 0, activeLinks: 0 });
    }

    const cmds = [];
    slugs.forEach((s) => {
      cmds.push(['GET', 'link:' + s]);
      cmds.push(['GET', 'clicks:' + s]);
    });
    const out = await redis(cmds);

    const links = [];
    let total = 0;
    slugs.forEach((s, i) => {
      const raw = out[i * 2];
      if (!raw) return;
      const r = JSON.parse(raw);
      const c = parseInt(out[i * 2 + 1] || '0', 10) || 0;
      total += c;
      links.push({
        slug: s,
        targetUrl: r.targetUrl,
        imageUrl: r.imageUrl,
        videoUrl: r.videoUrl || '',
        title: r.title,
        clicks: c,
        createdAt: r.createdAt || 0
      });
    });
    links.sort((a, b) => b.createdAt - a.createdAt);

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ links, totalClicks: total, activeLinks: links.length });
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Server error' });
  }
};
