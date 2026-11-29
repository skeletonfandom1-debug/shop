// Only someone holding a GitHub key with write access can change the live site.
const clone = o => structuredClone(o);
let data = clone(window.AK_DATA), gh = null, liveSha = null, dirty = false, editing = null, imgs = {}, video = '', videoObj = '';
const previews = {}; // just-published photos, by file name
const view = src => previews[src] || src;

/* drafts live in IndexedDB so photos survive a refresh */
const db = new Promise(res => {
  try { const r = indexedDB.open('ak-admin', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => res(null);
  } catch (e) { res(null); }
});
async function store(mode, fn) {
  const d = await db; if (!d) return;
  return new Promise(res => { const t = d.transaction('kv', mode), r = fn(t.objectStore('kv'));
    t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => res(); });
}

/* GitHub */
async function api(path, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}${path}`, {
    ...opts, cache: 'no-store', headers: {Authorization: 'Bearer ' + gh.token, Accept: 'application/vnd.github+json'}});
  if (!r.ok) {
    const e = new Error({401: 'That key is wrong or expired.', 403: 'The key needs "Contents: Read and write" permission.',
      404: 'Repository or file not found. Check the names and the key\'s repository access.',
      409: 'GitHub was busy. Tap Publish again.'}[r.status] || 'GitHub error ' + r.status);
    e.status = r.status; throw e;
  }
  return r.json();
}
const b64 = s => btoa(Array.from(new TextEncoder().encode(s), c => String.fromCharCode(c)).join(''));
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
const fileText = d => 'window.AK_DATA = ' + JSON.stringify(d, null, 1) + ';\n';
async function fetchLive() {
  const f = await api('/contents/products.js');
  const t = unb64(f.content);
  return {sha: f.sha, data: JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))};
}

async function start() {
  if (gh) { const live = await fetchLive(); data = live.data; liveSha = live.sha; }
  const draft = await store('readonly', s => s.get('draft'));
  if (draft) { data = draft.data; liveSha = draft.sha || liveSha; dirty = true; }
  $('#login').hidden = true; $('#panel').hidden = false;
  $('#publish').textContent = gh ? 'Publish' : 'Download products.js';
  render();
}
async function save() {
  dirty = true; render();
  const ok = await store('readwrite', s => s.put({data, sha: liveSha}, 'draft'));
  if (ok === undefined) toast('Could not save a draft. Publish before closing this page.');
}
function render() {
  $('#status').textContent = dirty ? '● You have unpublished changes.' : 'Everything matches the live site.';
  $('#list').innerHTML = data.products.map((p, i) => `<div class="row" data-i="${i}" style="animation-delay:${i * 35}ms">
    <img src="${esc(view(p.front))}" alt=""><div class="t"><b>${esc(p.name)}</b><small>${esc(p.category)}${p.back ? ' · front + back' : ' · front only'}${p.video ? ' · video' : ''}${p.tag ? ' · ' + esc(p.tag) : ''}${p.soldOut ? ' · SOLD OUT' : ''}</small></div>
    <button data-a="up" aria-label="Move up">↑</button><button data-a="edit">Edit</button><button data-a="del" aria-label="Delete">✕</button></div>`).join('');
  $('#sIg').value = data.settings.instagram; $('#sHead').value = data.settings.headline; $('#sSub').value = data.settings.sub;
  $('#sSnap').value = data.settings.snap ?? 'Akclothings';
}
[['sIg', 'instagram'], ['sHead', 'headline'], ['sSub', 'sub'], ['sSnap', 'snap']].forEach(([id, key]) => $('#' + id).onchange = e => {
  data.settings[key] = key === 'instagram' ? e.target.value.replace(/[^\w.]/g, '')
    : key === 'snap' ? e.target.value.replace(/[^\w.-]/g, '') : e.target.value.trim(); save();
});
$('#list').onclick = e => {
  const a = e.target.dataset.a; if (!a) return;
  const i = +e.target.closest('.row').dataset.i, list = data.products;
  if (a === 'edit') openEdit(i);
  if (a === 'up' && i) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; save(); }
  if (a === 'del' && confirm(`Delete "${list[i].name}"?`)) { list.splice(i, 1); save(); }
};

/* editor */
function showImg(side) {
  const el = $('#img' + side), src = imgs[side];
  el.hidden = !src; if (src) el.src = view(src);
}
function openEdit(i) {
  editing = i;
  const p = i === null ? {} : data.products[i];
  $('#editTitle').textContent = i === null ? 'New product' : 'Edit product';
  $('#edit').reset(); $('#editErr').textContent = '';
  $('#pName').value = p.name || ''; $('#pCat').value = p.category || ''; $('#pSizes').value = p.sizes || '';
  $('#pDesc').value = p.desc || ''; $('#pSold').checked = !!p.soldOut; $('#pTag').value = p.tag || '';
  video = p.video || ''; showVideo();
  $('#cats').innerHTML = [...new Set(data.products.map(x => x.category))].map(c => `<option value="${esc(c)}">`).join('');
  imgs = {Front: p.front || '', Back: p.back || ''}; showImg('Front'); showImg('Back');
  $('#sheet').classList.add('open'); $('.panel').scrollTop = 0; document.body.style.overflow = 'hidden';
}
function showVideo() {
  const v = $('#vidView');
  if (videoObj) { URL.revokeObjectURL(videoObj); videoObj = ''; }
  v.hidden = $('#noVideo').hidden = !video;
  if (!video) { v.removeAttribute('src'); v.load(); return; }
  v.src = video instanceof Blob ? (videoObj = URL.createObjectURL(video)) : (previews[video] || video);
}
$('#noVideo').onclick = () => { video = ''; $('#fVideo').value = ''; showVideo(); };
$('#fVideo').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const problem = !gh ? 'Videos need you to be signed in with GitHub.'
    : f.size > 20 * 1024 * 1024 ? 'That video is over 20 MB. Trim it or lower the quality.'
    : !/\.(mp4|mov|m4v|webm)$/i.test(f.name) ? 'Use an MP4, MOV or WebM video.' : '';
  $('#editErr').textContent = problem;
  if (problem) return e.target.value = '';
  video = f; showVideo();
  if (/\.mov$/i.test(f.name)) $('#editErr').textContent = 'Heads up: MOV videos may not play on some phones. MP4 is safer.';
};
const closeEdit = () => { $('#vidView').pause(); $('#sheet').classList.remove('open'); document.body.style.overflow = ''; };
$('#sheet').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeEdit(); });
$('#addBtn').onclick = () => openEdit(null);
$('#noBack').onclick = () => { imgs.Back = ''; $('#fBack').value = ''; showImg('Back'); };
function shrink(file) {
  return new Promise((res, rej) => {
    const im = new Image(), url = URL.createObjectURL(file);
    im.onload = () => {
      const k = Math.min(1, 1300 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .82));
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(); };
    im.src = url;
  });
}
['Front', 'Back'].forEach(side => $('#f' + side).onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { imgs[side] = await shrink(f); showImg(side); $('#editErr').textContent = ''; }
  catch (x) { $('#editErr').textContent = 'That photo could not be opened. Use a JPG or PNG (a screenshot works).'; }
});
$('#edit').onsubmit = e => {
  e.preventDefault();
  const name = $('#pName').value.trim();
  if (!name || !imgs.Front) return $('#editErr').textContent = 'Add a name and a front photo.';
  const p = {id: editing === null ? 'p' + Date.now().toString(36) : data.products[editing].id, name,
    category: $('#pCat').value.trim() || 'Other', desc: $('#pDesc').value.trim(), front: imgs.Front, back: imgs.Back,
    sizes: $('#pSizes').value.trim() || 'Ask in DM', soldOut: $('#pSold').checked, tag: $('#pTag').value, video};
  editing === null ? data.products.unshift(p) : data.products[editing] = p;
  closeEdit(); save(); toast('Saved. Publish to make it live.');
};

/* preview / publish */
$('#preview').onclick = () => {
  try {
    const copyData = {...data, products: data.products.map(p => p.video instanceof Blob ? {...p, video: ''} : p)};
    if (data.products.some(p => p.video instanceof Blob) && !confirm('New videos only show after publishing. Open preview?')) return;
    sessionStorage.setItem('ak-preview', JSON.stringify(copyData)); location.href = 'index.html?preview';
  }
  catch (e) { toast('Too many new photos to preview. Publish first.'); }
};
$('#publish').onclick = async () => {
  if (!gh) {
    if (data.products.some(p => p.video instanceof Blob)) return alert('Sign in with GitHub to publish videos, or remove the new videos.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([fileText(data)], {type: 'text/javascript'}));
    a.download = 'products.js'; a.click();
    return toast('Downloaded. Replace products.js on your host.');
  }
  const btn = $('#publish'); btn.disabled = true;
  try {
    btn.textContent = 'Checking…';
    const live = await fetchLive();
    if (liveSha && live.sha !== liveSha && !confirm('The live shop changed since this draft started (maybe from another device). Overwrite it with this version?')) return;
    const out = clone(data);
    let n = 0;
    for (const p of out.products) for (const side of ['front', 'back']) {
      if (!p[side].startsWith('data:')) continue;
      btn.textContent = `Uploading photo ${++n}…`;
      const name = `up-${p.id}-${side}-${Date.now().toString(36)}.jpg`;
      await api('/contents/' + name, {method: 'PUT', body: JSON.stringify({message: 'Add ' + name, content: p[side].split(',')[1]})});
      p[side] = name;
    }
    for (const p of out.products) {
      if (!(p.video instanceof Blob)) continue;
      btn.textContent = 'Uploading video…';
      const ext = (p.video.name?.split('.').pop() || 'mp4').toLowerCase();
      const name = `up-${p.id}-video-${Date.now().toString(36)}.${ext}`;
      const content = await new Promise((res, rej) => { const r = new FileReader();
        r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(p.video); });
      await api('/contents/' + name, {method: 'PUT', body: JSON.stringify({message: 'Add ' + name, content})});
      p.video = name;
    }
    btn.textContent = 'Publishing…';
    const r = await api('/contents/products.js', {method: 'PUT', body: JSON.stringify({message: 'Update shop', sha: live.sha, content: b64(fileText(out))})});
    // new photos stay as local copies on screen; the host needs a minute to serve the files
    liveSha = r.content.sha; dirty = false; await store('readwrite', s => s.delete('draft'));
    data.products.forEach((p, i) => {
      ['front', 'back'].forEach(side => { if (p[side].startsWith('data:')) previews[out.products[i][side]] = p[side]; });
      if (p.video instanceof Blob) previews[out.products[i].video] = URL.createObjectURL(p.video);
    });
    data = out; render(); toast('Published! Live in a minute or two.');
  } catch (e) { alert(e.message || 'Publish failed. Check your connection.'); }
  finally { btn.disabled = false; btn.textContent = 'Publish'; }
};
$('#discard').onclick = async () => {
  if (!confirm('Throw away unpublished changes?')) return;
  await store('readwrite', s => s.delete('draft')); location.reload();
};

/* sign in */
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  gh = {owner: $('#owner').value.trim(), repo: $('#repo').value.trim(), token: $('#token').value.trim()};
  $('#loginErr').textContent = 'Signing in…';
  try {
    if (!gh.owner || !gh.repo || !gh.token) throw new Error('Fill in all three boxes.');
    const info = await api('');
    if (!info.permissions?.push) throw new Error('This key cannot edit that repository.');
    await start();
    try { ($('#remember').checked ? localStorage : sessionStorage).setItem('ak-gh', JSON.stringify(gh)); } catch (x) {}
  } catch (x) { gh = null; $('#loginErr').textContent = x.message; }
};
$('#offline').onclick = () => { gh = null; start(); };
$('#logout').onclick = () => { try { localStorage.removeItem('ak-gh'); sessionStorage.removeItem('ak-gh'); } catch (e) {} location.reload(); };

if (location.hostname.endsWith('.github.io')) {
  $('#owner').value = location.hostname.split('.')[0];
  $('#repo').value = location.pathname.split('/').filter(Boolean).length > 1 ? location.pathname.split('/')[1] : location.hostname;
}
try {
  const saved = JSON.parse(localStorage.getItem('ak-gh') || sessionStorage.getItem('ak-gh'));
  if (saved) { gh = saved; start().catch(e => { gh = null; $('#loginErr').textContent = e.message; }); }
} catch (e) {}
