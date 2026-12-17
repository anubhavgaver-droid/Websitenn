const enc = new TextEncoder();
const J = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
async function sign(env, id, ts) {
  const k = await crypto.subtle.importKey('raw', enc.encode(env.SECRET || 'change-me'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, enc.encode(id + '.' + ts));
  return [...new Uint8Array(s)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url), p = u.pathname, q = u.searchParams;
    try {
      if (p.startsWith('/api/admin/')) {
        if (!env.ADMIN_PASS || req.headers.get('x-admin') !== env.ADMIN_PASS) return J({ error: 'unauthorized' }, 401);
        if (p === '/api/admin/list') {
          const { results } = await env.DB.prepare('SELECT code,title,url,steps,views FROM gates ORDER BY created DESC LIMIT 200').all();
          return J({ list: results });
        }
        const b = await req.json().catch(() => ({}));
        if (p === '/api/admin/create') {
          let t; try { t = new URL(b.url); } catch { return J({ error: 'Invalid URL' }, 400); }
          if (!/^https?:$/.test(t.protocol)) return J({ error: 'Invalid URL' }, 400);
          const code = rnd(6), steps = Math.min(Math.max(parseInt(b.steps) || 3, 1), 5);
          await env.DB.prepare('INSERT INTO gates(code,title,url,steps,created) VALUES(?,?,?,?,?)')
            .bind(code, String(b.title || 'Your link').slice(0, 80), t.href, steps, Date.now()).run();
          return J({ code, link: u.origin + '/s/' + code });
        }
        if (p === '/api/admin/delete') {
          await env.DB.prepare('DELETE FROM gates WHERE code=?').bind(String(b.code)).run();
          return J({ ok: 1 });
        }
        return J({ error: 'not found' }, 404);
      }
      if (p === '/api/start') {
        const id = q.get('id') || '';
        const l = await env.DB.prepare('SELECT title,steps FROM gates WHERE code=?').bind(id).first();
        if (!l) return J({ error: 'not found' }, 404);
        ctx.waitUntil(env.DB.prepare('UPDATE gates SET views=views+1 WHERE code=?').bind(id).run());
        const ts = Date.now();
        return J({ title: l.title, steps: l.steps, token: ts + '.' + await sign(env, id, ts) });
      }
      if (p === '/api/final') {
        const id = q.get('id') || '', [ts, sig] = (q.get('token') || '').split('.');
        if (!ts || sig !== await sign(env, id, ts)) return J({ error: 'invalid' }, 403);
        const l = await env.DB.prepare('SELECT url,steps FROM gates WHERE code=?').bind(id).first();
        if (!l) return J({ error: 'invalid' }, 403);
        const need = l.steps * 7000, age = Date.now() - Number(ts);
        if (age < need) return J({ error: 'wait', left: Math.ceil((need - age) / 1000) }, 429);
        if (age > 3600000) return J({ error: 'expired' }, 410);
        return J({ url: l.url });
      }
    } catch (e) { return J({ error: 'server error' }, 500); }
    const m = p.match(/^\/s\/([\w-]+)$/);
    let r = await env.ASSETS.fetch(m ? new Request(u.origin + '/get', req) : req);
    if (m && r.status >= 300 && r.status < 400 && r.headers.get('location'))
      r = await env.ASSETS.fetch(new Request(new URL(r.headers.get('location'), u.origin), req));
    if ((env.SITE_HEAD || env.SITE_BODY) && (r.headers.get('content-type') || '').includes('text/html')) {
      const rw = new HTMLRewriter();
      if (env.SITE_HEAD) rw.on('head', { element(e) { e.append(env.SITE_HEAD, { html: true }); } });
      if (env.SITE_BODY) rw.on('body', { element(e) { e.append(env.SITE_BODY, { html: true }); } });
      return rw.transform(r);
    }
    return r;
  }
};
