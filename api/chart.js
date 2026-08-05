function isoCompact(date) { return date.toISOString().slice(0, 10).replaceAll('-', ''); }

function sundayOnOrBefore(input) {
  const date = new Date(`${input}T12:00:00Z`);
  if (Number.isNaN(date.valueOf())) return null;
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return date;
}

function clean(text) {
  return text.replace(/<[^>]+>/g, ' ').replaceAll('&amp;', '&').replaceAll('&#x27;', "'").replaceAll('&#39;', "'").replaceAll('&quot;', '"').replace(/\s+/g, ' ').trim();
}

function parseChart(html, limit) {
  const blocks = [...html.matchAll(/(?:Number|position)[^0-9]{0,100}(\d{1,3})([\s\S]{0,6000}?)(?=(?:Number|position)[^0-9]{0,100}\d{1,3}|$)/gi)];
  const tracks = [];
  for (const match of blocks) {
    const position = Number(match[1]);
    if (position < 1 || position > 100 || tracks.some(x => x.position === position)) continue;
    const block = match[2];
    const imageAlt = block.match(/alt=["']([^"']+) cover art/i)?.[1];
    const headings = [...block.matchAll(/<(?:h\d|a)[^>]*>([\s\S]*?)<\/(?:h\d|a)>/gi)].map(x => clean(x[1])).filter(x => x.length > 1 && x.length < 160);
    const title = imageAlt ? clean(imageAlt) : headings.find(x => !/^(view|buy|listen|share|more)$/i.test(x));
    const artist = headings.find(x => clean(x).toLowerCase() !== title.toLowerCase() && !/^(view|buy|listen|share|more)$/i.test(x));
    if (title && artist) tracks.push({ position, title, artist });
    if (tracks.length >= limit) break;
  }
  return tracks.sort((a, b) => a.position - b.position).slice(0, limit);
}

module.exports = async (req, res) => {
  const limit = [5, 10, 20].includes(Number(req.query.limit)) ? Number(req.query.limit) : 20;
  const sunday = sundayOnOrBefore(String(req.query.date || ''));
  if (!sunday) return res.status(400).json({ error: 'Enter a valid date.' });
  const compact = isoCompact(sunday);
  const source = `https://www.officialcharts.com/charts/singles-chart/${compact}/7501/`;
  try {
    const response = await fetch(source, { headers: { 'User-Agent': 'UKChartPlayer/1.0 personal project' } });
    if (!response.ok) throw new Error(`Chart source returned ${response.status}`);
    const tracks = parseChart(await response.text(), limit);
    if (tracks.length < Math.min(5, limit)) throw new Error('The chart page format has changed');
    const end = new Date(sunday); end.setUTCDate(end.getUTCDate() + 6);
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.json({ tracks, source, start: sunday.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) });
  } catch (error) {
    res.status(502).json({ error: 'The historical chart could not be read just now.', detail: error.message, source });
  }
};

module.exports.parseChart = parseChart;
