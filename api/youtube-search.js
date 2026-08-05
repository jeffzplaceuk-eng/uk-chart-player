const { youtube } = require('./_shared');
module.exports = async (req, res) => {
  try {
    const q = String(req.query.q || '').slice(0, 180);
    if (!q) return res.status(400).json({ error: 'Search text is required.' });
    const data = await youtube(req, `search?${new URLSearchParams({ part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: '5', q })}`);
    res.json({ items: data.items.map(x => ({ id: x.id.videoId, title: x.snippet.title, channel: x.snippet.channelTitle, thumbnail: x.snippet.thumbnails?.medium?.url })) });
  } catch (error) { res.status(error.status || 500).json({ error: error.message }); }
};
