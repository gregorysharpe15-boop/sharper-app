/* Sharper Training app: the four pillars + client helpers
   Daily pillars tracker (move, fuel, breathe, sleep), weekly pillar score for the coach,
   check-in reminder for the client's calendar, "Book a call with Greg", guided meditation days. */
(function () {
  const PILLARS = [
    { k: 'move', label: 'Moved', hint: 'Trained, walked or 8k steps', icon: '<path d="M13 4a2 2 0 1 0 0 .01M9 20l2-6 3 3v5M7 12l3-3 3 1 2 3h3"/>' },
    { k: 'fuel', label: 'Fuelled', hint: 'Protein and veg at most meals', icon: '<path d="M4 11h16a8 8 0 0 1-16 0zM8 7c0-1.5 1-2 1-3M12 7c0-1.5 1-2 1-3M16 7c0-1.5 1-2 1-3"/>' },
    { k: 'breathe', label: 'Quiet head', hint: '2 minutes of breathing', icon: '<path d="M3 12h4l2-4 3 8 2-4h7"/>' },
    { k: 'sleep', label: 'Slept 7h+', hint: 'Lights out on time', icon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>' }
  ];
  const ico = p => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ymd = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const monday = () => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const SET = () => { try { return window.SHARPER_SETTINGS || {}; } catch { return {}; } };

  const css = document.createElement('style');
  css.textContent = `.pillars{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px}
  .pil{background:transparent;border:1.5px solid rgba(111,163,179,.45);color:inherit;border-radius:14px;padding:10px 4px 8px;display:flex;flex-direction:column;align-items:center;gap:4px;font:600 .72rem Montserrat,sans-serif;cursor:pointer;min-height:76px;width:auto;margin:0}
  .pil.on{background:#6FA3B3;border-color:#6FA3B3;color:#13222C}
  .pil:active{transform:scale(.96)}
  .pweek{display:flex;gap:4px;margin-top:12px;align-items:flex-end}
  .pweek div{flex:1;text-align:center;font-size:.65rem;opacity:.75}
  .pweek i{display:block;height:4px;border-radius:2px;background:rgba(111,163,179,.25);margin-bottom:4px}
  .pweek i.f1{background:rgba(111,163,179,.5)}.pweek i.f2{background:rgba(111,163,179,.75)}.pweek i.f3{background:#6FA3B3}.pweek i.f4{background:#CD9A63}
  .quick{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}
  .quick a,.quick button{display:flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;font-size:.85rem;margin:0;padding:12px 8px}`;
  document.head.appendChild(css);

  /* ---------- Pillars card ---------- */
  async function pillarsCard(host) {
    const mon = monday(), today = ymd(new Date());
    host.innerHTML = `<div class="card" id="pillarsCard"><div class="row between"><div><p class="sub" style="margin:0">Today's four pillars</p><h3 style="margin:4px 0 0" id="pilHead">Tap what you've done</h3></div><span class="pill" id="pilScore">0/4</span></div>
      <div class="pillars">${PILLARS.map(p => `<button class="pil" data-p="${p.k}" title="${esc(p.hint)}">${ico(p.icon)}<span>${p.label}</span></button>`).join('')}</div>
      <div class="pweek" id="pweek"></div><p class="muted" id="pilNote" style="margin:8px 0 0;font-size:.8rem"></p></div>`;
    let rows = [];
    try { const { data } = await sb.from('habits').select('day,pillar,done').eq('client_id', me.id).gte('day', ymd(mon)); rows = data || []; } catch {}
    const state = {}; rows.forEach(r => { if (r.done) (state[r.day] = state[r.day] || new Set()).add(r.pillar); });
    const draw = () => {
      const t = state[today] || new Set();
      host.querySelectorAll('.pil').forEach(b => b.classList.toggle('on', t.has(b.dataset.p)));
      $('#pilScore').textContent = t.size + '/4';
      $('#pilScore').className = 'pill' + (t.size === 4 ? ' copper' : '');
      $('#pilHead').textContent = t.size === 4 ? 'All four. Proper day.' : t.size ? 'Good going, keep stacking' : "Tap what you've done";
      const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
      let wk = 0;
      $('#pweek').innerHTML = days.map((d, i) => { const dt = new Date(mon); dt.setDate(mon.getDate() + i); const n = (state[ymd(dt)] || new Set()).size; wk += n; return `<div><i class="f${n}"></i>${d}</div>`; }).join('');
      $('#pilNote').textContent = `${wk} of 28 this week. Consistency is the fourth pillar: small ticks, every day.`;
    };
    draw();
    host.querySelectorAll('.pil').forEach(b => b.onclick = () => {
      const k = b.dataset.p, t = state[today] = state[today] || new Set(), on = !t.has(k);
      on ? t.add(k) : t.delete(k);
      draw(); if (on) { buzz(30); beep(on && t.size === 4 ? 1100 : 760, .08, .35); }
      Q.upsert('habits', { client_id: me.id, day: today, pillar: k, done: on, updated_at: new Date().toISOString() }, 'client_id,day,pillar');
      if (on && k === 'breathe' && window.SharperBreathe && confirm('Do your 2-minute breathe now?')) window.SharperBreathe();
    });
  }

  /* ---------- Check-in reminder (.ics, repeats weekly, Sunday 6pm) ---------- */
  function reminderIcs() {
    const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); // next Sunday
    const p = n => String(n).padStart(2, '0');
    const day = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sharper Training//App//EN', 'BEGIN:VEVENT',
      'UID:sharper-checkin-' + me.id + '@sharpertraining.co.uk', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      `DTSTART;TZID=Europe/London:${day}T180000`, `DTEND;TZID=Europe/London:${day}T181000`, 'RRULE:FREQ=WEEKLY;BYDAY=SU',
      'SUMMARY:Sharper check-in (2 mins)', 'DESCRIPTION:Tell Greg how your week went: ' + APP_URL, 'URL:' + APP_URL,
      'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Sharper check-in time', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'sharper-check-in.ics'; document.body.appendChild(a); a.click(); a.remove();
    toast('Open it and tap Add. Every Sunday at 6pm your phone will remind you.', 4200);
  }

  function quickRow() {
    const book = SET().booking_url;
    return `<div class="quick"><button class="ghost" id="remBtn">${ico('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>')} Check-in reminder</button>
      ${book ? `<a class="btn ghost" href="${esc(book)}" target="_blank" rel="noopener">${ico('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>')} Book a call</a>` : ''}</div>`;
  }

  /* ---------- Client home ---------- */
  const prevHome = Client.home.bind(Client);
  Client.home = async function () {
    await prevHome();
    const main = app.querySelector('main'); if (!main || main.querySelector('#pillarsCard')) return;
    const wk = main.querySelector('#week');
    const host = document.createElement('div');
    if (wk) wk.after(host); else main.appendChild(host);
    host.insertAdjacentHTML('afterend', quickRow());
    $('#remBtn').onclick = reminderIcs;
    pillarsCard(host);
  };

  /* ---------- After a check-in: offer the reminder once ---------- */
  const prevCheckin = Client.checkin.bind(Client);
  Client.checkin = async function () {
    await prevCheckin();
    const main = app.querySelector('main'); if (!main) return;
    let asked = false; try { asked = localStorage.getItem('sharper_rem_' + me.id); } catch {}
    if (!asked) main.insertAdjacentHTML('beforeend', `<div class="card" id="remCard"><h3 style="margin-top:0">Never forget your check-in</h3><p class="muted" style="margin-top:0">Add a weekly Sunday 6pm reminder to your phone's calendar. One tap.</p><button class="teal" id="remBtn2">Add reminder</button></div>`);
    const b = $('#remBtn2'); if (b) b.onclick = () => { reminderIcs(); try { localStorage.setItem('sharper_rem_' + me.id, '1'); } catch {} $('#remCard').remove(); };
  };

  /* ---------- Workout: guided breathing on meditation days ---------- */
  const prevRender = Workout.render.bind(Workout);
  Workout.render = function () {
    prevRender();
    const items = this.items || [];
    const med = items.find(i => /meditat|breath/i.test(i.exercise_name || ''));
    if (!med || /cool/i.test(med.exercise_name)) return;
    const mins = parseInt(med.reps) || 10;
    const exEl = app.querySelectorAll('#exs > *')[items.indexOf(med)];
    exEl?.querySelectorAll('.sethead, .set').forEach(el => el.style.display = 'none');
    if (items.length === 1) { const go = $('#go'); if (go) go.style.display = 'none'; }
    const h1 = app.querySelector('main h1');
    if (h1) h1.insertAdjacentHTML('afterend', `<div class="card note"><span class="pill copper">Quiet head</span><h3 style="margin:8px 0 4px">${mins}-minute guided breathe</h3><p class="muted" style="margin:0 0 12px">Soft tones guide you in for 4, out for 6. Screen stays on.</p><button class="teal" id="medGo">Start guided breathe</button></div>`);
    $('#medGo').onclick = () => window.SharperBreathe(async () => {
      try { await Q.upsert('habits', { client_id: me.id, day: ymd(new Date()), pillar: 'breathe', done: true, updated_at: new Date().toISOString() }, 'client_id,day,pillar'); } catch {}
      toast('Logged as Quiet head for today. Nice work.');
    }, mins * 60);
  };


  /* ---------- Shareable workout card (learned from Hevy) + auto-tick "Moved" ---------- */
  const T0 = 'sharper_t0';
  const prevStart = Workout.start.bind(Workout);
  Workout.start = async function () { try { localStorage.setItem(T0, String(Date.now())); } catch {} return prevStart(); };
  const likeWhat = kg => {
    const things = [[12000, 'a London bus', 'London buses'], [1500, 'a car', 'cars'], [400, 'a grand piano', 'grand pianos'], [100, 'a baby elephant', 'baby elephants']];
    for (const [w, one, many] of things) { const n = kg / w; if (n >= 1) { const r = Math.round(n * 10) / 10; return `the weight of ${r === 1 ? one : r + ' ' + many}`; } }
    return '';
  };
  async function shareCard(d) {
    const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    try { await document.fonts.ready; } catch {}
    g.fillStyle = '#13222C'; g.fillRect(0, 0, W, H);
    const logo = new Image(); logo.src = 'assets/sharper-training-mark-dark.svg';
    await new Promise(r => { logo.onload = r; logo.onerror = r; });
    try { g.drawImage(logo, W / 2 - 200, 170, 400, 400); } catch {}
    g.textAlign = 'center'; g.fillStyle = '#6FA3B3'; g.font = '600 44px Montserrat, sans-serif';
    g.fillText('WORKOUT DONE', W / 2, 680);
    g.fillStyle = '#FFFFFF'; g.font = '700 76px Montserrat, sans-serif';
    const title = d.title.length > 26 ? d.title.slice(0, 25) + '\u2026' : d.title; g.fillText(title, W / 2, 790);
    const stats = [[d.mins + ' min', 'Time'], [d.sets, 'Sets'], [Math.round(d.kg).toLocaleString() + ' kg', 'Lifted']];
    stats.forEach(([v, l], i) => { const x = W / 2 + (i - 1) * 330; g.fillStyle = '#FFFFFF'; g.font = '700 70px Montserrat, sans-serif'; g.fillText(v, x, 1000); g.fillStyle = '#6FA3B3'; g.font = '500 36px Montserrat, sans-serif'; g.fillText(l, x, 1055); });
    let y = 1200;
    if (d.like) { g.fillStyle = '#CD9A63'; g.font = '600 46px Montserrat, sans-serif'; g.fillText('That\u2019s ' + d.like, W / 2, y); y += 90; }
    if (d.pbs) { g.fillStyle = '#CD9A63'; g.font = '700 52px Montserrat, sans-serif'; g.fillText(`BOSH! ${d.pbs} new personal best${d.pbs > 1 ? 's' : ''}`, W / 2, y); }
    g.fillStyle = '#FFFFFF'; g.font = '600 44px Montserrat, sans-serif'; g.fillText('Stronger body. Quieter head.', W / 2, 1680);
    g.fillStyle = '#6FA3B3'; g.font = '500 36px Montserrat, sans-serif'; g.fillText('sharpertraining.co.uk', W / 2, 1750);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const file = new File([blob], 'sharper-workout.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text: 'Session done with Sharper Training' }); } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sharper-workout.png'; document.body.appendChild(a); a.click(); a.remove();
    toast('Saved. Post it to your story and tag Greg.');
  }
  const prevFinish = Workout.finish.bind(Workout);
  Workout.finish = async function () {
    const logs = Object.values(this.logs || {}).filter(l => l.done), title = this.workout?.title || 'Workout';
    let t0 = 0; try { t0 = +localStorage.getItem(T0) || 0; localStorage.removeItem(T0); } catch {}
    await prevFinish();
    const kg = logs.reduce((a, l) => a + (+l.weight || 0) * (parseInt(l.reps) || 0), 0);
    const mins = t0 ? Math.max(1, Math.round((Date.now() - t0) / 60000)) : '\u2013';
    try { Q.upsert('habits', { client_id: me.id, day: ymd(new Date()), pillar: 'move', done: true, updated_at: new Date().toISOString() }, 'client_id,day,pillar'); } catch {}
    const main = app.querySelector('main'); if (!main) return;
    const pbCard = [...main.querySelectorAll('.card')].find(c => /New personal bests/.test(c.textContent));
    const pbs = pbCard ? pbCard.querySelectorAll('p:not(.sub)').length : 0;
    const like = kg >= 100 ? likeWhat(kg) : '';
    const box = document.createElement('div');
    box.innerHTML = `<div class="card" style="text-align:left"><div class="row between" style="text-align:center">
      <div><div class="big" style="font-size:1.5rem">${mins}</div><span class="muted" style="font-size:.75rem">minute${mins === 1 ? '' : 's'}</span></div>
      <div><div class="big" style="font-size:1.5rem">${logs.length}</div><span class="muted" style="font-size:.75rem">sets</span></div>
      <div><div class="big" style="font-size:1.5rem">${Math.round(kg).toLocaleString()}</div><span class="muted" style="font-size:.75rem">kg lifted</span></div></div>
      ${like ? `<p style="margin:12px 0 0;text-align:center;font-weight:600;color:var(--copper)">That\u2019s ${esc(like)}.</p>` : ''}
      <p class="muted" style="margin:8px 0 12px;text-align:center;font-size:.8rem">"Moved" is ticked off on today's pillars.</p>
      <button class="ghost" id="shareGo">Share my workout</button></div>`;
    const h1 = main.querySelector('h1'); (h1?.nextElementSibling || h1)?.after(box);
    $('#shareGo').onclick = () => shareCard({ title, mins, sets: logs.length, kg, like, pbs });
  };

  /* ---------- Coach: pillar score on each client card ---------- */
  const prevCoachHome = Coach.home.bind(Coach);
  Coach.home = async function () {
    await prevCoachHome();
    let rows = [];
    try { const { data } = await sb.from('habits').select('client_id,done').eq('done', true).gte('day', ymd(monday())); rows = data || []; } catch {}
    app.querySelectorAll('#cl [data-id]').forEach(c => {
      const n = rows.filter(r => r.client_id === c.dataset.id).length;
      c.querySelector('.row[style*="flex-wrap"]')?.insertAdjacentHTML('beforeend', `<span class="pill ${n >= 14 ? '' : 'copper'}">Pillars ${n}/28</span>`);
    });
  };

  /* ---------- Coach: client page pillars summary ---------- */
  const prevClient = Coach.client.bind(Coach);
  Coach.client = async function (id) {
    await prevClient(id);
    const main = app.querySelector('main'); if (!main) return;
    const since = new Date(); since.setDate(since.getDate() - 27);
    let rows = [];
    try { const { data } = await sb.from('habits').select('day,pillar').eq('client_id', id).eq('done', true).gte('day', ymd(since)); rows = data || []; } catch {}
    const h1 = main.querySelector('h1');
    const per = PILLARS.map(p => `<div style="text-align:center"><div class="big" style="font-size:1.4rem">${rows.filter(r => r.pillar === p.k).length}</div><span class="muted" style="font-size:.72rem">${p.label}</span></div>`).join('');
    h1?.insertAdjacentHTML('afterend', `<div class="card"><p class="sub" style="margin:0 0 8px">Four pillars, last 4 weeks (days ticked)</p><div class="row between">${per}</div></div>`);
  };

  /* ---------- Coach settings: booking link ---------- */
  const prevSettings = Coach.settings;
  Coach.settings = async function () {
    await prevSettings.call(Coach);
    const form = $('#setf'); if (!form) return;
    let cur = '';
    try { const { data } = await sb.from('app_settings').select('value').eq('key', 'booking_url').maybeSingle(); cur = data?.value || ''; } catch {}
    form.querySelector('button[type=submit]').insertAdjacentHTML('beforebegin', `<div class="card"><h3>Book a call link</h3><p class="muted" style="margin-top:0">Your Calendly link for client calls. Clients get a "Book a call" button on their home screen. Leave blank to hide it.</p><input name="booking_url" type="url" placeholder="https://calendly.com/\u2026" value="${esc(cur)}"></div>`);
    form.addEventListener('submit', async () => {
      const v = form.booking_url.value.trim() || null;
      await sb.from('app_settings').upsert({ key: 'booking_url', value: v, updated_at: new Date().toISOString() });
      window.SHARPER_SETTINGS = Object.assign(window.SHARPER_SETTINGS || {}, { booking_url: v });
    });
  };

  // load settings for the booking button
  (async () => { try { const { data } = await sb.from('app_settings').select('key,value'); const o = {}; (data || []).forEach(r => o[r.key] = r.value); window.SHARPER_SETTINGS = o; } catch {} })();
})();
