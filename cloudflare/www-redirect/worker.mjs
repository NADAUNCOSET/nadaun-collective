// www.nadaun.co has no site of its own: every address moves once to the same path on nadaun.co.
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = 'https:';
    url.hostname = 'nadaun.co';
    url.port = '';
    return new Response(null, {
      status: 308,
      // One hour, so a later change of plan is not stuck in visitors' browsers.
      headers: { Location: url.toString(), 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' },
    });
  },
};
