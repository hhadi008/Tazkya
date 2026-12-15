{
// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const secs = t => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
const norm = s => String(s).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const AXN = {nafs: 'النفس', qalb: 'القلب', futur: 'النشاط والفتور'};


let D = null; // data
const S = {notes: [], visited: new Set()}; // state

// ---------- storage: claude db (private per user) with local fallback ----------
const LS = {
  get(k, d) { try { const v = localStorage.getItem('tazkya:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tazkya:' + k, JSON.stringify(v)); } catch {} }
};
let DB = null, UID = null;
const store = {
  loadLocal() { S.notes = LS.get('notes', []); S.visited = new Set(LS.get('visited', [])); },
  saveLocal() { LS.set('notes', S.notes); LS.set('visited', [...S.visited]); },
  async connect() {
    try {
      if (!window.claude?.use) return;
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      const base = 'data/users/' + id;
      const timer = new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 10000));
      const [ns, vs] = await Promise.race([Promise.all([db.collection(base).get(), db.collection(base + '/lists/visited').get()]), timer]);
      if (ns.metadata?.fromCache) return;
      DB = db; UID = base;
      const remote = ns.docs.map(d => ({id: d.id, ...d.data()}));
      const rv = vs.docs.map(d => d.id);
      // merge: keep remote, push local-only items up
      const ids = new Set(remote.map(n => n.id));
      for (const n of S.notes) if (!ids.has(n.id)) { remote.push(n); store.putNote(n); }
      for (const v of S.visited) if (!rv.includes(v)) store.putVisit(v);
      S.notes = remote; rv.forEach(v => S.visited.add(v));
      store.saveLocal(); $('#sync') && ($('#sync').textContent = 'محفوظة في حسابك، لا يراها غيرك.');
      route();
    } catch (e) { /* stay local */ }
  },
  putNote(n) { if (DB) try { DB.doc(UID + '/' + n.id).set({station: n.station, text: n.text, q: n.q || '', created: n.created, updated: n.updated || n.created}).catch(() => {}); } catch {} },
  delNote(id) { if (DB) try { DB.doc(UID + '/' + id).delete().catch(() => {}); } catch {} },
  putVisit(sid) { if (DB) try { DB.doc(UID + '/lists/visited/' + sid).set({at: Date.now()}).catch(() => {}); } catch {} }
};
const addNote = (station, q, text) => { const n = {id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), station, q, text, created: Date.now()}; S.notes.push(n); store.saveLocal(); store.putNote(n); return n; };
const visit = sid => { if (!S.visited.has(sid)) { S.visited.add(sid); store.saveLocal(); store.putVisit(sid); } };

// ---------- indexes ----------
let CIT = {}, STN = {}, USE = {};
function index() {
  for (const c of D.courses) for (const i of c.items) CIT[i.id] = {...i, course: c.n, video: c.video};
  for (const a of D.axes) a.stations.forEach((s, k) => { STN[s.id] = {...s, axis: a.id, k}; for (const r of [...s.courses, ...s.images, ...s.book]) (USE[r] ||= []).push(s.id); });
}

// ---------- pieces ----------
const vlink = (c, t) => `<a href="https://www.youtube.com/watch?v=${esc(c.video)}&t=${secs(t)}s" target="_blank" rel="noopener" aria-label="افتح الدرس ${c.course} عند ${t}">الدرس ${AR(c.course)} ▶ <bdi dir="ltr">${t}</bdi></a>`;
const label = i => (i.label === 'نص' ? '<span class="lab n">نص</span> ' : '') + `<span class="lab">الدرس ${AR(i.course)}</span>` + (i.warn ? ' <span class="warn" title="لم يُتحقَّق منه بالسماع بعد">⚠</span>' : '');
const useLinks = (id, except) => (USE[id] || []).filter(s => s !== except).map(s => `<a class="use" href="#st-${s}">${esc(AXN[STN[s].axis])}، ${esc(STN[s].title)}</a>`).join(' ');
function courseCard(id, opt = {}) {
  const i = CIT[id];
  const notes = i.notes?.length ? `<details class="notes"><summary>ملاحظة للتحقق ⚠</summary>${i.notes.map(n => `<div>${fmt(n)}</div>`).join('')}</details>` : '';
  return `<div class="cit ${i.kind === 'img' ? 'i' : ''}"><div>${i.kind === 'img' ? '<span class="lab s">صورة</span> ' : ''}${fmt(i.text)}</div>${notes}
  <div class="meta">${label(i)} ${opt.uses ? useLinks(id, opt.except) : ''}</div></div>`;
}
function bookCard(id, opt = {}) {
  const b = D.iksir.quotes[id];
  return `<div class="cit k"><div class="q">«${esc(b.text)}»</div>${b.who ? `<div class="sm mute">${esc(b.who)}</div>` : ''}${b.ctx ? `<div class="sm mute">${esc(b.ctx)}</div>` : ''}
  <div class="meta"><span class="lab n">نص</span> ص ${AR(b.page)}${opt.inWird ? '' : `، <a href="#wird-${b.wird}">الورد ${AR(b.wird)}</a>`} <button data-page="${b.page}">اقرأ الصفحة</button> ${opt.uses ? useLinks(id, opt.except) : ''}</div>
  ${(D.qa?.[id] || []).map((x, k) => { const ex = D.ex?.[id]?.[k];
   return `<details class="qa"><summary>${esc(x.q)}</summary><div>${esc(x.a)}</div>
   ${x.src === 'book' ? `<div class="sm"><span class="lab n">من الكتاب</span> ص ${AR(x.p)}</div>` : ''}
   ${ex ? `<div class="ex"><b>مثال من الواقع</b> ${esc(ex)}</div>` : ''}</details>`; }).join('')}</div>`;
}
// Fiche d'étude d'un نصّ : texte, ce qu'en dit le cours (PDF), lien vers sa محطة, وقفة. Pas de vidéo.
function studyCard(e, opt = {}) {
  const s = STN[e.station];
  const q = e.kind === 'آية' ? `﴿${esc(e.text)}﴾` : (e.kind === 'قصة' || e.kind === 'أثر') ? esc(e.text) : `«${esc(e.text)}»`;
  return `<details class="et" ${opt.open ? 'open' : ''}><summary><span class="lab s">${esc(e.kind)}</span> <span class="etq">${q}</span>${e.who ? `<span class="sm mute">، ${esc(e.who)}</span>` : ''}</summary>
  <div class="etb"><div class="sm mute">${opt.fromStation ? `الدرس ${AR(e.course)}، ` : ''}${esc(e.part)}</div>
  <h4>ما قاله الدرس <span class="lab">من ملخّص الدرس</span></h4><p>${esc(e.sharh)}</p>
  ${(D.eqa?.[e.id] || []).map(x => `<details class="qa c"><summary>${esc(x.q)}</summary><div>${esc(x.a)}</div>
   ${x.src === 'course' ? `<div class="sm"><span class="lab s">من الدرس ${AR(e.course)}</span></div>` : ''}
   ${x.ex ? `<div class="ex"><b>مثال من الواقع</b> ${esc(x.ex)}</div>` : ''}</details>`).join('')}
  ${s && !opt.fromStation && !opt.inIdea ? `<p class="sm">صلته: <a href="#st-${s.id}">محور ${esc(AXN[s.axis])}، ${esc(s.title)}</a></p>` : ''}
  </div></details>`;
}
// Une idée du cours et les textes qui la portent, dans un seul cadre.
const WARN = ' <span class="warn" title="لم يُتحقَّق منه بالسماع بعد">⚠</span>';
function ideaCard(ids, E) {
  const cs = ids.filter(id => CIT[id]).map(id => CIT[id]), es = ids.filter(id => E[id]).map(id => E[id]), bs = ids.filter(id => D.iksir.quotes[id]);
  const st = [...new Set([...cs.flatMap(i => USE[i.id] || []), ...es.map(e => e.station), ...bs.flatMap(b => USE[b] || [])])].filter(s => STN[s]);
  const idea = cs.filter(i => i.kind !== 'img' && i.sec !== 'texts'), imgs = cs.filter(i => i.kind === 'img'), txt = cs.filter(i => i.sec === 'texts'), notes = cs.flatMap(i => i.notes || []);
  return `<article class="fus">${idea.map(i => `<p>${fmt(i.text)}${i.warn ? WARN : ''}</p>`).join('')}
  ${imgs.map(i => `<p class="im"><span class="lab s">صورة</span> ${fmt(i.text)}</p>`).join('')}
  ${es.map(e => studyCard(e, {inIdea: true})).join('')}
  ${bs.map(b => bookCard(b)).join('')}
  ${txt.map(i => `<div class="ftx">${fmt(i.text)}${i.warn ? WARN : ''}</div>`).join('')}
  ${notes.length ? `<details class="notes"><summary>ملاحظة للتحقق ⚠</summary>${notes.map(n => `<div>${fmt(n)}</div>`).join('')}</details>` : ''}
  <div class="meta">${cs.some(i => i.label === 'نص') ? '<span class="lab n">نص</span> ' : ''}<span class="lab">الدرس ${AR((cs[0] || es[0]).course)}</span> ${st.map(s => `<a class="use" href="#st-${s}">${esc(AXN[STN[s].axis])}، ${esc(STN[s].title)}</a>`).join(' ')}</div></article>`;
}
// Contenu d'un cours : une partie par محور, textes étudiés et idées mêlés par thème (data/course-merge.json).
function courseBody(c) {
  const E = Object.fromEntries((D.etudes || []).map(e => [e.id, e])), axes = D.merge?.[c.n]?.axes || [];
  const F = [['all', 'الكل'], ...axes.map(a => [a.axis, AXN[a.axis]])];
  return `<p class="mute">كلّ فكرة من الدرس ومعها ما جاء فيها من الآيات والأحاديث والأقوال والقصص.${(D.etudes || []).some(e => e.course === c.n) ? ' افتح النصّ لتقرأ دراسته.' : ''}</p>
  <div class="chips cf">${F.map(([k, t]) => `<button data-f="${k}" class="${k === 'all' ? 'on' : ''}" aria-pressed="${k === 'all'}">${esc(t)}</button>`).join('')}</div>
  ${axes.map(a => `<div class="sec" data-ax="${a.axis}"><h3>محور ${esc(AXN[a.axis])}</h3>${a.themes.map(t => `<h4>${esc(t.title)}</h4>${t.groups.map(g => ideaCard(g, E)).join('')}`).join('')}</div>`).join('')}`;
}
function crumb(parts) { $('#crumb').innerHTML = parts.map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : `<span>${esc(t)}</span>`).join('<span aria-hidden="true">‹</span>'); }
function tab(t) { document.body.dataset.t = t;document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === t)); }

// ---------- views ----------
// أرقام الدروس التي تظهر نصوصها في المحطة
function stCourses(s) {
  const ns = [...new Set([...s.courses.map(r => CIT[r].course), ...(D.etudes || []).filter(e => e.station === s.id).map(e => e.course)])].sort((x, y) => x - y).map(AR);
  return ns.length === 1 ? `الدرس ${ns[0]}` : ns.length === 2 ? `الدرسان ${ns[0]} و${ns[1]}` : ns.length ? `الدروس ${ns.join('، ')}` : '';
}
function home() {
  crumb([]); tab('home');
  const acc = D.iksir.quotes.b6;
  return `<section class="hero"><div class="wrap">
  <h1>اختر محورًا، وسِر في محطاته</h1>
  <p>كل محطة تجمع النصوص والآثار من الدروس ومن كتاب الإكسير على فكرة واحدة، ثم وقفة، ثم خيط إلى محور آخر.</p>
  <form class="search" id="sf" role="search"><input id="sq" type="search" placeholder="ابحث عن نصّ… مثل: قفص الذنب" aria-label="ابحث في النصوص والآثار"><button class="btn f2">ابحث</button></form>
  <div class="axes">${D.axes.map(a => {
    const n = t => a.stations.reduce((x, s) => x + s[t].length, 0);
    return `<a class="ax" href="#axis-${a.id}"><b>${esc(a.name)}</b><span>${esc(a.lead)}</span>
    <ol class="flow" aria-label="محطات المحور">${a.stations.map((s, k) => `<li class="${S.visited.has(s.id) ? 'v' : ''}"><i>${AR(k + 1)}</i><span>${esc(s.title)}<small>${stCourses(s)}</small></span></li>`).join('')}</ol>
    </a>`; }).join('')}</div>
  
  </div></section>`;
}
function axis(id) {
  const a = D.axes.find(x => x.id === id); if (!a) return notFound();
  crumb([['المحاور', '#'], ['محور ' + a.name]]); tab('home');
  const nextS = a.stations.find(s => !S.visited.has(s.id)) || a.stations[0];
  return `<section class="chead"><div class="wrap"><h1>محور ${esc(a.name)}</h1><p>${esc(a.lead)}</p>
  <a class="btn w" href="#st-${nextS.id}">${S.visited.size && a.stations.some(s => S.visited.has(s.id)) ? 'تابع' : 'ابدأ'}: ${esc(nextS.title)} ←</a></div></section>
  <section class="band"><div class="wrap"><p class="mute">المحطات بالترتيب المقترح، ويمكنك فتح أيّ منها.</p>
  <div class="map">${a.stations.map((s, k) => `<a class="stn ${S.visited.has(s.id) ? 'v' : ''}" data-n="${AR(k + 1)}" href="#st-${s.id}"><h3>${esc(s.title)}</h3><div>${esc(s.idea)}</div>
  <div class="out">خيط ← محور ${esc(AXN[STN[s.thread.to].axis])}: ${esc(s.thread.text)}</div></a>`).join('')}</div>
  </div></section>`;
}
function station(id) {
  const s = STN[id]; if (!s) return notFound();
  const a = D.axes.find(x => x.id === s.axis);
  crumb([['المحاور', '#'], ['محور ' + a.name, '#axis-' + a.id], [AR(s.k + 1) + '، ' + s.title]]); tab('home');
  visit(id);
  const t = STN[s.thread.to], nx = a.stations[s.k + 1], pv = a.stations[s.k - 1];
  const mine = S.notes.filter(n => n.station === id).sort((x, y) => y.created - x.created);
  return `<section class="band" style="padding-bottom:6px"><div class="wrap">
  <div class="sm mute">محور ${esc(a.name)}، المحطة ${AR(s.k + 1)} من ${AR(a.stations.length)}</div>
  <h1 style="font-size:clamp(30px,5vw,44px)">${esc(s.title)}</h1>
  <p class="idea">${esc(s.idea)}</p><span class="lab">${stCourses(s)}</span>
  <div class="cols">
   <div class="col"><h3>من الدروس</h3>${s.courses.map(r => courseCard(r)).join('')}</div>
   <div class="col k"><h3>من الإكسير</h3>${s.book.map(r => bookCard(r)).join('') || '<div class="empty">لا نصّ من الأوراد المقروءة بعد.</div>'}
   ${s.images.length ? `<h3 style="margin-top:18px">صور من الدروس</h3><div class="imgs">${s.images.map(r => courseCard(r)).join('')}</div>` : ''}</div>
  </div>
  ${(() => { const xs = (D.etudes || []).filter(e => e.station === id); return xs.length ? `<div class="sec" style="margin-top:18px"><h3>نصوص وآثار للدراسة من الدروس</h3>${xs.map(e => studyCard(e, {fromStation: true})).join('')}</div>` : ''; })()}
  <div class="wq" id="wq"><div class="sm hsm">وقفة <span class="lab h">سؤال</span></div>
   <div class="q">${esc(s.waqfa)}</div>
   <div class="wr"><div class="timer" id="tm"><button class="btn o" id="tb">دقيقة صمت</button></div><button class="btn o" id="wb">أكتب سطرًا</button></div>
   <div id="wf" hidden><textarea id="wt" aria-label="ملاحظتك" placeholder="اكتب هنا… لا يراها غيرك"></textarea><div class="wr"><button class="btn" id="ws">احفظ في دفتري</button><span class="saved" id="wm" role="status"></span></div></div>
   <div class="mine" id="mine">${mine.map(n => `<div>${esc(n.text)}</div>`).join('')}</div>
  </div>
  <div class="next">
   <a class="thr" href="#st-${t.id}"><b>خيط ← محور ${esc(AXN[t.axis])}</b><div>${esc(s.thread.text)}</div><div class="sm mute">${esc(t.title)}، الدرس ${AR(CIT[s.thread.ref].course)}</div></a>
   ${pv ? `<a class="nx" href="#st-${pv.id}"><b>→ المحطة ${AR(s.k)}</b><div>${esc(pv.title)}</div></a>` : ''}
   ${nx ? `<a class="nx fw" href="#st-${nx.id}"><b>المحطة ${AR(s.k + 2)} ←</b><div>${esc(nx.title)}</div></a>` : `<a class="nx fw" href="#axis-${a.id}"><b>انتهت محطات المحور</b><div>ارجع إلى خريطة محور ${esc(a.name)}</div></a>`}
  </div></div></section>`;
}
function bindStation(id) {
  const s = STN[id]; if (!s) return;
  let iv = null;
  $('#tb').onclick = () => {
    const box = $('#tm'); let left = 60; clearInterval(iv);
    const draw = () => { const f = left / 60; box.innerHTML = `<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="rgba(0,0,0,.12)" stroke-width="3"/><circle cx="18" cy="18" r="16" fill="none" stroke="var(--as)" stroke-width="3" stroke-dasharray="${(100.5 * f).toFixed(1)} 100.5" transform="rotate(-90 18 18)"/></svg><span role="timer">${left ? AR(left) + ' ثانية' : 'انتهت الدقيقة'}</span>`; };
    draw(); iv = setInterval(() => { left--; draw(); if (left <= 0) clearInterval(iv); }, 1000);
    window.addEventListener('hashchange', () => { const same = foldPage(lastH) && foldPage(lastH) === foldPage(location.hash); lastH = location.hash; if (!same) route(); settle(); });
  };
  $('#wb').onclick = () => { $('#wf').hidden = false; $('#wt').focus(); };
  $('#ws').onclick = () => {
    const v = $('#wt').value.trim(); if (!v) return;
    addNote(id, s.waqfa, v); $('#wt').value = ''; $('#wm').textContent = 'حُفظت في دفترك ✓';
    const d = document.createElement('div'); d.textContent = v; $('#mine').prepend(d);
  };
}
const wirdPdf = w => w?.pdf ? `<a class="btn wo" href="${esc(w.pdf)}" download="الإكسير - الورد ${w.n}.pdf">⤓ حمّل الورد ${AR(w.n)} (PDF)</a>` : '';
// الدروس في صفحة واحدة (#courses): كل درس مطويّ ويُفتح بالنقر. الرابط القديم #course-N يفتح درسه ثم يصير العنوان #courses.
function courses() {
  crumb([['الدروس']]); tab('courses');
  return `<section class="chead"><div class="wrap"><h1>الدروس</h1><p>اقرأ كل درس من أوّله. كل نصّ يدلّك على محطته في المحاور.</p></div></section>
  <section class="band"><div class="wrap"><p class="mute">انقر على الدرس لتفتح أفكاره ونصوصه.</p>${D.courses.map(courseSection).join('')}</div></section>`;
}
function courseSection(c) {
  const n = ax => c.items.filter(i => i.axis === ax && i.kind === 'cit').length;
  const links = (c.pdf ? `<a class="btn wo" href="${esc(c.pdf)}" download="ملخص الدرس ${c.n}.pdf">⤓ حمّل ملخّص الدرس (PDF)</a>` : '')
    + (c.wird ? `<a class="btn wo" href="#wird-${c.wird}">أصل الدرس: الورد ${AR(c.wird)} من الإكسير ←</a>${wirdPdf(D.iksir.awrad.find(w => w.n === c.wird))}` : '');
  return `<details class="wird cr" id="course-${c.n}"><summary><div class="wh"><span class="num">الدرس ${AR(c.n)}</span><div><h2>${esc(c.title)}${c.titleWarn ? ' <span class="warn sm" title="عنوان وصفي، ليس العنوان الرسمي">⚠</span>' : ''}</h2>
  <div class="sm mute">القلب ${AR(n('qalb'))}، النفس ${AR(n('nafs'))}، النشاط والفتور ${AR(n('futur'))}، ${AR(c.items.filter(i => i.kind === 'img').length)} صور</div></div></div></summary><div class="wb">
  ${c.intro ? `<p class="in">${fmt(c.intro)}</p>` : ''}${links ? `<div class="wl">${links}</div>` : ''}
  ${courseBody(c)}</div></details>`;
}
// أوراد الإكسير في صفحة واحدة (#iksir): كل ورد مطويّ ويُفتح بالنقر. الرابط القديم #wird-N يفتح ورده ثم يصير العنوان #iksir.
function iksir() {
  crumb([['أوراد الإكسير']]); tab('iksir');
  const B = D.iksir.book, W = D.iksir.awrad;
  return `<section class="khead"><div class="wrap"><h1>أوراد ${esc(B.title)}</h1><p style="font:400 20px Amiri,serif">${esc(B.subtitle)}</p><p>${esc(B.note)}</p></div></section>
  <section class="band"><div class="wrap"><p class="mute">انقر على الورد لتفتح نصوصه وأسئلته وصفحاته.</p>${W.map(wirdSection).join('')}</div></section>`;
}
function wirdSection(w) {
  const pages = []; for (let p = w.pages[0]; p <= w.pages[1]; p++) pages.push(p);
  const links = D.courses.filter(c => c.wird === w.n).map(c => `<a class="btn wo" href="#course-${c.n}">شرحه في الدرس ${AR(c.n)}: ${esc(c.title)} ←</a>`).join('') + wirdPdf(w);
  return `<details class="wird" id="wird-${w.n}"><summary><div class="wh"><span class="num">الورد ${AR(w.n)}</span><div><h2>${esc(w.title)}</h2>
  <div class="sm mute">ص ${AR(w.pages[0])}–${AR(w.pages[1])}، ${w.topics.map(esc).join('، ')}</div></div></div></summary><div class="wb">
  ${links ? `<div class="wl">${links}</div>` : ''}
  <div style="margin-top:12px">${w.quotes.map(q => bookCard(q, {uses: true, inWird: true})).join('')}</div>
  <div class="ph"><h3>صفحات الورد</h3>${D.iksir.book.library ? `<a class="btn wo" href="${esc(D.iksir.book.library)}" target="_blank" rel="noopener">اقرأ الأوراد واستمع إليها في المكتبة ↗</a>` : ''}</div><div class="pgs">${pages.map(p => `<button data-page="${p}"><img src="pages/p${p}.jpg" alt="" loading="lazy">ص ${AR(p)}</button>`).join('')}</div>
  </div></details>`;
}
function notes() {
  crumb([['دفتري']]); tab('notes');
  const list = [...S.notes].sort((a, b) => b.created - a.created);
  return `<section class="chead"><div class="wrap"><h1>دفتري</h1><p id="sync">${DB ? 'محفوظة في حسابك، لا يراها غيرك.' : 'محفوظة على هذا الجهاز، لا يراها غيرك.'}</p></div></section>
  <section class="band"><div class="wrap">${list.length ? `<div class="row" style="border:0;padding:0;display:flex;gap:8px;flex-wrap:wrap"><button class="btn o" id="cp">انسخ كل الملاحظات</button><span class="sm mute" id="cpm" role="status"></span></div>
  <div class="list">${list.map(n => { const s = STN[n.station];
    return `<div class="note" data-id="${esc(n.id)}"><div class="sm mute">${s ? `<a href="#st-${s.id}">${esc(AXN[s.axis])}، ${esc(s.title)}</a>` : ''}، ${esc(new Date(n.created).toLocaleDateString('ar-u-nu-arab', {day: 'numeric', month: 'long', year: 'numeric'}))}</div>
    <div class="sm" style="font-family:Amiri,serif;font-size:17px">${esc(n.q)}</div><div class="t">${esc(n.text)}</div>
    <div class="acts"><button class="btn o" data-ed>عدّل</button><button class="btn o" data-del>احذف</button></div></div>`; }).join('')}</div>`
  : `<div class="empty">لا ملاحظات بعد. في آخر كل محطة وقفة: اكتب فيها سطرًا يُحفظ هنا.<div style="margin-top:12px"><a class="btn" href="#axis-nafs">ابدأ بمحور النفس</a></div></div>`}</div></section>`;
}
function bindNotes() {
  $('#cp') && ($('#cp').onclick = async () => {
    const txt = [...S.notes].sort((a, b) => a.created - b.created).map(n => `${STN[n.station]?.title || ''}\n${n.q}\n${n.text}\n`).join('\n');
    try { await navigator.clipboard.writeText(txt); $('#cpm').textContent = 'نُسخت ✓'; } catch { $('#cpm').textContent = 'تعذّر النسخ'; }
  });
  document.querySelectorAll('.note').forEach(el => {
    const id = el.dataset.id, n = S.notes.find(x => x.id === id);
    el.querySelector('[data-del]').onclick = e => {
      const b = e.currentTarget;
      if (b.dataset.sure) { S.notes = S.notes.filter(x => x.id !== id); store.saveLocal(); store.delNote(id); el.remove(); }
      else { b.dataset.sure = 1; b.textContent = 'تأكيد الحذف'; }
    };
    el.querySelector('[data-ed]').onclick = e => {
      const t = el.querySelector('.t');
      if (t.tagName === 'DIV') { const ta = document.createElement('textarea'); ta.value = n.text; ta.className = 't'; ta.setAttribute('aria-label', 'عدّل الملاحظة'); t.replaceWith(ta); ta.focus(); e.currentTarget.textContent = 'احفظ'; }
      else { n.text = t.value.trim() || n.text; n.updated = Date.now(); store.saveLocal(); store.putNote(n); const d = document.createElement('div'); d.className = 't'; d.textContent = n.text; t.replaceWith(d); e.currentTarget.textContent = 'عدّل'; }
    };
  });
}
let lastQ = '';
function search(q) {
  crumb([['المحاور', '#'], ['بحث']]); tab('home');
  const k = norm(q.trim()); lastQ = q;
  const hit = t => k && norm(t).includes(k);
  const cs = Object.values(CIT).filter(i => hit(i.text));
  const bs = Object.entries(D.iksir.quotes).filter(([, b]) => hit(b.text));
  return `<section class="band"><div class="wrap"><h2>بحث</h2>
  <form class="search" id="sf" role="search" style="margin-top:10px"><input id="sq" type="search" value="${esc(q)}" aria-label="ابحث في النصوص والآثار"><button class="btn">ابحث</button></form>
  <p class="mute" style="margin-top:10px">${AR(cs.length + bs.length)} نتيجة</p>
  <div class="cols"><div class="col"><h3>من الدروس</h3>${cs.map(i => courseCard(i.id, {uses: true})).join('') || '<div class="empty">لا نتائج</div>'}</div>
  <div class="col k"><h3>من الإكسير</h3>${bs.map(([id]) => bookCard(id, {uses: true})).join('') || '<div class="empty">لا نتائج</div>'}</div></div></div></section>`;
}
function notFound() { crumb([]); return `<div class="wrap" style="padding-block:40px"><p>الصفحة غير موجودة.</p><a class="btn" href="#">إلى المحاور</a></div>`; }

// ---------- page viewer ----------
let vp = 0;
function openPage(p) { const W = D.iksir.awrad, P0 = Math.min(...W.map(w => w.pages[0])), P1 = Math.max(...W.map(w => w.pages[1])); vp = Math.min(P1, Math.max(P0, p)); $('#vi').src = `pages/p${vp}.jpg`; $('#vi').alt = `الإكسير، صفحة ${vp}`; $('#vt').textContent = `الإكسير، ص ${AR(vp)}`; $('#view').classList.add('on'); $('#vx').focus(); }
const closeV = () => $('#view').classList.remove('on');
$('#vx').onclick = closeV; $('#vp').onclick = () => openPage(vp - 1); $('#vn').onclick = () => openPage(vp + 1);
document.addEventListener('keydown', e => { if (!$('#view').classList.contains('on')) return; if (e.key === 'Escape') closeV(); if (e.key === 'ArrowLeft') openPage(vp + 1); if (e.key === 'ArrowRight') openPage(vp - 1); });

// ---------- router ----------
// Pages à volets : #wird-N et #course-N ouvrent le bon volet, puis l'adresse redevient celle de la page.
const foldPage = h => h === '#iksir' || (D?.iksir.awrad || []).some(w => h === '#wird-' + w.n) ? '#iksir' : h === '#courses' || (D?.courses || []).some(c => h === '#course-' + c.n) ? '#courses' : '';
const settle = () => {
  const page = foldPage(location.hash), el = page && location.hash !== page && document.getElementById(location.hash.slice(1));
  if (el) { el.open = true; el.scrollIntoView(); history.replaceState(null, '', page); lastH = page; return; }
  const st = page && history.state; // retour arrière : mêmes volets ouverts, même endroit
  if (st?.open) st.open.forEach(id => { const d = document.getElementById(id); if (d) d.open = true; });
  scrollTo(0, st?.y || 0);
};
const keepFolds = () => { if (foldPage(location.hash)) history.replaceState({open: [...document.querySelectorAll('.wird[open]')].map(d => d.id), y: scrollY}, ''); };
document.addEventListener('toggle', e => { if (e.target.classList?.contains('wird')) keepFolds(); }, true);
document.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) keepFolds(); }, true);
function route() {
  if (!D) return;
  const h = decodeURIComponent(location.hash.slice(1));
  let html, after = null;
  if (!h) html = home();
  else if (h.startsWith('axis-')) html = axis(h.slice(5));
  else if (h.startsWith('st-')) { html = station(h.slice(3)); after = () => bindStation(h.slice(3)); }
  else if (foldPage('#' + h)) html = foldPage('#' + h) === '#iksir' ? iksir() : courses();
  else if (h === 'notes') { html = notes(); after = bindNotes; }
  else if (h === 'search') html = search(lastQ);
  else html = notFound();
  $('#app').innerHTML = html; after && after();
  const sf = $('#sf'); sf && (sf.onsubmit = e => { e.preventDefault(); lastQ = $('#sq').value; if (location.hash === '#search') route(); else location.hash = 'search'; });
  document.querySelectorAll('.cf').forEach(cf => cf.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    cf.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    cf.parentElement.querySelectorAll('[data-ax]').forEach(s => s.hidden = b.dataset.f !== 'all' && s.dataset.ax !== b.dataset.f);
  });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-page]'); if (b) { e.preventDefault(); openPage(+b.dataset.page); } });
let lastH = location.hash;
window.addEventListener('hashchange', () => { const same = foldPage(lastH) && foldPage(lastH) === foldPage(location.hash); lastH = location.hash; if (!same) route(); settle(); });

// ---------- boot ----------
(async () => {
  store.loadLocal();
  try {
    const get = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
    const [courses, iksir, axes, etudes, qa, ex, eqa, merge] = await Promise.all([get('data/courses.json'), get('data/iksir.json'), get('data/axes.json'), get('data/etudes.json').catch(() => []), get('data/iksir-qa.json').catch(() => ({})), get('data/iksir-ex.json').catch(() => ({})), get('data/etudes-qa.json').catch(() => ({})), get('data/course-merge.json').catch(() => ({}))]);
    D = {courses, iksir, axes, etudes, qa, ex, eqa, merge}; index(); route(); if (foldPage(location.hash)) settle();
  } catch (e) { $('#app').innerHTML = '<div class="wrap" style="padding-block:40px"><p>تعذّر تحميل المحتوى. أعد تحميل الصفحة.</p></div>'; return; }
  store.connect();
})();
}

// En local : un onglet resté ouvert se recharge au retour dessus si une nouvelle version est servie.
if (location.hostname === 'localhost') {
  const ver = t => (t.match(/app\.js\?v=(\d+)/) || [])[1];
  const mine = ver(document.querySelector('script[src*="app.js"]')?.src || '');
  const check = async () => {
    if (document.hidden || document.querySelector('#wt')?.value.trim()) return;
    try { const v = ver(await (await fetch('index.html', {cache: 'no-store'})).text()); if (v && mine && v !== mine) location.reload(); } catch {}
  };
  window.addEventListener('focus', check); document.addEventListener('visibilitychange', check);
}