const { cookies, unseal } = require('./_shared');

module.exports = (req, res) => {
  const session = unseal(cookies(req).yt_session);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ connected: Boolean(session?.access_token) });
};
