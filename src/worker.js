const enc = new TextEncoder();
const J = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
async function sign(env, id, ts) {
  const k = await crypto.subtle.importKey('raw', enc.encode(env.SECRET || 'change-me'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, enc.encode(id + '.' + ts));
  return [...new Uint8Array(s)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function links(env) { try { return JSON.parse(env.LINKS || '{}'); } catch { return {}; } }

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname, L = links(env), q = u.searchParams;
    if (p === '/api/start') {
      const id = q.get('id'), l = L[id];
      if (!l) return J({ error: 'not found' }, 404);
      const ts = Date.now();
      return J({ title: l.t, steps: l.s || 3, token: ts + '.' + await sign(env, id, ts) });
    }
    if (p === '/api/final') {
      const id = q.get('id'), l = L[id], [ts, sig] = (q.get('token') || '').split('.');
      if (!l || !ts || sig !== await sign(env, id, ts)) return J({ error: 'invalid' }, 403);
      const need = (l.s || 3) * 7000, age = Date.now() - Number(ts);
      if (age < need) return J({ error: 'wait', left: Math.ceil((need - age) / 1000) }, 429);
      if (age > 3600000) return J({ error: 'expired' }, 410);
      return J({ url: l.u });
    }
    const m = p.match(/^\/s\/([\w-]+)$/);
    const r = await env.ASSETS.fetch(m ? new Request(u.origin + '/get.html', req) : req);
    if ((env.SITE_HEAD || env.SITE_BODY) && (r.headers.get('content-type') || '').includes('text/html')) {
      const rw = new HTMLRewriter();
      if (env.SITE_HEAD) rw.on('head', { element(e) { e.append(env.SITE_HEAD, { html: true }); } });
      if (env.SITE_BODY) rw.on('body', { element(e) { e.append(env.SITE_BODY, { html: true }); } });
      return rw.transform(r);
    }
    return r;
  }
};
