// Cloudflare Worker: clean-URL rewrites for the static demo, everything else is served from ./public via ASSETS.
const REWRITES = {
  '/mobile': '/mobile.html',
  '/about': '/about.html',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const target = REWRITES[url.pathname];
    if (target) {
      url.pathname = target;
      return env.ASSETS.fetch(new Request(url.toString(), request));
    }
    return env.ASSETS.fetch(request);
  },
};
