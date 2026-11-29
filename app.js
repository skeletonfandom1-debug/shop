// ?preview shows the unpublished draft saved by the admin panel on this device
let data = window.AK_DATA;
if (location.search.includes('preview')) {
  try { data = JSON.parse(sessionStorage.getItem('ak-preview')) || data; } catch (e) {}
}
const S = data.settings, products = data.products;
const ig = String(S.instagram || 'rpesnt').replace(/[^\w.]/g, '');
document.querySelectorAll('.handle').forEach(e => e.textContent = '@' + ig);
document.querySelectorAll('a.ig').forEach(a => a.href = 'https://instagram.com/' + ig);
$('#headline').textContent = S.headline;
$('#sub').textContent = S.sub;
$('#marq').textContent = `DM @${ig.toUpperCase()} FOR PRICES  ✦  AK CLOTHING  ✦  `.repeat(8);

const picks = new Set();
const arrows = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/></svg>';
const photo = (src, alt) => `<img class="blur" src="${esc(src)}" alt="" loading="lazy"><img class="shot" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`;
const stage = p => `<div class="stage"><div class="flip">
  <div class="face">${photo(p.front, p.name + ' front')}</div>
  <div class="face b">${p.back ? photo(p.back, p.name + ' back')
    : `<div class="noback"><img src="mark.png" alt=""><span>Back photo coming soon.<br>DM @${ig} to see it.</span></div>`}</div>
  </div>${p.soldOut ? '<span class="tag">Sold out</span>' : ''}
  <button class="turn" aria-label="Flip to see the back">${arrows}<span>Flip</span></button></div>`;

function setSide(st, back) {
  st.classList.toggle('turned', back);
  $('.turn span', st).textContent = back ? 'Front' : 'Flip';
  st.closest('.panel')?.querySelectorAll('.seg button').forEach((b, i) => b.classList.toggle('on', i === +back));
}

const watcher = new IntersectionObserver(list => list.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); watcher.unobserve(e.target); }
}), {threshold: .08});

function draw(cat) {
  const list = products.filter(p => cat === 'All' || p.category === cat);
  $('#grid').innerHTML = list.map((p, i) => `<article class="item ${p.soldOut ? 'sold' : ''}" data-id="${esc(p.id)}" style="transition-delay:${(i % 4) * 80}ms">
    ${stage(p)}<h3>${esc(p.name)}</h3>
    <div class="meta"><span>DM for price</span>${p.soldOut ? '' : `<button class="add">${picks.has(p.id) ? '✓ Added' : '+ Add'}</button>`}</div></article>`).join('')
    || '<p class="hint">Nothing here yet.</p>';
  document.querySelectorAll('.item').forEach(e => watcher.observe(e));
}
const cats = ['All', ...new Set(products.map(p => p.category).filter(Boolean))];
$('#filters').innerHTML = cats.map((c, i) => `<button class="${i ? '' : 'on'}">${esc(c)}</button>`).join('');
$('#filters').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('#filters button').forEach(x => x.classList.toggle('on', x === b));
  draw(b.textContent);
};
draw('All');

function syncPicks() {
  const list = products.filter(p => picks.has(p.id));
  $('#picksWrap').hidden = !list.length;
  $('#picks').innerHTML = list.map(p => `<button type="button" class="chip" data-id="${esc(p.id)}"><img src="${esc(p.front)}" alt="">${esc(p.name)} ×</button>`).join('');
  document.querySelectorAll('.item .add').forEach(b => b.textContent = picks.has(b.closest('.item').dataset.id) ? '✓ Added' : '+ Add');
  $('#dockBtn').textContent = `Request ${list.length} ${list.length === 1 ? 'piece' : 'pieces'} →`;
  syncDock();
}
let formVisible = false;
const syncDock = () => $('#dock').classList.toggle('show', picks.size > 0 && !formVisible);
new IntersectionObserver(e => { formVisible = e[0].isIntersecting; syncDock(); }, {threshold: .15}).observe($('#form'));
const toForm = () => $('#order').scrollIntoView({behavior: 'smooth'});
$('#dockBtn').onclick = () => $('#form').scrollIntoView({behavior: 'smooth', block: 'center'});
$('#picks').onclick = e => { const c = e.target.closest('.chip'); if (c) { picks.delete(c.dataset.id); syncPicks(); } };

$('#grid').onclick = e => {
  const item = e.target.closest('.item'); if (!item) return;
  const id = item.dataset.id, st = $('.stage', item);
  if (e.target.closest('.turn')) return setSide(st, !st.classList.contains('turned'));
  if (e.target.closest('.add')) {
    picks.has(id) ? picks.delete(id) : (picks.add(id), toast('Added to your request'));
    return syncPicks();
  }
  if (e.target.closest('.stage, h3')) openProduct(id, st.classList.contains('turned'));
};

const sheet = $('#sheet');
function openSheet(html) {
  $('#body').innerHTML = html; $('.panel').scrollTop = 0;
  sheet.classList.add('open'); document.body.style.overflow = 'hidden';
}
function closeSheet() { sheet.classList.remove('open'); document.body.style.overflow = ''; }
sheet.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
addEventListener('keydown', e => e.key === 'Escape' && closeSheet());

function openProduct(id, back) {
  const p = products.find(x => x.id === id);
  openSheet(`${stage(p)}<div class="seg"><button>Front</button><button>Back</button></div>
    <h2>${esc(p.name)}</h2><p class="desc">${esc(p.desc)}</p>
    <p class="hint">Sizes: ${esc(p.sizes || 'Ask in DM')} · Price: DM @${ig}</p><br>
    <button class="pill block" id="want1" ${p.soldOut ? 'disabled style="opacity:.4"' : ''}>${p.soldOut ? 'Sold out' : 'I want this'}</button>`);
  const st = $('#body .stage'); setSide(st, back);
  let x = null, swiped = false;
  st.onpointerdown = e => { x = e.clientX; swiped = false; };
  st.onpointerup = e => { if (x !== null && Math.abs(e.clientX - x) > 35) { swiped = true; setSide(st, !st.classList.contains('turned')); } x = null; };
  st.style.touchAction = 'pan-y';
  st.onclick = () => { if (!swiped) setSide(st, !st.classList.contains('turned')); swiped = false; };
  document.querySelectorAll('.seg button').forEach((b, i) => b.onclick = () => setSide(st, !!i));
  $('#want1').onclick = () => { picks.add(id); syncPicks(); closeSheet(); setTimeout(toForm, 250); };
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select();
  const ok = document.execCommand('copy'); t.remove(); return ok;
}
$('#who').oninput = e => { e.target.value = e.target.value.replace(/^@+/, ''); };
$('#form').onsubmit = e => {
  e.preventDefault();
  const who = $('#who').value.trim().replace(/^@+/, '');
  const want = $('#want').value.trim(), size = $('#size').value.trim();
  const names = products.filter(p => picks.has(p.id)).map(p => p.name);
  $('#err').textContent = !/^[\w.]{1,30}$/.test(who) ? 'Enter a valid Instagram handle (letters, numbers, dots, underscores).'
    : (!names.length && !want) ? 'Pick a piece or type what you want.' : '';
  if ($('#err').textContent) return;
  const msg = [`Hey! I'm @${who}`, names.length ? 'I want:\n' + names.map(n => '• ' + n).join('\n') : '',
    want ? (names.length ? 'Notes: ' : 'I want: ') + want : '', size ? 'Size: ' + size : '', 'How much is it?'].filter(Boolean).join('\n');
  openSheet(`<br><br><h2>One last step</h2><p class="desc">Tap the button, then <b>paste</b> this into the chat and hit send. Your request isn't sent until you do.</p>
    <pre class="msg">${esc(msg)}</pre>
    <a class="pill block" id="go" href="https://ig.me/m/${ig}" target="_blank" rel="noopener">Copy &amp; open Instagram DM</a><br><br>
    <a class="pill ghost block" href="https://instagram.com/${ig}" target="_blank" rel="noopener">DM not opening? Visit @${ig}</a>`);
  $('#go').onclick = () => { copy(msg).then(ok => toast(ok ? 'Copied. Now paste it in the DM' : 'Hold the message above to copy it')); };
};
