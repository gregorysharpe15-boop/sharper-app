/* Sharper Training app: personal touches
   Playlist button, 2-minute breathing cool-down, welcome note, personal-best celebration,
   WhatsApp Greg, weekly streak, weight trend, coach's note, coach Settings. */
(function () {
  const SET = {};
  async function loadSettings() {
    try { const { data } = await sb.from('app_settings').select('key,value'); (data || []).forEach(r => SET[r.key] = r.value); } catch {}
    return SET;
  }
  const waLink = () => SET.whatsapp ? 'https://wa.me/' + String(SET.whatsapp).replace(/[^0-9]/g, '') : '';
  const waIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>';
  const spotifyIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 14.4a.6.6 0 0 1-.9.2c-2.4-1.5-5.4-1.8-9-1a.6.6 0 1 1-.3-1.2c3.9-.9 7.2-.5 9.9 1.1.3.2.4.6.3.9zm1.2-2.7a.8.8 0 0 1-1 .3c-2.7-1.7-6.9-2.2-10.2-1.2a.8.8 0 0 1-.5-1.5c3.7-1.1 8.3-.6 11.4 1.3.4.2.5.7.3 1.1zm.1-2.8C14.6 9 9.2 8.8 6.1 9.8a.9.9 0 1 1-.5-1.8c3.6-1.1 9.5-.9 13.2 1.3a.9.9 0 0 1-.9 1.6z"/></svg>';

  /* ---------- Celebration (personal best) ---------- */
  function celebrate(title, sub) {
    const ov = document.createElement('div'); ov.className = 'party';
    const bits = Array.from({ length: 70 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${['#6FA3B3', '#CD9A63', '#FFFFFF'][i % 3]};animation-delay:${(Math.random() * 0.8).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.4).toFixed(2)}s;transform:rotate(${Math.round(Math.random() * 360)}deg)"></i>`).join('');
    ov.innerHTML = `${bits}<div class="party-box"><div class="bosh">BOSH!</div><h2>${esc(title)}</h2><p class="muted">${esc(sub)}</p><button>Get in</button></div>`;
    document.body.appendChild(ov);
    [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => beep(f, .14, .5), i * 120));
    buzz([80, 60, 80, 60, 200]);
    ov.querySelector('button').onclick = () => ov.remove();
    setTimeout(() => ov.isConnected && ov.classList.add('settled'), 3200);
  }

  /* ---------- 2-minute breathing cool-down ---------- */
  let breathing = null;
  function tone(freq, secs, vol = 0.06) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + secs + 0.05);
    } catch {}
  }
  function breathe(onDone, secs) {
    const IN = 4, OUT = 6, TOTAL = secs || 120;
    const ov = document.createElement('div'); ov.className = 'breathe';
    ov.innerHTML = `<p class="phase" id="bphase">Get comfortable</p><div class="bwrap"><div class="bcircle" id="bcircle"></div><div class="bword" id="bword">Ready</div></div>
      <p class="muted" style="max-width:300px">In through the nose for 4, out slowly for 6. Let your shoulders drop.</p>
      <div class="big" id="bleft" style="font-size:2rem;margin:6px 0 18px">${fmtTime(TOTAL)}</div>
      <button class="ghost" id="bskip" style="max-width:320px">Finish</button>`;
    document.body.appendChild(ov); keepAwake(true);
    const circle = ov.querySelector('#bcircle'), word = ov.querySelector('#bword'), left = ov.querySelector('#bleft');
    const start = Date.now() + 3000; let lastPhase = '';
    const stop = () => { clearInterval(breathing); breathing = null; ov.remove(); keepAwake(false); onDone && onDone(); };
    ov.querySelector('#bskip').onclick = stop;
    breathing = setInterval(() => {
      const t = (Date.now() - start) / 1000;
      if (t < 0) { word.textContent = Math.ceil(-t); return; }
      if (t >= TOTAL) { tone(392, 2.5, 0.08); toast('Nice. Heart rate down, head quieter.'); return stop(); }
      left.textContent = fmtTime(TOTAL - t);
      const c = t % (IN + OUT), phase = c < IN ? 'in' : 'out';
      if (phase !== lastPhase) {
        lastPhase = phase;
        if (phase === 'in') { circle.style.transition = `transform ${IN}s ease-in-out`; circle.style.transform = 'scale(1)'; word.textContent = 'Breathe in'; tone(392, IN); }
        else { circle.style.transition = `transform ${OUT}s ease-in-out`; circle.style.transform = 'scale(0.45)'; word.textContent = 'Breathe out'; tone(294, OUT); }
        ov.querySelector('#bphase').textContent = TOTAL > 120 ? 'Quiet head' : 'Cool-down';
      }
    }, 100);
  }
  window.SharperBreathe = breathe;

  /* ---------- Welcome note (first open, per device) ---------- */
  function welcome() {
    const k = 'sharper_welcomed_' + me.id;
    try { if (localStorage.getItem(k)) return; } catch {}
    if (!SET.welcome) return;
    const ov = document.createElement('div'); ov.className = 'welcome';
    ov.innerHTML = `<div class="welcome-box"><img src="assets/sharper-training-mark-dark.svg" alt="" style="width:72px"><p class="sub" style="margin-top:12px">A note from Greg</p>
      <p style="white-space:pre-line;line-height:1.6">${esc(SET.welcome)}</p><button>Let's go</button></div>`;
    document.body.appendChild(ov);
    ov.querySelector('button').onclick = () => { try { localStorage.setItem(k, '1'); } catch {} ov.remove(); };
  }

  /* ---------- Streak + weight trend ---------- */
  const weekKey = d => { const x = new Date(d); const day = (x.getDay() + 6) % 7; x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - day); return x.toISOString().slice(0, 10); };
  function streakFrom(dates) {
    const weeks = new Set(dates.map(weekKey));
    let cur = new Date(); let n = 0;
    if (!weeks.has(weekKey(cur))) cur.setDate(cur.getDate() - 7);
    while (weeks.has(weekKey(cur))) { n++; cur.setDate(cur.getDate() - 7); }
    return n;
  }
  function weightChart(rows) {
    const pts = rows.filter(r => r.weight_kg != null).slice(-12);
    if (pts.length < 2) return '';
    const ws = pts.map(p => +p.weight_kg), lo = Math.min(...ws), hi = Math.max(...ws), span = Math.max(hi - lo, 1);
    const W = 300, H = 90, P = 8;
    const xy = pts.map((p, i) => [P + i * (W - 2 * P) / (pts.length - 1), P + (H - 2 * P) * (1 - (p.weight_kg - lo) / span)]);
    const diff = (ws[ws.length - 1] - ws[0]);
    return `<div class="card"><div class="row between"><div><p class="sub" style="margin:0">Bodyweight</p><h2 style="margin:4px 0 0">${ws[ws.length - 1]} kg</h2></div><span class="pill ${diff <= 0 ? '' : 'copper'}">${diff > 0 ? '+' : ''}${diff.toFixed(1)} kg since ${fmtDate(pts[0].created_at)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Bodyweight trend"><polyline fill="none" stroke="#6FA3B3" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${xy.map(p => p.join(',')).join(' ')}"/>${xy.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#6FA3B3"/>`).join('')}<circle cx="${xy[xy.length - 1][0]}" cy="${xy[xy.length - 1][1]}" r="5" fill="#CD9A63"/></svg></div>`;
  }

  /* ---------- Client home: note, WhatsApp, streak, weight ---------- */
  const baseHome = Client.home.bind(Client);
  Client.home = async function () {
    await Promise.all([baseHome(), Object.keys(SET).length ? null : loadSettings()]);
    const main = app.querySelector('main'); if (!main) return;
    const h1 = main.querySelector('h1');
    const extra = document.createElement('div');
    extra.innerHTML = `${waLink() ? `<a class="wa" href="${esc(waLink())}" target="_blank" rel="noopener">${waIcon} WhatsApp Greg</a>` : ''}
      ${SET.coach_note ? `<div class="card note"><span class="pill copper">From Greg</span><p style="margin:8px 0 0;font-weight:500">${esc(SET.coach_note)}</p></div>` : ''}`;
    h1.after(extra);
    const [{ data: ss }, { data: ci }] = await Promise.all([
      sb.from('sessions').select('completed_at').eq('client_id', me.id).not('completed_at', 'is', null).gte('completed_at', new Date(Date.now() - 200 * 864e5).toISOString()),
      sb.from('checkins').select('created_at,weight_kg').eq('client_id', me.id).not('weight_kg', 'is', null).order('created_at').limit(24)
    ]);
    const streak = streakFrom((ss || []).map(s => s.completed_at));
    const wk = main.querySelector('#week .card');
    if (wk) wk.insertAdjacentHTML('beforeend', `<p class="muted" style="margin:10px 0 0">${streak >= 2 ? `<b style="color:var(--copper)">${streak} weeks in a row.</b> Keep the streak going.` : streak === 1 ? 'One week down. Train this week to start a streak.' : 'Get a session in this week to start your streak.'}</p>`);
    const wc = weightChart(ci || []);
    if (wc) (main.querySelector('#replies') || main).insertAdjacentHTML('beforebegin', wc);
    welcome();
  };

  /* ---------- Workout: playlist button ---------- */
  const baseRender = Workout.render.bind(Workout);
  Workout.render = function () {
    baseRender();
    if (!SET.spotify_url) return;
    const h1 = app.querySelector('main h1');
    if (h1) h1.insertAdjacentHTML('afterend', `<a class="spot" href="${esc(SET.spotify_url)}" target="_blank" rel="noopener">${spotifyIcon} Train to Greg's playlist</a>`);
  };

  /* ---------- Workout finish: PB party + breathing ---------- */
  const baseFinish = Workout.finish.bind(Workout);
  Workout.finish = async function () {
    await baseFinish();
    const main = app.querySelector('main'); if (!main) return;
    const pbCard = [...main.querySelectorAll('.card')].find(c => /New personal bests/.test(c.textContent));
    const btn = main.querySelector('button');
    const b = document.createElement('div');
    b.innerHTML = `<div class="card" style="text-align:left;margin-top:16px"><p class="sub" style="margin:0">Quieter head</p><h3 style="margin:6px 0">2-minute breathing cool-down</h3><p class="muted" style="margin:0 0 12px">Bring your heart rate down before you head off.</p><button class="teal" id="bgo">Start breathing</button></div>`;
    if (btn) btn.before(b); else main.appendChild(b);
    main.querySelector('#bgo').onclick = () => breathe();
    if (pbCard) { const first = pbCard.querySelector('p:not(.sub)'); celebrate('New personal best', first ? first.textContent : 'You lifted more than ever before.'); }
  };

  /* ---------- Coach: Settings ---------- */
  const baseCoachHome = Coach.home.bind(Coach);
  Coach.home = async function () {
    await baseCoachHome();
    const top = app.querySelector('header.top');
    if (top && !top.querySelector('#setBtn')) top.querySelector('button.link')?.insertAdjacentHTML('beforebegin', '<button class="link" id="setBtn" style="margin-right:12px">Settings</button>');
    const sbtn = app.querySelector('#setBtn'); if (sbtn) sbtn.onclick = () => Coach.settings();
  };
  Coach.settings = async function () {
    coachNav('users');
    await loadSettings();
    app.innerHTML = `<header class="top"><button class="link" onclick="Coach.home()">\u2190 Today</button></header><main>
      <p class="sub">Settings</p><h1>Make it yours</h1>
      <form id="setf">
        <div class="card"><h3>Coach's note</h3><p class="muted" style="margin-top:0">Shows at the top of every client's home screen. Change it each week.</p><textarea name="coach_note">${esc(SET.coach_note || '')}</textarea></div>
        <div class="card"><h3>Welcome message</h3><p class="muted" style="margin-top:0">Pops up the first time a client opens the app.</p><textarea name="welcome" style="min-height:160px">${esc(SET.welcome || '')}</textarea></div>
        <div class="card"><h3>Spotify playlist</h3><p class="muted" style="margin-top:0">Paste the share link of a <b>public</b> playlist. Clients get a "Train to Greg's playlist" button on every workout.</p><input name="spotify_url" type="url" placeholder="https://open.spotify.com/playlist/\u2026" value="${esc(SET.spotify_url || '')}"></div>
        <div class="card"><h3>WhatsApp number</h3><p class="muted" style="margin-top:0">For the "WhatsApp Greg" button. UK numbers start 44 with no 0, e.g. 447889\u2026</p><input name="whatsapp" inputmode="tel" value="${esc(SET.whatsapp || '')}"></div>
        <button type="submit">Save</button>
      </form>
      <div class="card" style="margin-top:16px"><h3>Try the breathing cool-down</h3><p class="muted" style="margin-top:0">What clients get at the end of each workout.</p><button class="teal" id="tryb">Start 2-minute breathe</button></div></main>`;
    $('#tryb').onclick = () => breathe();
    $('#setf').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, rows = ['coach_note', 'welcome', 'spotify_url', 'whatsapp'].map(k => ({ key: k, value: f[k].value.trim() || null, updated_at: new Date().toISOString() }));
      if (rows[2].value && !/^https:\/\/open\.spotify\.com\//.test(rows[2].value)) return toast('That doesn\u2019t look like a Spotify link, mate');
      const { error } = await sb.from('app_settings').upsert(rows);
      if (error) return toast(error.message);
      rows.forEach(r => SET[r.key] = r.value); toast('Saved. Clients see it next time they open the app.');
    };
  };

  loadSettings();
})();
