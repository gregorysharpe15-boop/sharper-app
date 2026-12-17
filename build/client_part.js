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

