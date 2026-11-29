// Tiny Redis REST helper (works with Upstash Redis / Vercel KV env vars).
// No npm packages needed.
const BASE = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

// cmds = [['SET','k','v'], ['GET','k']]  ->  [result1, result2]
async function redis(cmds) {
  if (!BASE || !TOKEN) {
    throw new Error('Database not connected: add Upstash Redis in Vercel Storage and redeploy.');
  }
  const r = await fetch(BASE + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds)
  });
  if (!r.ok) throw new Error('Database error (' + r.status + ')');
  const j = await r.json();
  return j.map((x) => {
    if (x && x.error) throw new Error(x.error);
    return x ? x.result : null;
  });
}

module.exports = { redis };
