const { youtube } = require('./_shared');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  let playlist;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const ids = Array.isArray(body.videoIds) ? body.videoIds.slice(0, 20) : [];
    if (!ids.length) return res.status(400).json({ error: 'Choose at least one matched track.' });
    playlist = await youtube(req, 'playlists?part=snippet,status', {
      method: 'POST',
      body: JSON.stringify({
        snippet: {
          title: String(body.title || 'UK Chart Playlist').slice(0, 150),
          description: 'Created with UK Chart Player'
        },
        status: { privacyStatus: 'private' }
      })
    });

    // YouTube can briefly reject additions while a new playlist is propagating.
    await new Promise(resolve => setTimeout(resolve, 1000));
    for (const videoId of ids) {
      await youtube(req, 'playlistItems?part=snippet', {
        method: 'POST',
        body: JSON.stringify({
          snippet: {
            playlistId: playlist.id,
            resourceId: { kind: 'youtube#video', videoId }
          }
        })
      });
    }
    res.json({ id: playlist.id, url: `https://music.youtube.com/playlist?list=${playlist.id}` });
  } catch (error) {
    // Avoid leaving another empty or partly populated test playlist behind.
    if (playlist?.id) {
      try {
        await youtube(req, `playlists?id=${encodeURIComponent(playlist.id)}`, { method: 'DELETE' });
      } catch { /* Preserve the original, more useful error. */ }
    }
    res.status(error.status || 500).json({ error: error.message });
  }
};
