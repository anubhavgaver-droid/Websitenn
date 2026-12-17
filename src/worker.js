export default {
  async fetch(req, env) {
    const r = await env.ASSETS.fetch(req);
    if (env.SITE_HEAD && (r.headers.get('content-type') || '').includes('text/html'))
      return new HTMLRewriter().on('head', { element(e) { e.append(env.SITE_HEAD, { html: true }); } }).transform(r);
    return r;
  }
};
