const manifests = {
  '/livernovo-videos.json': 'https://media.nadaun.co/website/video-manifest.json',
  '/video-portfolio.json': 'https://media.nadaun.co/video/manifest.json',
};
// Only these approved public hosts and content URLs receive third-party ads.
const adsenseHosts = new Set(['collective.nadaun.co', 'nadaun.co']);
const adsensePaths = new Set(['/', '/index.html', '/services-guide', '/services-guide.html']);
const adsenseMeta = '<meta name="google-adsense-account" content="ca-pub-9416492869063856">';
const adsenseLoader = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9416492869063856" crossorigin="anonymous"></script>';
// Shareable addresses for the existing detail views. Each one serves the same app shell
// with its own title, description and canonical; anything else unknown is a real 404.
const SITE = 'https://collective.nadaun.co';
export const spaRoutes = {
  '/about': ['회사 소개 | NADAUN COLLECTIVE', '나다운 컬렉티브의 연혁과 6가지 베네핏, 스토리텔링 기반 비주얼 콘텐츠 솔루션을 소개합니다.'],
  '/portfolio': ['포트폴리오 | NADAUN COLLECTIVE', '나다운 컬렉티브가 기획하고 제작한 광고·브랜드 필름·행사 스케치 영상 포트폴리오입니다.'],
  '/contact': ['프로젝트 문의 | NADAUN COLLECTIVE', '광고·사진·영상·마케팅 프로젝트 문의를 받습니다. 문의 분야를 고르고 내용을 남겨 주세요.'],
  '/starlogin': ['STARLOGIN | NADAUN COLLECTIVE', 'STARLOGIN 협업으로 국내외 아티스트·인플루언서와 브랜드 캠페인을 연결합니다.'],
  '/insights': ['INSIGHTS | NADAUN COLLECTIVE', '나다운 컬렉티브 캠페인의 집행 기록과 채널 리포트, 실제 진행 사례를 정리했습니다.'],
  '/integrated-solution': ['통합 솔루션 | NADAUN COLLECTIVE', '브랜드 전략과 비주얼 콘텐츠 제작, 블로그·SNS·유튜브 운영을 잇는 통합 마케팅 솔루션입니다.'],
  '/global-network': ['미디어 · 매체 | NADAUN COLLECTIVE', '디지털·방송·IPTV·옥외 광고 등 브랜드에 맞는 매체를 기획하고 집행합니다.'],
  '/digital-signage': ['디지털 사이니지 | NADAUN COLLECTIVE', '스마트 TV 설치와 네트워크 관리, 사진·영상 콘텐츠 편성과 배포를 함께 운영하는 디지털 사이니지입니다.'],
};
const escapeAttr = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
export function routeShell(html, pathname) {
  const [title, description] = spaRoutes[pathname];
  const url = SITE + pathname, t = escapeAttr(title), d = escapeAttr(description);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`);
}
const HSTS = 'max-age=31536000';
export async function publicAdsResponse(response, request) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || !adsenseHosts.has(url.hostname) || !adsensePaths.has(url.pathname) || response.status !== 200 || !/^text\/html(?:;|$)/i.test(response.headers.get('Content-Type') || '')) return response;
  const original = await response.text();
  let insertion = '';
  if (!/<meta\b[^>]*\bname\s*=\s*["']google-adsense-account["']/i.test(original)) insertion += adsenseMeta + '\n';
  if (!/<script\b[^>]*\bsrc\s*=\s*["'][^"']*pagead\/js\/adsbygoogle\.js(?:[?"'])/i.test(original)) insertion += adsenseLoader + '\n';
  const html = insertion ? original.replace(/<\/head\s*>/i, insertion + '</head>') : original;
  const headers = new Headers(response.headers);
  // Materialized UTF-8 text must not retain a compressed-body transport header.
  headers.delete('Content-Encoding');
  if (html !== original) {
    headers.delete('Content-Length');
    headers.delete('ETag');
    headers.delete('Content-MD5');
  }
  return new Response(html, { status: response.status, statusText: response.statusText, headers });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Plain-HTTP visits move to the same HTTPS address before anything else is served.
    if (url.protocol === 'http:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
      url.protocol = 'https:';
      return new Response(null, { status: 308, headers: { Location: url.toString() } });
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    if (url.pathname.length > 1 && url.pathname.endsWith('/') && spaRoutes[url.pathname.replace(/\/+$/, '')]) {
      url.pathname = url.pathname.replace(/\/+$/, '');
      return new Response(null, { status: 308, headers: { Location: url.toString(), 'Strict-Transport-Security': HSTS } });
    }
    if (url.pathname.startsWith('/api/') || url.pathname.split('/').some(part => part.startsWith('.'))) return new Response('Not found', { status: 404 });
    let response;
    if (manifests[url.pathname]) {
      response = await fetch(manifests[url.pathname], { method: request.method, headers: { Accept: 'application/json' } });
    } else {
      if (spaRoutes[url.pathname]) {
        const shell = await env.ASSETS.fetch(new Request(new URL('/', url), request));
        const headers = new Headers(shell.headers);
        headers.delete('Content-Encoding'); headers.delete('Content-Length'); headers.delete('ETag');
        headers.set('Content-Type', 'text/html; charset=utf-8');
        response = new Response(shell.ok ? routeShell(await shell.text(), url.pathname) : shell.body, { status: shell.status, headers });
      } else {
        response = await env.ASSETS.fetch(request);
        if (response.status === 404) {
          // Unknown addresses get a real 404 status instead of the home page.
          const page = await env.ASSETS.fetch(new Request(new URL('/404', url), request));
          const headers = new Headers(page.headers);
          headers.set('Cache-Control', 'no-store');
          response = page.ok ? new Response(page.body, { status: 404, headers }) : new Response('Not found', { status: 404 });
        }
      }
    }
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Strict-Transport-Security', HSTS);
    // Errors must stay uncached: a 404 seen while a release spreads would otherwise stick in the browser for a year.
    if (response.status < 400 && (url.pathname.startsWith('/assets/') || url.pathname.endsWith('.webp'))) headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return publicAdsResponse(new Response(response.body, { status: response.status, headers }), request);
  },
};
