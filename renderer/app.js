'use strict';

const icons = { folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', grid: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z', settings: 'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-7 0v6', receipt: 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M8 9h8m-8 4h8', mail: 'M3 5h18v14H3z m0 1 9 7 9-7', truck: 'M2 5h13v12H2z m13 4h4l3 4v4h-7 M7 19a2 2 0 1 0 0 .01m11 0a2 2 0 1 0 0 .01', file: 'M5 3h9l5 5v13H5z m9 0v5h5M8 12h8m-8 4h8', plus: 'M12 5v14M5 12h14', arrow: 'M4 12h15m-6-6 6 6-6 6', back: 'M20 12H5m6-6-6 6 6 6', search: 'M15.5 15.5 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0', download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', trash: 'M3 6h18M8 6V3h8v3M6 6l1 15h10l1-15M10 10v7m4-7v7', copy: 'M8 8h12v12H8zM16 4H4v12', check: 'm4 12 5 5L20 6', eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0', edit: 'm4 20 4-1L20 7l-3-3L5 16z m10-13 3 3' };
const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key] || icons.file}"/></svg>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = id => document.getElementById(id);
const key = 'rainusa-studio-v1';
const companyDefaults = { name: 'PT Rainusa', address: '', email: '', phone: '', signature: '', role: '' };
const itemDefaults = { duration:'', schedule:'', time:'', name: '', qty: '1', unit: '', price: '' };
const docFields = ['layout','sourceQuote','pr','approver','job','approved','participants',
  ...Array.from({length:baseParticipants}, (_,i)=>['person'+i,'position'+i,'department'+i]).flat(),
  'number', 'date', 'client', 'address', 'clientContact', 'notes', 'signature', 'role', 'discount', 'tax', ...Object.keys(fields)];
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
const stamp = () => new Date().toISOString();
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const isType = type => typeof type === 'string' && Object.hasOwn(templates, type);
let storageMessage = '';
let state = { company: { ...companyDefaults }, docs: [], numberingVersion:2, counters: {quote:97,invoice:25} };
let page = 'home';
let activeId = '';
let tab = 'detail';
let mobilePreview = false;
let filter = '';
let search = '';
let toastTimer;

const romanMonths = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];

function documentNumber(type, sequence, date) {
  const [year, month] = date.split('-');
  const prefix = type === 'quote' ? 'Q'+sequence : String(sequence).padStart(3,'0');
  return prefix+'/RNI/'+romanMonths[Number(month)-1]+'/'+year;
}

function readSequence(doc) {
  const match = /^(Q?)(\d+)\/RNI\/([IVX]+)\/\d{4}$/i.exec(doc.number.trim());
  if (!match || Boolean(match[1]) !== (doc.type === 'quote') || !romanMonths.includes(match[3].toUpperCase())) return 0;
  return Number.isSafeInteger(Number(match[2])) ? Number(match[2]) : 0;
}

// Preserve the last issued numbers even after documents are deleted or restored.
function mergeCounters(saved, docs) {
  for (const type of ['quote','invoice']) {
    const last = saved?.[type];
    if (Number.isSafeInteger(last)) state.counters[type] = Math.max(state.counters[type],last);
    for (const doc of docs) {
      if (doc.type === type) state.counters[type] = Math.max(state.counters[type], readSequence(doc));
    }
  }
}

function nextSequence(type, last) {
  const used = new Set(state.docs.filter(d=>d.type===type).map(readSequence));
  let next = last+1;
  while (used.has(next)) next++;
  return next;
}

function issueNumber(doc) {
  doc.date = today();
  state.counters[doc.type] = nextSequence(doc.type,state.counters[doc.type]);
  doc.number = documentNumber(doc.type, state.counters[doc.type], doc.date);
  doc.autoNumber = true;
}

function normalizeDoc(raw, id) {
  const doc = { id, type: raw.type, status: Object.hasOwn(statuses,raw.status) ? raw.status : 'draft', updated: typeof raw.updated === 'string' && Number.isFinite(Date.parse(raw.updated)) ? raw.updated : stamp() };
  for (const field of docFields) doc[field] = typeof raw[field] === 'string' ? raw[field] : '';
  doc.history = Array.isArray(raw.history) ? raw.history.filter(entry=>entry && typeof entry.description==='string' && typeof entry.by==='string' && typeof entry.time==='string').slice(0,50) : [];
  doc.autoNumber = raw.autoNumber === true && readSequence(doc) > 0;
  // Keep extra rows on reload, duplicate and import. Only restore rows present in the backup.
  if (isLetterForm(doc) && doc.type === 'quote') {
    defaultTerms.forEach((term,i) => {
      const field = 'term'+i;
      doc[field] = typeof raw[field] === 'string' ? raw[field] : term;
    });
    const requested = Number(doc.participants);
    let count = baseParticipants;
    while (count < requested && participantKeys.some(key=>typeof raw[key+count] === 'string')) {
      for (const key of participantKeys) doc[key+count] = typeof raw[key+count] === 'string' ? raw[key+count] : '';
      count++;
    }
    doc.participants = String(Number.isInteger(requested) ? Math.max(baseParticipants,Math.min(count,requested)) : baseParticipants);
  }
  doc.items = Array.isArray(raw.items) ? raw.items.filter(item => item && typeof item === 'object').map(item => Object.fromEntries(Object.keys(itemDefaults).map(field => [field, typeof item[field] === 'string' ? item[field] : itemDefaults[field]]))) : [];
  return doc;
}

try {
  const raw = JSON.parse(localStorage.getItem(key));
  if (raw && Array.isArray(raw.docs)) {
    for (const field of Object.keys(companyDefaults)) if (typeof raw.company?.[field] === 'string') state.company[field] = raw.company[field];
    state.docs = raw.docs.filter(doc => doc && isType(doc.type) && typeof doc.id === 'string').map(doc => normalizeDoc(doc, doc.id));
    restoreSync(raw.sync);
    // An explicit adjustment may be lower than old test documents.
    mergeCounters(null, state.docs);
    for (const type of ['quote','invoice']) {
      const saved = raw.counters?.[type];
      if (Number.isSafeInteger(saved) && saved >= 0) state.counters[type] = raw.numberingVersion === 2 ? saved : Math.max(saved,state.counters[type]);
    }
  }
} catch { storageMessage = 'Penyimpanan lokal tidak dapat dibaca'; }

function save(queue = true) {
  try { localStorage.setItem(key, JSON.stringify({...state,sync:syncState})); storageMessage = ''; }
  catch { storageMessage = 'Gagal menyimpan draf. Ekspor cadangan untuk menyimpan data.'; }
  if (queue && !storageMessage) scheduleSync();
  showSaveState();
}

function showSaveState() {
  $('save-state').textContent = storageMessage || (page === 'edit' ? syncLabel() : '');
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

function invoiceButton(doc) {
  return doc.type === 'quote' ? button('Buat Invoice', 'invoice-from-quote', 'receipt', 'invoice-action', doc.id) : '';
}

function createDoc(type, source = null) {
  if (!['quote','invoice'].includes(type)) return;
  const form = blankForm(type);
  if (source) {
    if (type !== 'invoice' || source.type !== 'quote') return;
    form.sourceQuote = source.id;
    form.client = source.client;
    form.clientContact = source.clientContact;
    // Copy the agreed price, including manual overrides, without reselecting the syllabus.
    if (source.items.length) form.items = source.items.map(({ name, qty, price }) =>
      ({ name, qty, price }));
  }
  issueNumber(form);
  const doc = normalizeDoc(form, uid());
  logChange(doc,source?'Dibuat dari '+source.number:'Dokumen dibuat');
  state.docs.unshift(doc);
  save();
  openDoc(doc.id);
  if (source) {
    const message = amount(source.discount) || amount(source.tax)
      ? 'Diskon dan pajak penawaran lama belum termasuk. Periksa harga Invoice.'
      : 'Draf Invoice '+doc.number+' dibuat.';
    toast(storageMessage || message);
  }
}

function openDoc(id) {
  if (!state.docs.some(doc => doc.id === id)) return;
  beginSession(state.docs.find(doc=>doc.id===id));
  selectedId = id;
  activeId = id; tab = 'detail'; mobilePreview = false;
  navigate('edit');
}

function navigate(target) {
  const leaving = page==='edit';
  page = target;
  render();
  if (leaving || target==='edit') syncEditor();
  else if (target === 'documents') syncNow();
  window.scrollTo(0, 0);
}

function control(name, label, value, options = {}, scope = 'doc') {
  if (page === 'edit' && !options.type && !options.placeholder) options = {...options,placeholder:'-'};
  const binding = Number.isInteger(scope) ? `data-item="${scope}" data-item-field="${name}"` : `data-${scope}="${name}"`;
  const attributes = `${binding}${options.placeholder ? ` placeholder="${esc(options.placeholder)}"` : ''}${options.decimal ? ' inputmode="decimal"' : ''}`;
  if (name === 'price') return `<label class="field"><span>Harga satuan</span><span class="rupiah"><span>Rp</span><input ${binding} inputmode="decimal" placeholder="0" value="${value ? number(amount(value)) : ''}"></span></label>`;
  const input = options.multiline ? `<textarea ${attributes} rows="3">${esc(value)}</textarea>` : `<input type="${options.type || 'text'}" ${attributes} value="${esc(value)}">`;
  return `<label class="field${options.multiline ? ' wide' : ''}"><span>${label}</span>${input}</label>`;
}

function itemEditor(doc, template) {
  return `<div class="item-list">${doc.items.map((item, i) => `<div class="item"><div class="item-top"><strong>Item ${i + 1}</strong><button class="icon-btn" data-action="remove-item" data-value="${i}" title="Hapus item" aria-label="Hapus item ${i + 1}">${icon('trash')}</button></div><div class="form-grid">${control('name', 'Deskripsi', item.name, { placeholder: 'Nama barang atau jasa' }, i)}${control('qty', 'Jumlah', item.qty, { decimal: true }, i)}${control('unit', 'Satuan', item.unit, { placeholder: 'pcs, paket, jam' }, i)}${template.quantityOnly ? '' : control('price', 'Harga satuan (Rp)', item.price, { placeholder: 'Contoh 350000', decimal: true }, i)}</div></div>`).join('')}</div>${button('Tambah item', 'add-item', 'plus', 'add-item')}${template.quantityOnly ? '' : `<div class="form-grid price-controls">${control('discount', 'Diskon (%)', doc.discount, { decimal: true, placeholder: '0' })}${control('tax', 'Pajak (%)', doc.tax, { decimal: true, placeholder: '0' })}</div>`}`;
}

function preview(content) {
  if (content.form) return letterPreview(content.form);
  const safe = esc;
  return `<article class="paper"><div class="paper-company"><div class="paper-mark">${safe(content.company.replace(/^PT\s+/i, '').charAt(0).toUpperCase())}</div><div><strong>${safe(content.company)}</strong>${content.contact ? `<div class="lines muted">${safe(content.contact)}</div>` : ''}</div></div><div class="paper-heading"><h2>${safe(content.title)}</h2><div>${safe(content.number || '—')}</div></div><div class="paper-info"><div><small>${safe(content.recipientLabel)}</small><strong>${safe(content.recipient)}</strong><div class="lines">${safe(content.recipientDetails)}</div></div><dl>${content.meta.map(([label, value]) => `<div><dt>${safe(label)}</dt><dd>${safe(value)}</dd></div>`).join('')}</dl></div>${content.subject ? `<p><strong>Perihal</strong><br>${safe(content.subject)}</p>` : ''}${content.opening ? `<p class="lines">${safe(content.opening)}</p>` : ''}${content.headers.length ? `<table class="paper-table"><thead><tr>${content.headers.map(cell => `<th>${safe(cell)}</th>`).join('')}</tr></thead><tbody>${content.rows.map(row => `<tr>${row.map(cell => `<td>${safe(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''}${content.sums.length ? `<dl class="sums">${content.sums.map(([label, value]) => `<div><dt>${safe(label)}</dt><dd>${safe(value)}</dd></div>`).join('')}</dl>` : ''}${[['Catatan', content.notes], ['Informasi pembayaran', content.payment], ['', content.closing]].map(([label, value]) => value ? `<div class="paper-note">${label ? `<strong>${label}</strong>` : ''}<div class="lines">${safe(value)}</div></div>` : '').join('')}<div class="signatures"><div class="signature">${content.acknowledgement ? '<span>Diserahkan oleh</span>' : '<span>Hormat kami,</span>'}<strong>${safe(content.signature || '________________')}</strong><span>${safe(content.role || content.company)}</span></div>${content.acknowledgement ? '<div class="signature"><span>Diterima oleh</span><strong>________________</strong></div>' : ''}</div></article>`;
}

function updatePreview(doc) {
  const paper = $('preview-paper');
  paper.innerHTML = preview(documentContent(doc, state.company));
  showPage(previewPage);
  highlight(document.activeElement);

}

function editor(doc) {
  const template = templates[doc.type];
  const official = isLetterForm(doc);
  const sheets = official ? letterPages(doc) : null;
  const tabs = official ? [['detail','Detail'],['items',doc.type==='quote'?'Program':'Rincian'],...(doc.type==='quote'?[['terms','Syarat'],['notes','Peserta']]:[])] : [['detail', 'Detail dokumen'], ...(template.items ? [['items', 'Daftar item']] : []), ['notes', 'Catatan & tanda tangan']];
  const primaryFields = template.fields.filter(name => !fields[name].multiline);
  const textFields = template.fields.filter(name => fields[name].multiline);
  const templateControl = name => control(name, name === 'due' && doc.type === 'quote' ? 'Berlaku sampai' : fields[name].label, doc[name], fields[name]);
  const content = official ? letterEditor(doc) : tab === 'items' ? itemEditor(doc, template) : tab === 'notes' ? `<div class="form-grid">${textFields.map(templateControl).join('')}${control('notes', 'Catatan tambahan', doc.notes, { multiline: true })}${control('signature', 'Nama penandatangan', doc.signature)}${control('role', 'Jabatan', doc.role)}</div>` : `<h3>Informasi dokumen</h3><div class="form-grid">${control('number', 'Nomor dokumen', doc.number)}${control('date', 'Tanggal dokumen', doc.date, { type: 'date' })}${primaryFields.map(templateControl).join('')}</div><h3 class="form-divider">Informasi penerima</h3><div class="form-grid">${control('client', 'Nama penerima / perusahaan', doc.client, { placeholder: 'Nama penerima' })}${control('clientContact', 'Email / telepon', doc.clientContact)}${control('address', 'Alamat penerima', doc.address, { multiline: true })}</div>`;
  const choices = Object.entries(statuses).filter(([id])=>id===doc.status ||
    (id!=='approved'||doc.type==='quote') && (id!=='paid'||doc.type==='invoice'));
  return `<button class="back" data-action="documents">${icon('back')} Kembali ke dokumen</button>
    <div class="editor-heading">
      <div><h1>${template.name}</h1><p><span id="editor-number">${esc(doc.number || 'Tanpa nomor')}</span></p>
        <div class="related">${linksFor(doc)}</div><p id="access" role="status"></p>
      </div>
      <div class="row editor-actions">
        <select id="status-select" aria-label="Status dokumen">${choices.map(([id,name])=>`<option value="${id}" ${doc.status===id?'selected':''}>${name}</option>`).join('')}</select>
        <button class="btn" data-action="history">Riwayat</button>${invoiceButton(doc)}
        ${button('Word','word','download')}${button('Simpan PDF','pdf','download','primary')}
      </div>
    </div><div class="mobile-preview">${button(mobilePreview ? 'Kembali ke editor' : 'Lihat pratinjau', 'mobile-preview', mobilePreview ? 'edit' : 'eye')}</div><div class="editor-layout${mobilePreview ? ' show-preview' : ''}"><section class="editor-card"><nav class="tabs" aria-label="Bagian dokumen">${tabs.map(([id, label]) => `<button data-action="tab" data-value="${id}"${id === tab ? ' aria-current="true"' : ''}>${label}</button>`).join('')}</nav><div class="form-body">${content}</div></section><section class="preview-panel"><div class="preview-heading"><span>${icon('eye')} Pratinjau</span>${previewTools()}</div><div class="paper-wrap" id="preview-paper">${official ? sheets.join('') : preview(documentContent(doc, state.company))}</div></section></div>`;
}

function render() {
  const sections = {home: 'Beranda', templates: 'Template', documents: 'Dokumen'};
  const active = page === 'edit' ? 'documents' : page;
  $('nav').innerHTML = Object.entries(sections).map(([id, label]) =>
    `<button data-action="${id}"${active === id ? ' aria-current="page"' : ''}>${label}</button>`
  ).join('');
  if (page === 'settings') $('settings').setAttribute('aria-current', 'page');
  else $('settings').removeAttribute('aria-current');
  const view = $('view');
  if (page === 'home') {
    view.innerHTML = studioHome();
    enableStage(view.querySelector('.stage'));
  } else if (page === 'edit') {
    const doc = state.docs.find(doc=>doc.id===activeId);
    view.innerHTML = editor(doc);
    bindEditor(doc);
  } else if (page === 'settings') {
    showSettings(view);
  } else if (page === 'templates') {
    showTemplates(view);
  } else {
    showDocuments(view);
  }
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

function edit(doc,action) {
  remember(doc,action);
  doc.updated = stamp();
  save();
  updatePreview(doc);
}

function decimalInput(value) {
  const [whole, ...fraction] = value.replace(/[^0-9.,]/g, '').split(/[.,]/);
  const tail = fraction.length ? `,${fraction.join('').slice(0, 2)}` : '';
  return `${whole.slice(0, 12)}${tail}`;
}

// Keep grouping in the input only. Calculations and sync use ungrouped prices.
function formatPriceInput(input) {
  const clean = value => decimalInput(value.replace(/,-$/, '').replaceAll('.', ''));
  const raw = clean(input.value);
  const prefix = clean(input.value.slice(0,input.selectionStart));
  const [whole,fraction] = raw.split(',');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  const display = grouped + (fraction === undefined ? '' : ','+fraction);
  if (input.value !== display) {
    let caret = 0;
    let remaining = prefix.length;
    while (caret < display.length && remaining > 0) {
      if (display[caret++] !== '.') remaining--;
    }
    input.value = display;
    input.setSelectionRange(caret,caret);
  }
  return raw;
}

// Skip a thousands separator when deleting, so it doesn't reappear under the caret.
document.addEventListener('beforeinput',event=>{
  const input = event.target;
  if (input.dataset.itemField !== 'price' || input.selectionStart !== input.selectionEnd) return;
  const pos = input.selectionStart;
  if (event.inputType === 'deleteContentBackward' && input.value[pos-1] === '.') {
    input.setSelectionRange(pos-1,pos-1);
  } else if (event.inputType === 'deleteContentForward' && input.value[pos] === '.') {
    input.setSelectionRange(pos+1,pos+1);
  }
});

document.addEventListener('focusout', ({target}) => {
  if (target.dataset.itemField === 'price' && target.value) target.value = number(amount(target.value.replaceAll('.', '')));
});

document.addEventListener('change', ({target}) => {
  if (page !== 'edit' || target.dataset.doc !== 'number') return;
  const doc = state.docs.find(d=>d.id===activeId);
  if (!doc) return;
  mergeCounters(null,[doc]);
  save();
  if (doc.number.trim() && state.docs.some(d=>d.id!==doc.id && d.type===doc.type && d.number.trim().toUpperCase()===doc.number.trim().toUpperCase())) {
    toast('Nomor ini sudah dipakai. Periksa kembali nomor dokumen.');
  }
});

document.addEventListener('input', event => {
  const input = event.target;
  if (page !== 'edit') return;
  const doc = state.docs.find(entry => entry.id === activeId);
  if (input.dataset.doc) {
    if (['discount', 'tax'].includes(input.dataset.doc)) {
      input.value = decimalInput(input.value);
      if (amount(input.value) > 100) input.value = '100';
    }
    doc[input.dataset.doc] = input.value;
    if (input.dataset.doc === 'number') {
      doc.autoNumber = false;
      $('editor-number').textContent = input.value || 'Tanpa nomor';
    }
    if (input.dataset.doc === 'date' && doc.date && doc.autoNumber) {
      doc.number = documentNumber(doc.type, readSequence(doc), doc.date);
      $('view').querySelector('[data-doc="number"]').value = doc.number;
      $('editor-number').textContent = doc.number;
    }
  } else if (input.dataset.item) {
    const field = input.dataset.itemField;
    if (field === 'qty') input.value = decimalInput(input.value);
    doc.items[Number(input.dataset.item)][field] = field === 'price' ? formatPriceInput(input) : input.value;
  } else return;
  edit(doc);
});

document.addEventListener('click',event=>{
  const target = event.target.closest('[data-action]');
  if (target) performAction(target.dataset.action,target.dataset.value,target);
});

async function performAction(action,value,target) {
  if (action==='remove-person' || action==='remove-item') {
    const row = target.closest('.trainee,.item');
    if (row && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      target.disabled = true;
      await row.animate([{opacity:1},{opacity:0,transform:'translateX(8px)'}],120).finished.catch(()=>{});
      if (!target.isConnected || row.closest('[inert]')) return;
    }
  }
  const doc = state.docs.find(entry => entry.id === activeId);
  if (['home', 'documents', 'templates', 'settings'].includes(action)) navigate(action);
  else if (action === 'new') createDoc(value);
  else if (action === 'sample') createDoc('quote');
  else if (action === 'invoice-from-quote') {
    const source = state.docs.find(entry => entry.id === value && entry.type === 'quote');
    if (source) requestInvoice(source);
  }
  else if (action === 'open') openDoc(value);
  else if (action === 'duplicate') {
    const source = state.docs.find(entry => entry.id === value);
    if (!source) return;
    const copy = normalizeDoc({ ...source, number: `${source.number || templates[source.type].code} (salinan)`, updated: stamp(), status: 'draft' }, uid());
    if (isLetterForm(copy)) issueNumber(copy);
    copy.history = [];
    logChange(copy,'Duplikat dari '+source.number);
    state.docs.unshift(copy); save(); openDoc(copy.id); toast('Salinan draf dibuat.');
  } else if (action === 'delete') {
    if (editors[value]) return toast('Sedang diedit oleh '+editors[value]);
    const confirm = $('confirm');
    $('confirm-title').textContent = 'Hapus dokumen?';
    $('confirm-description').textContent = `${state.docs.find(entry => entry.id === value)?.number || 'Dokumen ini'} akan dihapus dari perangkat ini dan semua perangkat yang tersinkron.`;
    confirm.returnValue = '';
    confirm.addEventListener('close', () => {
      if (confirm.returnValue !== 'confirm') return;
      syncState.deleted[value] = true;
      state.docs = state.docs.filter(entry => entry.id !== value); save(); render(); toast('Dokumen dihapus.');
    }, { once: true });
    confirm.showModal();
  } else if (action === 'tab') { tab = value; render(); $('view').querySelector('[aria-current="true"]')?.focus(); }
  else if (action === 'mobile-preview') { mobilePreview = !mobilePreview; render(); }
  else if (action === 'add-person' || action === 'remove-person') {
    const count = participantCount(doc);
    const adding = action === 'add-person';
    if (adding) {
      for (const key of participantKeys) doc[key+count]='';
      doc.participants = String(count+1);
    } else {
      if (count <= baseParticipants) return;
      for (const key of participantKeys) {
        for (let i=Number(value); i<count-1; i++) doc[key+i]=doc[key+(i+1)];
        delete doc[key+(count-1)];
      }
      doc.participants = String(count-1);
    }
    edit(doc,adding?'Peserta ditambahkan':'Peserta dihapus'); render();
    if (adding) $('view').querySelector(`[data-doc="person${count}"]`)?.focus();
  }
  else if (action === 'add-item' || action === 'remove-item') {
    if (action === 'add-item') doc.items.push(isLetterForm(doc) ? emptyItem() : { ...itemDefaults });
    else doc.items.splice(Number(value), 1);
    edit(doc,action==='add-item'?'Item ditambahkan':'Item dihapus'); render();
    if (action === 'add-item') $('view').querySelector(`[data-item="${doc.items.length - 1}"][data-item-field="name"]`)?.focus();
  } else if (action === 'history') {
    historyDialog(doc);
  } else if (['word','pdf'].includes(action)) {
    void exportDocument(doc,action);
  } else if (action === 'profile') {
    const previous = state.company;
    state.company = Object.fromEntries(Object.entries(profileDraft).map(([key, value]) => [key, value.trim()]));
    save();
    if (storageMessage) state.company = previous;
    else profileDraft = null;
    showSettings($('view'));
    toast(storageMessage || 'Profil perusahaan disimpan.');
  } else if (action === 'backup') void saveFile(`Rainusa-cadangan-${today()}.json`, 'json', JSON.stringify({ version: 1, ...state }, null, 2));
  else if (action === 'import') $('import-file').click();
}

function fileName(doc) {
  if (isLetterForm(doc)) {
    const compact = value => value.toUpperCase().replace(/[^A-Z0-9]/g,'');
    const prefix = doc.number.trim().replace(/[^\w-]+/g,'-').replace(/^-+|-+$/g,'');
    const company = doc.client.trim().replace(/^(PT|CV|UD)\b[.\s]*/i,'$1 ').split(' ');
    const legal = /^(PT|CV|UD)$/i.test(company[0]) ? company.shift().toUpperCase() : '';
    const client = [legal,compact(company.join(''))].filter(Boolean).join('-');
    const contact = doc.clientContact.trim().replace(/^(Mr|Mrs|Ms|Dr|Ibu|Bapak)\b[.\s]*/i,'$1 ').split(' ');
    const title = /^(Mr|Mrs|Ms|Dr|Ibu|Bapak)$/i.test(contact[0]) ? contact.shift().toUpperCase() : '';
    const program = doc.items.find(item=>item.name.trim())?.name.trim() || '';
    const parts = doc.type === 'quote'
      ? [prefix || 'Q',compact(program),client,title,compact(contact.join(''))]
      : ['inv'+prefix.replace(/^inv-?/i,'').replace(/^0+(?=\d)/,''),client,compact(program.split(/[ (]/)[0])];
    return parts.filter(Boolean).join('-').slice(0,160);
  }
  return (doc.number.trim() || templates[doc.type].name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '').slice(0, 120) || templates[doc.type].code;
}

$('import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (raw?.version !== 1 || !Array.isArray(raw.docs) || !raw.company || !raw.docs.every(doc => doc && isType(doc.type))) throw new Error('Cadangan tidak valid');
    const docs = raw.docs.map(doc=>normalizeDoc(doc,uid()));
    const ids = new Map(raw.docs.map((doc,i)=>[doc.id,docs[i].id]));
    for (const doc of docs) {
      if (doc.sourceQuote) doc.sourceQuote = ids.get(doc.sourceQuote) || doc.sourceQuote;
    }
    if (!hasProfileChanges() && Object.keys(companyDefaults).every(field => state.company[field] === companyDefaults[field])) {
      profileDraft = null;
      for (const field of Object.keys(companyDefaults)) if (typeof raw.company[field] === 'string') state.company[field] = raw.company[field];
    }
    mergeCounters(raw.counters,docs);
    state.docs.push(...docs); save(); render(); toast(storageMessage || `${docs.length} dokumen ditambahkan dari cadangan.`);
  } catch { toast('File tidak dapat diimpor. Pilih cadangan JSON dari Studio Dokumen.'); }
});

render();
startStudio();
startSync();
