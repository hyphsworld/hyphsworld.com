(function () {
  'use strict';

  var STREAK_KEY = 'hyphsworld.dashboard.streak';
  var RECENT_KEY = 'hyphsworld.dashboard.recent';
  var CONTINUE_KEY = 'hyphsworld.dashboard.continueHref';
  var SAFE_ROUTES = ['games.html', 'vault.html', 'shop.html', 'app-player.html', 'leaderboard.html', 'wall-of-fame.html', 'account.html'];
  var LEVELS = [
    { points: 100, name: 'Signal Found' }, { points: 500, name: 'Gate Runner' },
    { points: 1000, name: 'Neon Regular' }, { points: 2500, name: 'Grid Captain' },
    { points: 5000, name: 'World Builder' }, { points: 7500, name: 'Bone Thugs Freestyle Unlock' },
    { points: 10000, name: 'Chrome Legend' },
    { points: 10600, name: 'Backpack Reward — While supplies last' }
  ];

  function storageGet(key) { try { return localStorage.getItem(key); } catch (error) { return null; } }
  function storageSet(key, value) { try { localStorage.setItem(key, value); } catch (error) {} }
  function parse(value, fallback) { try { var parsed = JSON.parse(value); return parsed === null ? fallback : parsed; } catch (error) { return fallback; } }
  function text(selector, value) { document.querySelectorAll(selector).forEach(function (el) { el.textContent = value; }); }
  function cleanPoints(value) { var n = Number(value || 0); return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0; }
  function dateKey(offset) {
    var d = new Date();
    d.setDate(d.getDate() + (offset || 0));
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }

  function accountId(state) {
    var user = state.user || {};
    var profile = state.profile || {};
    return user.userId || user.id || user.sub || profile.user_id || profile.id || '';
  }

  function updateStreak(isLoggedIn, userId) {
    if (!isLoggedIn || !userId) return '—';
    var scopedKey = STREAK_KEY + '.' + encodeURIComponent(String(userId));
    var saved = parse(storageGet(scopedKey), {});
    var today = dateKey(0);
    if (saved.date !== today) saved = { date: today, count: saved.date === dateKey(-1) ? Math.max(1, Number(saved.count) + 1) : 1 };
    storageSet(scopedKey, JSON.stringify(saved));
    return String(saved.count || 1) + ' day' + ((saved.count || 1) === 1 ? '' : 's');
  }

  function completeState(snapshot) {
    var authoritative = window.HWPoints && window.HWPoints.getState ? window.HWPoints.getState() : {};
    return Object.assign({}, authoritative || {}, snapshot || {});
  }

  function nextLevel(points) {
    var next = LEVELS.find(function (level) { return points < level.points; });
    var previous = 0;
    LEVELS.forEach(function (level) { if (level.points <= points) previous = level.points; });
    if (!next) return { name: 'All rewards unlocked', needed: 0, progress: 100 };
    return { name: next.name, needed: next.points - points, progress: Math.round(((points - previous) / Math.max(1, next.points - previous)) * 100) };
  }

  function safeContinue() {
    var saved = storageGet(CONTINUE_KEY) || 'games.html';
    return SAFE_ROUTES.indexOf(saved) !== -1 ? saved : 'games.html';
  }

  function injectFreshTicker() {
    var track = document.querySelector('.ticker-track');
    if (!track || track.querySelector('[data-hw-fresh-ticker]')) return;

    var style = document.createElement('style');
    style.id = 'hw-fresh-ticker-style';
    style.textContent = '.home-page .ticker-track .hw-ticker-fresh{display:inline!important}.home-page .ticker-track .hw-ticker-creators{color:#39ff7a!important}.home-page .ticker-track .hw-ticker-football{color:#ffe45c!important}';
    document.head.appendChild(style);

    var items = [
      { kind: 'holiday', expires: '2027-01-02T08:00:00Z', value: 'HAPPY HOLIDAYS • TRY VAULT CODE: AMS WEST' },
      { kind: 'creators', value: 'CREATORS WORLD LIVE • #001 HYPH LIFE • #002 ROJASONTHEBEAT • #003 FRANCOISMUSIC47 • #004 YOUNG TEZ • #005 B3LLYGANG H3RSCH • #006 NITTI BO' },
      { kind: 'creators', value: 'FOLLOW CREATORS • VERIFIED CREATOR WORLDS • CREATOR APPLICATIONS OPEN NOW' },
      { kind: 'football', expires: '2026-09-22T07:00:00Z', value: 'NFL WEEK 2 SCOREBOARD • UPDATED SUN 9/20 • THU FINAL: BILLS 41, LIONS 31' },
      { kind: 'football', expires: '2026-09-22T07:00:00Z', value: 'SUN FINALS • VIKINGS 9, BEARS 3 • BROWNS 23, BUCCANEERS 19 • BENGALS 20, TEXANS 6 • PATRIOTS 20, STEELERS 3' },
      { kind: 'football', expires: '2026-09-22T07:00:00Z', value: 'SUN FINALS • SAINTS 24, RAVENS 17 • PANTHERS 34, FALCONS 3 • JETS 17, PACKERS 14 • TITANS 20, EAGLES 17' },
      { kind: 'football', expires: '2026-09-22T07:00:00Z', value: 'SUN LATE • JAGUARS @ BRONCOS • RAIDERS @ CHARGERS • COMMANDERS @ COWBOYS • DOLPHINS @ 49ERS • SEAHAWKS @ CARDINALS' },
      { kind: 'football', expires: '2026-09-22T07:00:00Z', value: 'SUN NIGHT • COLTS @ CHIEFS • MON NIGHT 9/21 • GIANTS @ RAMS' }
    ];

    items.filter(function (item) { return !item.expires || Date.now() < Date.parse(item.expires); }).forEach(function (item) {
      var divider = document.createElement('b');
      divider.textContent = '✦';
      var span = document.createElement('span');
      span.className = 'hw-ticker-fresh hw-ticker-' + item.kind;
      span.dataset.hwFreshTicker = 'true';
      span.textContent = item.value;
      track.append(divider, span);
    });
  }

  function render(snapshot) {
    var state = completeState(snapshot);
    var loggedIn = Boolean(state.user || state.accountBacked);
    var profile = state.profile || state.user || {};
    var points = loggedIn ? cleanPoints(state.points) : 0;
    var name = state.displayName || profile.display_name || profile.displayName || profile.username || (profile.email ? String(profile.email).split('@')[0] : '') || 'Create your HYPHSWORLD ID';
    var avatar = state.avatarIcon || profile.avatar_icon || profile.avatarIcon || '🧢';
    var rank = loggedIn ? (state.rankTitle || profile.rank_title || 'Lobby Rookie') : 'Login Required';
    var next = nextLevel(points);
    var recent = storageGet(RECENT_KEY) || 'Homepage';
    text('[data-home-id-avatar]', avatar);
    text('[data-home-id-state]', loggedIn ? 'HYPHSWORLD ID // LIVE' : 'JOIN HYPHSWORLD');
    text('[data-home-id-name]', name);
    text('[data-home-id-points]', points.toLocaleString());
    text('[data-home-id-rank]', rank);
    text('[data-home-id-streak]', updateStreak(loggedIn, accountId(state)));
    text('[data-home-id-recent]', recent);
    text('[data-home-id-next]', loggedIn ? 'Next unlock: ' + next.name : 'Login to start earning');
    text('[data-home-id-needed]', loggedIn ? next.needed.toLocaleString() + ' CP' : '0 CP');
    document.querySelectorAll('[data-home-id-fill]').forEach(function (el) { el.style.width = (loggedIn ? next.progress : 0) + '%'; });
    document.querySelectorAll('[data-home-id-manage]').forEach(function (el) { el.textContent = loggedIn ? 'Manage ID' : 'Login / Create ID'; el.href = loggedIn ? 'account.html' : 'auth.html'; });
    document.querySelectorAll('[data-home-id-continue]').forEach(function (el) { el.href = safeContinue(); el.textContent = loggedIn ? 'Continue in HYPHSWORLD →' : 'Enter HYPHSWORLD →'; });
  }

  function recordActivity(label, href) {
    if (label) storageSet(RECENT_KEY, String(label).trim().slice(0, 30));
    if (SAFE_ROUTES.indexOf(href) !== -1) storageSet(CONTINUE_KEY, href);
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest('a[href]');
    if (!link) return;
    if (link.matches('[data-home-id-continue]')) return;
    var href = link.getAttribute('href') || '';
    if (SAFE_ROUTES.indexOf(href) !== -1) recordActivity(link.textContent, href);
  }, { passive: true });
  window.addEventListener('hw:points-ready', function (event) { render(event.detail); });
  window.addEventListener('hw:points-change', function (event) { render(event.detail); });
  document.addEventListener('hyph:auth-signed-in', function () { if (window.HWPoints && window.HWPoints.refresh) window.HWPoints.refresh().then(render); });

  function boot() {
    injectFreshTicker();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
