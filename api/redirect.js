const { redis } = require('./_db');

const BOT = /facebookexternalhit|facebot|twitterbot|whatsapp|telegrambot|linkedinbot|slackbot|discordbot|pinterest|skypeuripreview|googlebot|bingbot|embedly|vkshare|redditbot|bot|crawler|spider|preview/i;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

module.exports = async (req, res) => {
  const slug = String(req.query.slug || '').toLowerCase();

  if (!/^[a-z0-9_-]+(\.mp4|\.stream)?$/.test(slug)) {
    return res.status(404).send('Not found');
  }

  try {
    const [raw] = await redis([['GET', 'link:' + slug]]);
    if (!raw) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(404).send('<h1 style="font-family:sans-serif">Link not found</h1>');
    }

    const rec = JSON.parse(raw);
    const ua = String(req.headers['user-agent'] || '');
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const pageUrl = 'https://' + host + '/' + slug;

    // Social crawlers get a preview page with Open Graph tags
    if (BOT.test(ua)) {
      const rawTitle = String(rec.title || '').trim();
      const isTime = /^\d{1,2}:\d{2}(:\d{2})?$/.test(rawTitle);
      const title = (!rawTitle || isTime) ? '\u200B' : rawTitle;
      let video = '';
      if (rec.videoUrl) {
        const mp4 = rec.videoUrl.replace(/\.[a-z0-9]+$/i, '.mp4');
        video =
          '<meta property="og:video" content="' + esc(mp4) + '">' +
          '<meta property="og:video:secure_url" content="' + esc(mp4) + '">' +
          '<meta property="og:video:type" content="video/mp4">' +
          '<meta property="og:video:width" content="1280">' +
          '<meta property="og:video:height" content="720">';
      }
      const html =
        '<!DOCTYPE html><html><head><meta charset="utf-8">' +
        '<title>' + esc(title) + '</title>' +
        '<meta property="og:type" content="' + (rec.videoUrl ? 'video.other' : 'website') + '">' +
        '<meta property="og:title" content="' + esc(title) + '">' +
        '<meta property="og:url" content="' + esc(pageUrl) + '">' +
        '<meta property="og:image" content="' + esc(rec.imageUrl) + '">' +
        video +
        '<meta name="twitter:card" content="summary_large_image">' +
        '<meta name="twitter:title" content="' + esc(title) + '">' +
        '<meta name="twitter:image" content="' + esc(rec.imageUrl) + '">' +
        '</head><body><script>location.replace(' + JSON.stringify(rec.targetUrl) + ')</script></body></html>';
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.status(200).send(html);
    }

    // Real visitors: count the click and redirect
    await redis([['INCR', 'clicks:' + slug]]);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Location', rec.targetUrl);
    return res.status(302).end();
  } catch (e) {
    return res.status(500).send('Server error');
  }
};
