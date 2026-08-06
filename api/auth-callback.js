const { baseUrl, seal, unseal, cookies, setCookie } = require('./_shared');

module.exports = async (req, res) => {
  const saved = unseal(cookies(req).oauth_state);
  if (!saved || saved.state !== req.query.state || Date.now() - saved.created > 600000) return res.status(400).send('Authorisation expired. Please return to the app and try again.');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: req.query.code, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: `${baseUrl(req)}/api/auth-callback`, grant_type: 'authorization_code' })
  });
  const token = await response.json();
  if (!response.ok) return res.status(400).send('Google authorisation did not complete.');
  setCookie(res, 'yt_session', seal(token), Math.min(token.expires_in || 3600, 3600));
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Google connected</title></head><body style="font-family:system-ui;background:#0b1020;color:#f8fafc;padding:2rem"><h1>Google connected</h1><p>You can return to UK Chart Player. This tab should close automatically.</p><script>try{localStorage.setItem('ukcp-google-connected',String(Date.now()))}catch{};setTimeout(function(){window.close();setTimeout(function(){location.replace('/?connected=1')},500)},250)</script></body></html>`);
};
