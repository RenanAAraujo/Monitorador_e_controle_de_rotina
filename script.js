/* =========================================================
   1. ESTADO E PERSISTÊNCIA
   ========================================================= */
const KEY = 'rotina.v2';
const THEMES = {
  indigo: {name:'Índigo', color:'#6366f1'},
  floresta: {name:'Floresta', color:'#0d9488'},
  oceano: {name:'Oceano', color:'#0284c7'},
  terracota: {name:'Terracota', color:'#c85a32'},
  lavanda: {name:'Lavanda', color:'#8b5cf6'},
  cafe: {name:'Café', color:'#b45309'}
};
const PRIO = {low:{l:'Baixa',c:'var(--p-low)',o:0}, med:{l:'Média',c:'var(--p-med)',o:1}, high:{l:'Alta',c:'var(--p-high)',o:2}};
const REC = {none:'', daily:'Diária', weekdays:'Dias úteis', weekly:'Semanal'};
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate()+n); return dstr(d); };
const todayStr = () => dstr(new Date());

const Store = {
  state: null,
  defaults() {
    const t = todayStr();
    const tags = [
      {id:'t1', name:'Estudos', color:'#6366f1'}, {id:'t2', name:'Trabalho', color:'#0ea5e9'},
      {id:'t3', name:'Saúde', color:'#10b981'}, {id:'t4', name:'Pessoal', color:'#e0709a'}
    ];
    const s = (title, desc, date, start, end, est, prio, tagIds, rec, alert, subs=[], url='') =>
      ({id:uid(), title, desc, date, start, end, est, prio, tags:tagIds, rec, alert, subs, url, doneDates:[], sample:true, notified:{}});
    return {
      tags, theme:'indigo', layout:'timeline',
      mode: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
      tasks: [
        s('Caminhada matinal', 'Manter ritmo constante ao ar livre.', t, '07:00', '07:30', '30', 'med', ['t3'], 'weekdays', '0', [
          {id:uid(), text:'Alongamento 5 min', done:true},
          {id:uid(), text:'Caminhar 3 km', done:false}
        ]),
        s('Reunião de planejamento', 'Revisar prioridades da semana e alinhar entregas.', t, '10:00', '11:00', '60', 'high', ['t2'], 'weekly', '15', [
          {id:uid(), text:'Levantar métricas da semana passada', done:true},
          {id:uid(), text:'Definir metas da sprint', done:false}
        ], 'https://meet.google.com'),
        s('Estudar JavaScript', 'Capítulo sobre Promises e async/await.', t, '14:00', '15:30', '90', 'med', ['t1'], 'daily', '60'),
        s('Enviar relatório mensal', 'Consolidar dados financeiros e anexar planilha.', addDays(t, 2), '09:00', '', '45', 'high', ['t2'], 'none', '60')
      ]
    };
  },
  load() {
    try { this.state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { this.state = null; }
    if (!this.state) { this.state = this.defaults(); this.save(); }
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) {} }
};

/* =========================================================
   2. LÓGICA DE TAREFAS
   ========================================================= */
function occursOn(t, date) {
  if (date < t.date) return false;
  if (t.rec === 'none') return date === t.date;
  if (t.rec === 'daily') return true;
  const wd = new Date(date + 'T12:00').getDay();
  if (t.rec === 'weekdays') return wd >= 1 && wd <= 5;
  if (t.rec === 'weekly') return wd === new Date(t.date + 'T12:00').getDay();
  return false;
}
const isDoneOn = (t, date) => t.doneDates.includes(date);
function nextDate(t, from) {
  for (let i = 0; i < 14; i++) { const d = addDays(from, i); if (occursOn(t, d)) return d; }
  return null;
}
function occurrences(view) {
  const today = todayStr(), out = [];
  Store.state.tasks.forEach(t => {
    if (view === 'today') { if (occursOn(t, today)) out.push({t, date:today}); }
    else if (view === 'upcoming') {
      for (let i = 1; i <= 7; i++) { const d = addDays(today, i); if (occursOn(t, d)) out.push({t, date:d}); }
    } else if (view === 'done') {
      t.doneDates.forEach(d => out.push({t, date:d}));
    } else {
      const d = t.rec === 'none' ? t.date : (nextDate(t, today) || t.date);
      out.push({t, date:d});
    }
  });
  return out;
}

/* =========================================================
   3. NOTIFICAÇÕES
   ========================================================= */
const Notifier = {
  ctx: null,
  beep() {
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(.001, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(.12, this.ctx.currentTime + .05);
      g.gain.exponentialRampToValueAtTime(.001, this.ctx.currentTime + .6);
      o.connect(g); g.connect(this.ctx.destination); o.start(); o.stop(this.ctx.currentTime + .6);
    } catch (e) {}
  },
  toast(title, text) {
    const el = document.createElement('div'); el.className = 'toast';
    el.innerHTML = '<i data-lucide="bell-ring"></i><div><b></b><span></span></div>';
    el.querySelector('b').textContent = title; el.querySelector('span').textContent = text;
    document.getElementById('toasts').appendChild(el);
    if (window.lucide) lucide.createIcons();
    setTimeout(() => { el.style.transition = '.3s'; el.style.opacity = 0; setTimeout(() => el.remove(), 300); }, 5000);
  },
  fire(title, text) {
    this.toast(title, text); this.beep();
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification(title, {body:text}); } catch (e) {}
    }
  },
  ask() { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); },
  check() {
    const now = new Date(), today = dstr(now), nowMin = now.getHours()*60 + now.getMinutes();
    let changed = false;
    Store.state.tasks.forEach(t => {
      if (t.alert === '' || !t.start || !occursOn(t, today) || isDoneOn(t, today)) return;
      const [h, m] = t.start.split(':').map(Number);
      const target = h*60 + m - Number(t.alert);
      if (nowMin >= target && nowMin <= target + 5 && t.notified[today] !== true) {
        t.notified[today] = true; changed = true;
        const when = Number(t.alert) === 0 ? 'agora' : `em ${t.alert === '60' ? '1 hora' : t.alert + ' min'}`;
        this.fire(t.title, `Começa ${when} (${t.start}).`);
      }
    });
    if (changed) Store.save();
  }
};

/* =========================================================
   4. INTERFACE (DOM)
   ========================================================= */
const $ = id => document.getElementById(id);
const ui = {view:'today', tag:'', prio:'', q:'', sort:'time', editing:null, tempSubs:[]};
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tagById = id => Store.state.tags.find(t => t.id === id);
const fmtDate = (d, long) => new Date(d + 'T12:00').toLocaleDateString('pt-BR', long ? {weekday:'long', day:'numeric', month:'long'} : {weekday:'short', day:'numeric', month:'short'});
const fmtMin = m => { const n = Number(m); if (!n) return ''; const h = Math.floor(n/60), r = n%60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
const VIEWS = {today:'Hoje', upcoming:'Próximos dias', all:'Todas as tarefas', done:'Concluídas'};

function renderIcons() {
  if (window.lucide && typeof lucide.createIcons === 'function') {
    lucide.createIcons();
  }
}

function applyTheme() {
  const r = document.documentElement, s = Store.state;
  r.dataset.theme = s.theme; r.dataset.mode = s.mode;
  document.querySelectorAll('.swatch').forEach(b => b.classList.toggle('on', b.dataset.t === s.theme));
  $('modeBtn').querySelector('span').textContent = s.mode === 'dark' ? 'Modo claro' : 'Modo noturno';
  const iconEl = $('modeBtn').querySelector('svg, i');
  if (iconEl) iconEl.outerHTML = `<i data-lucide="${s.mode === 'dark' ? 'sun' : 'moon'}"></i>`;
  $('vTimeline').classList.toggle('active', s.layout !== 'grid');
  $('vGrid').classList.toggle('active', s.layout === 'grid');
  renderIcons();
}

function renderSide() {
  const tk = Store.state.tasks, today = todayStr();
  const todayPending = tk.filter(t => occursOn(t, today) && !isDoneOn(t, today)).length;
  $('c-today').textContent = todayPending;
  const bBadge = $('bc-today');
  bBadge.textContent = todayPending;
  bBadge.hidden = todayPending === 0;

  $('c-upcoming').textContent = occurrences('upcoming').length;
  $('c-all').textContent = tk.length;
  $('c-done').textContent = tk.reduce((n, t) => n + t.doneDates.length, 0);
  $('sideTags').innerHTML = Store.state.tags.map(t =>
    `<button type="button" class="nav-btn ${ui.tag === t.id ? 'active' : ''}" data-tag="${t.id}"><span class="dot" style="background:${t.color}"></span>${esc(t.name)}
     <span class="count" data-deltag="${t.id}" title="Excluir tag" style="cursor:pointer">×</span></button>`).join('');
  const cur = $('fTag').value;
  $('fTag').innerHTML = '<option value="">Todas as tags</option>' + Store.state.tags.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  $('fTag').value = ui.tag || (Store.state.tags.some(t => t.id === cur) ? cur : '');
  $('clearSamples').hidden = !tk.some(t => t.sample);
}

function renderStats() {
  const today = todayStr(), list = Store.state.tasks.filter(t => occursOn(t, today));
  const pending = list.filter(t => !isDoneOn(t, today));
  const done = list.length - pending.length;
  const pct = list.length ? Math.round(done / list.length * 100) : 0;
  const totalMin = pending.reduce((acc, t) => acc + (Number(t.est) || 0), 0);
  const highCount = pending.filter(t => t.prio === 'high').length;

  $('progText').textContent = `${done} de ${list.length} concluídas hoje`;
  $('progPct').textContent = pct + '%';
  $('progBar').style.width = pct + '%';
  $('statTime').textContent = totalMin ? fmtMin(totalMin) : '0m';
  $('statHigh').textContent = highCount;
}

function taskHTML({t, date}) {
  const done = isDoneOn(t, date), pr = PRIO[t.prio];
  const time = t.start ? `<span class="chip"><i data-lucide="clock"></i>${t.start}${t.end ? ' – ' + t.end : ''}</span>` : '';
  const est = t.est ? `<span class="chip"><i data-lucide="hourglass"></i>${fmtMin(t.est)}</span>` : '';
  const rec = t.rec !== 'none' ? `<span class="chip"><i data-lucide="repeat"></i>${REC[t.rec]}</span>` : '';
  const al = t.alert !== '' ? `<span class="chip"><i data-lucide="bell"></i>${t.alert === '0' ? 'No horário' : t.alert === '60' ? '1h antes' : t.alert + 'm antes'}</span>` : '';
  const link = t.url ? `<a class="chip link" href="${esc(t.url)}" target="_blank" rel="noopener"><i data-lucide="external-link"></i>Link</a>` : '';
  const tags = t.tags.map(tagById).filter(Boolean).map(g => `<span class="chip tag" style="--c:${g.color}">${esc(g.name)}</span>`).join('');
  const first = t.tags.map(tagById).filter(Boolean)[0];

  let subsHTML = '';
  if (t.subs && t.subs.length) {
    const sDone = t.subs.filter(s => s.done).length;
    const sPct = Math.round((sDone / t.subs.length) * 100);
    subsHTML = `<div class="sub-box">
      <div class="sub-prog"><span>Etapas: ${sDone}/${t.subs.length}</span><div class="sub-bar"><div style="width:${sPct}%"></div></div></div>
      ${t.subs.map(s => `<label class="sub-item ${s.done ? 'checked' : ''}"><input type="checkbox" data-sub="${s.id}" ${s.done ? 'checked' : ''}><span>${esc(s.text)}</span></label>`).join('')}
    </div>`;
  }

  return `<article class="card task ${done ? 'done' : ''}" data-id="${t.id}" data-date="${date}" style="--tc:${first ? first.color : 'var(--primary-color)'}">
    <div class="check-wrap" data-act="toggle" role="button" tabindex="0" aria-label="Concluir"><div class="check"><i data-lucide="check"></i></div></div>
    <div class="body">
      <div class="title-row">
        <span class="title">${esc(t.title)}</span>
        <div class="actions">
          <button type="button" class="icon-btn" data-act="dup" title="Duplicar" aria-label="Duplicar"><i data-lucide="copy"></i></button>
          <button type="button" class="icon-btn" data-act="edit" title="Editar" aria-label="Editar"><i data-lucide="pencil"></i></button>
          <button type="button" class="icon-btn" data-act="del" title="Excluir" aria-label="Excluir"><i data-lucide="trash-2"></i></button>
        </div>
      </div>
      ${t.desc ? `<div class="desc">${esc(t.desc)}</div>` : ''}
      ${subsHTML}
      <div class="meta"><span class="prio" style="--pc:${pr.c}">${pr.l}</span>${time}${est}${rec}${al}${link}${tags}</div>
    </div>
  </article>`;
}

function render() {
  const q = ui.q.trim().toLowerCase();
  let occ = occurrences(ui.view).filter(({t}) =>
    (!ui.tag || t.tags.includes(ui.tag)) &&
    (!ui.prio || t.prio === ui.prio) &&
    (!q || t.title.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || (t.subs && t.subs.some(s => s.text.toLowerCase().includes(q))))
  );

  occ.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    if (ui.sort === 'prio') return PRIO[b.t.prio].o - PRIO[a.t.prio].o;
    if (ui.sort === 'title') return a.t.title.localeCompare(b.t.title);
    return (a.t.start || '99:99').localeCompare(b.t.start || '99:99') || PRIO[b.t.prio].o - PRIO[a.t.prio].o;
  });

  $('viewTitle').textContent = VIEWS[ui.view];
  $('viewDate').textContent = fmtDate(todayStr(), true);
  $('statsSection').style.display = ui.view === 'today' ? '' : 'none';
  document.querySelectorAll('#nav .nav-btn, #bottomNav .b-btn').forEach(b => b.classList.toggle('active', b.dataset.view === ui.view));

  const wrapClass = Store.state.layout === 'grid' ? 'grid-view' : 'timeline';

  if (!occ.length) {
    $('list').innerHTML = `<div class="empty"><i data-lucide="coffee"></i><p>Nenhuma tarefa encontrada por aqui.</p></div>`;
  } else if (ui.view === 'today') {
    $('list').innerHTML = `<div class="${wrapClass}">${occ.map(taskHTML).join('')}</div>`;
  } else {
    let html = '', last = '';
    occ.forEach(o => {
      if (o.date !== last) {
        if (last) html += '</div>';
        html += `<div class="group-title">${fmtDate(o.date)}</div><div class="${wrapClass}">`;
        last = o.date;
      }
      html += taskHTML(o);
    });
    $('list').innerHTML = html + '</div>';
  }
  renderSide(); renderStats(); renderIcons();
}

/* ---------- Modal e Subtarefas ---------- */
function renderModalSubs() {
  $('f-sublist').innerHTML = ui.tempSubs.map((s, idx) => `
    <div class="sub-row">
      <input type="checkbox" ${s.done ? 'checked' : ''} onchange="ui.tempSubs[${idx}].done=this.checked" style="width:18px;height:18px;min-height:18px;min-width:18px;flex:none">
      <input type="text" value="${esc(s.text)}" oninput="ui.tempSubs[${idx}].text=this.value" maxlength="80">
      <button type="button" class="icon-btn" onclick="ui.tempSubs.splice(${idx},1);renderModalSubs()"><i data-lucide="x"></i></button>
    </div>`).join('');
  renderIcons();
}

$('f-subadd').addEventListener('click', () => {
  const inp = $('f-subinput'), txt = inp.value.trim();
  if (!txt) return;
  ui.tempSubs.push({id:uid(), text:txt, done:false});
  inp.value = ''; renderModalSubs(); inp.focus();
});
$('f-subinput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('f-subadd').click(); } });

function renderTagPick(sel = []) {
  $('f-tags').innerHTML = Store.state.tags.map(t =>
    `<label style="--c:${t.color}"><input type="checkbox" value="${t.id}" ${sel.includes(t.id) ? 'checked' : ''}>${esc(t.name)}</label>`).join('');
}

function closeModal() {
  const m = $('modal');
  if (typeof m.close === 'function' && m.open) m.close();
  else m.removeAttribute('open');
}

function openModal(t = null) {
  ui.editing = t ? t.id : null;
  ui.tempSubs = t && t.subs ? JSON.parse(JSON.stringify(t.subs)) : [];
  $('modalTitle').textContent = t ? 'Editar tarefa' : 'Nova tarefa';
  $('f-title').value = t ? t.title : '';
  $('f-desc').value = t ? t.desc : '';
  $('f-date').value = t ? t.date : todayStr();
  $('f-start').value = t ? t.start : '';
  $('f-end').value = t ? t.end : '';
  $('f-est').value = t ? (t.est || '') : '';
  $('f-rec').value = t ? t.rec : 'none';
  $('f-alert').value = t ? t.alert : '';
  $('f-url').value = t ? (t.url || '') : '';
  
  const prioVal = t ? t.prio : 'med';
  const radio = document.querySelector(`input[name="prio"][value="${prioVal}"]`);
  if (radio) radio.checked = true;

  renderTagPick(t ? t.tags : []);
  renderModalSubs();

  const m = $('modal');
  if (typeof m.showModal === 'function') {
    if (!m.open) m.showModal();
  } else {
    m.setAttribute('open', '');
  }
  m.scrollTop = 0;
  if (window.innerWidth > 820) $('f-title').focus();
}

$('form').addEventListener('submit', e => {
  e.preventDefault();
  const checkedPrio = document.querySelector('input[name="prio"]:checked');
  const data = {
    title: $('f-title').value.trim(),
    desc: $('f-desc').value.trim(),
    date: $('f-date').value,
    start: $('f-start').value,
    end: $('f-end').value,
    est: $('f-est').value,
    rec: $('f-rec').value,
    alert: $('f-alert').value,
    url: $('f-url').value.trim(),
    subs: ui.tempSubs.filter(s => s.text.trim() !== ''),
    prio: checkedPrio ? checkedPrio.value : 'med',
    tags: [...document.querySelectorAll('#f-tags input:checked')].map(i => i.value)
  };
  if (!data.title || !data.date) return;
  if (data.alert !== '' && !data.start) { Notifier.toast('Defina um horário', 'O lembrete precisa de um horário de início.'); return; }
  if (data.end && data.start && data.end < data.start) { Notifier.toast('Horário inválido', 'O fim deve ser depois do início.'); return; }
  
  if (ui.editing) {
    const t = Store.state.tasks.find(x => x.id === ui.editing);
    if (t) Object.assign(t, data, {notified:{}, sample:false});
  } else {
    Store.state.tasks.push({id:uid(), ...data, doneDates:[], sample:false, notified:{}});
  }
  if (data.alert !== '') Notifier.ask();
  Store.save();
  closeModal();
  render();
  Notifier.toast(ui.editing ? 'Tarefa atualizada' : 'Tarefa criada', data.title);
});

$('cancel').addEventListener('click', closeModal);
$('closeModalX').addEventListener('click', closeModal);
$('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });

$('nt-add').addEventListener('click', () => {
  const name = $('nt-name').value.trim(); if (!name) return;
  if (Store.state.tags.some(t => t.name.toLowerCase() === name.toLowerCase())) { Notifier.toast('Tag já existe', name); return; }
  const checked = [...document.querySelectorAll('#f-tags input:checked')].map(i => i.value);
  const tag = {id:uid(), name, color:$('nt-color').value};
  Store.state.tags.push(tag); Store.save(); renderTagPick([...checked, tag.id]); $('nt-name').value = ''; renderSide();
});

/* ---------- Eventos ---------- */
$('list').addEventListener('change', e => {
  if (e.target.matches('[data-sub]')) {
    const card = e.target.closest('.task'), t = Store.state.tasks.find(x => x.id === card.dataset.id);
    const sub = t.subs.find(s => s.id === e.target.dataset.sub);
    if (sub) { sub.done = e.target.checked; Store.save(); render(); }
  }
});

$('list').addEventListener('click', e => {
  const btn = e.target.closest('[data-act]'); if (!btn) return;
  const card = btn.closest('.task'), t = Store.state.tasks.find(x => x.id === card.dataset.id), date = card.dataset.date;
  if (btn.dataset.act === 'toggle') {
    const i = t.doneDates.indexOf(date);
    i >= 0 ? t.doneDates.splice(i, 1) : t.doneDates.push(date);
    Store.save(); render();
  } else if (btn.dataset.act === 'edit') {
    openModal(t);
  } else if (btn.dataset.act === 'dup') {
    const copy = JSON.parse(JSON.stringify(t));
    copy.id = uid(); copy.title += ' (cópia)'; copy.doneDates = []; copy.notified = {};
    Store.state.tasks.push(copy); Store.save(); render();
    Notifier.toast('Tarefa duplicada', copy.title);
  } else if (btn.dataset.act === 'del') {
    if (!confirm(`Excluir "${t.title}"${t.rec !== 'none' ? ' e todas as suas repetições' : ''}?`)) return;
    Store.state.tasks = Store.state.tasks.filter(x => x.id !== t.id); Store.save(); render();
  }
});

const switchView = view => { ui.view = view; ui.tag = ''; closeDrawer(); render(); window.scrollTo({top:0, behavior:'smooth'}); };
$('nav').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) switchView(b.dataset.view); });
$('bottomNav').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) switchView(b.dataset.view); });

$('sideTags').addEventListener('click', e => {
  const del = e.target.closest('[data-deltag]');
  if (del) {
    e.stopPropagation(); const id = del.dataset.deltag;
    if (!confirm('Excluir esta tag? As tarefas continuam, sem a tag.')) return;
    Store.state.tags = Store.state.tags.filter(t => t.id !== id);
    Store.state.tasks.forEach(t => t.tags = t.tags.filter(x => x !== id));
    if (ui.tag === id) ui.tag = ''; Store.save(); render(); return;
  }
  const b = e.target.closest('[data-tag]'); if (!b) return;
  ui.tag = ui.tag === b.dataset.tag ? '' : b.dataset.tag; ui.view = 'all'; closeDrawer(); render();
});

$('search').addEventListener('input', e => { ui.q = e.target.value; render(); });
$('fTag').addEventListener('change', e => { ui.tag = e.target.value; render(); });
$('fPrio').addEventListener('change', e => { ui.prio = e.target.value; render(); });
$('fSort').addEventListener('change', e => { ui.sort = e.target.value; render(); });
$('vTimeline').addEventListener('click', () => { Store.state.layout = 'timeline'; Store.save(); applyTheme(); render(); });
$('vGrid').addEventListener('click', () => { Store.state.layout = 'grid'; Store.save(); applyTheme(); render(); });

$('newBtn').addEventListener('click', () => openModal());
$('mobNewBtn').addEventListener('click', () => openModal());
$('modeBtn').addEventListener('click', () => { Store.state.mode = Store.state.mode === 'dark' ? 'light' : 'dark'; Store.save(); applyTheme(); });
$('clearSamples').addEventListener('click', () => { Store.state.tasks = Store.state.tasks.filter(t => !t.sample); Store.save(); render(); });

$('themes').innerHTML = Object.entries(THEMES).map(([k, v]) =>
  `<button type="button" class="swatch" data-t="${k}" style="background:${v.color}" title="${v.name}" aria-label="Tema ${v.name}"></button>`
).join('');
$('themes').addEventListener('click', e => {
  const b = e.target.closest('.swatch'); if (!b) return;
  Store.state.theme = b.dataset.t; Store.save(); applyTheme();
});

const closeDrawer = () => { $('sidebar').classList.remove('open'); $('scrim').classList.remove('show'); };
$('menuBtn').addEventListener('click', () => { $('sidebar').classList.add('open'); $('scrim').classList.add('show'); });
$('closeDrawerBtn').addEventListener('click', closeDrawer);
$('scrim').addEventListener('click', closeDrawer);
document.addEventListener('keydown', e => {
  if (e.key === 'n' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !$('modal').open) { e.preventDefault(); openModal(); }
});

/* =========================================================
   5. INICIALIZAÇÃO
   ========================================================= */
Store.load(); applyTheme(); render();
Notifier.check(); setInterval(Notifier.check.bind(Notifier), 20000);
setInterval(render, 60000 * 5);