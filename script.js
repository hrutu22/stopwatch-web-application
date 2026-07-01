(() => {
  // ==================================================================
  // Theme (light / dark toggle, persisted)
  // ==================================================================
  const THEME_KEY = 'chrono-theme';
  const themeToggle = document.getElementById('themeToggle');
  const themeColorMeta = document.getElementById('themeColorMeta');
  const root = document.documentElement;

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    themeToggle.setAttribute('aria-label', theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode');
    themeColorMeta.setAttribute('content', theme === 'light' ? '#f4f1ea' : '#14161c');
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  }

  const savedTheme = (() => {
    try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; }
  })();
  const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
  applyTheme(savedTheme || (prefersLight ? 'light' : 'dark'));

  themeToggle.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next);
    haptic(10);
    playClick();
  });

  // ==================================================================
  // Audio feedback (Web Audio API, synthesized — no external files)
  // ==================================================================
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    return audioCtx;
  }
  function beep(freq, duration = 0.05, type = 'sine', gainVal = 0.05) {
    try {
      const ctx = ensureAudio();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = gainVal;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.stop(ctx.currentTime + duration);
    } catch (e) { /* audio unsupported or blocked — fail silently */ }
  }
  const playClick = () => beep(600, 0.04, 'square', 0.04);
  const playLap   = () => beep(880, 0.06, 'sine', 0.05);
  const playStart = () => beep(440, 0.08, 'sine', 0.06);
  const playReset = () => beep(220, 0.12, 'triangle', 0.05);

  // ==================================================================
  // Haptics (Vibration API — mobile only, ignored elsewhere)
  // ==================================================================
  function haptic(pattern = 15) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (e) {}
    }
  }

  // ==================================================================
  // Build bezel tick marks (60 ticks, 12 major, 1 origin)
  // ==================================================================
  const ticksGroup = document.getElementById('ticks');
  const cx = 150, cy = 150, rOuter = 146, rInnerMinor = 134, rInnerMajor = 122;
  for (let i = 0; i < 60; i++) {
    const angle = (i * 6) * (Math.PI / 180);
    const isMajor = i % 5 === 0;
    const isOrigin = i === 0;
    const rInner = isMajor ? rInnerMajor : rInnerMinor;
    const x1 = cx + rOuter * Math.sin(angle);
    const y1 = cy - rOuter * Math.cos(angle);
    const x2 = cx + rInner * Math.sin(angle);
    const y2 = cy - rInner * Math.cos(angle);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1.toFixed(2));
    line.setAttribute('y1', y1.toFixed(2));
    line.setAttribute('x2', x2.toFixed(2));
    line.setAttribute('y2', y2.toFixed(2));
    line.setAttribute('class', 'tick' + (isOrigin ? ' origin' : isMajor ? ' major' : ''));
    ticksGroup.appendChild(line);
  }

  // ==================================================================
  // Date window — small chronograph-style day/date complication
  // ==================================================================
  const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const dateDayEl = document.getElementById('dateDay');
  const dateNumEl = document.getElementById('dateNum');
  function updateDateWindow() {
    const now = new Date();
    dateDayEl.textContent = DAY_NAMES[now.getDay()];
    dateNumEl.textContent = now.getDate();
  }
  updateDateWindow();
  setInterval(updateDateWindow, 30000);

  function formatClockTime(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function formatSessionDate(iso) {
    const d = new Date(iso);
    const dateStr = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const timeStr = formatClockTime(d.getTime());
    return { dateStr, timeStr };
  }

  // ==================================================================
  // Elements
  // ==================================================================
  const timeEl = document.getElementById('time');
  const statusEl = document.getElementById('status');
  const statusTextEl = document.getElementById('statusText');
  const paceEl = document.getElementById('pace');
  const wakeIndicator = document.getElementById('wakeIndicator');
  const startBtn = document.getElementById('startBtn');
  const lapBtn = document.getElementById('lapBtn');
  const resetBtn = document.getElementById('resetBtn');
  const lapList = document.getElementById('lapList');
  const emptyState = document.getElementById('emptyState');
  const sweep = document.getElementById('sweep');
  const installBtn = document.getElementById('installBtn');

  const lapsTabBtn = document.getElementById('lapsTabBtn');
  const historyTabBtn = document.getElementById('historyTabBtn');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const lapHeadRow = document.querySelector('.lap-head-row');
  const historyPanel = document.getElementById('historyPanel');
  const historyList = document.getElementById('historyList');
  const historyEmptyState = document.getElementById('historyEmptyState');
  const bestBanner = document.getElementById('bestBanner');
  const bestSessionTimeEl = document.getElementById('bestSessionTime');

  // ==================================================================
  // Wake Lock — keeps the screen awake while the stopwatch is running
  // ==================================================================
  let wakeLock = null;
  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeIndicator.hidden = false;
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
        wakeIndicator.hidden = true;
      });
    } catch (e) { /* permission denied or unsupported — stopwatch still works */ }
  }
  function releaseWakeLock() {
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    wakeIndicator.hidden = true;
  }
  document.addEventListener('visibilitychange', () => {
    if (running && document.visibilityState === 'visible') requestWakeLock();
  });

  // ==================================================================
  // Persistence — auto-save state so a refresh doesn't lose your time
  // ==================================================================
  const STATE_KEY = 'chrono-stopwatch-state';
  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ running, startTimestamp, elapsedBefore, laps }));
    } catch (e) {}
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  const HISTORY_KEY = 'chrono-history';
  const MAX_HISTORY = 50;
  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function saveHistory(history) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch (e) {}
  }
  function logSession(totalMs, lapCount) {
    if (totalMs <= 0) return;
    const history = loadHistory();
    history.unshift({ id: Date.now(), dateISO: new Date().toISOString(), totalMs, lapCount });
    saveHistory(history.slice(0, MAX_HISTORY));
  }

  // ==================================================================
  // State
  // ==================================================================
  let running = false;
  let startTimestamp = 0;   // Date.now() ms — wall-clock based so it survives reloads
  let elapsedBefore = 0;    // ms accumulated from previous runs
  let rafId = null;
  let laps = [];            // { totalMs }

  // ==================================================================
  // Helpers
  // ==================================================================
  function currentElapsedMs() {
    return elapsedBefore + (running ? Date.now() - startTimestamp : 0);
  }

  function formatTime(ms) {
    const totalCs = Math.floor(ms / 10);
    const cs = totalCs % 100;
    const totalSec = Math.floor(totalCs / 100);
    const sec = totalSec % 60;
    const totalMin = Math.floor(totalSec / 60);
    const min = totalMin % 60;
    const hrs = Math.floor(totalMin / 60);
    const pad = (n, len = 2) => String(n).padStart(len, '0');
    const main = hrs > 0 ? `${pad(hrs)}:${pad(min)}:${pad(sec)}` : `${pad(min)}:${pad(sec)}`;
    return { main, cs: pad(cs) };
  }

  function updatePace() {
    if (!running || laps.length === 0) { paceEl.hidden = true; return; }
    const splits = laps.map((l, i) => l.totalMs - (i > 0 ? laps[i - 1].totalMs : 0));
    const avg = splits.reduce((a, b) => a + b, 0) / splits.length;
    const currentLapElapsed = currentElapsedMs() - laps[laps.length - 1].totalMs;
    const diff = currentLapElapsed - avg;
    paceEl.hidden = false;
    paceEl.textContent = diff <= 0 ? '▼ faster' : '▲ slower';
    paceEl.className = 'pace ' + (diff <= 0 ? 'faster' : 'slower');
  }

  function render() {
    const ms = currentElapsedMs();
    const { main, cs } = formatTime(ms);
    timeEl.innerHTML = `${main}<span class="cs">.${cs}</span>`;

    // sweep hand: full rotation per second, based on centisecond fraction
    const fractionOfSecond = (ms % 1000) / 1000;
    sweep.style.transform = `rotate(${(fractionOfSecond * 360).toFixed(1)}deg)`;

    updatePace();
  }

  function tick() {
    render();
    if (running) rafId = requestAnimationFrame(tick);
  }

  function setRunningUI(isRunning) {
    startBtn.textContent = isRunning ? 'Pause' : (elapsedBefore > 0 ? 'Resume' : 'Start');
    startBtn.classList.toggle('is-running', isRunning);
    startBtn.setAttribute('aria-label', isRunning ? 'Pause stopwatch' : 'Start stopwatch');
    lapBtn.disabled = !isRunning;
    resetBtn.disabled = isRunning || elapsedBefore === 0;
    statusEl.classList.toggle('is-running', isRunning);
    statusTextEl.textContent = isRunning ? 'Running' : (elapsedBefore > 0 ? 'Paused' : 'Ready');
    if (!isRunning || laps.length === 0) paceEl.hidden = true;
  }

  function start() {
    running = true;
    startTimestamp = Date.now();
    haptic(15);
    playStart();
    requestWakeLock();
    setRunningUI(true);
    rafId = requestAnimationFrame(tick);
    saveState();
  }

  function pause() {
    running = false;
    elapsedBefore += Date.now() - startTimestamp;
    cancelAnimationFrame(rafId);
    releaseWakeLock();
    haptic(15);
    playClick();
    setRunningUI(false);
    render();
    saveState();
  }

  function reset() {
    logSession(currentElapsedMs(), laps.length);
    running = false;
    elapsedBefore = 0;
    laps = [];
    cancelAnimationFrame(rafId);
    releaseWakeLock();
    haptic([10, 30, 10]);
    playReset();
    renderLaps();
    renderHistory();
    setRunningUI(false);
    render();
    sweep.style.transform = 'rotate(0deg)';
    saveState();
  }

  function recordLap() {
    const total = currentElapsedMs();
    laps.push({ totalMs: total, clockMs: Date.now() });
    haptic(15);
    playLap();
    renderLaps();
    saveState();
  }

  function renderLaps() {
    lapList.innerHTML = '';
    if (laps.length === 0) {
      lapList.appendChild(emptyState);
      return;
    }

    const splits = laps.map((l, i) => l.totalMs - (i > 0 ? laps[i - 1].totalMs : 0));
    const bestSplit = laps.length > 1 ? Math.min(...splits) : null;
    const worstSplit = laps.length > 1 ? Math.max(...splits) : null;
    const maxSplit = Math.max(...splits);

    // most recent lap first
    for (let i = laps.length - 1; i >= 0; i--) {
      const split = splits[i];
      const row = document.createElement('li');
      row.className = 'lap-row';
      if (bestSplit !== null && split === bestSplit) row.classList.add('best');
      if (worstSplit !== null && split === worstSplit && worstSplit !== bestSplit) row.classList.add('worst');

      const splitFmt = formatTime(split);
      const totalFmt = formatTime(laps[i].totalMs);
      const barPct = maxSplit > 0 ? Math.max(6, (split / maxSplit) * 100) : 0;

      const clockStr = laps[i].clockMs ? formatClockTime(laps[i].clockMs) : '—';

      row.innerHTML = `
        <div class="bar" style="width:${barPct.toFixed(1)}%"></div>
        <div class="row-content">
          <span class="n">#${i + 1}</span>
          <span class="split">${splitFmt.main}.${splitFmt.cs}</span>
          <span class="total">${totalFmt.main}.${totalFmt.cs}</span>
          <span class="clock">${clockStr}</span>
        </div>
      `;
      lapList.appendChild(row);
    }
  }

  function renderHistory() {
    const history = loadHistory();
    historyList.innerHTML = '';
    clearHistoryBtn.hidden = history.length === 0;

    if (history.length === 0) {
      historyList.appendChild(historyEmptyState);
      bestBanner.hidden = true;
      return;
    }

    const best = history.reduce((min, s) => (s.totalMs < min.totalMs ? s : min), history[0]);
    const bestFmt = formatTime(best.totalMs);
    bestBanner.hidden = false;
    bestSessionTimeEl.textContent = `${bestFmt.main}.${bestFmt.cs}`;

    history.forEach((session) => {
      const { dateStr, timeStr } = formatSessionDate(session.dateISO);
      const fmt = formatTime(session.totalMs);
      const row = document.createElement('li');
      row.className = 'history-row' + (session.id === best.id ? ' best' : '');
      row.innerHTML = `
        <span class="h-star">${session.id === best.id ? '★' : ''}</span>
        <div class="h-date">
          <div class="d1">${dateStr}</div>
          <div class="d2">${timeStr}</div>
        </div>
        <span class="h-laps">${session.lapCount} lap${session.lapCount === 1 ? '' : 's'}</span>
        <span class="h-duration">${fmt.main}.${fmt.cs}</span>
      `;
      historyList.appendChild(row);
    });
  }

  function showLapsTab() {
    lapsTabBtn.classList.add('is-active');
    lapsTabBtn.setAttribute('aria-selected', 'true');
    historyTabBtn.classList.remove('is-active');
    historyTabBtn.setAttribute('aria-selected', 'false');
    lapHeadRow.hidden = false;
    lapList.hidden = false;
    historyPanel.hidden = true;
    clearHistoryBtn.hidden = true;
  }
  function showHistoryTab() {
    historyTabBtn.classList.add('is-active');
    historyTabBtn.setAttribute('aria-selected', 'true');
    lapsTabBtn.classList.remove('is-active');
    lapsTabBtn.setAttribute('aria-selected', 'false');
    lapHeadRow.hidden = true;
    lapList.hidden = true;
    historyPanel.hidden = false;
    clearHistoryBtn.hidden = loadHistory().length === 0;
  }
  lapsTabBtn.addEventListener('click', showLapsTab);
  historyTabBtn.addEventListener('click', showHistoryTab);
  clearHistoryBtn.addEventListener('click', () => {
    saveHistory([]);
    renderHistory();
    haptic(15);
    playClick();
  });

  // ==================================================================
  // Wire up controls
  // ==================================================================
  startBtn.addEventListener('click', () => { running ? pause() : start(); });
  lapBtn.addEventListener('click', recordLap);
  resetBtn.addEventListener('click', reset);

  // Keyboard shortcuts: space = start/pause, L = lap, R = reset
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'BUTTON' && e.code === 'Space') e.preventDefault();
    if (e.code === 'Space') { e.preventDefault(); startBtn.click(); }
    else if (e.key.toLowerCase() === 'l' && !lapBtn.disabled) lapBtn.click();
    else if (e.key.toLowerCase() === 'r' && !resetBtn.disabled) resetBtn.click();
  });

  // ==================================================================
  // Restore from a previous session
  // ==================================================================
  function restoreFromStorage() {
    const saved = loadState();
    if (!saved) return;
    elapsedBefore = saved.elapsedBefore || 0;
    laps = saved.laps || [];
    if (saved.running) {
      running = true;
      startTimestamp = saved.startTimestamp;
      requestWakeLock();
      rafId = requestAnimationFrame(tick);
    }
    setRunningUI(running);
    renderLaps();
    render();
  }

  // ==================================================================
  // PWA — service worker registration + install prompt
  // Skipped on localhost/127.0.0.1 so dev previews (e.g. VS Code Live
  // Server) always reflect the current files instead of a cached copy.
  // The service worker still runs normally once deployed for real.
  // ==================================================================
  const isLocalDev = ['localhost', '127.0.0.1', ''].includes(location.hostname);
  if ('serviceWorker' in navigator && !isLocalDev) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  let deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.hidden = false;
  });
  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    installBtn.hidden = true;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  });
  window.addEventListener('appinstalled', () => { installBtn.hidden = true; });

  // ==================================================================
  // Initial paint
  // ==================================================================
  setRunningUI(false);
  render();
  restoreFromStorage();
  renderHistory();
})();
