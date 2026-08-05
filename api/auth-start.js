const crypto = require('node:crypto');
const { baseUrl, seal, setCookie } = require('./_shared');

module.exports = (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Google OAuth is not configured yet.' });
  const state = crypto.randomBytes(20).toString('hex');
  setCookie(res, 'oauth_state', seal({ state, created: Date.now() }), 600);
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${baseUrl(req)}/api/auth-callback`,
    response_type: 'code', access_type: 'online', prompt: 'consent', state,
    scope: 'https://www.googleapis.com/auth/youtube'
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
};
