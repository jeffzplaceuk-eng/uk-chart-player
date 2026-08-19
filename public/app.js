const $ = selector => document.querySelector(selector);
const state = { tracks: [], matches: [], start: '', end: '', source: '', previousDate: null, nextDate: null };
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const savedStateKey = 'ukcp-saved-chart';
const quotaKey = 'ukcp-youtube-searches';

$('#month').innerHTML = months.map((month, index) => `<option value="${index + 1}">${month}</option>`).join('');

function esc(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function status(text) {
  $('#status').textContent = text;
}

function matchStatus(text, connected = false) {
  $('#match-status').textContent = text;
  $('#match-status').classList.toggle('connected', connected);
}

async function refreshConnectionStatus() {
  try {
    const response = await fetch('/api/auth-status', { cache: 'no-store' });
    const data = await response.json();
    matchStatus(data.connected ? 'Google connected. You can find YouTube matches.' : 'Google is not connected. Connect Google before finding YouTube matches.', data.connected);
  } catch {
    matchStatus('Google connection status could not be checked. Use Connect Google if matching fails.');
  }
}

function dateValue() {
  return `${$('#year').value}-${String($('#month').value).padStart(2, '0')}-${String($('#day').value).padStart(2, '0')}`;
}

function formatWeek(start, end) {
  return `${new Date(`${start}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })} – ${new Date(`${end}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

function quotaDay() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function quotaUsage() {
  try {
    const saved = JSON.parse(localStorage.getItem(quotaKey));
    return saved?.day === quotaDay() ? Math.max(0, Number(saved.used) || 0) : 0;
  } catch {
    return 0;
  }
}

function recordSearch() {
  const used = quotaUsage() + 1;
  localStorage.setItem(quotaKey, JSON.stringify({ day: quotaDay(), used }));
  return used;
}

function selectedBoxes() {
  return [...document.querySelectorAll('#tracks input:checked')];
}

function updateSelectionSummary() {
  const selected = selectedBoxes().length;
  const used = quotaUsage();
  const remaining = Math.max(0, 100 - used);
  $('#search-usage').textContent = `${selected} track${selected === 1 ? '' : 's'} selected · ${selected} YouTube search${selected === 1 ? '' : 'es'} needed · approximately ${remaining} remaining today on this device`;
  $('#match').disabled = selected === 0;
  document.querySelectorAll('.selection-preset').forEach(button => button.classList.toggle('active', Number(button.dataset.count) === selected && selectedBoxes().every((box, index) => Number(box.dataset.i) === index)));
  saveChart();
}

function saveChart() {
  try {
    localStorage.setItem(savedStateKey, JSON.stringify({
      day: $('#day').value,
      month: $('#month').value,
      year: $('#year').value,
      tracks: state.tracks,
      start: state.start,
      end: state.end,
      source: state.source,
      previousDate: state.previousDate,
      nextDate: state.nextDate,
      selected: selectedBoxes().map(box => Number(box.dataset.i))
    }));
  } catch { /* The app still works if private browsing blocks storage. */ }
}

function renderChart(tracks, start, end, source, selected = null, previousDate = null, nextDate = null) {
  state.tracks = tracks;
  state.start = start;
  state.end = end;
  state.source = source || '';
  state.previousDate = previousDate;
  state.nextDate = nextDate;
  const chosen = selected === null ? new Set(tracks.slice(0, 10).map((_, index) => index)) : new Set(selected);
  $('#week-title').textContent = formatWeek(start, end);
  $('#chart-source').href = state.source;
  $('#chart-source').classList.toggle('hidden', !state.source);
  $('#tracks').innerHTML = tracks.map((track, index) => {
    const doubleA = track.title.includes('/');
    return `<li class="track"><span class="position">${track.position}</span><span><strong>${esc(track.title)}</strong><small>${esc(track.artist)}</small>${doubleA ? '<em class="double-a">Double A-side — check match</em>' : ''}</span><input aria-label="Select ${esc(track.title)}" type="checkbox" data-i="${index}" ${chosen.has(index) ? 'checked' : ''}></li>`;
  }).join('');
  $('#results').classList.remove('hidden');
  $('#matches-panel').classList.add('hidden');
  $('#previous-week').disabled = !state.previousDate;
  $('#next-week').disabled = !state.nextDate;
  updateSelectionSummary();
}

function restoreState() {
  const now = new Date();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(savedStateKey)); } catch { /* Use today's date. */ }
  $('#day').value = saved?.day || now.getDate();
  $('#month').value = saved?.month || now.getMonth() + 1;
  $('#year').value = saved?.year || now.getFullYear();
  if (Array.isArray(saved?.tracks) && saved.tracks.length && saved.start && saved.end) renderChart(saved.tracks, saved.start, saved.end, saved.source || '', Array.isArray(saved.selected) ? saved.selected : null, saved.previousDate || null, saved.nextDate || null);
}

function friendlyYouTubeError(message) {
  if (/quota|dailyLimitExceeded|rateLimitExceeded/i.test(message)) return 'Today’s YouTube search allowance has been reached. You can still explore historical charts; playlist matching will be available again after the daily reset.';
  if (/Google connection required|401/i.test(message)) return 'Connect Google before finding YouTube matches.';
  return message;
}

async function loadChart(date, button = $('#chart-form button')) {
  button.disabled = true;
  $('#previous-week').disabled = true;
  $('#next-week').disabled = true;
  status('Finding that Top 20…');
  $('#matches-panel').classList.add('hidden');
  try {
    const response = await fetch(`/api/chart?date=${date}&limit=20`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    renderChart(data.tracks, data.start, data.end, data.source, null, data.previousDate, data.nextDate);
    await refreshConnectionStatus();
    status('');
  } catch (error) {
    status(error.message);
  } finally {
    button.disabled = false;
    $('#previous-week').disabled = !state.previousDate;
    $('#next-week').disabled = !state.nextDate;
  }
}

$('#chart-form').addEventListener('submit', async event => {
  event.preventDefault();
  await loadChart(dateValue(), event.submitter || $('#chart-form button'));
});

function moveWeek(days) {
  const target = days < 0 ? state.previousDate : state.nextDate;
  if (!target) return;
  const date = new Date(`${target}T12:00:00Z`);
  $('#day').value = date.getUTCDate();
  $('#month').value = date.getUTCMonth() + 1;
  $('#year').value = date.getUTCFullYear();
  loadChart(target, days < 0 ? $('#previous-week') : $('#next-week'));
}

$('#previous-week').addEventListener('click', () => moveWeek(-7));
$('#next-week').addEventListener('click', () => moveWeek(7));

document.querySelectorAll('.selection-preset').forEach(button => button.addEventListener('click', () => {
  const count = Number(button.dataset.count);
  document.querySelectorAll('#tracks input').forEach((box, index) => { box.checked = index < count; });
  updateSelectionSummary();
}));

$('#clear-all').addEventListener('click', () => {
  document.querySelectorAll('#tracks input').forEach(box => { box.checked = false; });
  updateSelectionSummary();
});

$('#tracks').addEventListener('change', updateSelectionSummary);
['day', 'month', 'year'].forEach(id => $(`#${id}`).addEventListener('input', saveChart));

$('#match').addEventListener('click', async () => {
  const chosen = selectedBoxes().map(box => state.tracks[Number(box.dataset.i)]);
  if (!chosen.length) return status('Select at least one song.');
  $('#match').disabled = true;
  state.matches = [];
  matchStatus('Checking Google connection and finding YouTube matches…');
  try {
    for (let index = 0; index < chosen.length; index++) {
      status(`Matching ${index + 1} of ${chosen.length}…`);
      const response = await fetch(`/api/youtube-search?artist=${encodeURIComponent(chosen[index].artist)}&title=${encodeURIComponent(chosen[index].title)}`);
      const data = await response.json();
      if (response.status !== 401) {
        recordSearch();
        updateSelectionSummary();
      }
      if (!response.ok) throw new Error(data.error);
      if (!Array.isArray(data.items) || !data.items.length) throw new Error(`No suitable YouTube match was found for ${chosen[index].artist} — ${chosen[index].title}.`);
      state.matches.push({ track: chosen[index], items: data.items });
    }
    $('#matches').innerHTML = state.matches.map((match, index) => `<div class="match"><strong>${match.track.position}. ${esc(match.track.title)} — ${esc(match.track.artist)}</strong>${match.track.title.includes('/') ? '<span class="match-note">Double A-side: please check the selected video.</span>' : ''}<select data-match="${index}">${match.items.map(video => `<option value="${esc(video.id)}">${esc(video.title)} — ${esc(video.channel)}</option>`).join('')}</select></div>`).join('');
    $('#playlist-success').classList.add('hidden');
    $('#create').classList.remove('hidden');
    $('#matches-panel').classList.remove('hidden');
    matchStatus('YouTube matches found.', true);
    status('');
    $('#matches-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    const message = friendlyYouTubeError(error.message);
    matchStatus(message);
    status('');
  } finally {
    $('#match').disabled = selectedBoxes().length === 0;
  }
});

$('#create').addEventListener('click', async () => {
  const ids = [...document.querySelectorAll('[data-match]')].map(select => select.value).filter(Boolean);
  const playlistWindow = window.open('', '_blank');
  $('#create').disabled = true;
  status('Creating your private playlist…');
  try {
    const response = await fetch('/api/playlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ videoIds: ids, title: `UK Singles Chart — ${$('#week-title').textContent}` }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    $('#open-playlist').href = data.url;
    $('#playlist-success').classList.remove('hidden');
    $('#create').classList.add('hidden');
    status('Playlist created successfully.');
    if (playlistWindow) playlistWindow.location = data.url;
  } catch (error) {
    if (playlistWindow) playlistWindow.close();
    status(friendlyYouTubeError(error.message));
  } finally {
    $('#create').disabled = false;
  }
});

window.addEventListener('storage', event => {
  if (event.key === 'ukcp-google-connected') {
    matchStatus('Google connected. You can now find YouTube matches.', true);
    status('Google connected.');
  }
});

restoreState();
refreshConnectionStatus();
if (new URLSearchParams(location.search).has('connected')) {
  matchStatus('Google connected. You can now find YouTube matches.', true);
  status('Google connected.');
}
