const { youtube } = require('./_shared');

function decode(text) {
  return String(text || '')
    .replaceAll('&amp;', '&')
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"');
}

function normalise(text) {
  return decode(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function score(item, artist, titleParts) {
  const videoTitle = normalise(item.snippet.title);
  const channel = normalise(item.snippet.channelTitle);
  const combined = `${videoTitle} ${channel}`;
  const artistText = normalise(artist);
  let value = 0;

  if (artistText && combined.includes(artistText)) value += 50;
  const artistWords = artistText.split(' ').filter(word => word.length > 2);
  value += artistWords.filter(word => combined.includes(word)).length * 5;

  titleParts.forEach((part, index) => {
    const wanted = normalise(part);
    if (wanted && videoTitle.includes(wanted)) value += index === 0 ? 70 : 35;
    else value += wanted.split(' ').filter(word => word.length > 2 && videoTitle.includes(word)).length * 6;
  });

  if (/\bofficial\b/.test(combined)) value += 12;
  if (/\baudio\b/.test(videoTitle)) value += 5;
  if (/\blive\b/.test(videoTitle)) value -= 8;
  return value;
}

module.exports = async (req, res) => {
  try {
    const artist = String(req.query.artist || '').slice(0, 100);
    const title = String(req.query.title || '').slice(0, 160);
    if (!artist || !title) return res.status(400).json({ error: 'Artist and song title are required.' });

    const titleParts = title.split(/\s*\/\s*/).map(part => part.trim()).filter(Boolean);
    const q = `${artist} ${titleParts.join(' ')} official audio -karaoke -\"in the style of\"`;
    const data = await youtube(req, `search?${new URLSearchParams({ part: 'snippet', type: 'video', videoCategoryId: '10', regionCode: 'GB', relevanceLanguage: 'en', maxResults: '15', q })}`);
    const unwanted = /karaoke|in the style of|made famous by|tribute to/i;
    const items = data.items
      .filter(item => !unwanted.test(`${decode(item.snippet.title)} ${decode(item.snippet.channelTitle)}`))
      .map(item => ({
        id: item.id.videoId,
        title: decode(item.snippet.title),
        channel: decode(item.snippet.channelTitle),
        thumbnail: item.snippet.thumbnails?.medium?.url,
        score: score(item, artist, titleParts)
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map(({ score: _score, ...item }) => item);

    res.json({ items });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
};

module.exports.normalise = normalise;
module.exports.score = score;
