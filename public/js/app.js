import {icon,esc,toast,initTheme,stars,api,ACCENTS,getAccent,setAccent} from './core.js';
const $ = id => document.getElementById(id);
let projects = [], query = '', filter = 'all', openId = null, editing = null, organizing = false, press = null, drag = null, settling = false, lastDrag = 0;

$('out').innerHTML = icon('logout') + 'Sair';
$('add').innerHTML = icon('plus') + 'Novo projeto';
$('done').innerHTML = icon('check') + 'Concluído';
$('addrow').innerHTML = icon('plus') + 'Adicionar página';
$('menu').innerHTML = icon('menu'); $('close').innerHTML = icon('x');
$('reset').innerHTML = icon('reset') + 'Restaurar cor padrão';
$('org').innerHTML = icon('sort') + 'Reorganizar projetos';
$('export').innerHTML = icon('download') + 'Exportar backup (JSON)';
$('qi').outerHTML = icon('search'); $('favchip').innerHTML = icon('star') + 'Favoritos';
initTheme($('theme')); stars();

/* ---------- Menu lateral + aparência ---------- */
const drawer = $('drawer'), scrim = $('scrim');
function menu(open) {
  drawer.classList.toggle('open', open); scrim.classList.toggle('open', open); $('menu').setAttribute('aria-expanded', open);
  (open ? $('close') : $('menu')).focus({preventScroll: true});
}
$('menu').onclick = () => menu(true); $('close').onclick = scrim.onclick = () => menu(false);
$('sw').innerHTML = ACCENTS.map(([k, n]) => `<button class="sw" data-c="${k}" aria-label="${n}" title="${n}">${icon('check')}</button>`).join('');
const markAccent = () => $('sw').querySelectorAll('.sw').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === getAccent()));
$('sw').onclick = e => { const b = e.target.closest('.sw'); if (b) setAccent(b.dataset.c); };
$('reset').onclick = () => { setAccent('blue'); toast('Cor padrão restaurada'); };
document.addEventListener('accentchange', markAccent); markAccent();
$('out').onclick = async () => { await api('/logout', {method:'POST'}); location.href = '/login'; };
$('org').onclick = () => { menu(false); setOrganize(true); };
$('done').onclick = () => setOrganize(false);
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (drawer.classList.contains('open')) menu(false); else if (organizing && !drag) setOrganize(false); });

/* ---------- Lista ---------- */
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Destaca o trecho buscado (sem acento e sem diferenciar maiúsculas)
function hl(text) {
  const q = norm(query.trim()); if (!q) return esc(text);
  const i = norm(text).indexOf(q); if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}
const pageHit = (g, q) => norm(g.label).includes(q) || norm(g.url).includes(q);

function render() {
  const total = projects.reduce((a, p) => a + p.pages.length, 0);
  $('count').textContent = projects.length ? `${plural(projects.length, 'projeto', 'projetos')} · ${plural(total, 'página', 'páginas')}` : '';
  document.querySelector('.tools').hidden = !projects.length;
  renderRecent();
  if (!projects.length) { $('grid').innerHTML = `<div class="empty" style="grid-column:1/-1">${icon('star')}<h2>Nenhum projeto ainda</h2><p>Cadastre o primeiro para começar o catálogo.</p></div>`; return; }
  const q = norm(query.trim());
  // No modo organizar a lista é sempre completa (o arraste usa as posições reais)
  const view = organizing ? projects : projects.filter(p => (filter !== 'fav' || p.fav) &&
    (!q || norm(p.name).includes(q) || norm(p.description || '').includes(q) || p.pages.some(g => pageHit(g, q))));
  if (!view.length) { $('grid').innerHTML = `<div class="empty" style="grid-column:1/-1">${icon(q ? 'search' : 'star')}<h2>${q ? 'Nada encontrado' : 'Sem favoritos'}</h2><p>${q ? 'Nenhum projeto ou página corresponde à busca.' : 'Abra um projeto e toque em Favoritar para fixá-lo aqui.'}</p></div>`; return; }
  $('grid').innerHTML = view.map(p => {
    const n = p.pages.length, o = p.id === openId || (!!q && !organizing && p.pages.some(g => pageHit(g, q)));
    return `<article class="card ${o ? 'open' : ''}" data-id="${p.id}">
      <button class="card-head" aria-expanded="${o}"><span class="folder">${icon('folder')}</span>
        <span class="txt"><h3>${hl(p.name)}${p.fav ? `<span class="star-mark" title="Favorito">${icon('star')}</span>` : ''}</h3>${p.description ? `<p>${hl(p.description)}</p>` : ''}</span>
        <span class="badge ${n ? '' : 'none'}">${n} ${n === 1 ? 'página' : 'páginas'}</span></button>
      <div class="panel"><div>
        <ul class="pages">${n ? p.pages.map((g, i) => `<li><span class="t"><b>${hl(g.label)}</b><small>${hl(g.url)}</small></span>
          <button class="btn icon-btn copy" data-a="copy" data-i="${i}" aria-label="Copiar link de ${esc(g.label)}" title="Copiar link">${icon('copy')}</button>
          <a class="btn" data-i="${i}" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${icon('out')}Abrir</a></li>`).join('') + (n > 1 ? `<li class="all"><button class="link" data-a="all">${icon('stack')}Abrir todas as ${n} páginas</button></li>` : '') : '<li><small>Sem páginas vinculadas.</small></li>'}</ul>
        <div class="card-foot"><button class="btn icon-btn fav" data-a="fav" aria-pressed="${!!p.fav}" aria-label="${p.fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}" title="${p.fav ? 'Remover dos favoritos' : 'Favoritar'}">${icon('star')}</button><button class="btn" data-a="edit">${icon('edit')}Editar</button><button class="btn danger" data-a="del">${icon('trash')}Excluir</button></div>
      </div></div></article>`;
  }).join('');
}

$('grid').onclick = e => {
  if (organizing || Date.now() - lastDrag < 400) return;
  const card = e.target.closest('.card'); if (!card) return;
  const p = projects.find(x => x.id === card.dataset.id), a = e.target.closest('[data-a]')?.dataset.a;
  const link = e.target.closest('a[data-i]');
  if (link) return addRecent(p, p.pages[link.dataset.i]);
  if (a === 'copy') return copy(p.pages[e.target.closest('[data-i]').dataset.i].url);
  if (a === 'all') return openAll(p);
  if (a === 'fav') return toggleFav(p);
  if (a === 'edit') return openForm(p);
  if (a === 'del') return confirmDelete(p);
  if (e.target.closest('.card-head')) {
    const was = card.classList.contains('open');
    document.querySelectorAll('.card.open').forEach(c => { c.classList.remove('open'); c.querySelector('.card-head').setAttribute('aria-expanded', 'false'); });
    if (!was) { card.classList.add('open'); card.querySelector('.card-head').setAttribute('aria-expanded', 'true'); }
    openId = was ? null : p.id;
  }
};
$('grid').addEventListener('contextmenu', e => e.preventDefault());

/* ---------- Reordenar: toque longo → modo organizar (wiggle) → arrastar ---------- */
function setOrganize(on) {
  organizing = on; openId = null; document.body.classList.toggle('organizing', on);
  $('add').hidden = on; $('done').hidden = !on; render();
}
const block = e => e.preventDefault(); // impede o scroll durante o arraste no toque

$('grid').addEventListener('pointerdown', e => {
  const card = e.target.closest('.card'); if (!card || settling || !e.target.closest('.card-head') || (e.pointerType === 'mouse' && e.button)) return;
  press = {card, x: e.clientX, y: e.clientY, id: e.pointerId};
  press.t = setTimeout(() => { navigator.vibrate?.(12); if (!organizing) setOrganize(true); startDrag(); }, organizing ? 130 : 420);
});
document.addEventListener('pointermove', e => {
  if (drag) { drag.px = e.clientX; drag.py = e.clientY; return; }
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { clearTimeout(press.t); press = null; } // era um scroll
});
const release = () => { if (press) { clearTimeout(press.t); press = null; } if (drag) endDrag(); };
document.addEventListener('pointerup', release); document.addEventListener('pointercancel', release);

function startDrag() {
  if (!press) return;
  const cards = [...$('grid').children], card = cards.find(c => c.dataset.id === press.card.dataset.id); if (!card) return;
  const slots = cards.map(c => { const r = c.getBoundingClientRect(); return {l: r.left + scrollX, t: r.top + scrollY, w: r.width, h: r.height}; });
  const from = cards.indexOf(card);
  drag = {card, cards, slots, from, to: from, px: press.x, py: press.y, x0: press.x + scrollX, y0: press.y + scrollY};
  try { card.setPointerCapture(press.id); } catch {}
  press = null; card.classList.add('dragging'); addEventListener('touchmove', block, {passive: false}); tick();
}
function tick() {
  if (!drag) return;
  const d = drag, X = d.px + scrollX, Y = d.py + scrollY, dx = X - d.x0, dy = Y - d.y0;
  if (d.py < 70) scrollBy(0, -14); else if (d.py > innerHeight - 70) scrollBy(0, 14); // rolagem automática nas bordas
  d.card.style.transform = `translate(${dx}px,${dy}px) scale(1.03)`;
  const s0 = d.slots[d.from], cx = s0.l + s0.w / 2 + dx, cy = s0.t + s0.h / 2 + dy;
  let best = d.to, bd = Infinity;
  d.slots.forEach((s, i) => { const k = Math.hypot(s.l + s.w / 2 - cx, s.t + s.h / 2 - cy); if (k < bd) { bd = k; best = i; } });
  if (best !== d.to) {
    d.to = best; const order = d.cards.map((_, i) => i).filter(i => i !== d.from); order.splice(best, 0, d.from);
    order.forEach((idx, pos) => { if (idx === d.from) return; const a = d.slots[idx], b = d.slots[pos]; d.cards[idx].style.transform = `translate(${b.l - a.l}px,${b.t - a.t}px)`; });
  }
  d.raf = requestAnimationFrame(tick);
}
function endDrag() {
  const d = drag; drag = null; cancelAnimationFrame(d.raf); removeEventListener('touchmove', block);
  const a = d.slots[d.from], b = d.slots[d.to]; settling = true; lastDrag = Date.now();
  d.card.classList.remove('dragging'); d.card.style.transform = `translate(${b.l - a.l}px,${b.t - a.t}px)`; // assenta no lugar
  setTimeout(async () => {
    settling = false; lastDrag = Date.now();
    if (d.from === d.to) return render();
    const [m] = projects.splice(d.from, 1); projects.splice(d.to, 0, m); render();
    try { await api('/projects/order', {method: 'PUT', body: {ids: projects.map(p => p.id)}}); toast('Ordem salva'); }
    catch (x) { toast(x.message); projects = await api('/projects'); render(); }
  }, 260);
}

/* ---------- Formulário e exclusão ---------- */
const row = (g = {label:'', url:''}) => { const d = document.createElement('div'); d.className = 'row';
  d.innerHTML = `<input placeholder="Nome (ex.: Admin)" value="${esc(g.label)}" maxlength="80"><input type="url" inputmode="url" placeholder="https://…" value="${esc(g.url)}" required>
  <button type="button" class="btn icon-btn" aria-label="Remover página">${icon('x')}</button>`;
  d.querySelector('button').onclick = () => d.remove(); return d; };

function openForm(p = null) {
  editing = p; $('dt').textContent = p ? 'Editar projeto' : 'Novo projeto'; $('ferr').textContent = '';
  $('form').name.value = p?.name || ''; $('form').description.value = p?.description || '';
  $('rows').replaceChildren(...(p?.pages.length ? p.pages : [undefined]).map(g => row(g)));
  $('dlg').showModal();
}
$('add').onclick = () => openForm();
$('addrow').onclick = () => $('rows').append(row());
$('cancel').onclick = () => $('dlg').close();

$('form').onsubmit = async e => {
  e.preventDefault();
  const f = $('form'), pages = [...$('rows').children].map(r => { const [l, u] = r.querySelectorAll('input'); return {label: l.value, url: u.value}; }).filter(x => x.url.trim());
  try {
    const body = {name: f.name.value, description: f.description.value, pages, fav: !!editing?.fav};
    if (editing) { const u = await api('/projects/' + editing.id, {method:'PUT', body}); projects = projects.map(x => x.id === u.id ? u : x); toast('Projeto atualizado'); }
    else { const c = await api('/projects', {method:'POST', body}); projects.push(c); openId = c.id; toast('Projeto criado'); }
    $('dlg').close(); render();
  } catch (x) { $('ferr').textContent = x.message; }
};

function confirmDelete(p) {
  $('cm').textContent = `“${p.name}” e suas ${p.pages.length} páginas serão removidos do catálogo.`;
  $('conf').showModal();
  $('conf').onclose = async () => {
    if ($('conf').returnValue !== 'yes') return;
    try { await api('/projects/' + p.id, {method:'DELETE'}); projects = projects.filter(x => x.id !== p.id); render(); toast('Projeto excluído'); } catch (x) { toast(x.message); }
  };
}
/* ---------- Busca, filtros, favoritos, últimos acessos e backup ---------- */
const q = $('q');
let qt; q.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { query = q.value; render(); }, 80); };
q.onkeydown = e => {
  if (e.key === 'Escape') { e.stopPropagation(); if (q.value) { q.value = ''; query = ''; render(); } else q.blur(); }
  if (e.key === 'Enter') { // abre a primeira página que corresponde
    const a = $('grid').querySelector('.card.open a[data-i]') || $('grid').querySelector('a[data-i]'); if (a) a.click();
  }
};
addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.querySelector('dialog[open]');
  if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
    if (organizing || drawer.classList.contains('open')) return;
    e.preventDefault(); q.focus(); q.select();
  }
});
document.querySelector('.chips').onclick = e => {
  const b = e.target.closest('.chip'); if (!b) return; filter = b.dataset.f;
  document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); render();
};

async function copy(url) {
  try { await navigator.clipboard.writeText(url); toast('Link copiado'); }
  catch { prompt('Copie o link:', url); }
}
function openAll(p) {
  let blocked = 0;
  p.pages.forEach(g => { if (!window.open(g.url, '_blank', 'noopener')) blocked++; addRecent(p, g, true); });
  renderRecent();
  toast(blocked ? 'Permita pop-ups deste site para abrir todas' : `${plural(p.pages.length, 'página aberta', 'páginas abertas')}`);
}
async function toggleFav(p) {
  const fav = !p.fav, body = {...p, fav};
  projects = projects.map(x => x.id === p.id ? {...x, fav} : x); render();
  try { await api('/projects/' + p.id, {method: 'PUT', body}); toast(fav ? 'Adicionado aos favoritos' : 'Removido dos favoritos'); }
  catch (x) { projects = projects.map(y => y.id === p.id ? {...y, fav: !fav} : y); render(); toast(x.message); }
}

// Últimos acessos: só neste navegador (localStorage)
const RK = 'sh-recent';
const getRecent = () => { try { return JSON.parse(localStorage.getItem(RK)) || []; } catch { return []; } };
function addRecent(p, g, silent) {
  if (!g) return;
  const list = [{project: p.name, label: g.label, url: g.url}, ...getRecent().filter(r => r.url !== g.url)].slice(0, 6);
  try { localStorage.setItem(RK, JSON.stringify(list)); } catch {}
  if (!silent) setTimeout(renderRecent, 0);
}
function renderRecent() {
  const r = getRecent().filter(x => projects.some(p => p.pages.some(g => g.url === x.url))), el = $('recent');
  el.hidden = !r.length || !!query.trim();
  if (el.hidden) return;
  el.innerHTML = `<span>${icon('clock')}Últimos acessos</span>` + r.map((x, i) => `<a href="${esc(x.url)}" data-r="${i}" target="_blank" rel="noopener noreferrer">${esc(x.label)} <small>· ${esc(x.project)}</small></a>`).join('') +
    `<button type="button" aria-label="Limpar últimos acessos" title="Limpar">${icon('x')}</button>`;
  el.onclick = e => {
    if (e.target.closest('button')) { try { localStorage.removeItem(RK); } catch {} renderRecent(); return; }
    const a = e.target.closest('a[data-r]'); if (!a) return; const x = r[a.dataset.r];
    const p = projects.find(p => p.pages.some(g => g.url === x.url)); addRecent(p, p.pages.find(g => g.url === x.url));
  };
}

$('export').onclick = () => {
  const blob = new Blob([JSON.stringify(projects, null, 2)], {type: 'application/json'}), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `starhub-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); menu(false); toast('Backup exportado');
};

api('/projects').then(l => { projects = l; render(); }).catch(x => toast(x.message));
