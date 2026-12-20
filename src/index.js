// Cloudflare Worker: Safari-compatible relay for miniapp.mxzrbz.com
const SITE = 'miniapp.mxzrbz.com';
const API = 'nonoapi.szkrj.com';
const IMG = 'imfile.dtthsp.com';
const HLS = 'hstream.dianyundou.com';
const COS = 'api-files-1306281965.cos.ap-guangzhou.myqcloud.com';
const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230805.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

function parseCookies(request) {
  const out = {};
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) {
      try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
    }
  }
  return out;
}

function rewriteJs(text) {
  return text
    .replaceAll('https://nonoapi.szkrj.com', '')
    .replaceAll('https://imfile.dtthsp.com', '/imfile')
    .replaceAll('https://hstream.dianyundou.com', '/hstream')
    .replaceAll('https://api-files-1306281965.cos.ap-guangzhou.myqcloud.com', '/cos')
    .replaceAll('enabled:!0,totalSeconds:180', 'enabled:!1,totalSeconds:180');
}

function outHeaders(upHeaders, overrides = {}) {
  const h = new Headers();
  for (const k of ['content-type', 'cache-control', 'accept-ranges', 'content-range', 'last-modified', 'etag']) {
    const v = upHeaders.get(k);
    if (v) h.set(k, v);
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === null) h.delete(k);
    else h.set(k, v);
  }
  return h;
}

async function upstream(host, pathWithQuery, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set('User-Agent', UA);
  headers.set('Accept-Language', 'zh-CN,zh;q=0.9');
  if (!headers.has('Accept')) headers.set('Accept', '*/*');
  return fetch(`https://${host}${pathWithQuery}`, {
    method: init.method || 'GET',
    headers,
    body: init.body,
    redirect: 'follow',
  });
}

async function proxyBinary(request, host, pathWithQuery, extraHeaders = {}) {
  const headers = new Headers(extraHeaders);
  const range = request.headers.get('range');
  if (range) headers.set('Range', range);
  const up = await upstream(host, pathWithQuery, {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers,
  });
  return new Response(up.body, { status: up.status, headers: outHeaders(up.headers) });
}

function jsonError(status, text) {
  return new Response(text, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const origin = url.origin;

    if (path === '/healthz') {
      return new Response('{"ok":true}', {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        },
      });
    }

    const relayKey = String(env.RELAY_KEY || '');
    if (relayKey) {
      const suppliedKey = url.searchParams.get('key') || '';
      const cookieKey = parseCookies(request).mxz_relay_key || '';
      if (suppliedKey === relayKey) {
        url.searchParams.delete('key');
        const location = url.pathname + (url.search || '');
        return new Response(null, {
          status: 302,
          headers: {
            'Set-Cookie': `mxz_relay_key=${encodeURIComponent(relayKey)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`,
            'Location': location,
            'Cache-Control': 'no-store',
          },
        });
      }
      if (cookieKey !== relayKey) {
        return jsonError(403, 'forbidden: open the relay URL with ?key=YOUR_RELAY_KEY first');
      }
    }

    try {
      if (path === '/') {
        return Response.redirect(`${origin}/videoList?uid=1`, 302);
      }

      if (['/videoList', '/videoDetail', '/videoTest'].includes(path) && !url.searchParams.get('uid')) {
        url.searchParams.set('uid', '1');
        return Response.redirect(`${origin}${url.pathname}?${url.searchParams.toString()}`, 302);
      }

      if (path === '/rest_get' || path === '/rest_post') {
        const body = request.method === 'POST' ? await request.arrayBuffer() : undefined;
        const up = await upstream(API, path + url.search, {
          method: request.method,
          body,
          headers: {
            'Origin': 'https://miniapp.mxzrbz.com',
            'Referer': 'https://miniapp.mxzrbz.com/',
            'server-name': 'im-api-video',
            ...(request.headers.get('content-type') ? { 'Content-Type': request.headers.get('content-type') } : {}),
            ...(request.headers.get('accept') ? { 'Accept': request.headers.get('accept') } : {}),
          },
        });
        let text = await up.text();
        text = text.replaceAll('https://imfile.dtthsp.com', `${origin}/imfile`);
        text = text.replaceAll('https://api-files-1306281965.cos.ap-guangzhou.myqcloud.com', `${origin}/cos`);
        return new Response(text, {
          status: up.status,
          headers: outHeaders(up.headers, {
            'content-type': up.headers.get('content-type') || 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          }),
        });
      }

      if (path === '/hls/m3u8') {
        const up = await upstream(API, path + url.search, { headers: { 'Referer': 'https://miniapp.mxzrbz.com/' } });
        const text = (await up.text()).replace(/https?:\/\/hstream\.dianyundou\.com\//g, '/hstream/');
        return new Response(text, {
          status: up.status,
          headers: outHeaders(up.headers, {
            'content-type': up.headers.get('content-type') || 'application/vnd.apple.mpegurl',
            'cache-control': 'no-store',
          }),
        });
      }

      if (path === '/hls/key') {
        const up = await upstream(API, path + url.search, { headers: { 'Referer': 'https://miniapp.mxzrbz.com/' } });
        return new Response(await up.arrayBuffer(), {
          status: up.status,
          headers: outHeaders(up.headers, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }),
        });
      }

      if (path.startsWith('/hstream/')) {
        return await proxyBinary(request, HLS, path.slice('/hstream'.length) + url.search, { 'Referer': 'https://miniapp.mxzrbz.com/' });
      }

      if (path.startsWith('/imfile/')) {
        return await proxyBinary(request, IMG, path.slice('/imfile'.length) + url.search, {});
      }

      if (path.startsWith('/cos/')) {
        return await proxyBinary(request, COS, path.slice('/cos'.length) + url.search, {});
      }

      if (path.startsWith('/assets/')) {
        const up = await upstream(SITE, path + url.search, { headers: { 'Referer': 'https://miniapp.mxzrbz.com/' } });
        const text = await up.text();
        const body = path.endsWith('.js') ? rewriteJs(text) : text;
        return new Response(body, {
          status: up.status,
          headers: outHeaders(up.headers, { 'cache-control': up.headers.get('cache-control') || 'public, max-age=3600' }),
        });
      }

      if (path === '/favicon.ico' || path === '/vconsole.min.js') {
        const up = await upstream(SITE, path + url.search, { headers: { 'Referer': 'https://miniapp.mxzrbz.com/' } });
        return new Response(up.body, { status: up.status, headers: outHeaders(up.headers) });
      }

      // Vue Router history routes: proxy the SPA shell.
      const up = await upstream(SITE, path + url.search, { headers: { 'Accept': 'text/html,application/xhtml+xml' } });
      return new Response(await up.text(), {
        status: up.status,
        headers: outHeaders(up.headers, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }),
      });
    } catch (err) {
      return jsonError(502, `relay error: ${err && err.message ? err.message : String(err)}`);
    }
  },
};
