const FIRST_CHART_DATE = '1952-11-14';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function parseInputDate(input) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return null;
  const date = new Date(`${input}T12:00:00Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== input ? null : date;
}
function isoCompact(date) { return date.toISOString().slice(0, 10).replaceAll('-', ''); }
function isoDate(year, month, day) {
  const monthIndex = MONTHS.findIndex(value => value.toLowerCase() === month.toLowerCase());
  if (monthIndex < 0) return null;
  const date = new Date(Date.UTC(Number(year), monthIndex, Number(day), 12));
  return date.getUTCFullYear() === Number(year) && date.getUTCMonth() === monthIndex && date.getUTCDate() === Number(day) ? date.toISOString().slice(0, 10) : null;
}
function shiftDate(input, days) {
  const date = new Date(`${input}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function clean(text) {
  return text.replace(/<[^>]+>/g, ' ').replaceAll('&amp;', '&').replaceAll('&#x27;', "'").replaceAll('&#39;', "'").replaceAll('&quot;', '"').replace(/\s+/g, ' ').trim();
}
function parseChartPeriod(html) {
  const monthNames = MONTHS.join('|');
  const match = clean(html).match(new RegExp(`(\\d{1,2})\\s+(${monthNames})\\s+(\\d{4})\\s*[-–]\\s*(\\d{1,2})\\s+(${monthNames})\\s+(\\d{4})`, 'i'));
  if (!match) return null;
  const start = isoDate(match[3], match[2], match[1]);
  const end = isoDate(match[6], match[5], match[4]);
  return start && end && start <= end ? { start, end } : null;
}
function parseChart(html, limit) {
  const tracks = [];
  const itemPattern = /<div class=["'][^"']*\bchart-item\b[^"']*["'][^>]*data-item=["'][^"']+["'][^>]*>([\s\S]*?)(?=<div class=["'][^"']*\bchart-item\b[^"']*["'][^>]*data-item=|$)/gi;
  for (const item of html.matchAll(itemPattern)) {
    const block = item[1];
    const position = Number(block.match(/class=["'][^"']*\bposition\b[^"']*["'][\s\S]{0,700}?<strong>(\d{1,3})<\/strong>/i)?.[1]);
    if (position < 1 || position > 100 || tracks.some(track => track.position === position)) continue;
    const titleHtml = block.match(/class=["'][^"']*\bchart-name\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)?.[1] || '';
    const titleParts = [...titleHtml.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/gi)].map(match => clean(match[1])).filter(text => text && !/^(new|re)$/i.test(text));
    const title = titleParts.at(-1) || clean(titleHtml).replace(/^(new|re)\s+/i, '');
    const artistHtml = block.match(/class=["'][^"']*\bchart-artist\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)?.[1] || '';
    const artist = clean(artistHtml);
    if (title && artist) tracks.push({ position, title, artist });
    if (tracks.length >= limit) break;
  }
  return tracks.sort((a, b) => a.position - b.position).slice(0, limit);
}
async function fetchChartPage(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'UKChartPlayer/1.1 personal project' } });
  if (!response.ok) throw new Error(`Chart source returned ${response.status}`);
  const html = await response.text();
  const period = parseChartPeriod(html);
  if (!period) throw new Error('The chart date could not be read');
  return { html, period };
}
module.exports = async (req, res) => {
  const limit = [5, 10, 20].includes(Number(req.query.limit)) ? Number(req.query.limit) : 20;
  const requested = String(req.query.date || '');
  const requestedDate = parseInputDate(requested);
  if (!requestedDate) return res.status(400).json({ error: 'Enter a valid date.' });
  if (requested < FIRST_CHART_DATE) return res.status(404).json({ error: 'The UK Singles Chart archive begins on 14 November 1952.' });
  const source = `https://www.officialcharts.com/charts/singles-chart/${isoCompact(requestedDate)}/7501/`;
  try {
    const [{ html, period }, { period: latest }] = await Promise.all([fetchChartPage(source), fetchChartPage('https://www.officialcharts.com/charts/singles-chart/')]);
    if (requested > latest.end) return res.status(404).json({ error: `That chart has not been published yet. The latest available chart is ${latest.start} to ${latest.end}.` });
    if (requested < period.start || requested > period.end) throw new Error('The chart source returned a different week');
    const tracks = parseChart(html, limit);
    if (tracks.length < Math.min(5, limit)) throw new Error('The chart page format has changed');
    res.setHeader('Cache-Control', period.end === latest.end ? 's-maxage=300, stale-while-revalidate=900' : 's-maxage=86400, stale-while-revalidate=604800');
    res.json({ tracks, source, start: period.start, end: period.end, previousDate: period.start === FIRST_CHART_DATE ? null : shiftDate(period.start, -1), nextDate: period.end >= latest.end ? null : shiftDate(period.end, 1) });
  } catch (error) {
    res.status(502).json({ error: 'The historical chart could not be read just now.', detail: error.message, source });
  }
};
module.exports.parseChart = parseChart;
module.exports.parseChartPeriod = parseChartPeriod;
module.exports.parseInputDate = parseInputDate;
