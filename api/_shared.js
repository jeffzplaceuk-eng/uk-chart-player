const crypto = require('node:crypto');

function baseUrl(req) {
  return process.env.APP_URL || `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;
}

function key() {
  return crypto.createHash('sha256').update(process.env.APP_SECRET || 'local-development-only').digest();
}

function seal(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

function unseal(value) {
  try {
    const all = Buffer.from(value, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), all.subarray(0, 12));
    decipher.setAuthTag(all.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]));
  } catch { return null; }
}

function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map(part => {
    const i = part.indexOf('='); return [part.slice(0, i).trim(), decodeURIComponent(part.slice(i + 1))];
  }));
}

function setCookie(res, name, value, maxAge = 3600) {
  res.setHeader('Set-Cookie', `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}; ${process.env.APP_URL?.startsWith('https:') ? 'Secure;' : ''}`);
}

async function youtube(req, path, options = {}) {
  const token = unseal(cookies(req).yt_session)?.access_token;
  if (!token) { const error = new Error('Google connection required'); error.status = 401; throw error; }
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(`https://www.googleapis.com/youtube/v3/${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    if (response.status === 204) return {};
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
    if (response.ok) return data;
    const reason = data?.error?.errors?.[0]?.reason;
    const message = data?.error?.message || `Request failed with status ${response.status}`;
    const transient = reason === 'SERVICE_UNAVAILABLE' || [429, 500, 502, 503, 504].includes(response.status);
    if (transient && attempt < 3) {
      await new Promise(resolve => setTimeout(resolve, 700 * (2 ** attempt)));
      continue;
    }
    const error = new Error(`YouTube${reason ? ` (${reason})` : ''}: ${message}`);
    error.status = response.status;
    throw error;
  }
}

module.exports = { baseUrl, seal, unseal, cookies, setCookie, youtube };
