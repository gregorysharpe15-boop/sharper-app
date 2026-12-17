/* Sharper Training app v1 — coach + client */
const { url: SUPABASE_URL, publicKey: SUPABASE_PUBLIC } = window.SHARPER_CONFIG; // public client key, see config.js
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLIC, { auth: { persistSession: true, autoRefreshToken: true } });

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uuid = () => crypto.randomUUID();
const fmtDate = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
let me = null; // profile
const APP_URL = location.origin + location.pathname.replace(/index\.html$/, '');

function toast(msg, ms = 2600) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}

/* ---------- Offline-safe writes ---------- */
const Q = {
  key: 'sharper_queue',
  load() { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch { return []; } },
  save(q) { try { localStorage.setItem(this.key, JSON.stringify(q)); } catch {} },
  async upsert(table, row, onConflict) {
    const q = this.load(); q.push({ table, row, onConflict }); this.save(q);
    await this.flush();
  },
  async flush() {
    let q = this.load(); if (!q.length) return;
    if (!navigator.onLine) { showOffline(); return; }
    const left = [];
    for (const job of q) {
      const { error } = await sb.from(job.table).upsert(job.row, job.onConflict ? { onConflict: job.onConflict } : undefined);
      if (error) { left.push(job); if (!navigator.onLine || /fetch|network/i.test(error.message)) { showOffline(); } else console.warn(error); }
    }
    this.save(left); showOffline();
  }
};
function showOffline() { $('#offline').classList.toggle('hidden', navigator.onLine && !Q.load().length); }
addEventListener('online', () => Q.flush());
addEventListener('offline', showOffline);

/* ---------- Sound, vibration, screen awake ---------- */
let actx;
function beep(freq = 880, dur = 0.15, vol = 0.6) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square'; o.frequency.value = freq; g.gain.value = vol;
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch {}
}
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (Rest.end || Ivl.running || Workout.session)) keepAwake(true); });

/* ---------- Rest timer (starts by itself when a set is ticked) ---------- */
const Rest = {
  end: 0, total: 0, iv: null, lastBeep: null,
  start(sec, next) {
    if (!sec) return;
    this.total = sec; this.end = Date.now() + sec * 1000; this.lastBeep = null;
    $('#restNext').textContent = next ? 'Next: ' + next : '';
    $('#rest').classList.add('show'); keepAwake(true); beep(660, .08, .3);
    clearInterval(this.iv); this.iv = setInterval(() => this.tick(), 100); this.tick();
  },
  add(s) { this.end += s * 1000; this.total = Math.max(this.total + s, 1); this.tick(); },
  tick() {
    const left = (this.end - Date.now()) / 1000;
    $('#restNum').textContent = fmtTime(left);
    $('#restArc').setAttribute('stroke-dashoffset', String(282.7 * (1 - Math.max(0, left) / this.total)));
    $('#restArc').setAttribute('stroke', left <= 10 ? '#CD9A63' : '#6FA3B3');
    const whole = Math.ceil(left);
    if (whole <= 3 && whole >= 1 && this.lastBeep !== whole) { this.lastBeep = whole; beep(880, .12); buzz(80); }
    if (left <= 0) { beep(1320, .5, .8); buzz([300, 100, 300]); this.stop(); toast('Rest done. Next set, mate.'); }
  },
  stop() { clearInterval(this.iv); this.end = 0; $('#rest').classList.remove('show'); }
};

/* ---------- Navigation ---------- */
const icons = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v16H4z"/><path d="M8 12l3 3 5-6"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.2 2.6 3.5 5.5"/></svg>',
  feed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  prog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  lib: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 4h3v16H6zM11 4h3v16h-3zM16 5l3 .8-3.6 14.4-3-.8"/></svg>'
};
function setNav(items, active) {
  const nav = $('#nav');
  if (!items) { nav.classList.add('hidden'); document.body.classList.add('noNav'); return; }
  document.body.classList.remove('noNav'); nav.classList.remove('hidden');
  nav.innerHTML = items.map(([k, label, fn]) => `<button class="${k === active ? 'on' : ''}" data-k="${k}">${icons[k]}${label}</button>`).join('');
  nav.querySelectorAll('button').forEach((b, i) => b.onclick = () => items[i][2]());
}
const header = (right = '') => `<header class="top"><img src="assets/sharper-training-logo-horizontal-dark.svg" alt="Sharper Training">${right}</header>`;

/* ---------- Auth ---------- */
function renderLogin(mode = 'in') {
  setNav(null);
  app.innerHTML = `<div class="login">
    <img src="assets/sharper-training-logo-stacked-dark.svg" alt="Sharper Training">
    <h2 style="text-align:center">${mode === 'in' ? 'Sign in' : 'Create your login'}</h2>
    <p class="muted" style="text-align:center;margin-top:0">${mode === 'in' ? 'Stronger body. Quieter head.' : 'Use the email Greg invited. Pick a password you\u2019ll remember.'}</p>
    <form id="f">
      <label>Email</label><input name="email" type="email" autocomplete="email" required>
      <label>Password</label><input name="pw" type="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" minlength="8" required>
      <div id="err" class="muted" style="color:var(--bad);min-height:1.4em;margin-top:8px"></div>
      <button type="submit">${mode === 'in' ? 'Sign in' : 'Create login'}</button>
    </form>
    <button class="link" style="margin:16px auto 0;display:block" id="sw">${mode === 'in' ? 'First time? Create your login' : 'Already set up? Sign in'}</button>
  </div>`;
  $('#sw').onclick = () => renderLogin(mode === 'in' ? 'up' : 'in');
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const email = e.target.email.value.trim().toLowerCase(), password = e.target.pw.value;
    const btn = e.target.querySelector('button'); btn.disabled = true; $('#err').textContent = '';
    const { error } = mode === 'in' ? await sb.auth.signInWithPassword({ email, password }) : await sb.auth.signUp({ email, password });
    btn.disabled = false;
    if (error) {
      $('#err').textContent = /invited|Database error/i.test(error.message) ? 'That email hasn\u2019t been invited yet. Ask Greg to add you.'
        : /Invalid login/i.test(error.message) ? 'Email or password not right. Try again.' : error.message;
      return;
    }
    boot();
  };
}

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return renderLogin();
  const { data, error } = await sb.from('profiles').select('*').eq('id', session.user.id).single();
  if (error || !data) { await sb.auth.signOut(); return renderLogin(); }
  me = data; Q.flush();
  if (me.role === 'coach') Coach.home(); else Client.home();
}
async function signOut() { await sb.auth.signOut(); me = null; renderLogin(); }

/* ================= CLIENT ================= */
const clientNav = a => setNav([['home', 'Training', () => Client.home()], ['timer', 'Timer', () => Ivl.render()], ['check', 'Check-in', () => Client.checkin()]], a);
const weekStart = () => { const d = new Date(); const day = (d.getDay() + 6) % 7; d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - day); return d; };
const Client = {
  async home() {
    clientNav('home');
    const resume = Workout.loadState();
    app.innerHTML = header('<button class="link" onclick="signOut()">Sign out</button>') + `<main>
      <p class="sub">Your training</p><h1>Hi ${esc((me.full_name || '').split(' ')[0] || 'mate')}</h1>
      ${resume ? `<div class="card tap" id="resume"><span class="pill copper">In progress</span><h3 style="margin-top:8px">${esc(resume.title)}</h3><p class="muted" style="margin:0">Tap to carry on where you left off</p></div>` : ''}
      <div id="week"></div><div id="ciDue"></div><div id="list"><p class="muted">Loading\u2026</p></div><div id="replies"></div></main>`;
    if (resume) $('#resume').onclick = () => Workout.open(resume.workoutId, resume.sessionId);
    const ws0 = weekStart().toISOString(), weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const [{ data: progs }, { data: ws }, { data: ss }, { data: wk }, { data: lastCi }] = await Promise.all([
      sb.from('programs').select('id,title,notes').eq('client_id', me.id).eq('archived', false).order('created_at', { ascending: false }).limit(1),
      sb.from('workouts').select('id,title,notes,program_id,workout_items(count)').eq('client_id', me.id).eq('archived', false).order('position'),
      sb.from('sessions').select('id,workout_title,completed_at,coach_reply').eq('client_id', me.id).not('completed_at', 'is', null).order('completed_at', { ascending: false }).limit(5),
      sb.from('sessions').select('id').eq('client_id', me.id).not('completed_at', 'is', null).gte('completed_at', ws0),
      sb.from('checkins').select('created_at').eq('client_id', me.id).gte('created_at', weekAgo).limit(1)
    ]);
    const prog = progs && progs[0];
    const done = (wk || []).length, target = Math.max(1, (ws || []).length);
    $('#week').innerHTML = `<div class="card"><div class="row between"><div><p class="sub" style="margin:0">This week</p><h2 style="margin:4px 0 0">${done} session${done === 1 ? '' : 's'} done</h2></div><div class="dots">${Array.from({ length: Math.min(target, 7) }, (_, i) => `<span class="${i < done ? 'on' : ''}"></span>`).join('')}</div></div></div>`;
    if (!lastCi || !lastCi.length) { $('#ciDue').innerHTML = `<div class="card tap" id="ciGo" style="border-left:4px solid var(--copper)"><h3>Your 2-minute check-in</h3><p class="muted" style="margin:0">Tell Greg how the week went. Eight quick taps.</p></div>`; $('#ciGo').onclick = () => Client.checkin(); }
    $('#list').innerHTML = (prog ? `<p class="sub" style="margin-top:8px">Your programme</p><h2 style="margin-bottom:4px">${esc(prog.title)}</h2>${prog.notes ? `<p class="muted" style="margin-top:0">${esc(prog.notes)}</p>` : ''}` : '')
      + (ws && ws.length ? ws.map(w => `<div class="card tap" data-id="${w.id}"><div class="row between"><h3>${esc(w.title)}</h3><span class="pill">${w.workout_items?.[0]?.count || 0} exercises</span></div>${w.notes ? `<p class="muted" style="margin:6px 0 0">${esc(w.notes)}</p>` : ''}</div>`).join('')
      : `<div class="card"><h3>Your programme is on its way</h3><p class="muted" style="margin:0">Greg will load your workouts here. You'll see them as soon as they're ready.</p></div>`);
    $('#list').querySelectorAll('[data-id]').forEach(c => c.onclick = () => Workout.open(c.dataset.id));
    if (ss && ss.length) $('#replies').innerHTML = `<p class="sub" style="margin-top:20px">Recent sessions</p>` + ss.map(s => `<div class="card"><div class="row between"><h3>${esc(s.workout_title)}</h3><span class="muted">${fmtDate(s.completed_at)}</span></div>${s.coach_reply ? `<p style="margin:8px 0 0"><span class="pill copper">Greg</span> ${esc(s.coach_reply)}</p>` : '<p class="muted" style="margin:6px 0 0">Greg will reply soon</p>'}</div>`).join('');
  },
  async checkin() {
    clientNav('check');
    const vals = { sleep: null, energy: null, stress: null, mood: null, nutrition: null };
    const { data: wk } = await sb.from('sessions').select('id').eq('client_id', me.id).not('completed_at', 'is', null).gte('completed_at', new Date(Date.now() - 7 * 864e5).toISOString());
    const auto = (wk || []).length;
    const scale = (k, lo, hi) => `<div class="scale5" data-k="${k}">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n * 2}">${n}</button>`).join('')}</div><div class="row between muted" style="font-size:.72rem;margin-top:2px"><span>${lo}</span><span>${hi}</span></div>`;
    app.innerHTML = header() + `<main><p class="sub">Weekly check-in \u00b7 2 minutes</p><h1>How's the week been?</h1>
      <form id="ci" class="card">
        <label style="margin-top:0">1. Sleep</label>${scale('sleep', 'Rubbish', 'Brilliant')}
        <label>2. Energy</label>${scale('energy', 'Flat', 'Flying')}
        <label>3. Stress</label>${scale('stress', 'Calm', 'Through the roof')}
        <label>4. Mood</label>${scale('mood', 'Low', 'Great')}
        <label>5. Eating to plan</label>${scale('nutrition', 'Off track', 'Spot on')}
        <label>6. Sessions done this week</label><input name="s" type="number" inputmode="numeric" min="0" max="14" value="${auto}">
        <label>7. One win from this week</label><input name="win" placeholder="e.g. Slept 7 hours three nights running">
        <label>8. Anything Greg should know? <span style="font-weight:400">(optional)</span></label><textarea name="note" placeholder="Niggles, travel, a tough week at work\u2026"></textarea>
        <label>Bodyweight in kg <span style="font-weight:400">(optional)</span></label><input name="w" type="number" step="0.1" inputmode="decimal">
        <button type="submit" style="margin-top:14px">Send to Greg</button>
      </form><div id="past"></div></main>`;
    app.querySelectorAll('.scale5').forEach(s => s.querySelectorAll('button').forEach(b => b.onclick = () => {
      s.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); vals[s.dataset.k] = +b.dataset.n;
    }));
    $('#ci').onsubmit = async e => {
      e.preventDefault();
      if (Object.values(vals).some(v => v === null)) return toast('Tap a number for each of the first five, mate');
      await Q.upsert('checkins', { id: uuid(), client_id: me.id, weight_kg: e.target.w.value ? +e.target.w.value : null, ...vals, sessions_done: +e.target.s.value || 0, win: e.target.win.value.trim() || null, note: e.target.note.value.trim() || null });
      toast('Check-in sent. Nice one.'); Client.home();
    };
    const { data } = await sb.from('checkins').select('*').eq('client_id', me.id).order('created_at', { ascending: false }).limit(4);
    if (data && data.length) $('#past').innerHTML = '<p class="sub">Last check-ins</p>' + data.map(c => `<div class="card"><div class="row between"><b>${fmtDate(c.created_at)}</b><span class="muted">${c.weight_kg ? c.weight_kg + ' kg' : ''}</span></div>${ciSummary(c)}${c.coach_reply ? `<p style="margin:6px 0 0"><span class="pill copper">Greg</span> ${esc(c.coach_reply)}</p>` : ''}</div>`).join('');
  }
};
const five = v => v == null ? '\u2013' : Math.round(v / 2);
function ciSummary(c) {
  return `<p class="muted" style="margin:4px 0">Sleep ${five(c.sleep)}/5 \u00b7 Energy ${five(c.energy)}/5 \u00b7 Stress ${five(c.stress)}/5${c.mood != null ? ` \u00b7 Mood ${five(c.mood)}/5` : ''}${c.nutrition != null ? ` \u00b7 Eating ${five(c.nutrition)}/5` : ''}${c.sessions_done != null ? ` \u00b7 ${c.sessions_done} sessions` : ''}</p>${c.win ? `<p style="margin:4px 0"><b>Win:</b> ${esc(c.win)}</p>` : ''}${c.note ? `<p style="margin:4px 0">${esc(c.note)}</p>` : ''}`;
}

/* ---------- Workout logging ---------- */
const Workout = {
  session: null, items: [], workout: null,
  stateKey: 'sharper_active',
  loadState() { try { return JSON.parse(localStorage.getItem(this.stateKey)); } catch { return null; } },
  saveState() { try { localStorage.setItem(this.stateKey, JSON.stringify({ workoutId: this.workout.id, sessionId: this.session, title: this.workout.title, logs: this.logs })); } catch {} },
  clearState() { try { localStorage.removeItem(this.stateKey); } catch {} },
  async open(workoutId, resumeSession) {
    setNav(null);
    app.innerHTML = '<main style="padding-top:24px"><p class="muted">Loading workout\u2026</p></main>';
    const { data: w } = await sb.from('workouts').select('*, workout_items(*, exercises(video_url,cues,image_url,image_url_2,instructions))').eq('id', workoutId).single();
    if (!w) { toast('Couldn\u2019t load that workout. Check your signal.'); return Client.home(); }
    this.workout = w; this.items = (w.workout_items || []).sort((a, b) => a.position - b.position);
    const st = this.loadState();
    this.session = resumeSession || null;
    this.logs = st && st.sessionId === resumeSession ? (st.logs || {}) : {};
    // last time's numbers
    this.prev = {};
    const ids = this.items.map(i => i.id);
    if (ids.length) {
      const { data: pl } = await sb.from('set_logs').select('workout_item_id,set_no,weight,reps,session_id,logged_at').eq('client_id', me.id).in('workout_item_id', ids).order('logged_at', { ascending: false }).limit(400);
      (pl || []).forEach(l => { if (l.session_id === this.session) return; const k = l.workout_item_id + ':' + l.set_no; if (!this.prev[k]) this.prev[k] = l; });
    }
    this.render();
  },
  render() {
    const w = this.workout;
    app.innerHTML = `<header class="top"><button class="link" id="back">\u2190 Back</button><span class="pill copper">${this.session ? 'Live' : 'Ready'}</span></header><main>
      <p class="sub">Workout</p><h1>${esc(w.title)}</h1>${w.notes ? `<p class="muted">${esc(w.notes)}</p>` : ''}
      ${this.session ? '' : '<button id="go" style="margin-bottom:16px">Start workout</button>'}
      <div id="exs">${this.items.map((it, idx) => this.exHtml(it, idx)).join('')}</div>
      ${this.session ? `<div class="card"><label style="margin-top:0">How did it feel? (Greg sees this)</label><textarea id="cmt" placeholder="Energy, anything that hurt, what felt strong\u2026"></textarea><button id="fin" style="margin-top:12px">Finish workout</button></div>` : ''}
    </main>`;
    $('#back').onclick = () => Client.home();
    if ($('#go')) $('#go').onclick = () => this.start();
    if ($('#fin')) $('#fin').onclick = () => this.finish();
    app.querySelectorAll('.set').forEach(row => {
      const k = row.dataset.k;
      row.querySelectorAll('input').forEach(inp => inp.onchange = () => { const L = this.logs[k] || {}; L[inp.name] = inp.value; this.logs[k] = L; this.saveState(); });
      row.querySelector('.tick').onclick = () => this.tick(row);
    });
    app.querySelectorAll('.exhead.tap').forEach(h => h.onclick = () => {
      if (h.dataset.vid) return window.open(h.dataset.vid, '_blank', 'noopener');
      const d = h.parentElement.querySelector('details.howto'); if (d) { d.open = !d.open; if (d.open) d.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    });
  },
  exHtml(it, idx) {
    const vid = it.exercises?.video_url;
    const ex = it.exercises || {};
    const rows = [];
    for (let s = 1; s <= (it.sets || 1); s++) {
      const k = it.id + ':' + s, L = this.logs[k] || {}, P = this.prev[k];
      const wv = L.weight ?? (P?.weight ?? ''), rv = L.reps ?? (P?.reps ?? (String(it.reps || '').match(/^\d+$/) ? it.reps : ''));
      rows.push(`<div class="set ${L.done ? 'done' : ''}" data-k="${k}" data-item="${it.id}" data-set="${s}" data-idx="${idx}">
        <div class="n">${s}</div>
        <input name="weight" inputmode="decimal" placeholder="kg" value="${esc(wv)}" ${this.session ? '' : 'disabled'}>
        <input name="reps" inputmode="numeric" placeholder="reps" value="${esc(rv)}" ${this.session ? '' : 'disabled'}>
        <button class="tick" aria-label="Set done" ${this.session ? '' : 'disabled'}>\u2713</button></div>
        ${P ? `<div class="prev" style="display:grid;grid-template-columns:34px 1fr 1fr 56px;gap:8px"><span></span><span style="grid-column:2/4">Last time: ${P.weight ?? '\u2013'} kg \u00d7 ${P.reps ?? '\u2013'}</span></div>` : ''}`);
    }
    const how = ex.image_url || ex.instructions;
    return `<div class="ex"><div class="row between exhead${vid || how ? ' tap' : ''}" data-vid="${esc(vid || '')}"><h3>${it.superset ? `<span class="pill copper">${esc(it.superset)}</span> ` : ''}${esc(it.exercise_name)}</h3>${vid ? '<span class="pill">\u25b6 Demo</span>' : how ? '<span class="pill">How to</span>' : ''}</div>
      <div class="exmeta">${it.sets} \u00d7 ${esc(it.reps)}${it.tempo ? ' \u00b7 tempo ' + esc(it.tempo) : ''}${it.rest_sec ? ' \u00b7 rest ' + fmtTime(it.rest_sec) : ''}</div>
      ${it.notes || ex.cues ? `<p class="muted" style="margin:-4px 0 10px">${esc(it.notes || ex.cues)}</p>` : ''}
      ${ex.image_url || ex.instructions ? `<details class="howto"><summary>How to do it</summary>${ex.image_url ? `<img class="exphoto" src="${esc(ex.image_url)}" data-a="${esc(ex.image_url)}" data-b="${esc(ex.image_url_2 || ex.image_url)}" alt="${esc(it.exercise_name)}" loading="lazy" onclick="this.src=this.src===this.dataset.a?this.dataset.b:this.dataset.a"><p class="muted" style="font-size:.75rem;margin:4px 0 8px">Tap the photo to see start and finish</p>` : ''}${ex.instructions ? `<ol class="steps">${ex.instructions.split('\n').map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}</details>` : ''}
      <div class="sethead"><span>Set</span><span>kg</span><span>Reps</span><span></span></div>${rows.join('')}</div>`;
  },
  async start() {
    this.session = uuid(); this.logs = {};
    beep(660, .05, .01); // unlock sound on iPhone
    await Q.upsert('sessions', { id: this.session, workout_id: this.workout.id, client_id: me.id, workout_title: this.workout.title });
    this.saveState(); keepAwake(true); this.render();
  },
  async tick(row) {
    const k = row.dataset.k, it = this.items[+row.dataset.idx], s = +row.dataset.set;
    const weight = row.querySelector('[name=weight]').value, reps = row.querySelector('[name=reps]').value;
    const L = this.logs[k] || {};
    if (L.done) { L.done = false; this.logs[k] = L; row.classList.remove('done'); this.saveState(); return; }
    Object.assign(L, { weight, reps, done: true }); this.logs[k] = L; row.classList.add('done'); this.saveState(); buzz(30);
    Q.upsert('set_logs', { session_id: this.session, workout_item_id: it.id, client_id: me.id, exercise_name: it.exercise_name, set_no: s, weight: weight === '' ? null : +weight, reps: reps === '' ? null : parseInt(reps) }, 'session_id,workout_item_id,set_no');
    // rest: supersets rest only after the last exercise in the group
    const nextInGroup = it.superset && this.items[+row.dataset.idx + 1]?.superset === it.superset;
    let next = '';
    if (s < it.sets) next = nextInGroup ? this.items[+row.dataset.idx + 1].exercise_name : `${it.exercise_name}, set ${s + 1}`;
    else if (this.items[+row.dataset.idx + 1]) next = this.items[+row.dataset.idx + 1].exercise_name;
    if (!nextInGroup && it.rest_sec) Rest.start(it.rest_sec, next);
  },
  async finish() {
    const comment = $('#cmt').value.trim();
    $('#fin').disabled = true;
    await Q.upsert('sessions', { id: this.session, workout_id: this.workout.id, client_id: me.id, workout_title: this.workout.title, completed_at: new Date().toISOString(), client_comment: comment || null });
    // personal bests
    const best = {};
    Object.entries(this.logs).forEach(([k, L]) => { if (!L.done || !L.weight) return; const it = this.items.find(i => i.id === k.split(':')[0]); if (!it) return; best[it.exercise_name] = Math.max(best[it.exercise_name] || 0, +L.weight); });
    const names = Object.keys(best); const pbs = [];
    if (names.length && navigator.onLine) {
      const { data } = await sb.from('set_logs').select('exercise_name,weight,session_id').eq('client_id', me.id).in('exercise_name', names).neq('session_id', this.session);
      names.forEach(n => { const old = Math.max(0, ...(data || []).filter(d => d.exercise_name === n).map(d => +d.weight || 0)); if (best[n] > old && old > 0) pbs.push(`${n}: ${best[n]} kg (was ${old} kg)`); });
    }
    const done = Object.values(this.logs).filter(l => l.done).length;
    this.clearState(); this.session = null; keepAwake(false); Rest.stop();
    setNav(null);
    app.innerHTML = `<main style="padding-top:40px;text-align:center"><img src="assets/sharper-training-mark-dark.svg" alt="" style="width:96px"><p class="sub" style="margin-top:16px">Workout done</p><h1>Nice work, ${esc((me.full_name || 'mate').split(' ')[0])}</h1>
      <p class="muted">${done} sets logged. Greg's been sent your results.</p>
      ${pbs.length ? `<div class="card" style="text-align:left"><p class="sub" style="color:var(--copper)">New personal bests</p>${pbs.map(p => `<p style="margin:6px 0;font-weight:600">${esc(p)}</p>`).join('')}</div>` : ''}
      <button onclick="Client.home()" style="margin-top:16px">Back to training</button></main>`;
    beep(990, .2); setTimeout(() => beep(1320, .3), 220);
  }
};

/* ---------- Interval / EMOM / circuit timer ---------- */
const Ivl = {
  running: false, iv: null,
  cfg: { work: 40, rest: 20, rounds: 8 },
  presets: { 'Intervals 40/20': { work: 40, rest: 20, rounds: 8 }, 'EMOM 10 min': { work: 60, rest: 0, rounds: 10 }, 'Tabata 20/10': { work: 20, rest: 10, rounds: 8 }, 'Circuit 45/15': { work: 45, rest: 15, rounds: 12 } },
  render() {
    if (me && me.role === 'client') clientNav('timer'); else setNav(null);
    const c = this.cfg;
    app.innerHTML = header(me?.role === 'coach' ? '<button class="link" onclick="Coach.home()">\u2190 Back</button>' : '') + `<main>
      <p class="sub">Timer</p><h1>Intervals, EMOM, circuits</h1>
      <div class="row" style="flex-wrap:wrap;margin-bottom:12px">${Object.keys(this.presets).map(p => `<button class="small ghost" data-p="${p}">${p}</button>`).join('')}</div>
      <div class="card"><div class="grid3">
        <div><label>Work (sec)</label><input id="iw" type="number" inputmode="numeric" value="${c.work}"></div>
        <div><label>Rest (sec)</label><input id="ir" type="number" inputmode="numeric" value="${c.rest}"></div>
        <div><label>Rounds</label><input id="in" type="number" inputmode="numeric" value="${c.rounds}"></div></div>
        <p class="muted" id="tot" style="margin:10px 0 0"></p></div>
      <button id="ivgo">Start</button></main>
      <div id="ivrun" class="hidden" style="position:fixed;inset:0;background:var(--navy);z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px">
        <div class="phase" id="ivp">Get ready</div><div class="big" id="ivt">0:10</div><p class="muted" id="ivr" style="font-size:1.1rem;font-weight:600"></p>
        <div class="row" style="width:100%;max-width:360px;margin-top:24px"><button class="ghost" id="ivpause">Pause</button><button id="ivstop">Stop</button></div></div>`;
    const upd = () => { this.cfg = { work: +$('#iw').value || 0, rest: +$('#ir').value || 0, rounds: +$('#in').value || 1 }; $('#tot').textContent = 'Total ' + fmtTime((this.cfg.work + this.cfg.rest) * this.cfg.rounds); };
    ['#iw', '#ir', '#in'].forEach(s => $(s).oninput = upd); upd();
    app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { this.cfg = { ...this.presets[b.dataset.p] }; this.render(); });
    $('#ivgo').onclick = () => { upd(); beep(660, .05, .01); this.run(); };
  },
  run() {
    const c = this.cfg, plan = [{ ph: 'Get ready', d: 10 }];
    for (let r = 1; r <= c.rounds; r++) { plan.push({ ph: 'Work', d: c.work, r }); if (c.rest && r < c.rounds) plan.push({ ph: 'Rest', d: c.rest, r }); }
    let i = 0, end = Date.now() + plan[0].d * 1000, paused = 0, lastB = null;
    const ov = $('#ivrun'); ov.classList.remove('hidden'); this.running = true; keepAwake(true);
    const show = () => { const p = plan[i]; $('#ivp').textContent = p.ph; $('#ivp').style.color = p.ph === 'Work' ? 'var(--copper)' : 'var(--teal)'; $('#ivr').textContent = p.r ? `Round ${p.r} of ${c.rounds}` : ''; };
    show();
    const stop = () => { clearInterval(this.iv); this.running = false; ov.classList.add('hidden'); keepAwake(false); };
    $('#ivstop').onclick = stop;
    $('#ivpause').onclick = () => { if (paused) { end += Date.now() - paused; paused = 0; $('#ivpause').textContent = 'Pause'; } else { paused = Date.now(); $('#ivpause').textContent = 'Resume'; } };
    clearInterval(this.iv);
    this.iv = setInterval(() => {
      if (paused) return;
      const left = (end - Date.now()) / 1000, whole = Math.ceil(left);
      $('#ivt').textContent = fmtTime(left); $('#ivt').classList.toggle('warn', left <= 3);
      if (whole <= 3 && whole >= 1 && lastB !== whole) { lastB = whole; beep(880, .12); buzz(60); }
      if (left <= 0) {
        i++; lastB = null;
        if (i >= plan.length) { beep(1320, .6, .8); buzz([300, 100, 300]); toast('Timer done. Good graft.'); return stop(); }
        beep(plan[i].ph === 'Work' ? 1320 : 990, .35, .8); buzz(200);
        end = Date.now() + plan[i].d * 1000; show();
      }
    }, 100);
  }
};

/* ================= COACH ================= */
const coachNav = a => setNav([['users', 'Today', () => Coach.home()], ['feed', 'Results', () => Coach.feed()], ['prog', 'Programmes', () => Coach.programs()], ['lib', 'Exercises', () => Coach.library()], ['timer', 'Timer', () => Ivl.render()]], a);
const Coach = {
  async home() {
    coachNav('users');
    app.innerHTML = header('<button class="link" onclick="signOut()">Sign out</button>') + `<main>
      <p class="sub">Coach</p><h1>Today</h1><div id="todo"><p class="muted">Checking who needs you\u2026</p></div>
      <h2 style="margin-top:22px">Clients</h2><div id="cl"></div>
      <details class="card" id="invBox"><summary style="font-weight:700;cursor:pointer">Invite a client</summary>
      <p class="muted">Add their name and email, then send them the app link. They create their own login with that email.</p>
      <form id="inv"><label>Name</label><input name="n" required><label>Email</label><input name="e" type="email" required><button type="submit" style="margin-top:12px">Add client</button></form></details>
      <div id="pend"></div></main>`;
    $('#inv').onsubmit = async e => {
      e.preventDefault();
      const { error } = await sb.from('invites').upsert({ email: e.target.e.value.trim().toLowerCase(), full_name: e.target.n.value.trim() });
      if (error) return toast(error.message);
      toast('Added. Send them: ' + APP_URL); Coach.home();
    };
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const [{ data: cl }, { data: inv }, { data: ss }, { data: ci }, { data: unrepS }, { data: unrepC }, { data: progs }] = await Promise.all([
      sb.from('profiles').select('*').eq('role', 'client').order('full_name'),
      sb.from('invites').select('*').order('created_at', { ascending: false }),
      sb.from('sessions').select('client_id,completed_at').gte('started_at', since),
      sb.from('checkins').select('client_id,created_at').gte('created_at', since),
      sb.from('sessions').select('id,client_id,workout_title,completed_at').not('completed_at', 'is', null).is('coach_reply', null).order('completed_at', { ascending: false }).limit(20),
      sb.from('checkins').select('id,client_id,created_at').is('coach_reply', null).order('created_at', { ascending: false }).limit(20),
      sb.from('programs').select('client_id,title').not('client_id', 'is', null).eq('archived', false)
    ]);
    const name = id => { const c = (cl || []).find(x => x.id === id); return c ? (c.full_name || c.email) : 'Client'; };
    const joined = new Set((cl || []).map(c => c.email));
    const pending = (inv || []).filter(i => !joined.has(i.email));
    const todo = [];
    (unrepC || []).forEach(c => todo.push({ icon: 'Reply', text: `<b>${esc(name(c.client_id))}</b> sent a check-in`, sub: fmtDate(c.created_at) + ' \u00b7 reply', go: () => Coach.client(c.client_id) }));
    (unrepS || []).forEach(s => todo.push({ icon: 'Reply', text: `<b>${esc(name(s.client_id))}</b> finished ${esc(s.workout_title)}`, sub: fmtDate(s.completed_at) + ' \u00b7 reply', go: () => Coach.feed() }));
    (cl || []).forEach(c => {
      const old = Date.now() - new Date(c.created_at).getTime() > 7 * 864e5;
      if (old && !(ci || []).some(x => x.client_id === c.id)) todo.push({ icon: 'Nudge', text: `<b>${esc(c.full_name || c.email)}</b> hasn't checked in this week`, sub: 'Give them a nudge on WhatsApp', go: () => Coach.client(c.id) });
      if (!(progs || []).some(p => p.client_id === c.id)) todo.push({ icon: 'Plan', text: `<b>${esc(c.full_name || c.email)}</b> needs a programme`, sub: 'Give them one in two taps', go: () => Coach.client(c.id) });
    });
    pending.forEach(i => todo.push({ icon: 'Invite', text: `<b>${esc(i.full_name || i.email)}</b> hasn't set up their login yet`, sub: 'Send them the link: ' + APP_URL, go: null }));
    $('#todo').innerHTML = todo.length ? todo.map((t, i) => `<div class="card todo ${t.go ? 'tap' : ''}" data-t="${i}"><span class="pill copper ti">${t.icon}</span><div class="grow">${t.text}<br><span class="muted" style="font-size:.8rem">${esc(t.sub)}</span></div>${t.go ? '<span class="muted">\u203a</span>' : ''}</div>`).join('')
      : `<div class="card"><h3>All clear, mate</h3><p class="muted" style="margin:0">Nobody's waiting on you. Good time to film a demo or two.</p></div>`;
    $('#todo').querySelectorAll('[data-t]').forEach(el => { const t = todo[+el.dataset.t]; if (t.go) el.onclick = t.go; });
    $('#cl').innerHTML = cl && cl.length ? cl.map(c => {
      const done = (ss || []).filter(s => s.client_id === c.id && s.completed_at).length;
      const checked = (ci || []).some(x => x.client_id === c.id);
      const p = (progs || []).find(x => x.client_id === c.id);
      return `<div class="card tap" data-id="${c.id}"><div class="row between"><h3>${esc(c.full_name || c.email)}</h3><span class="muted">\u203a</span></div>
        ${p ? `<p class="muted" style="margin:0 0 6px;font-size:.85rem">${esc(p.title)}</p>` : ''}
        <div class="row" style="gap:6px;flex-wrap:wrap"><span class="pill">${done} workout${done === 1 ? '' : 's'} this week</span><span class="pill ${checked ? '' : 'copper'}">${checked ? 'Checked in' : 'No check-in yet'}</span></div></div>`;
    }).join('') : '<div class="card"><p class="muted" style="margin:0">No clients signed up yet. Invite your first one below.</p></div>';
    $('#cl').querySelectorAll('[data-id]').forEach(c => c.onclick = () => Coach.client(c.dataset.id));
    if (pending.length) $('#pend').innerHTML = '<p class="sub">Invited, not signed up yet</p>' + pending.map(i => `<div class="card row between"><span>${esc(i.full_name)}<br><span class="muted">${esc(i.email)}</span></span><button class="small ghost" data-e="${esc(i.email)}">Remove</button></div>`).join('');
    app.querySelectorAll('[data-e]').forEach(b => b.onclick = async () => { await sb.from('invites').delete().eq('email', b.dataset.e); Coach.home(); });
  },
  async client(id) {
    coachNav('users');
    const [{ data: c }, { data: ws }, { data: ci }, { data: prog }, { data: tpls }] = await Promise.all([
      sb.from('profiles').select('*').eq('id', id).single(),
      sb.from('workouts').select('*, workout_items(count)').eq('client_id', id).eq('archived', false).order('position'),
      sb.from('checkins').select('*').eq('client_id', id).order('created_at', { ascending: false }).limit(8),
      sb.from('programs').select('*').eq('client_id', id).eq('archived', false).order('created_at', { ascending: false }).limit(1),
      sb.from('programs').select('id,title').is('client_id', null).eq('archived', false).order('title')
    ]);
    const first = esc((c.full_name || '').split(' ')[0] || 'them');
    const p = prog && prog[0];
    app.innerHTML = `<header class="top"><button class="link" onclick="Coach.home()">\u2190 Today</button></header><main>
      <p class="sub">Client</p><h1>${esc(c.full_name || c.email)}</h1><p class="muted" style="margin-top:-6px">${esc(c.email)}</p>
      <h2 style="margin-top:20px">Programme</h2>
      ${p ? `<p style="margin:0 0 8px"><b>${esc(p.title)}</b></p>` : ''}
      <div id="ws">${(ws || []).map(w => `<div class="card tap" data-w="${w.id}"><div class="row between"><h3>${esc(w.title)}</h3><span class="pill">${w.workout_items?.[0]?.count || 0} exercises</span></div></div>`).join('') || '<p class="muted">No workouts yet.</p>'}</div>
      <div class="card"><h3>${p ? 'Swap to a different programme' : `Give ${first} a programme`}</h3>
        <p class="muted" style="margin-top:0">They get their own copy, so you can tweak it just for them without changing your template.</p>
        <select id="tpl">${(tpls || []).map(t => `<option value="${t.id}">${esc(t.title)}</option>`).join('')}</select>
        <button id="assign" style="margin-top:10px">${p ? 'Swap programme' : 'Give programme'}</button></div>
      <form id="nw" class="card row"><input name="t" placeholder="Or add a one-off workout" required class="grow"><button class="small" type="submit">Add</button></form>
      <h2 style="margin-top:20px">Check-ins</h2>
      ${(ci || []).map(x => `<div class="card"><div class="row between"><b>${fmtDate(x.created_at)}</b><span class="muted">${x.weight_kg ? x.weight_kg + ' kg' : ''}</span></div>${ciSummary(x)}
        <div class="row"><input placeholder="Reply to ${first}\u2026" value="${esc(x.coach_reply || '')}" data-ci="${x.id}" class="grow"><button class="small teal" data-cis="${x.id}">Send</button></div></div>`).join('') || '<p class="muted">No check-ins yet.</p>'}
    </main>`;
    app.querySelectorAll('[data-w]').forEach(el => el.onclick = () => Coach.workout(el.dataset.w, () => Coach.client(id)));
    $('#assign').onclick = async () => {
      if (!$('#tpl').value) return toast('Make a programme first in the Programmes tab');
      if (p && !confirm('Swap programme? Their current workouts are archived, but their logged history stays.')) return;
      $('#assign').disabled = true;
      const { error } = await sb.rpc('assign_program', { template_id: $('#tpl').value, client: id });
      if (error) { $('#assign').disabled = false; return toast(error.message); }
      toast('Programme given. They\u2019ll see it next time they open the app.'); Coach.client(id);
    };
    $('#nw').onsubmit = async e => {
      e.preventDefault();
      const { data, error } = await sb.from('workouts').insert({ client_id: id, title: e.target.t.value.trim(), position: (ws || []).length, program_id: p ? p.id : null }).select().single();
      if (error) return toast(error.message); Coach.workout(data.id, () => Coach.client(id));
    };
    app.querySelectorAll('[data-cis]').forEach(b => b.onclick = async () => {
      const v = app.querySelector(`[data-ci="${b.dataset.cis}"]`).value;
      const { error } = await sb.from('checkins').update({ coach_reply: v }).eq('id', b.dataset.cis); toast(error ? error.message : 'Reply sent');
    });
  },
  async programs() {
    coachNav('prog');
    app.innerHTML = header() + `<main><p class="sub">Your templates</p><h1>Programmes</h1>
      <p class="muted" style="margin-top:-4px">Build a programme once, then give it to any client in two taps.</p><div id="pl"><p class="muted">Loading\u2026</p></div>
      <form id="np" class="card"><h3>New programme</h3><label>Name</label><input name="t" required placeholder="e.g. Sharper Reset \u2013 6 weeks"><label>Short description</label><input name="n" placeholder="e.g. 3 sessions a week, 45 minutes"><button type="submit" style="margin-top:12px">Create programme</button></form></main>`;
    const [{ data: ps }, { data: used }] = await Promise.all([
      sb.from('programs').select('id,title,notes,workouts(count)').is('client_id', null).eq('archived', false).order('title'),
      sb.from('programs').select('source_program_id').not('client_id', 'is', null).eq('archived', false)
    ]);
    $('#pl').innerHTML = (ps || []).map(p => { const n = (used || []).filter(u => u.source_program_id === p.id).length; return `<div class="card tap" data-p="${p.id}"><h3>${esc(p.title)}</h3>${p.notes ? `<p class="muted" style="margin:4px 0 8px">${esc(p.notes)}</p>` : ''}<div class="row" style="gap:6px"><span class="pill">${p.workouts?.[0]?.count || 0} workouts</span>${n ? `<span class="pill copper">${n} client${n === 1 ? '' : 's'} on it</span>` : ''}</div></div>`; }).join('') || '<p class="muted">No programmes yet.</p>';
    app.querySelectorAll('[data-p]').forEach(el => el.onclick = () => Coach.program(el.dataset.p));
    $('#np').onsubmit = async e => {
      e.preventDefault();
      const { data, error } = await sb.from('programs').insert({ title: e.target.t.value.trim(), notes: e.target.n.value.trim() || null }).select().single();
      if (error) return toast(error.message); Coach.program(data.id);
    };
  },
  async program(pid) {
    coachNav('prog');
    const [{ data: p }, { data: ws }] = await Promise.all([
      sb.from('programs').select('*').eq('id', pid).single(),
      sb.from('workouts').select('*, workout_items(count)').eq('program_id', pid).eq('archived', false).order('position')
    ]);
    app.innerHTML = `<header class="top"><button class="link" onclick="Coach.programs()">\u2190 Programmes</button><button class="link" id="arch">Archive</button></header><main>
      <p class="sub">Programme template</p>
      <input id="pt" value="${esc(p.title)}" style="font-weight:700;font-size:1.2rem">
      <label>Description</label><input id="pn" value="${esc(p.notes || '')}">
      <button class="small ghost" id="psave" style="margin-top:8px">Save name and description</button>
      <h2 style="margin-top:20px">Workouts</h2>
      ${(ws || []).map(w => `<div class="card tap" data-w="${w.id}"><div class="row between"><h3>${esc(w.title)}</h3><span class="pill">${w.workout_items?.[0]?.count || 0} exercises</span></div></div>`).join('') || '<p class="muted">No workouts yet.</p>'}
      <form id="nw" class="card row"><input name="t" placeholder="Add a workout, e.g. Day 1 \u2013 Upper" required class="grow"><button class="small" type="submit">Add</button></form></main>`;
    $('#psave').onclick = async () => { const { error } = await sb.from('programs').update({ title: $('#pt').value, notes: $('#pn').value || null }).eq('id', pid); toast(error ? error.message : 'Saved'); };
    $('#arch').onclick = async () => { if (!confirm('Archive this programme? Clients already on it keep their copy.')) return; await sb.from('programs').update({ archived: true }).eq('id', pid); Coach.programs(); };
    app.querySelectorAll('[data-w]').forEach(el => el.onclick = () => Coach.workout(el.dataset.w, () => Coach.program(pid)));
    $('#nw').onsubmit = async e => {
      e.preventDefault();
      const { data, error } = await sb.from('workouts').insert({ program_id: pid, title: e.target.t.value.trim(), position: (ws || []).length }).select().single();
      if (error) return toast(error.message); Coach.workout(data.id, () => Coach.program(pid));
    };
  },
  async workout(wid, back) {
    coachNav('prog');
    const [{ data: w }, { data: lib }] = await Promise.all([
      sb.from('workouts').select('*, workout_items(*, exercises(image_url))').eq('id', wid).single(),
      sb.from('exercises').select('id,name').order('name').limit(2000)
    ]);
    const items = (w.workout_items || []).sort((a, b) => a.position - b.position);
    const itemForm = (it = {}) => `<div class="item-edit" data-item="${it.id || ''}" data-name="${esc(it.exercise_name || '')}">
      ${it.id ? `<div class="libitem" style="margin-bottom:8px">${it.exercises?.image_url ? `<img src="${esc(it.exercises.image_url)}" alt="" loading="lazy" style="width:44px;height:44px">` : ''}<b class="grow">${esc(it.exercise_name)}</b><span class="pill">${it.sets} \u00d7 ${esc(it.reps)}</span></div>` : ''}
      <input name="exercise_name" list="exlist" placeholder="Exercise (start typing)" value="${esc(it.exercise_name || '')}">
      <div class="grid3" style="margin-top:8px">
        <div><label>Sets</label><input name="sets" type="number" inputmode="numeric" value="${it.sets ?? 3}"></div>
        <div><label>Reps</label><input name="reps" value="${esc(it.reps ?? '10')}"></div>
        <div><label>Rest (sec)</label><input name="rest_sec" type="number" inputmode="numeric" value="${it.rest_sec ?? 60}"></div>
        <div><label>Tempo</label><input name="tempo" value="${esc(it.tempo || '')}" placeholder="3110"></div>
        <div><label>Superset</label><input name="superset" value="${esc(it.superset || '')}" placeholder="A"></div>
        <div><label>Order</label><input name="position" type="number" inputmode="numeric" value="${it.position ?? items.length}"></div></div>
      <label>Notes / cues</label><input name="notes" value="${esc(it.notes || '')}">
      <div class="row" style="margin-top:8px"><button class="small teal" data-save>Save</button>${it.id ? '<button class="small ghost" data-del>Delete</button>' : ''}</div></div>`;
    app.innerHTML = `<header class="top"><button class="link" id="bk">\u2190 Back</button><button class="link" id="arch">Archive workout</button></header><main>
      <p class="sub">Workout builder</p>
      <input id="wt" value="${esc(w.title)}" style="font-weight:700;font-size:1.2rem">
      <label>Notes for the client</label><input id="wn" value="${esc(w.notes || '')}" placeholder="e.g. 50 minutes. Warm up with the mobility flow first.">
      <button class="small ghost" id="wsave" style="margin-top:8px">Save title and notes</button>
      <datalist id="exlist">${(lib || []).map(e => `<option value="${esc(e.name)}">`).join('')}</datalist>
      <div class="card" style="margin-top:16px">${items.map(itemForm).join('') || '<p class="muted" style="margin:0">No exercises yet. Add the first one below.</p>'}</div>
      <div class="card"><h3>Add exercise</h3>${itemForm()}</div></main>`;
    $('#bk').onclick = back;
    $('#arch').onclick = async () => { if (!confirm('Archive this workout? Logged history stays.')) return; await sb.from('workouts').update({ archived: true }).eq('id', wid); back(); };
    $('#wsave').onclick = async () => { const { error } = await sb.from('workouts').update({ title: $('#wt').value, notes: $('#wn').value || null }).eq('id', wid); toast(error ? error.message : 'Saved'); };
    app.querySelectorAll('.item-edit').forEach(box => {
      box.querySelector('[data-save]').onclick = async () => {
        const v = n => box.querySelector(`[name=${n}]`).value;
        const name = v('exercise_name').trim(); if (!name) return toast('Add an exercise name');
        const ex = (lib || []).find(e => e.name.toLowerCase() === name.toLowerCase());
        const row = { workout_id: wid, exercise_name: name, sets: +v('sets') || 1, reps: v('reps') || '10', rest_sec: +v('rest_sec') || 0, tempo: v('tempo') || null, superset: v('superset').toUpperCase() || null, position: +v('position') || 0, notes: v('notes') || null };
        if (ex) row.exercise_id = ex.id; else if (name !== box.dataset.name) row.exercise_id = null;
        const q = box.dataset.item ? sb.from('workout_items').update(row).eq('id', box.dataset.item) : sb.from('workout_items').insert(row);
        const { error } = await q; if (error) return toast(error.message);
        toast('Saved'); Coach.workout(wid, back);
      };
      const del = box.querySelector('[data-del]');
      if (del) del.onclick = async () => { await sb.from('workout_items').delete().eq('id', box.dataset.item); Coach.workout(wid, back); };
    });
  },
  async feed() {
    coachNav('feed');
    app.innerHTML = header() + '<main><p class="sub">Results</p><h1>Latest workouts</h1><div id="fd" class="feed"><p class="muted">Loading\u2026</p></div></main>';
    const { data } = await sb.from('sessions').select('*, profiles(full_name), set_logs(exercise_name,set_no,weight,reps)').not('completed_at', 'is', null).order('completed_at', { ascending: false }).limit(30);
    $('#fd').innerHTML = (data || []).map(s => {
      const by = {}; (s.set_logs || []).sort((a, b) => a.set_no - b.set_no).forEach(l => (by[l.exercise_name] = by[l.exercise_name] || []).push(`${l.weight ?? 'BW'}\u00d7${l.reps ?? '\u2013'}`));
      return `<div class="card"><div class="row between"><h3>${esc(s.profiles?.full_name || 'Client')}</h3>${s.coach_reply ? '<span class="pill">Replied</span>' : '<span class="pill copper">New</span>'}</div>
        <p class="muted" style="margin:0">${esc(s.workout_title)} \u00b7 ${fmtDate(s.completed_at)}</p>
        <div class="sets">${Object.entries(by).map(([n, v]) => `<div><b style="color:var(--text)">${esc(n)}</b>: ${v.join(', ')}</div>`).join('')}</div>
        ${s.client_comment ? `<p style="margin:6px 0">\u201c${esc(s.client_comment)}\u201d</p>` : ''}
        <div class="row"><input placeholder="Reply\u2026" value="${esc(s.coach_reply || '')}" data-r="${s.id}" class="grow"><button class="small teal" data-rs="${s.id}">Send</button></div></div>`;
    }).join('') || '<p class="muted">No finished workouts yet.</p>';
    app.querySelectorAll('[data-rs]').forEach(b => b.onclick = async () => {
      const v = app.querySelector(`[data-r="${b.dataset.rs}"]`).value;
      const { error } = await sb.from('sessions').update({ coach_reply: v, coach_seen: true }).eq('id', b.dataset.rs); toast(error ? error.message : 'Reply sent');
    });
  },
  async library() {
    coachNav('lib');
    app.innerHTML = header() + `<main><p class="sub">Exercise library</p><h1>Exercises</h1>
      <input id="q" type="search" placeholder="Search: deadlift, glutes, kettlebell\u2026" autocomplete="off">
      <div class="row" style="margin:8px 0 12px"><select id="fe"><option value="">Any equipment</option></select><select id="fm"><option value="">Any muscle</option></select></div>
      <label style="display:flex;gap:8px;align-items:center;margin:0 0 12px"><input type="checkbox" id="mine" style="width:auto;min-height:0"> Only ones with my video</label>
      <div id="lb"><p class="muted">Loading 887 exercises\u2026</p></div>
      <details class="card"><summary style="font-weight:700;cursor:pointer">Add your own exercise</summary>
      <form id="ex"><label>Name</label><input name="n" required><label>Demo video link (YouTube unlisted is fine)</label><input name="v" type="url" placeholder="https://"><label>Coaching cues</label><input name="c" placeholder="Brace, hips back, chest proud"><button type="submit" style="margin-top:12px">Add exercise</button></form></details></main>`;
    $('#ex').onsubmit = async e => {
      e.preventDefault();
      const { error } = await sb.from('exercises').insert({ name: e.target.n.value.trim(), video_url: e.target.v.value || null, cues: e.target.c.value || null });
      if (error) return toast(error.message); toast('Added'); Coach.library();
    };
    const { data } = await sb.from('exercises').select('id,name,video_url,cues,image_url,instructions,primary_muscles,equipment,level').order('name').limit(2000);
    const all = data || [];
    const uniq = a => [...new Set(a.filter(Boolean))].sort();
    $('#fe').innerHTML += uniq(all.map(x => x.equipment)).map(v => `<option>${esc(v)}</option>`).join('');
    $('#fm').innerHTML += uniq(all.flatMap(x => x.primary_muscles || [])).map(v => `<option>${esc(v)}</option>`).join('');
    const draw = () => {
      const q = $('#q').value.trim().toLowerCase(), fe = $('#fe').value, fm = $('#fm').value, mine = $('#mine').checked;
      const words = q.split(/\s+/).filter(Boolean);
      const hits = all.filter(x => (!fe || x.equipment === fe) && (!fm || (x.primary_muscles || []).includes(fm)) && (!mine || x.video_url)
        && words.every(w => (x.name + ' ' + (x.primary_muscles || []).join(' ') + ' ' + (x.equipment || '')).toLowerCase().includes(w)));
      $('#lb').innerHTML = `<p class="muted" style="margin-top:0">${hits.length} exercise${hits.length === 1 ? '' : 's'}${hits.length > 40 ? ' \u00b7 showing the first 40, search to narrow it down' : ''}</p>` + hits.slice(0, 40).map(x => `<div class="card tap" data-x="${x.id}">
        <div class="libitem">${x.image_url ? `<img src="${esc(x.image_url)}" alt="" loading="lazy">` : ''}<div class="grow"><b>${esc(x.name)}</b><br><span class="muted" style="font-size:.8rem">${esc([(x.primary_muscles || []).join(', '), x.equipment, x.level].filter(Boolean).join(' \u00b7 '))}</span></div>${x.video_url ? '<span class="pill">\u25b6 Your video</span>' : ''}</div>
        <div class="edit hidden" style="margin-top:10px"><label>Your demo video link</label><input data-v value="${esc(x.video_url || '')}" placeholder="https://youtu.be/\u2026"><label>Your coaching cues</label><input data-c value="${esc(x.cues || '')}" placeholder="Brace, hips back, chest proud"><button class="small teal" data-s style="margin-top:8px">Save</button></div></div>`).join('');
      app.querySelectorAll('[data-x]').forEach(card => {
        card.querySelector('.libitem').onclick = () => card.querySelector('.edit').classList.toggle('hidden');
        card.querySelector('[data-s]').onclick = async () => {
          const video_url = card.querySelector('[data-v]').value.trim() || null, cues = card.querySelector('[data-c]').value.trim() || null;
          const { error } = await sb.from('exercises').update({ video_url, cues }).eq('id', card.dataset.x);
          if (error) return toast(error.message);
          const x = all.find(y => y.id === card.dataset.x); x.video_url = video_url; x.cues = cues; toast('Saved'); draw();
        };
      });
    };
    let t; $('#q').oninput = () => { clearTimeout(t); t = setTimeout(draw, 150); };
    $('#fe').onchange = draw; $('#fm').onchange = draw; $('#mine').onchange = draw; draw();
  }
};

/* ---------- Start ---------- */
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') renderLogin(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
showOffline();
boot();
