'use strict';
/* Dashboard SPA — vanilla JS, CSP-safe (no inline handlers), all text via textContent. */

// ── helpers ─────────────────────────────────────────────────────────────────
const $app = document.getElementById('app');
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv); }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
const TAB = Math.random().toString(36).slice(2, 12);
function toast(msg, bad) { const t = h('div', { class: 'toast' + (bad ? ' err' : '') }, (bad ? '⚠️ ' : '✅ ') + msg); document.getElementById('toasts').append(t); setTimeout(() => t.remove(), 3800); }
async function api(method, url, body) {
  const res = await fetch('/api' + url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'dashboard', 'X-Tab-Id': TAB }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { state.me = null; state.gid = null; render(); throw new Error(data.error || 'Session expired'); }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
const clone = o => JSON.parse(JSON.stringify(o));
const initials = s => s.split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase();
const fmtAgo = d => { const s = Math.max(1, Math.floor((Date.now() - new Date(d)) / 1000)); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`; };

// ── state ───────────────────────────────────────────────────────────────────
const state = { me: null, gid: null, data: null, tab: 'overview', dirty: false, d: {}, openType: 0, openCmd: null, cmdSearch: '', loginMode: 'discord', loginErr: '', stale: null, live: false, loading: false, theme: (() => { try { return localStorage.getItem('theme') || 'dark'; } catch { return 'dark'; } })() };
document.documentElement.dataset.theme = state.theme;
const fxOn = (() => { try { return localStorage.getItem('fx') === '1'; } catch { return false; } })();
document.documentElement.classList.toggle('fx', fxOn);
const NAV = [
  ['overview', '🏠', 'Overview', null, '#7c5cff'], ['modules', '🧩', 'Modules', null, '#a78bfa'], ['commands', '⌨️', 'Commands', null, '#38bdf8'],
  ['#', 'Modules'],
  ['moderation', '🔨', 'Moderation', 'moderation', '#ff5f6d'], ['permissions', '🔐', 'Permissions', 'moderation', '#f59e0b'], ['automod', '🤖', 'Automod', 'automod', '#22d3ee'],
  ['antiraid', '🚨', 'Anti-Raid', 'antiraid', '#fb7185'], ['autoroles', '🏷️', 'Autoroles', 'autoroles', '#a78bfa'], ['welcome', '👋', 'Welcome', 'welcome', '#fbbf24'],
  ['logging', '📜', 'Logging', 'logging', '#34d399'], ['tickets', '🎫', 'Tickets', 'tickets', '#60a5fa'], ['giveaways', '🎉', 'Giveaways', 'giveaways', '#fb923c'],
  ['msgcounter', '💬', 'Message Counter', 'msgcounter', '#43b581'], ['autoresponder', '📨', 'Auto Responder', 'autoresponder', '#818cf8'], ['customcmds', '✨', 'Custom Commands', 'customcmds', '#f472b6'],
  ['#', 'Server'], ['settings', '⚙️', 'Settings', null, '#94a3b8'],
];
const accentOf = tab => NAV.find(n => n[0] === tab)?.[4] ?? '#7c5cff';
const MODCOLOR = { moderation: '#ff5f6d', automod: '#22d3ee', antiraid: '#fb7185', autoroles: '#a78bfa', welcome: '#fbbf24', logging: '#34d399', tickets: '#60a5fa', customcmds: '#f472b6', leveling: '#facc15', giveaways: '#fb923c', msgcounter: '#43b581', autoresponder: '#818cf8' };
function resetDrafts() {
  const c = state.data.config, s = state.data.settings;
  state.d = {
    perms: clone(s.commandPerms), tickets: clone(state.data.tickets), settings: clone(s),
    moderation: clone(c.moderation), automod: clone(c.automod), autoroles: clone(c.autoroles),
    welcome: clone(c.welcome), logging: clone(c.logging), antiraid: clone(c.antiraid), customcmds: clone(c.customcmds), autoresponder: clone(c.autoresponder), giveaways: clone(state.data.giveaways), msgcounter: clone(state.data.msgcounter), commands: clone(c.commandSettings), nickname: state.data.guild.nickname,
  };
}
const markDirty = () => { if (!state.dirty) { state.dirty = true; renderSavebar(); } };
const D = () => state.data;
const roleById = id => D().roles.find(r => r.id === id);
const chanById = id => D().channels.find(c => c.id === id);
const roleOpts = () => D().roles.filter(r => !r.everyone && !r.managed).map(r => ({ id: r.id, name: r.name }));
const catOpts  = () => D().channels.filter(c => c.type === 'category').map(c => ({ id: c.id, name: c.name }));
const textOpts = () => D().channels.filter(c => c.type === 'text').map(c => ({ id: c.id, name: '#' + c.name }));

// ── controls ────────────────────────────────────────────────────────────────
function sw(value, onchange) {
  const i = h('input', { type: 'checkbox' }); i.checked = !!value; i.addEventListener('change', () => onchange(i.checked));
  return h('label', { class: 'switch' }, i, h('span', { class: 'slider' }));
}
function select(options, value, onchange, none) {
  const s = h('select', { class: 'in', onchange: e => onchange(e.target.value || null) }, none != null ? h('option', { value: '' }, none) : null, options.map(o => h('option', { value: o.id }, o.name)));
  s.value = value ?? ''; return s;
}
const F = (label, control, hint) => h('label', { class: 'f' }, label, control, hint ? h('small', { class: 'hint' }, hint) : null);
const num = (v, min, max, on) => h('input', { class: 'in', type: 'number', min, max, value: v, oninput: e => on(Math.min(max, Math.max(min, parseInt(e.target.value, 10) || min))) });
const text = (v, on, extra = {}) => h('input', { class: 'in', value: v ?? '', oninput: e => on(e.target.value), ...extra });
const lines = (arr, on, ph) => h('textarea', { class: 'in', placeholder: ph, oninput: e => on(e.target.value.split('\n').map(x => x.trim()).filter(Boolean)) }, (arr || []).join('\n'));

function chip(label, color, onremove) {
  return h('span', { class: 'chip' }, color ? h('i', { style: { background: color } }) : null, label, h('button', { title: 'Remove', onclick: onremove }, '✕'));
}
/** Multi-select of roles/channels: chips + searchable "+" menu. items = [{id,name,color}] */
function multi(selected, items, onchange, addLabel) {
  const wrap = h('div', { class: 'chips' });
  const byId = Object.fromEntries(items.map(i => [i.id, i]));
  for (const id of selected) wrap.append(chip(byId[id]?.name ?? 'deleted', byId[id]?.color, () => { onchange(selected.filter(x => x !== id)); render(); }));
  const add = h('div', { class: 'add' }); const btn = h('button', { class: 'btn sm', onclick: e => { e.stopPropagation(); open(); } }, addLabel); add.append(btn);
  function open() {
    document.querySelectorAll('.menu').forEach(m => m.remove());
    const list = h('div'); const search = h('input', { class: 'in', placeholder: 'Search…', oninput: () => fill(search.value) });
    const menu = h('div', { class: 'menu', onclick: e => e.stopPropagation() }, search, list);
    const fill = (q = '') => list.replaceChildren(...items.filter(i => !selected.includes(i.id) && i.name.toLowerCase().includes(q.toLowerCase()))
      .map(i => h('div', { class: 'opt', onclick: () => { menu.remove(); onchange([...selected, i.id]); render(); } }, i.color ? h('i', { class: 'chip', style: { width: '10px', height: '10px', padding: 0, background: i.color } }) : null, i.name)));
    fill(); add.append(menu); search.focus();
  }
  wrap.append(add); return wrap;
}
const roleItems = (everyone = false) => D().roles.filter(r => everyone || !r.everyone).map(r => ({ id: r.id, name: r.everyone ? '@everyone' : r.name, color: r.color !== '#000000' ? r.color : '#99aab5' }));
const textItems = () => D().channels.filter(c => c.type === 'text').map(c => ({ id: c.id, name: '#' + c.name }));
const rolesField = (arr, on, label = '+ Role') => multi(arr, roleItems(), on, label);
const chansField = (arr, on, label = '+ Channel') => multi(arr, textItems(), on, label);
document.addEventListener('click', () => document.querySelectorAll('.menu').forEach(m => m.remove()));

function colorField(get, set) {
  const cur = get();
  const hexEl = h('input', { class: 'in', placeholder: 'Default colour', maxlength: 7, value: cur || '' });
  const pick = h('input', { type: 'color', class: 'colorpick', value: cur || '#3d8bfd' });
  pick.addEventListener('input', () => { set(pick.value.toLowerCase()); hexEl.value = pick.value.toLowerCase(); });
  hexEl.addEventListener('input', () => { const v = hexEl.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { const n = '#' + v.replace('#', '').toLowerCase(); set(n); pick.value = n; } else if (!v) set(null); });
  return h('div', { class: 'colorrow' }, pick, hexEl, h('button', { class: 'btn sm', onclick: () => { set(null); render(); } }, 'Default'));
}
/** Colour / title / image / thumbnail / footer controls. `k` renames fields; pass null to hide one. */
function embedFields(x, k = {}) {
  const K = { embed: 'embed', color: 'color', title: 'title', image: 'imageUrl', thumb: 'thumbnailUrl', footer: 'footer', ...k };
  const set = (key, v) => { x[key] = v; markDirty(); };
  const on = K.embed ? !!x[K.embed] : true;
  return h('div', { class: 'embedbox' },
    K.embed ? line('Send as an embed', 'Unlocks colour, title, thumbnail and footer.', sw(x[K.embed], v => { set(K.embed, v); render(); })) : null,
    on ? h('div', { class: 'row' }, F('Embed colour', colorField(() => x[K.color], v => set(K.color, v))), K.title ? F('Embed title', text(x[K.title], v => set(K.title, v), { maxlength: 200 })) : null) : null,
    h('div', { class: 'row' },
      F(on ? 'Image / GIF URL' : 'Image / GIF link (shown under the text)', text(x[K.image] ?? '', v => set(K.image, v.trim() || null), { placeholder: 'https://…  (Discord CDN links work great)' })),
      on && K.thumb ? F('Thumbnail URL', text(x[K.thumb] ?? '', v => set(K.thumb, v.trim() || null), { placeholder: 'https://…' })) : null),
    on && K.footer ? F('Footer text', text(x[K.footer], v => set(K.footer, v), { maxlength: 200 })) : null);
}

const card = (title, ...kids) => h('div', { class: 'card section' }, title ? h('h3', null, title) : null, ...kids);
const line = (title, sub, control) => h('div', { class: 'line' }, h('div', { class: 't' }, h('b', null, title), sub ? h('small', null, sub) : null), control);

// ── login / picker ──────────────────────────────────────────────────────────
function loginView() {
  const discord = h('div', null, h('p', { class: 'hint', style: { margin: '0 0 14px', textAlign: 'center' } }, 'Use the Discord account that manages your server — Manage Server, Administrator or a Manager role.'),
    h('a', { class: 'btn primary', href: '/login', style: { display: 'block', textAlign: 'center', textDecoration: 'none', padding: '12px' } }, '🎮  Continue with Discord'));
  const uid = h('input', { class: 'in', placeholder: '🆔  Your Discord User ID', inputmode: 'numeric', autocomplete: 'username' });
  const pw  = h('input', { class: 'in', type: 'password', placeholder: '🔑  Access password', autocomplete: 'current-password' });
  const err = h('div', { class: 'err' }, state.loginErr);
  const go = async () => {
    state.loginErr = ''; err.textContent = '';
    try {
      const res = await fetch('/auth/key', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'dashboard' }, body: JSON.stringify({ userId: uid.value.trim(), password: pw.value }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Login failed');
      pw.value = ''; state.me = await api('GET', '/me'); afterLogin();
    } catch (e) { err.textContent = '⚠️ ' + e.message; pw.value = ''; }
  };
  pw.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  const key = h('div', { style: { display: 'grid', gap: '11px' } }, uid, pw, err, h('button', { class: 'btn primary', style: { padding: '12px' }, onclick: go }, '🔓  Unlock'),
    h('p', { class: 'hint', style: { margin: 0, textAlign: 'center' } }, '🔒 Owner-issued key · bound to your device · expires automatically · revocable instantly'));
  const floaters = h('div', { class: 'floaters' }, ['🛡️', '🤖', '🎫', '🔨', '✨', '👋', '📜', '🚨', '🏷️', '⚡'].map((e, i) =>
    h('span', { style: { left: `${(i * 10 + 4) % 96}%`, animationDuration: `${14 + (i * 3) % 11}s`, animationDelay: `${-i * 2.3}s`, fontSize: `${22 + (i * 7) % 20}px` } }, e)));
  return h('div', { class: 'login' }, floaters,
    h('div', { class: 'brand-side' }, h('h1', null, 'Run your server ', h('span', null, 'your way.')),
      h('p', null, 'A fully configurable control panel — moderation, automod, tickets, logging and more. Changes apply to the bot instantly.'),
      h('div', { class: 'feats' }, ['🔨 Moderation', '🤖 Automod', '🚨 Anti-Raid', '🎫 Tickets', '📜 Logging', '👋 Welcome', '✨ Custom commands', '⚡ Live sync'].map(t => h('span', null, t)))),
    h('div', { class: 'card login-card' }, h('div', { class: 'logo' }, '🛡️'), h('h2', null, 'Welcome back'), h('p', { class: 'sub' }, 'Sign in to manage your servers'),
      h('div', { class: 'tabs' }, ['discord', 'key'].map(m => h('button', { class: state.loginMode === m ? 'on' : '', onclick: () => { state.loginMode = m; render(); } }, m === 'discord' ? '🎮 Discord' : '🔑 Access key'))),
      state.loginMode === 'discord' ? discord : key));
}
function pickerView() {
  const { guilds, user, inviteUrl, via } = state.me;
  return h('div', { class: 'center' }, h('div', { style: { width: 'min(900px,100%)' } },
    h('h2', null, `👋 Welcome, ${user.username}`), h('p', { class: 'sub' }, via === 'key' ? '🔑 Signed in with an access key. Pick a server.' : 'Pick a server to manage.'),
    h('div', { class: 'grid g3' }, guilds.map(g => h('div', { class: 'card gtile', onclick: () => openGuild(g.id) },
      g.icon ? h('img', { class: 'gicon', src: g.icon, alt: '' }) : h('div', { class: 'gicon' }, initials(g.name)), h('b', null, g.name))),
      via === 'discord' ? h('a', { class: 'card gtile', href: inviteUrl, target: '_blank', rel: 'noopener', style: { textDecoration: 'none', color: 'inherit' } }, h('div', { class: 'gicon', style: { fontSize: '30px' } }, '➕'), h('b', null, 'Add bot to a server')) : null),
    !guilds.length ? h('p', { class: 'sub' }, 'No servers available for this account.') : null,
    h('p', null, h('button', { class: 'btn sm', onclick: logout }, '🚪 Log out'))));
}
async function logout() { await fetch('/logout', { method: 'POST', headers: { 'X-Requested-With': 'dashboard' } }).catch(() => {}); location.reload(); }

// ── shell ───────────────────────────────────────────────────────────────────
function shellView(content) {
  const g = D().guild, mods = D().config.modules;
  const nav = NAV.map(n => n[0] === '#' ? h('div', { class: 'navh' }, n[1])
    : h('button', { class: 'nav' + (state.tab === n[0] ? ' on' : ''), style: { '--navc': n[4] }, onclick: () => switchTab(n[0]) }, h('span', { class: 'e' }, n[1]), h('span', { class: 't' }, n[2]), n[3] ? h('span', { class: 'dot' + (mods[n[3]] ? ' on' : '') }) : null));
  return h('div', null,
    h('div', { class: 'top' }, h('b', null, '🛡️ Dashboard'), h('div', { class: 'grow' }),
      h('span', { class: 'live' + (state.live ? ' on' : '') }, h('i'), state.live ? 'Live' : 'Connecting…'),
      h('span', { class: 'tag' + (state.me.via === 'key' ? ' key' : '') }, state.me.via === 'key' ? '🔑 access key' : '🎮 discord'),
      h('div', { class: 'who' }, state.me.user.username),
      h('button', { class: 'btn sm', title: 'Visual effects: blur + animations. Turn off if the dashboard feels slow.', onclick: () => { const on = !document.documentElement.classList.contains('fx'); document.documentElement.classList.toggle('fx', on); try { localStorage.setItem('fx', on ? '1' : '0'); } catch {} render(); } }, document.documentElement.classList.contains('fx') ? '✨ Effects: on' : '⚡ Lite mode'),
      h('button', { class: 'btn sm', title: 'Toggle theme', onclick: () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = state.theme; try { localStorage.setItem('theme', state.theme); } catch {} render(); } }, state.theme === 'dark' ? '☀️' : '🌙'),
      h('button', { class: 'btn sm', onclick: logout }, '🚪 Log out')),
    h('div', { class: 'shell' },
      h('aside', { class: 'side' },
        h('div', { class: 'gbadge' }, g.icon ? h('img', { src: g.icon, alt: '' }) : h('div', { class: 'gicon' }, initials(g.name)), h('div', null, h('b', null, g.name), h('small', null, `👥 ${g.members} members`))),
        nav, h('div', { class: 'spacer' }),
        h('button', { class: 'nav', onclick: () => { if (confirmLeave()) { closeLive(); state.gid = null; render(); } } }, h('span', { class: 'e' }, '↩️'), h('span', { class: 't' }, 'Switch server'))),
      h('main', { class: 'main', style: { '--ac': accentOf(state.tab) } },
        state.stale ? h('div', { class: 'notice warn' }, h('span', { class: 'grow' }, `🔄 ${state.stale} changed settings while you were editing.`),
          h('button', { class: 'btn sm', onclick: () => { state.stale = null; state.dirty = false; load(); } }, 'Discard mine & reload'), h('button', { class: 'btn sm', onclick: () => { state.stale = null; render(); } }, 'Keep editing')) : null,
        content, h('div', { id: 'savebar' }))));
}
const confirmLeave = () => !state.dirty || confirm('You have unsaved changes. Leave anyway?');
function switchTab(t) { if (!confirmLeave()) return; state.dirty = false; resetDrafts(); state.tab = t; render(); window.scrollTo(0, 0); }

function pageHead(title, sub, moduleKey) {
  const emoji = NAV.find(n => n[0] === state.tab)?.[1] ?? '✨';
  const on = moduleKey ? D().config.modules[moduleKey] : null;
  const toggle = async v => { try { await api('PUT', `/guilds/${state.gid}/modules`, { modules: { [moduleKey]: v } }); toast(`${title} ${v ? 'enabled' : 'disabled'}`); await load(true); } catch (e) { toast(e.message, true); render(); } };
  return h('div', null,
    h('div', { class: 'hero2' }, h('div', { class: 'big' }, emoji), h('div', { class: 'grow' }, h('h2', null, title), h('p', null, sub)),
      moduleKey ? h('div', { class: 'ctl' }, h('span', { class: 'state ' + (on ? 'on' : 'off') }, on ? 'ENABLED' : 'DISABLED'), sw(on, toggle)) : null),
    moduleKey && !on ? h('div', { class: 'notice warn' }, `⏸️ The ${title} module is turned off. Settings are saved but have no effect until you enable it.`) : null);
}

// ── pages ───────────────────────────────────────────────────────────────────
function overviewView() {
  const d = D(), on = Object.values(d.config.modules).filter(Boolean).length;
  return h('div', null, pageHead('Overview', `Everything about ${d.guild.name} at a glance.`),
    state.me.via === 'key' ? h('div', { class: 'notice' }, `🔑 You are signed in with an access key (expires ${new Date(state.me.keyExpires).toLocaleString()}). The session ends after 30 minutes of inactivity.`) : null,
    h('div', { class: 'grid g3' },
      [['Members', d.guild.members, '👥', '#7c5cff'], ['Roles', d.guild.roleCount, '🏷️', '#f472b6'], ['Channels', d.guild.channelCount, '💬', '#22d3ee'], ['Modules enabled', `${on}/${d.modulesDef.length}`, '🧩', '#34d399']]
        .map(([k, v, e, c]) => h('div', { class: 'card stat', style: { '--c': c } }, h('div', { class: 'ic' }, e), h('div', null, h('b', null, v), h('span', null, k))))),
    h('div', { class: 'notice', style: { marginTop: '18px' } }, '🛡️', h('span', { class: 'grow' }, h('b', null, 'Role hierarchy is always enforced. '), 'Delegated roles can only act on members below them (and below the bot). Nobody can moderate the server owner.')),
    card('🕘 Recent Activity', d.activity.length
      ? h('table', { class: 'tbl' }, h('tr', null, h('th', null, 'Who'), h('th', null, 'What'), h('th', null, 'When')),
          d.activity.map(a => h('tr', null, h('td', null, a.actor), h('td', null, a.action), h('td', { class: 'hint' }, fmtAgo(a.at)))))
      : h('p', { class: 'hint' }, 'No dashboard changes yet.')));
}

function modulesView() {
  return h('div', null, pageHead('Modules', 'Turn features on or off. Changes apply instantly.'),
    h('div', { class: 'mgrid' }, D().modulesDef.map(m => {
      const on = D().config.modules[m.key], page = ['moderation', 'automod', 'antiraid', 'autoroles', 'welcome', 'logging', 'tickets', 'giveaways', 'msgcounter', 'autoresponder', 'customcmds'].includes(m.key) ? m.key : null;
      return h('div', { class: 'card mcard', style: { '--c': MODCOLOR[m.key] ?? '#7c5cff' } }, h('div', { class: 'mh' }, h('div', { class: 'ic' }, m.icon), h('b', null, m.name), h('span', { class: 'state ' + (on ? 'on' : 'off') }, on ? 'ON' : 'OFF'),
        sw(on, async v => { try { await api('PUT', `/guilds/${state.gid}/modules`, { modules: { [m.key]: v } }); toast(`${m.name} ${v ? 'enabled' : 'disabled'}`); await load(true); } catch (e) { toast(e.message, true); render(); } })),
        h('p', null, m.desc), page ? h('div', null, h('button', { class: 'btn sm', onclick: () => switchTab(page) }, '⚙️ Configure →')) : null);
    })));
}

function commandsView() {
  const cs = state.d.commands, q = state.cmdSearch.toLowerCase();
  const list = D().commands.filter(c => !q || c.name.includes(q) || c.description.toLowerCase().includes(q));
  const cats = [...new Set(list.map(c => c.category))];
  const ensure = n => (cs[n] ??= {});
  return h('div', null, pageHead('Commands', 'Enable or disable commands and restrict them by role or channel. Admins and Manager roles always bypass role/channel limits.'),
    h('input', { class: 'in srch', placeholder: 'Search commands…', value: state.cmdSearch, oninput: e => { state.cmdSearch = e.target.value; const pos = e.target.selectionStart; clearTimeout(window.__srchT); window.__srchT = setTimeout(() => { render(); const el = document.querySelector('.srch'); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }, 180); } }),
    cats.map(cat => card(cat, list.filter(c => c.category === cat).map(c => {
      const s = cs[c.name] ?? {}, open = state.openCmd === c.name;
      return h('div', { class: 'cmd' },
        h('div', { class: 'ch' }, h('code', null, '/' + c.name), h('span', { class: 'd' }, c.description),
          (s.deniedRoleIds?.length || s.allowedRoleIds?.length || s.allowedChannelIds?.length || s.deniedChannelIds?.length) ? h('span', { class: 'pill' }, 'restricted') : null,
          h('button', { class: 'btn sm', onclick: () => { state.openCmd = open ? null : c.name; render(); } }, open ? 'Close' : 'Edit'),
          sw(s.enabled !== false, v => { ensure(c.name).enabled = v ? undefined : false; markDirty(); })),
        open ? h('div', { class: 'cb' },
          c.gated ? h('div', { class: 'hint' }, 'Who can use this is controlled on the Permissions page (moderation actions).') : F('Only these roles can use it (empty = everyone)', rolesField(s.allowedRoleIds ?? [], v => { ensure(c.name).allowedRoleIds = v; markDirty(); })),
          F('Denied roles', rolesField(s.deniedRoleIds ?? [], v => { ensure(c.name).deniedRoleIds = v; markDirty(); })),
          F('Only usable in these channels (empty = all)', chansField(s.allowedChannelIds ?? [], v => { ensure(c.name).allowedChannelIds = v; markDirty(); })),
          F('Not usable in these channels', chansField(s.deniedChannelIds ?? [], v => { ensure(c.name).deniedChannelIds = v; markDirty(); }))) : null);
    }))));
}

function moderationView() {
  const m = state.d.moderation, s = state.d.settings;
  return h('div', null, pageHead('Moderation', 'Core moderation behaviour. Per-role action permissions live on the Permissions page.', 'moderation'),
    card('Behaviour',
      line('DM members when punished', 'Send the user a DM for warn, mute, kick, ban, etc.', sw(m.dmOnAction, v => { m.dmOnAction = v; markDirty(); })),
      line('Require a reason', 'Slash moderation commands must include a reason.', sw(m.requireReason, v => { m.requireReason = v; markDirty(); }))),
    card('Protected roles', h('p', { class: 'hint', style: { marginTop: 0 } }, 'Members with these roles cannot be moderated by anyone except the server owner.'), rolesField(m.protectedRoleIds, v => { m.protectedRoleIds = v; markDirty(); })),
    card('Roles & channels', h('div', { class: 'row' },
      F('Mute role', select(roleOpts(), s.muteRoleId, v => { s.muteRoleId = v; markDirty(); }, 'None')),
      F('Default mod role (fallback when an action has no roles set)', select(roleOpts(), s.modRoleId, v => { s.modRoleId = v; markDirty(); }, 'None — admins only')),
      F('Mod-log channel', select(textOpts(), s.logChannelId, v => { s.logChannelId = v; markDirty(); }, 'None')))));
}

function permissionsView() {
  const d = D(), perms = state.d.perms, quick = { role: null, cat: d.categories[0] };
  return h('div', null, pageHead('Permissions', 'Choose which roles may run each moderation action — no Discord permission required.'),
    h('div', { class: 'notice' }, 'When roles are set on an action, only those roles (plus Administrators, Manager roles and the owner) can use it. If none are set it falls back to the default mod role. Hierarchy rules still apply.'),
    card(null, h('div', { class: 'row', style: { alignItems: 'end' } },
      F('Quick assign role', select(roleOpts(), null, v => quick.role = v, 'Choose a role…')),
      F('To every action in', select(d.categories.map(c => ({ id: c, name: c })), quick.cat, v => quick.cat = v)),
      h('button', { class: 'btn', style: { flex: '0 0 auto' }, onclick: () => {
        if (!quick.role) return toast('Pick a role first', true);
        d.actions.filter(a => a.category === quick.cat).forEach(a => { const l = perms[a.key] || []; if (!l.includes(quick.role)) perms[a.key] = [...l, quick.role]; });
        markDirty(); render();
      } }, 'Apply'))),
    d.categories.map(cat => h('div', { class: 'cat' }, h('h3', null, cat), h('div', { class: 'card', style: { padding: 0 } },
      d.actions.filter(a => a.category === cat).map(a => h('div', { class: 'arow' }, h('div', null, h('b', null, a.label), h('small', null, a.desc)),
        h('div', null, rolesField(perms[a.key] || [], v => { if (v.length) perms[a.key] = v; else delete perms[a.key]; markDirty(); }),
          (perms[a.key] || []).length ? null : h('span', { class: 'fallback' }, d.settings.modRoleId ? `Default: ${roleById(d.settings.modRoleId)?.name ?? 'mod role'} (and admins)` : 'Default: admins only'))))))));
}

const RULEICON = { spam: '💬', invites: '📨', links: '🔗', caps: '🔠', mentions: '📢', emojis: '😀', badwords: '🚫' };
const RULES = {
  spam:     ['Anti-spam', 'Too many messages in a short time.'],
  invites:  ['Invite links', 'Discord server invites.'],
  links:    ['Links', 'Any URL (with a domain whitelist).'],
  caps:     ['Excessive caps', 'Messages that are mostly CAPITALS.'],
  mentions: ['Mass mentions', 'Too many user/role mentions in one message.'],
  emojis:   ['Emoji spam', 'Too many emojis in one message.'],
  badwords: ['Blocked words', 'Messages containing words you list.'],
};
function automodView() {
  const a = state.d.automod;
  const ruleCard = key => {
    const r = a.rules[key], [title, desc] = RULES[key], open = state.openCmd === 'rule:' + key;
    const body = [];
    if (key === 'spam') body.push(h('div', { class: 'row' }, F('Messages', num(r.messages, 2, 30, v => { r.messages = v; markDirty(); })), F('Within (seconds)', num(r.seconds, 1, 60, v => { r.seconds = v; markDirty(); }))));
    if (key === 'caps') body.push(h('div', { class: 'row' }, F('Minimum message length', num(r.minLength, 5, 200, v => { r.minLength = v; markDirty(); })), F('Caps percentage', num(r.percent, 30, 100, v => { r.percent = v; markDirty(); }))));
    if (key === 'mentions' || key === 'emojis') body.push(F('Maximum allowed', num(r.max, 1, 50, v => { r.max = v; markDirty(); })));
    if (key === 'links') body.push(F('Allowed domains (one per line)', lines(r.whitelist, v => { r.whitelist = v; markDirty(); }, 'youtube.com\nimgur.com')));
    if (key === 'badwords') body.push(F('Blocked words (one per line)', lines(r.words, v => { r.words = v; markDirty(); }, 'word one\nword two'), 'Matches anywhere in a message, case-insensitive.'));
    body.push(h('div', { class: 'row' },
      F('Punishment', select(D().punishments.map(p => ({ id: p, name: p === 'none' ? 'None (just delete)' : p[0].toUpperCase() + p.slice(1) })), r.punishment, v => { r.punishment = v || 'none'; markDirty(); render(); })),
      r.punishment === 'mute' ? F('Mute length (minutes)', num(r.muteMinutes, 1, 40320, v => { r.muteMinutes = v; markDirty(); })) : null,
      F('Delete the message', sw(r.deleteMessage, v => { r.deleteMessage = v; markDirty(); }))));
    return h('div', { class: 'rule' }, h('div', { class: 'rh' }, h('div', { class: 'ri' }, RULEICON[key]), h('div', { style: { flex: 1 } }, h('b', null, title), h('div', { class: 'hint' }, desc)),
      h('button', { class: 'btn sm', onclick: () => { state.openCmd = open ? null : 'rule:' + key; render(); } }, open ? 'Close' : 'Configure'),
      sw(r.enabled, v => { r.enabled = v; markDirty(); })), open ? h('div', { class: 'rb' }, body) : null);
  };
  return h('div', null, pageHead('Automod', 'Automatically keep chat clean. Admins, Manager roles and ignored roles are never affected.', 'automod'),
    card('Ignored', F('Ignored roles', rolesField(a.ignoredRoleIds, v => { a.ignoredRoleIds = v; markDirty(); })), F('Ignored channels', chansField(a.ignoredChannelIds, v => { a.ignoredChannelIds = v; markDirty(); }))),
    Object.keys(RULES).map(ruleCard),
    h('p', { class: 'hint' }, 'Mutes need a Mute role (Moderation page). Automod actions are logged to the "Automod actions" event on the Logging page (turn it on there).'));
}

function autorolesView() {
  const a = state.d.autoroles;
  return h('div', null, pageHead('Autoroles', 'Give roles to members when they join.', 'autoroles'),
    card('Roles for new members',
      a.roles.map((r, i) => h('div', { class: 'row', style: { alignItems: 'end', marginBottom: '10px' } },
        F('Role', select(roleOpts(), r.roleId, v => { r.roleId = v; markDirty(); })),
        F('Delay (minutes, 0 = instant)', num(r.delayMinutes, 0, 10080, v => { r.delayMinutes = v; markDirty(); })),
        h('button', { class: 'btn danger', style: { flex: '0 0 auto' }, onclick: () => { a.roles.splice(i, 1); markDirty(); render(); } }, 'Remove'))),
      h('button', { class: 'btn sm', onclick: () => { if (a.roles.length >= 10) return toast('Maximum 10', true); a.roles.push({ roleId: roleOpts()[0]?.id ?? null, delayMinutes: 0 }); markDirty(); render(); } }, '+ Add role')),
    card('Roles for bots', rolesField(a.botRoleIds, v => { a.botRoleIds = v; markDirty(); })),
    h('p', { class: 'hint' }, 'The bot can only give roles that are below its own highest role.'));
}

function welcomeView() {
  const w = state.d.welcome, ph = h('div', { class: 'hint' }, 'Placeholders: {user} {username} {tag} {server} {membercount}');
  const area = (v, on) => h('textarea', { class: 'in', maxlength: 1500, oninput: e => { on(e.target.value); markDirty(); } }, v);
  return h('div', null, pageHead('Welcome', 'Greet new members and say goodbye — with colours, images and GIFs.', 'welcome'),
    card('👋 Join message', line('Send a message when someone joins', null, sw(w.joinEnabled, v => { w.joinEnabled = v; markDirty(); })),
      F('Channel', select(textOpts(), w.joinChannelId, v => { w.joinChannelId = v; markDirty(); }, 'Choose a channel…')),
      F('Message', area(w.joinMessage, v => w.joinMessage = v)), ph,
      embedFields(w, { embed: 'joinEmbed', color: 'joinColor', title: 'joinTitle', image: 'joinImageUrl', thumb: 'joinThumbnailUrl', footer: 'joinFooter' }),
      w.joinEmbed ? line('Show the member\'s avatar as the thumbnail', 'Used when no custom thumbnail is set.', sw(w.joinShowAvatar, v => { w.joinShowAvatar = v; markDirty(); })) : null),
    card('✉️ Direct message', line('DM new members', null, sw(w.dmEnabled, v => { w.dmEnabled = v; markDirty(); })),
      F('Message', area(w.dmMessage, v => w.dmMessage = v)),
      embedFields(w, { embed: 'dmEmbed', color: 'dmColor', title: 'dmTitle', image: 'dmImageUrl', thumb: null, footer: null })),
    card('🚪 Leave message', line('Send a message when someone leaves', null, sw(w.leaveEnabled, v => { w.leaveEnabled = v; markDirty(); })),
      F('Channel', select(textOpts(), w.leaveChannelId, v => { w.leaveChannelId = v; markDirty(); }, 'Choose a channel…')),
      F('Message', area(w.leaveMessage, v => w.leaveMessage = v)),
      embedFields(w, { embed: 'leaveEmbed', color: 'leaveColor', title: 'leaveTitle', image: 'leaveImageUrl', thumb: null, footer: null })));
}

function loggingView() {
  const l = state.d.logging, evs = D().logEvents;
  return h('div', null, pageHead('Logging', 'Send each kind of event to its own channel.', 'logging'),
    card('Default channel', F('Used for any event without its own channel', select(textOpts(), l.defaultChannelId, v => { l.defaultChannelId = v; markDirty(); }, `Fall back to the mod-log channel${D().settings.logChannelId ? '' : ' (not set)'}`))),
    card('Events', h('table', { class: 'tbl' }, h('tr', null, h('th', null, 'Event'), h('th', null, 'Channel'), h('th', null, 'On')),
      evs.map(e => { const cur = l.events[e.key] ?? { enabled: !e.optIn, channelId: null };
        const set = (k, v) => { l.events[e.key] = { ...cur, [k]: v }; markDirty(); };
        return h('tr', null, h('td', null, e.label), h('td', null, select(textOpts(), cur.channelId, v => set('channelId', v), 'Default channel')), h('td', null, sw(cur.enabled, v => set('enabled', v)))); }))));
}

// Tickets (unchanged feature set)
function ticketPreview() {
  const t = state.d.tickets;
  const list = t.types.map(x => `${x.emoji ? x.emoji + '  ' : ''}${x.label}${x.description ? '  —  ' + x.description : ''}`).join('\n');
  const comp = t.mode === 'select' ? h('div', { class: 'sel' }, 'Select a ticket type…  ▾') : h('div', { class: 'btns' }, t.types.map(x => h('span', { class: 'b ' + x.style }, (x.emoji ? x.emoji + ' ' : '') + x.label)));
  return h('div', { class: 'card preview' }, h('b', null, 'Live preview'), h('div', { class: 'dc', style: { marginTop: '10px' } }, h('div', { class: 'emb', style: t.panelColor ? { borderLeftColor: t.panelColor } : {} }, h('h4', null, '🎫 ' + (t.panelTitle || 'Support Center')), h('p', null, t.panelDesc), h('p', null, list)), comp));
}
const refreshPreview = () => { const old = document.querySelector('.preview'); if (old) old.replaceWith(ticketPreview()); };
function typeCard(x, i) {
  const t = state.d.tickets, open = state.openType === i;
  const upd = (k, v) => { x[k] = v; markDirty(); refreshPreview(); };
  const move = d => { const j = i + d; if (j < 0 || j >= t.types.length) return; [t.types[i], t.types[j]] = [t.types[j], t.types[i]]; state.openType = j; markDirty(); render(); };
  return h('div', { class: 'tcard' }, h('div', { class: 'thead', onclick: () => { state.openType = open ? -1 : i; render(); } },
    h('span', null, open ? '▾' : '▸'), h('span', null, x.emoji || '🎫'), h('b', null, x.label || '(unnamed)'),
    h('button', { class: 'btn sm', onclick: e => { e.stopPropagation(); move(-1); } }, '↑'), h('button', { class: 'btn sm', onclick: e => { e.stopPropagation(); move(1); } }, '↓'),
    h('button', { class: 'btn sm danger', onclick: e => { e.stopPropagation(); if (t.types.length <= 1) return toast('Keep at least one type', true); if (confirm(`Delete "${x.label}"?`)) { t.types.splice(i, 1); state.openType = 0; markDirty(); render(); } } }, 'Delete')),
    open ? h('div', { class: 'tbody' },
      h('div', { class: 'row' }, F('Label', h('input', { class: 'in', maxlength: 80, value: x.label, oninput: e => upd('label', e.target.value) })),
        F('Emoji (unicode or <:name:id>)', h('input', { class: 'in', maxlength: 64, value: x.emoji, oninput: e => upd('emoji', e.target.value) })),
        F('Button colour', select(['Primary', 'Secondary', 'Success', 'Danger'].map(s => ({ id: s, name: s })), x.style, v => upd('style', v || 'Primary')))),
      F('Description (shown on the panel)', h('input', { class: 'in', maxlength: 100, value: x.description, oninput: e => upd('description', e.target.value) })),
      F('Welcome message inside the ticket', h('textarea', { class: 'in', maxlength: 512, oninput: e => upd('welcomeMessage', e.target.value) }, x.welcomeMessage)),
      h('div', { class: 'row' }, F('Staff role for this type', select(roleOpts(), x.staffRoleId, v => upd('staffRoleId', v), 'Use panel default')), F('Category for this type', select(catOpts(), x.categoryId, v => upd('categoryId', v), 'Use panel default')))) : null);
}
function ticketsView() {
  const t = state.d.tickets; const set = (k, v) => { t[k] = v; markDirty(); refreshPreview(); }; let panelCh = t.panelChannelId;
  return h('div', null, pageHead('Tickets', 'Design the panel, add up to 25 ticket types, and give each its own staff role and category.', 'tickets'),
    h('div', { class: 'split' }, h('div', null,
      h('div', { class: 'card', style: { marginBottom: '16px', display: 'grid', gap: '12px' } }, h('b', null, 'Panel'),
        h('div', { class: 'row' }, F('Title', h('input', { class: 'in', maxlength: 100, value: t.panelTitle, oninput: e => set('panelTitle', e.target.value) })),
          F('Layout', select([{ id: 'buttons', name: 'Buttons (up to 25)' }, { id: 'select', name: 'Dropdown menu' }], t.mode, v => set('mode', v))),
          F('Panel colour', colorField(() => t.panelColor, v => set('panelColor', v)))),
        F('Description', h('textarea', { class: 'in', maxlength: 1000, oninput: e => set('panelDesc', e.target.value) }, t.panelDesc)),
        F('Image / GIF URL (optional)', h('input', { class: 'in', value: t.panelGifUrl, placeholder: 'https://…', oninput: e => set('panelGifUrl', e.target.value) })),
        h('div', { class: 'row' }, F('Default staff role', select(roleOpts(), t.staffRoleId, v => set('staffRoleId', v), 'None')), F('Admin role (can always manage)', select(roleOpts(), t.adminRoleId, v => set('adminRoleId', v), 'None'))),
        h('div', { class: 'row' }, F('Default category', select(catOpts(), t.categoryId, v => set('categoryId', v), 'None')), F('Transcript / log channel', select(textOpts(), t.logChannelId, v => set('logChannelId', v), 'None')),
          F('Max open tickets per user', h('input', { class: 'in', type: 'number', min: 1, max: 10, value: t.maxPerUser, oninput: e => set('maxPerUser', +e.target.value || 1) })))),
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' } }, h('b', { style: { flex: 1 } }, `Ticket types (${t.types.length}/${t.maxTypes})`),
        h('button', { class: 'btn sm', onclick: () => { if (t.types.length >= t.maxTypes) return toast('Maximum reached', true); t.types.push({ key: '', label: 'New type', emoji: '', style: 'Primary', description: '', welcomeMessage: '', staffRoleId: null, categoryId: null }); state.openType = t.types.length - 1; markDirty(); render(); } }, '+ Add type')),
      t.types.map(typeCard),
      h('div', { class: 'card', style: { marginTop: '16px' } }, h('b', null, 'Publish panel'),
        h('p', { class: 'sub', style: { margin: '4px 0 10px' } }, t.panelPosted ? 'A panel is live. Posting again replaces it.' : 'Save your changes, then post the panel to a channel.'),
        h('div', { class: 'row', style: { alignItems: 'end' } }, F('Channel', select(textOpts(), panelCh, v => panelCh = v, 'Choose a channel…')),
          h('button', { class: 'btn primary', style: { flex: '0 0 auto' }, onclick: async e => {
            if (state.dirty) return toast('Save your changes first', true); if (!panelCh) return toast('Choose a channel', true);
            e.target.disabled = true; try { await api('POST', `/guilds/${state.gid}/tickets/post`, { channelId: panelCh }); toast('Panel posted!'); await load(); } catch (err) { toast(err.message, true); } e.target.disabled = false;
          } }, t.panelPosted ? 'Update panel' : 'Post panel')))), ticketPreview()));
}

function settingsView() {
  const s = state.d.settings;
  return h('div', null, pageHead('Settings', 'General bot configuration for this server.'),
    card('General', h('div', { class: 'row' }, F('Command prefix', text(s.prefix, v => { s.prefix = v; markDirty(); }, { maxlength: 5 })),
      F('Bot nickname', text(state.d.nickname, v => { state.d.nickname = v; markDirty(); }, { maxlength: 32, placeholder: 'Leave empty to reset' })))),
    card('Manager roles', h('p', { class: 'hint', style: { marginTop: 0 } }, 'Members with these roles can open this dashboard, change every setting and use every command. Only give them to people you trust.'),
      s.canEditManagers ? rolesField(s.managerRoleIds, v => { s.managerRoleIds = v; markDirty(); }) : h('div', { class: 'hint' }, 'Only the server owner or an Administrator can change Manager roles.' + (s.managerRoleIds.length ? ` Current: ${s.managerRoleIds.map(id => roleById(id)?.name ?? id).join(', ')}` : ''))));
}

function antiraidView() {
  const a = state.d.antiraid, A = (id, name) => ({ id, name });
  const act = [A('alert', '🔔 Alert only'), A('kick', '👢 Kick'), A('ban', '🔨 Ban')], act2 = [A('kick', '👢 Kick'), A('ban', '🔨 Ban')];
  return h('div', null, pageHead('Anti-Raid', 'Stop join floods and suspicious brand-new accounts before they reach your members.', 'antiraid'),
    card('🌊 Join flood detection', line('Detect raids', 'Triggers when too many people join in a short time.', sw(a.rate.enabled, v => { a.rate.enabled = v; markDirty(); })),
      h('div', { class: 'row' }, F('Joins', num(a.rate.joins, 2, 50, v => { a.rate.joins = v; markDirty(); })), F('Within (seconds)', num(a.rate.seconds, 2, 120, v => { a.rate.seconds = v; markDirty(); })),
        F('Raid mode lasts (minutes)', num(a.rate.raidMinutes, 1, 120, v => { a.rate.raidMinutes = v; markDirty(); })),
        F('Action on joiners during a raid', select(act, a.rate.action, v => { a.rate.action = v || 'alert'; markDirty(); })))),
    card('🆕 New accounts', line('Block very new accounts', 'Remove accounts younger than N days.', sw(a.accountAge.enabled, v => { a.accountAge.enabled = v; markDirty(); })),
      h('div', { class: 'row' }, F('Minimum account age (days)', num(a.accountAge.days, 1, 365, v => { a.accountAge.days = v; markDirty(); })), F('Action', select(act2, a.accountAge.action, v => { a.accountAge.action = v || 'kick'; markDirty(); }))),
      line('Block default-avatar accounts', 'Accounts that never set a profile picture.', sw(a.noAvatar.enabled, v => { a.noAvatar.enabled = v; markDirty(); })),
      F('Action', select(act2, a.noAvatar.action, v => { a.noAvatar.action = v || 'kick'; markDirty(); }))),
    card('📣 Alerts', F('Send raid alerts to', select(textOpts(), a.alertChannelId, v => { a.alertChannelId = v; markDirty(); }, 'Use the Logging channel')),
      h('p', { class: 'hint' }, 'The bot needs Kick/Ban permission and a role above the members it removes. Bots and the server owner are never touched.')));
}

function customcmdsView() {
  const c = state.d.customcmds, prefix = state.d.settings.prefix || '!';
  return h('div', null, pageHead('Custom Commands', `Make your own prefix commands (${prefix}name) with a custom reply — text or a coloured embed with an image.`, 'customcmds'),
    h('div', { class: 'notice' }, '💡', h('span', { class: 'grow' }, 'Placeholders: ', h('code', null, '{user} {username} {tag} {server} {membercount} {channel} {args}'))),
    c.commands.map((x, i) => h('div', { class: 'card section' },
      h('div', { class: 'row', style: { alignItems: 'end' } },
        F(`Command name  (used as ${prefix}${x.name || 'name'})`, h('input', { class: 'in', maxlength: 20, value: x.name, oninput: e => { x.name = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''); markDirty(); } })),
        h('button', { class: 'btn danger', style: { flex: '0 0 auto' }, onclick: () => { c.commands.splice(i, 1); markDirty(); render(); } }, '🗑️ Delete')),
      F('Reply', h('textarea', { class: 'in', maxlength: 1500, placeholder: 'Welcome {user}! Please read the rules.', oninput: e => { x.response = e.target.value; markDirty(); } }, x.response)),
      embedFields(x))),
    h('button', { class: 'btn', onclick: () => { if (c.commands.length >= 50) return toast('Maximum 50 commands', true); c.commands.push({ name: '', response: '', embed: false, color: null, title: '', imageUrl: null, thumbnailUrl: null, footer: '' }); markDirty(); render(); } }, '➕ Add command'),
    h('p', { class: 'hint' }, 'Names that match a built-in command are rejected when you save. Mentions like @everyone in replies never ping. Images must be https links.'));
}

function autoresponderView() {
  const a = state.d.autoresponder;
  const MATCHES = [{ id: 'contains', name: 'Message contains the trigger' }, { id: 'word', name: 'Trigger appears as a whole word' }, { id: 'exact', name: 'Message is exactly the trigger' }, { id: 'startswith', name: 'Message starts with the trigger' }];
  return h('div', null, pageHead('Auto Responder', 'Reply automatically when a message matches a trigger — with text or a coloured embed and image.', 'autoresponder'),
    h('div', { class: 'notice' }, '💡', h('span', { class: 'grow' }, 'Placeholders: ', h('code', null, '{user} {username} {tag} {server} {membercount} {channel}'), '. Only the first matching rule replies, and each rule has its own cooldown.')),
    card('🚫 Ignore', F('Ignored roles', rolesField(a.ignoredRoleIds, v => { a.ignoredRoleIds = v; markDirty(); })), F('Ignored channels', chansField(a.ignoredChannelIds, v => { a.ignoredChannelIds = v; markDirty(); }))),
    a.rules.map((r, i) => h('div', { class: 'card section' },
      h('div', { class: 'row', style: { alignItems: 'end' } },
        F('Trigger', text(r.trigger, v => { r.trigger = v; markDirty(); }, { maxlength: 100, placeholder: 'e.g. hello' })),
        F('Match type', select(MATCHES, r.match, v => { r.match = v || 'contains'; markDirty(); })),
        F('Cooldown (seconds)', num(r.cooldown, 0, 3600, v => { r.cooldown = v; markDirty(); })),
        h('button', { class: 'btn danger', style: { flex: '0 0 auto' }, onclick: () => { a.rules.splice(i, 1); markDirty(); render(); } }, '🗑️ Delete')),
      F('Only in these channels (empty = everywhere)', chansField(r.channelIds ?? [], v => { r.channelIds = v; markDirty(); })),
      F('Reply', h('textarea', { class: 'in', maxlength: 1500, placeholder: 'Hey {user}, welcome!', oninput: e => { r.response = e.target.value; markDirty(); } }, r.response)),
      embedFields(r))),
    h('button', { class: 'btn', onclick: () => { if (a.rules.length >= 50) return toast('Maximum 50 rules', true); a.rules.push({ trigger: '', match: 'contains', response: '', cooldown: 10, channelIds: [], embed: false, color: null, title: '', imageUrl: null, thumbnailUrl: null, footer: '' }); markDirty(); render(); } }, '➕ Add rule'));
}

function giveawaysView() {
  const g = state.d.giveaways;
  return h('div', null, pageHead('Giveaways', 'Who can run giveaways, where they are logged, and the bonus-entry roles.', 'giveaways'),
    h('div', { class: 'notice' }, '🎲', h('span', { class: 'grow' }, 'Winners are always picked ', h('b', null, 'randomly'), ' from valid entries (bonus roles only add extra entries). Start giveaways with ', h('code', null, '/gstart'), ' or ', h('code', null, '/gdrop'), '.')),
    card('🧑‍⚖️ Access', h('div', { class: 'row' },
      F('Giveaway manager role', select(roleOpts(), g.gwyManagerRoleId, v => { g.gwyManagerRoleId = v; markDirty(); }, 'None — admins / mod role only'), 'Members with this role can run giveaway commands.'),
      F('Excluded role (can never enter)', select(roleOpts(), g.gwyBlacklistRoleId, v => { g.gwyBlacklistRoleId = v; markDirty(); }, 'None')),
      F('Giveaway log channel', select(textOpts(), g.gwyLogChannelId, v => { g.gwyLogChannelId = v; markDirty(); }, 'None')))),
    card('⭐ Bonus entries', line('Enable bonus-entry roles', 'Members with a bonus role get extra entries (only their single highest bonus counts).', sw(g.gwyBonusEnabled, v => { g.gwyBonusEnabled = v; markDirty(); })),
      g.gwyRoles.map((r, i) => h('div', { class: 'row', style: { alignItems: 'end', marginBottom: '10px' } },
        F('Role', select(roleOpts(), r.roleId, v => { r.roleId = v; markDirty(); })),
        F('Entries', num(r.entries, 1, 100, v => { r.entries = v; markDirty(); })),
        F('Label (optional)', text(r.label, v => { r.label = v; markDirty(); }, { maxlength: 30, placeholder: 'e.g. Booster' })),
        h('button', { class: 'btn danger', style: { flex: '0 0 auto' }, onclick: () => { g.gwyRoles.splice(i, 1); markDirty(); render(); } }, '🗑️'))),
      h('button', { class: 'btn sm', onclick: () => { if (g.gwyRoles.length >= 25) return toast('Maximum 25', true); g.gwyRoles.push({ roleId: roleOpts()[0]?.id ?? null, entries: 2, label: '' }); markDirty(); render(); } }, '➕ Add bonus role')));
}

function msgcounterView() {
  const m = state.d.msgcounter;
  return h('div', null, pageHead('Message Counter', 'Counts clean messages with at least 3 words in the channels you pick — spam and repeats are ignored.', 'msgcounter'),
    card('📍 Counting channels', h('p', { class: 'hint', style: { marginTop: 0 } }, 'The counter only runs in these channels. See the boards with /msg and /msglb.'),
      chansField(m.msgChannelIds, v => { m.msgChannelIds = v; markDirty(); })),
    h('p', { class: 'hint' }, 'Admins can correct counts with /msgincrease and /msgdecrease. The daily board resets at 12:00 AM IST.'));
}

// ── saving ──────────────────────────────────────────────────────────────────
function renderSavebar() {
  const bar = document.getElementById('savebar'); if (!bar) return; bar.replaceChildren();
  if (!state.dirty) return;
  bar.append(h('div', { class: 'savebar' }, h('span', { class: 'msg' }, '✏️ You have unsaved changes'),
    h('button', { class: 'btn', onclick: () => { state.dirty = false; resetDrafts(); render(); } }, '↩️ Reset'), h('button', { class: 'btn primary', onclick: save }, '💾 Save changes')));
}
async function save() {
  const g = state.gid, tab = state.tab, d = state.d;
  try {
    if (tab === 'permissions') await api('PUT', `/guilds/${g}/permissions`, { commandPerms: d.perms });
    else if (tab === 'tickets') { const { panelPosted, maxTypes, ...body } = d.tickets; await api('PUT', `/guilds/${g}/tickets`, body); }
    else if (tab === 'giveaways') await api('PUT', `/guilds/${g}/giveaways`, d.giveaways);
    else if (tab === 'msgcounter') await api('PUT', `/guilds/${g}/msgcounter`, d.msgcounter);
    else if (tab === 'commands') await api('PUT', `/guilds/${g}/commands`, { commandSettings: Object.fromEntries(Object.entries(d.commands).map(([k, v]) => [k, { ...v, enabled: v.enabled === false ? false : true }])) });
    else if (tab === 'settings') {
      const { prefix, managerRoleIds, canEditManagers } = d.settings; const body = { prefix };
      if (canEditManagers) body.managerRoleIds = managerRoleIds;
      if (d.nickname !== D().guild.nickname) body.nickname = d.nickname;
      await api('PUT', `/guilds/${g}/settings`, body);
    } else if (tab === 'moderation') {
      await api('PUT', `/guilds/${g}/section/moderation`, d.moderation);
      const { muteRoleId, modRoleId, logChannelId } = d.settings; await api('PUT', `/guilds/${g}/settings`, { muteRoleId, modRoleId, logChannelId });
    } else if (['automod', 'autoroles', 'welcome', 'logging', 'antiraid', 'customcmds', 'autoresponder'].includes(tab)) await api('PUT', `/guilds/${g}/section/${tab}`, d[tab]);
    state.dirty = false; toast('Saved!'); await load();
  } catch (err) { toast(err.message, true); }
}

// ── live sync (Server-Sent Events) ─────────────────────────────────────────
let es = null;
function closeLive() { if (es) { es.close(); es = null; } state.live = false; }
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
async function softRefresh() {                      // roles/channels changed in Discord → refresh pickers, keep user's edits
  try {
    state.data = await api('GET', `/guilds/${state.gid}`);
    if (!state.dirty) resetDrafts();
    if (!typing()) render();
  } catch { /* ignore */ }
}
function onRemoteChange(by) {
  if (state.dirty) { state.stale = by || 'Someone'; render(); return; }
  load().then(() => toast(`🔄 ${by || 'Someone'} updated settings`)).catch(() => {});
}
function connectLive() {
  closeLive();
  const gid = state.gid; if (!gid) return;
  es = new EventSource(`/api/guilds/${gid}/events?t=${TAB}`);
  es.onopen = () => { state.live = true; document.querySelector('.live')?.classList.add('on'); const l = document.querySelector('.live'); if (l) l.lastChild.textContent = 'Live'; };
  es.onerror = () => {
    state.live = false; const l = document.querySelector('.live'); if (l) { l.classList.remove('on'); l.lastChild.textContent = 'Reconnecting…'; }
    if (es && es.readyState === 2) api('GET', '/me').then(() => setTimeout(connectLive, 2000)).catch(() => {});   // closed by server: re-auth check
  };
  const handle = e => { let by = null; try { by = JSON.parse(e.data).by; } catch {} onRemoteChange(by); };
  es.addEventListener('config', handle); es.addEventListener('tickets', handle);
  es.addEventListener('discord', softRefresh);
  es.addEventListener('revoked', () => { closeLive(); toast('Your access was revoked or has ended', true); state.me = null; state.gid = null; render(); });
}

// ── routing ─────────────────────────────────────────────────────────────────
async function load(keepDraft) {
  const keep = keepDraft && state.dirty ? state.d : null;
  state.data = await api('GET', `/guilds/${state.gid}`); resetDrafts(); if (keep) state.d = keep; render();
}
async function openGuild(id) {
  state.gid = id; state.tab = 'overview'; state.dirty = false; state.openType = 0; state.openCmd = null; state.stale = null; state.data = null; state.loading = true; render();
  try { await load(); connectLive(); } catch (e) { toast(e.message, true); state.gid = null; closeLive(); }
  state.loading = false; render();
}
function render() {
  $app.replaceChildren();
  if (!state.me) return void $app.append(loginView());
  if (state.gid && !state.data) return void $app.append(h('div', { class: 'center' }, h('div', { style: { width: 'min(560px,100%)' } }, h('div', { class: 'skel' }), h('div', { class: 'skel' }), h('div', { class: 'skel' }))));
  if (!state.gid || !state.data) return void $app.append(pickerView());
  const views = { overview: overviewView, modules: modulesView, commands: commandsView, moderation: moderationView, permissions: permissionsView, automod: automodView, autoroles: autorolesView, welcome: welcomeView, logging: loggingView, tickets: ticketsView, antiraid: antiraidView, autoresponder: autoresponderView, giveaways: giveawaysView, msgcounter: msgcounterView, customcmds: customcmdsView, settings: settingsView };
  $app.append(shellView(views[state.tab]())); renderSavebar();
}
window.addEventListener('beforeunload', e => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });
// Deep link: /?g=<guildId> (from the /dashboard command). Survives the Discord login round-trip via sessionStorage.
(function captureDeepLink() {
  try {
    const g = new URLSearchParams(location.search).get('g');
    if (g && /^\d{17,20}$/.test(g)) { sessionStorage.setItem('g', g); history.replaceState(null, '', '/'); }
  } catch { /* storage blocked — just open the picker */ }
})();
async function afterLogin() {
  render();
  try {
    const want = sessionStorage.getItem('g');
    if (want && state.me?.guilds.some(x => x.id === want)) { sessionStorage.removeItem('g'); await openGuild(want); }
  } catch { /* ignore */ }
}
(async () => { try { state.me = await api('GET', '/me'); } catch { state.me = null; } afterLogin(); })();
