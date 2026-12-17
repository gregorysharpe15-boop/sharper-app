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
      toast('Added. Send them: ' + location.origin); Coach.home();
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
    pending.forEach(i => todo.push({ icon: 'Invite', text: `<b>${esc(i.full_name || i.email)}</b> hasn't set up their login yet`, sub: 'Send them the link: ' + location.host, go: null }));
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
