'use strict';

const icons = { folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', grid: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z', settings: 'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-7 0v6', receipt: 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M8 9h8m-8 4h8', mail: 'M3 5h18v14H3z m0 1 9 7 9-7', truck: 'M2 5h13v12H2z m13 4h4l3 4v4h-7 M7 19a2 2 0 1 0 0 .01m11 0a2 2 0 1 0 0 .01', file: 'M5 3h9l5 5v13H5z m9 0v5h5M8 12h8m-8 4h8', plus: 'M12 5v14M5 12h14', arrow: 'M4 12h15m-6-6 6 6-6 6', back: 'M20 12H5m6-6-6 6 6 6', search: 'M15.5 15.5 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0', download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', trash: 'M3 6h18M8 6V3h8v3M6 6l1 15h10l1-15M10 10v7m4-7v7', copy: 'M8 8h12v12H8zM16 4H4v12', check: 'm4 12 5 5L20 6', eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0', edit: 'm4 20 4-1L20 7l-3-3L5 16z m10-13 3 3' };
const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key] || icons.file}"/></svg>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = id => document.getElementById(id);
const key = 'rainusa-studio-v1';
const companyDefaults = { name: 'PT Rainusa', address: '', email: '', phone: '', signature: '', role: '' };
const itemDefaults = { name: '', qty: '1', unit: '', price: '' };
const docFields = ['number', 'date', 'client', 'address', 'clientContact', 'notes', 'signature', 'role', 'discount', 'tax', ...Object.keys(fields)];
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
const stamp = () => new Date().toISOString();
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const isType = type => typeof type === 'string' && Object.hasOwn(templates, type);
let storageMessage = '';
let state = { company: { ...companyDefaults }, docs: [] };
let page = 'home';
let activeId = '';
let tab = 'detail';
let mobilePreview = false;
let filter = '';
let search = '';
let toastTimer;

function normalizeDoc(raw, id) {
  const doc = { id, type: raw.type, status: raw.status === 'ready' ? 'ready' : 'draft', updated: typeof raw.updated === 'string' && Number.isFinite(Date.parse(raw.updated)) ? raw.updated : stamp() };
  for (const field of docFields) doc[field] = typeof raw[field] === 'string' ? raw[field] : '';
  doc.items = Array.isArray(raw.items) ? raw.items.filter(item => item && typeof item === 'object').map(item => Object.fromEntries(Object.keys(itemDefaults).map(field => [field, typeof item[field] === 'string' ? item[field] : itemDefaults[field]]))) : [];
  return doc;
}

try {
  const raw = JSON.parse(localStorage.getItem(key));
  if (raw && Array.isArray(raw.docs)) {
    for (const field of Object.keys(companyDefaults)) if (typeof raw.company?.[field] === 'string') state.company[field] = raw.company[field];
    state.docs = raw.docs.filter(doc => doc && isType(doc.type) && typeof doc.id === 'string').map(doc => normalizeDoc(doc, doc.id));
  }
} catch { storageMessage = 'Penyimpanan lokal tidak dapat dibaca'; }

function save() {
  try { localStorage.setItem(key, JSON.stringify(state)); storageMessage = ''; }
  catch { storageMessage = 'Gagal menyimpan draf. Ekspor cadangan untuk menyimpan data.'; }
  showSaveState();
}

function showSaveState() {
  $('save-state').textContent = storageMessage || (page === 'edit' ? 'Tersimpan di perangkat' : '');
  $('save-state').classList.toggle('save-error', Boolean(storageMessage));
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3000);
}

function button(label, action, symbol = '', className = '', value = '') {
  return `<button type="button" class="btn ${className}" data-action="${action}" data-value="${esc(value)}">${symbol ? icon(symbol) : ''}${label}</button>`;
}

function templateCard(type, template) {
  return `<button type="button" class="template-card" data-action="new" data-value="${type}"><span class="tile ${template.color}">${icon(template.icon)}</span><strong>${template.name}</strong><span class="description">${template.description}</span><span class="card-cta">Pakai template ${icon('arrow')}</span></button>`;
}

function createDoc(type, example = false) {
  const date = today();
  const [year, month] = date.split('-');
  const prefix = `${templates[type].code}/${year}/${month}/`;
  const highest = state.docs.reduce((max, doc) => doc.number.startsWith(prefix) ? Math.max(max, Number(doc.number.slice(prefix.length)) || 0) : max, 0);
  const doc = normalizeDoc({ type, date, number: `${prefix}${String(highest + 1).padStart(3, '0')}`, signature: state.company.signature, role: state.company.role, items: templates[type].items ? [{ ...itemDefaults }] : [] }, uid());
  if (example) Object.assign(doc, { client: 'PT Contoh Nusantara', address: 'Jl. Melati No. 12\nJakarta Selatan', subject: 'Penawaran pengadaan perlengkapan kantor', opening: 'Dengan hormat,\nBerikut kami sampaikan penawaran pengadaan perlengkapan kantor.', closing: 'Terima kasih atas perhatian dan kesempatan yang diberikan.', items: [{ name: 'Paket perlengkapan kantor', qty: '2', unit: 'paket', price: '350000' }, { name: 'Biaya pengiriman', qty: '1', unit: 'kali', price: '50000' }] });
  state.docs.unshift(doc);
  save();
  openDoc(doc.id);
}

function openDoc(id) {
  if (!state.docs.some(doc => doc.id === id)) return;
  activeId = id; tab = 'detail'; mobilePreview = false;
  navigate('edit');
}

function navigate(target) {
  page = target;
  render();
  window.scrollTo(0, 0);
}

function docsTable() {
  const term = search.trim().toLowerCase();
  const results = [...state.docs].sort((a, b) => b.updated.localeCompare(a.updated)).filter(doc => (!filter || filter === doc.type) && [doc.number, doc.client, templates[doc.type].name].some(part => part.toLowerCase().includes(term)));
  if (!results.length) return `<div class="empty"><span class="tile green">${icon('folder')}</span><strong>${state.docs.length ? 'Dokumen tidak ditemukan' : 'Belum ada dokumen'}</strong><p>${state.docs.length ? 'Coba ubah pencarian atau filter jenis dokumen.' : 'Pilih template di atas untuk memulai dokumen pertama.'}</p>${state.docs.length ? '' : button('Buka contoh surat penawaran', 'sample', 'eye', 'subtle')}</div>`;
  return `<div class="table-scroll"><table class="list-table"><thead><tr><th>Dokumen</th><th>Penerima</th><th>Diperbarui</th><th>Status</th><th><span class="sr">Tindakan</span></th></tr></thead><tbody>${results.map(doc => { const template = templates[doc.type]; return `<tr><td><button class="doc-link" data-action="open" data-value="${esc(doc.id)}"><span class="tile ${template.color}">${icon(template.icon)}</span><span><strong>${esc(doc.number || 'Tanpa nomor')}</strong><small>${template.name}</small></span></button></td><td>${esc(doc.client || '—')}</td><td>${dateFormat.format(new Date(doc.updated))}</td><td><span class="badge ${doc.status}">${doc.status === 'ready' ? 'Siap' : 'Draf'}</span></td><td><div class="row table-actions"><button class="icon-btn" data-action="duplicate" data-value="${esc(doc.id)}" aria-label="Duplikat" title="Duplikat">${icon('copy')}</button><button class="icon-btn" data-action="delete" data-value="${esc(doc.id)}" aria-label="Hapus" title="Hapus">${icon('trash')}</button></div></td></tr>`; }).join('')}</tbody></table></div>`;
}

function dashboard(onlyTemplates = false) {
  const ready = state.docs.filter(doc => doc.status === 'ready').length;
  const cards = `<div class="template-grid">${Object.entries(templates).map(([type, template]) => templateCard(type, template)).join('')}</div>`;
  if (onlyTemplates) return `<div class="page-heading"><h1>Template Dokumen</h1><p>Pilih format dokumen yang ingin dibuat.</p></div>${cards}`;
  return `<section class="hero"><div class="hero-content"><span class="hero-label">${icon('file')} STUDIO DOKUMEN</span><h1>Ruang kerja dokumen</h1><p>Buat invoice, surat penawaran, dan dokumen perusahaan dari satu tempat.</p>${button('Buat dokumen', 'templates', 'plus', 'hero-btn')}</div><div class="hero-art" aria-hidden="true"><div class="art-back"></div><div class="art-front"><i></i><b></b><b></b><b></b><em></em></div><div class="art-check">${icon('check')}</div></div></section>
  <div class="stats">${[['Total dokumen', state.docs.length, 'folder', 'green'], ['Draf', state.docs.length - ready, 'edit', 'orange'], ['Siap digunakan', ready, 'check', 'blue']].map(([label, count, symbol, color]) => `<div class="stat"><span class="tile ${color}">${icon(symbol)}</span><div><small>${label}</small><strong>${count}</strong></div></div>`).join('')}</div>
  <section class="section"><div class="section-heading"><div><h2>Mulai dari template</h2><p>Pilih jenis dokumen, lalu isi detailnya.</p></div></div>${cards}</section>
  <section class="section"><div class="section-heading recent"><div><h2>Dokumen saya</h2><p>Buka kembali atau kelola dokumen yang tersimpan.</p></div><div class="filters"><label class="search">${icon('search')}<input id="search" aria-label="Cari dokumen" placeholder="Cari dokumen…" value="${esc(search)}"></label><select id="filter" aria-label="Jenis dokumen"><option value="">Semua jenis</option>${Object.entries(templates).map(([id, template]) => `<option value="${id}"${filter === id ? ' selected' : ''}>${template.name}</option>`).join('')}</select></div></div><div id="doc-table">${docsTable()}</div></section>`;
}

function control(name, label, value, options = {}, scope = 'doc') {
  const binding = Number.isInteger(scope) ? `data-item="${scope}" data-item-field="${name}"` : `data-${scope}="${name}"`;
  const attributes = `${binding}${options.placeholder ? ` placeholder="${esc(options.placeholder)}"` : ''}${options.decimal ? ' inputmode="decimal"' : ''}`;
  const input = options.multiline ? `<textarea ${attributes} rows="3">${esc(value)}</textarea>` : `<input type="${options.type || 'text'}" ${attributes} value="${esc(value)}">`;
  return `<label class="field${options.multiline ? ' wide' : ''}"><span>${label}</span>${input}</label>`;
}

function itemEditor(doc, template) {
  return `<div class="item-list">${doc.items.map((item, i) => `<div class="item"><div class="item-top"><strong>Item ${i + 1}</strong><button class="icon-btn" data-action="remove-item" data-value="${i}" title="Hapus item" aria-label="Hapus item ${i + 1}">${icon('trash')}</button></div><div class="form-grid">${control('name', 'Deskripsi', item.name, { placeholder: 'Nama barang atau jasa' }, i)}${control('qty', 'Jumlah', item.qty, { decimal: true }, i)}${control('unit', 'Satuan', item.unit, { placeholder: 'pcs, paket, jam' }, i)}${template.quantityOnly ? '' : control('price', 'Harga satuan (Rp)', item.price, { placeholder: 'Contoh 350000', decimal: true }, i)}</div></div>`).join('')}</div>${button('Tambah item', 'add-item', 'plus', 'add-item')}${template.quantityOnly ? '' : `<div class="form-grid price-controls">${control('discount', 'Diskon (%)', doc.discount, { decimal: true, placeholder: '0' })}${control('tax', 'Pajak (%)', doc.tax, { decimal: true, placeholder: '0' })}</div>`}`;
}

function preview(content) {
  const safe = esc;
  return `<article class="paper"><div class="paper-company"><div class="paper-mark">${safe(content.company.replace(/^PT\s+/i, '').charAt(0).toUpperCase())}</div><div><strong>${safe(content.company)}</strong>${content.contact ? `<div class="lines muted">${safe(content.contact)}</div>` : ''}</div></div><div class="paper-heading"><h2>${safe(content.title)}</h2><div>${safe(content.number || '—')}</div></div><div class="paper-info"><div><small>${safe(content.recipientLabel)}</small><strong>${safe(content.recipient)}</strong><div class="lines">${safe(content.recipientDetails)}</div></div><dl>${content.meta.map(([label, value]) => `<div><dt>${safe(label)}</dt><dd>${safe(value)}</dd></div>`).join('')}</dl></div>${content.subject ? `<p><strong>Perihal</strong><br>${safe(content.subject)}</p>` : ''}${content.opening ? `<p class="lines">${safe(content.opening)}</p>` : ''}${content.headers.length ? `<table class="paper-table"><thead><tr>${content.headers.map(cell => `<th>${safe(cell)}</th>`).join('')}</tr></thead><tbody>${content.rows.map(row => `<tr>${row.map(cell => `<td>${safe(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''}${content.sums.length ? `<dl class="sums">${content.sums.map(([label, value]) => `<div><dt>${safe(label)}</dt><dd>${safe(value)}</dd></div>`).join('')}</dl>` : ''}${[['Catatan', content.notes], ['Informasi pembayaran', content.payment], ['', content.closing]].map(([label, value]) => value ? `<div class="paper-note">${label ? `<strong>${label}</strong>` : ''}<div class="lines">${safe(value)}</div></div>` : '').join('')}<div class="signatures"><div class="signature">${content.acknowledgement ? '<span>Diserahkan oleh</span>' : '<span>Hormat kami,</span>'}<strong>${safe(content.signature || '________________')}</strong><span>${safe(content.role || content.company)}</span></div>${content.acknowledgement ? '<div class="signature"><span>Diterima oleh</span><strong>________________</strong></div>' : ''}</div></article>`;
}

function updatePreview(doc) {
  $('preview-paper').innerHTML = preview(documentContent(doc, state.company));
}

function editor(doc) {
  const template = templates[doc.type];
  const tabs = [['detail', 'Detail dokumen'], ...(template.items ? [['items', 'Daftar item']] : []), ['notes', 'Catatan & tanda tangan']];
  const primaryFields = template.fields.filter(name => !fields[name].multiline);
  const textFields = template.fields.filter(name => fields[name].multiline);
  const templateControl = name => control(name, name === 'due' && doc.type === 'quote' ? 'Berlaku sampai' : fields[name].label, doc[name], fields[name]);
  const content = tab === 'items' ? itemEditor(doc, template) : tab === 'notes' ? `<div class="form-grid">${textFields.map(templateControl).join('')}${control('notes', 'Catatan tambahan', doc.notes, { multiline: true })}${control('signature', 'Nama penandatangan', doc.signature)}${control('role', 'Jabatan', doc.role)}</div>` : `<h3>Informasi dokumen</h3><div class="form-grid">${control('number', 'Nomor dokumen', doc.number)}${control('date', 'Tanggal dokumen', doc.date, { type: 'date' })}${primaryFields.map(templateControl).join('')}</div><h3 class="form-divider">Informasi penerima</h3><div class="form-grid">${control('client', 'Nama penerima / perusahaan', doc.client, { placeholder: 'Nama penerima' })}${control('clientContact', 'Email / telepon', doc.clientContact)}${control('address', 'Alamat penerima', doc.address, { multiline: true })}</div>`;
  return `<button class="back" data-action="home">${icon('back')} Kembali ke dokumen</button><div class="editor-heading"><div><h1>${template.name}</h1><p><span id="editor-number">${esc(doc.number || 'Tanpa nomor')}</span> · <span id="editor-status">${doc.status === 'ready' ? 'Siap' : 'Draf'}</span></p></div><div class="row editor-actions">${button(doc.status === 'ready' ? 'Kembalikan ke draf' : 'Tandai siap', 'status', 'check')}${button('Word', 'word', 'download')}${button('Simpan PDF', 'pdf', 'download', 'primary')}</div></div><div class="mobile-preview">${button(mobilePreview ? 'Kembali ke editor' : 'Lihat pratinjau', 'mobile-preview', mobilePreview ? 'edit' : 'eye')}</div><div class="editor-layout${mobilePreview ? ' show-preview' : ''}"><section class="editor-card"><nav class="tabs" aria-label="Bagian dokumen">${tabs.map(([id, label]) => `<button data-action="tab" data-value="${id}"${id === tab ? ' aria-current="true"' : ''}>${label}</button>`).join('')}</nav><div class="form-body">${content}</div></section><section class="preview-panel"><div class="preview-heading"><span>${icon('eye')} Pratinjau</span><small>A4</small></div><div class="paper-wrap" id="preview-paper">${preview(documentContent(doc, state.company))}</div></section></div>`;
}

function settings() {
  const company = state.company;
  return `<div class="page-heading"><h1>Pengaturan</h1><p>Kelola identitas perusahaan dan cadangan dokumen lokal.</p></div><div class="settings-grid"><section class="editor-card form-body"><h2>Profil perusahaan</h2><p>Identitas tampil di dokumen. Nama penandatangan dan jabatan menjadi isian awal dokumen baru.</p><div class="form-grid">${control('name', 'Nama perusahaan', company.name, {}, 'company')}${control('phone', 'Telepon', company.phone, {}, 'company')}${control('email', 'Email', company.email, { type: 'email' }, 'company')}${control('address', 'Alamat perusahaan', company.address, { multiline: true }, 'company')}${control('signature', 'Nama penandatangan', company.signature, {}, 'company')}${control('role', 'Jabatan', company.role, {}, 'company')}</div><div class="row settings-actions">${button('Simpan profil', 'profile', 'check', 'primary')}</div></section><section class="editor-card form-body backup"><h2>Cadangan data</h2><p>Ekspor profil dan dokumen ke file JSON. Impor cadangan akan menambahkan salinan dokumen dan mempertahankan profil saat ini, kecuali profil masih kosong.</p><div class="row settings-actions">${button('Ekspor cadangan', 'backup', 'download')}${button('Impor cadangan', 'import', 'folder')}</div></section></div>`;
}

function render() {
  const nav = [['home', 'folder', 'Dokumen'], ['templates', 'grid', 'Template'], ['settings', 'settings', 'Pengaturan']];
  $('nav').innerHTML = nav.map(([id, symbol, label]) => `<button data-action="${id}"${page === id || (page === 'edit' && id === 'home') ? ' aria-current="page"' : ''}>${icon(symbol)} ${label}</button>`).join('');
  const label = page === 'edit' ? 'Editor dokumen' : nav.find(([id]) => id === page)[2];
  $('breadcrumb').innerHTML = `<span>Ruang kerja</span><i> / </i><strong>${label}</strong>`;
  $('view').innerHTML = page === 'edit' ? editor(state.docs.find(doc => doc.id === activeId)) : page === 'settings' ? settings() : dashboard(page === 'templates');
  showSaveState();
}

let savingFile = false;

async function saveFile(name, type, data) {
  if (savingFile) return;
  savingFile = true;
  try {
    if (await window.rainusaDesktop.saveFile(name, type, data)) toast('File disimpan.');
  } catch {
    toast('File gagal disimpan. Periksa nama file dan folder tujuan.');
  } finally {
    savingFile = false;
  }
}

function edit(doc) {
  doc.updated = stamp();
  save();
  updatePreview(doc);
}

function decimalInput(value) {
  const [whole, ...fraction] = value.replace(/[^0-9.,]/g, '').split(/[.,]/);
  const tail = fraction.length ? `,${fraction.join('').slice(0, 2)}` : '';
  return `${whole.slice(0, 12)}${tail}`;
}

document.addEventListener('input', event => {
  const input = event.target;
  if (input.id === 'search') { search = input.value; $('doc-table').innerHTML = docsTable(); return; }
  if (input.id === 'filter') { filter = input.value; $('doc-table').innerHTML = docsTable(); return; }
  if (page !== 'edit') return;
  const doc = state.docs.find(entry => entry.id === activeId);
  if (input.dataset.doc) {
    if (['discount', 'tax'].includes(input.dataset.doc)) {
      input.value = decimalInput(input.value);
      if (amount(input.value) > 100) input.value = '100';
    }
    doc[input.dataset.doc] = input.value;
    if (input.dataset.doc === 'number') $('editor-number').textContent = input.value || 'Tanpa nomor';
  } else if (input.dataset.item) {
    const field = input.dataset.itemField;
    if (field === 'qty' || field === 'price') input.value = decimalInput(input.value);
    doc.items[Number(input.dataset.item)][field] = input.value;
  } else return;
  edit(doc);
});

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const { action, value } = target.dataset;
  const doc = state.docs.find(entry => entry.id === activeId);
  if (['home', 'templates', 'settings'].includes(action)) navigate(action);
  else if (action === 'new') createDoc(value);
  else if (action === 'sample') createDoc('quote', true);
  else if (action === 'open') openDoc(value);
  else if (action === 'duplicate') {
    const source = state.docs.find(entry => entry.id === value);
    if (!source) return;
    const copy = normalizeDoc({ ...source, number: `${source.number || templates[source.type].code} (salinan)`, updated: stamp(), status: 'draft' }, uid());
    state.docs.unshift(copy); save(); openDoc(copy.id); toast('Salinan draf dibuat.');
  } else if (action === 'delete') {
    const confirm = $('confirm');
    $('confirm-title').textContent = 'Hapus dokumen?';
    $('confirm-description').textContent = `${state.docs.find(entry => entry.id === value)?.number || 'Dokumen ini'} akan dihapus dari penyimpanan lokal.`;
    confirm.returnValue = '';
    confirm.addEventListener('close', () => {
      if (confirm.returnValue !== 'confirm') return;
      state.docs = state.docs.filter(entry => entry.id !== value); save(); render(); toast('Dokumen dihapus.');
    }, { once: true });
    confirm.showModal();
  } else if (action === 'tab') { tab = value; render(); $('view').querySelector('[aria-current="true"]')?.focus(); }
  else if (action === 'mobile-preview') { mobilePreview = !mobilePreview; render(); }
  else if (action === 'add-item' || action === 'remove-item') {
    if (action === 'add-item') doc.items.push({ ...itemDefaults });
    else doc.items.splice(Number(value), 1);
    edit(doc); render();
    if (action === 'add-item') $('view').querySelector(`[data-item="${doc.items.length - 1}"][data-item-field="name"]`)?.focus();
  } else if (action === 'status') {
    if (doc.status === 'draft' && ![doc.number, doc.client, doc.date].every(value => value.trim())) { tab = 'detail'; mobilePreview = false; render(); toast('Isi nomor, tanggal, dan penerima sebelum menandai siap.'); return; }
    doc.status = doc.status === 'ready' ? 'draft' : 'ready'; edit(doc); render();
  } else if (action === 'word') {
    if (!savingFile) void saveFile(`${fileName(doc)}.docx`, 'docx', buildWord(documentContent(doc, state.company)));
  } else if (action === 'pdf') {
    if (savingFile) return;
    $('print-root').innerHTML = preview(documentContent(doc, state.company));
    void saveFile(`${fileName(doc)}.pdf`, 'pdf');
  } else if (action === 'profile') {
    for (const input of document.querySelectorAll('[data-company]')) state.company[input.dataset.company] = input.value.trim();
    save(); toast(storageMessage || 'Profil perusahaan disimpan.');
  } else if (action === 'backup') void saveFile(`Rainusa-cadangan-${today()}.json`, 'json', JSON.stringify({ version: 1, ...state }, null, 2));
  else if (action === 'import') $('import-file').click();
});

function fileName(doc) {
  return (doc.number.trim() || templates[doc.type].name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '').slice(0, 120) || templates[doc.type].code;
}

$('import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (raw?.version !== 1 || !Array.isArray(raw.docs) || !raw.company || !raw.docs.every(doc => doc && isType(doc.type))) throw new Error('Cadangan tidak valid');
    const docs = raw.docs.map(doc => normalizeDoc(doc, uid()));
    if (Object.keys(companyDefaults).every(field => state.company[field] === companyDefaults[field])) {
      for (const field of Object.keys(companyDefaults)) if (typeof raw.company[field] === 'string') state.company[field] = raw.company[field];
    }
    state.docs.push(...docs); save(); render(); toast(storageMessage || `${docs.length} dokumen ditambahkan dari cadangan.`);
  } catch { toast('File tidak dapat diimpor. Pilih cadangan JSON dari Studio Dokumen.'); }
});

render();
