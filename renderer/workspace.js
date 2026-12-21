'use strict';

let documentStatus = '';
let selectedId = '';
let profileDraft;
let settingsSection = 'company';

function hasProfileChanges() {
  return Boolean(profileDraft && Object.keys(state.company).some(key => profileDraft[key] !== state.company[key]));
}

function sheetPreview(content, label, decoration) {
  return `<div class="sheets">
    <div class="sample-page" aria-hidden="true">${content}</div>
    <img class="paper-object" src="assets/${decoration}.webp" alt="">
    <button class="zoom-sheet" aria-label="${label}"></button>
  </div>
  <button class="view-example">${icon('eye')} ${label}</button>
  <dialog class="example-dialog" aria-label="${label}">
    <form method="dialog"><button class="btn" autofocus>Tutup</button></form>
    <div class="example-body"></div>
  </dialog>`;
}

function enablePreview(container) {
  const dialog = container.querySelector('.example-dialog');
  function expand() {
    dialog.querySelector('.example-body').innerHTML = container.querySelector('.sample-page').innerHTML;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  container.querySelector('.view-example').onclick = expand;
  container.querySelector('.zoom-sheet').onclick = expand;
  dialog.onclick = event => {
    if (event.target === dialog) dialog.close();
  };
}

function showDocuments(view) {
  const ready = state.docs.filter(doc => doc.status === 'ready').length;
  const statuses = [['', 'Semua', state.docs.length], ['draft', 'Draf', state.docs.length - ready], ['ready', 'Siap', ready]];
  const empty = !state.docs.length;
  if (empty) {
    search = filter = documentStatus = '';
    selectedId = '';
  }
  view.innerHTML = `<section class="desk archive">
    <div class="desk-left">
      <h1>Dokumen saya<span>.</span></h1>
      ${empty ? `<p class="lead">Belum ada dokumen. Mulai dari template atau buka contoh surat penawaran.</p>` :
      `<div class="desk-tabs" role="group" aria-label="Status dokumen">
        ${statuses.map(([value, label, count]) => `<button data-status="${value}" aria-pressed="${value === documentStatus}">${label} <small>${count}</small></button>`).join('')}
      </div>
      <div class="find-docs">
        <label>${icon('search')}<input type="search" id="search" aria-label="Cari dokumen" placeholder="Cari nomor atau penerima" value="${esc(search)}"></label>
        <select id="filter" aria-label="Jenis dokumen"><option value="">Semua jenis</option>
          ${Object.entries(templates).filter(([type])=>['invoice','quote'].includes(type) || state.docs.some(doc=>doc.type===type)).map(([type,t]) => `<option value="${type}" ${filter === type ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
        </select>
      </div>
      <div id="records"></div>`}
      <div class="desk-actions">
        ${button('Buat dokumen', 'templates', 'plus', 'primary')}
        ${empty ? button('Buka contoh', 'sample', 'eye', 'quiet') : ''}
      </div>
    </div>
    <div id="document-proof" class="proof"></div>
  </section>`;
  if (empty) {
    $('document-proof').innerHTML = folderArt();
    return;
  }
  const tabs = view.querySelector('.desk-tabs');
  tabs.onclick = event => {
    const target = event.target.closest('button');
    if (!target) return;
    documentStatus = target.dataset.status;
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', tab === target);
    updateResults();
  };
  $('search').oninput = event => { search = event.target.value; updateResults(); };
  $('filter').onchange = event => { filter = event.target.value; updateResults(); };
  const docs = [...state.docs].sort((a, b) => b.updated.localeCompare(a.updated));
  const list = $('records');
  function updateResults() {
    const term = search.trim().toLowerCase();
    const results = docs.filter(doc => (!filter || filter === doc.type)
      && (!documentStatus || documentStatus === doc.status)
      && [doc.number, doc.client, templates[doc.type].name].some(part => part.toLowerCase().includes(term)));
    list.scrollTop = 0;
    if (!results.length) {
      list.innerHTML = '<div class="no-match">Tidak ada dokumen yang cocok. <button>Hapus filter</button></div>';
      list.querySelector('button').onclick = () => {
        search = filter = documentStatus = '';
        showDocuments(view);
        $('search').focus();
      };
      $('document-proof').innerHTML = folderArt();
      return;
    }
    list.innerHTML = results.map(doc => `<button class="record" data-record="${esc(doc.id)}">
      <span><strong>${esc(doc.number || 'Tanpa nomor')}</strong>
        <small>${esc(templates[doc.type].name)} · ${esc(doc.client || 'Tanpa penerima')}</small></span>
      <span class="record-meta">${doc.status === 'ready' ? 'Siap' : 'Draf'}
        <small>${dateFormat.format(new Date(doc.updated))}</small></span>
      ${icon('arrow')}
    </button>`).join('');
    selectRecord(results.find(doc => doc.id === selectedId) || results[0]);
  }
  function selectRecord(doc) {
    selectedId = doc.id;
    for (const item of list.querySelectorAll('.record')) {
      item.setAttribute('aria-pressed', item.dataset.record === selectedId);
    }
    const proof = $('document-proof');
    proof.innerHTML = sheetPreview(preview(documentContent(doc, state.company)), 'Perbesar dokumen', 'clip') +
      `<div class="record-actions">
        ${button('Edit', 'open', 'edit', 'dark', doc.id)}
        ${invoiceButton(doc)}
        ${button('Duplikat', 'duplicate', 'copy', 'quiet', doc.id)}
        ${button('Hapus', 'delete', 'trash', 'quiet remove', doc.id)}
      </div>`;
    enablePreview(proof);
  }
  list.onclick = event => {
    const row = event.target.closest('.record');
    if (!row) return;
    const id = row.dataset.record;
    if (id !== selectedId) selectRecord(docs.find(doc => doc.id === id));
  };
  list.ondblclick = event => {
    const row = event.target.closest('.record');
    if (row) openDoc(row.dataset.record);
  };
  updateResults();
}

function folderArt() {
  return `<div class="archive-art" aria-hidden="true">
    <img class="orbit" src="assets/ring.webp" alt="">
    <img class="file-folder" src="assets/folder.webp" alt="">
    <img class="paperclip" src="assets/clip.webp" alt="">
  </div>`;
}

function profileExample() {
  return templateExample('letter', profileDraft);
}

function showSettings(view) {
  profileDraft ??= { ...state.company };
  const sections = [['company', 'Profil'], ['signature', 'Penandatangan'], ['backup', 'Cadangan']];
  const backup = settingsSection === 'backup';
  const signature = settingsSection === 'signature';
  const field = (name, label, options = {}) => control(name, label, profileDraft[name], options, 'company');
  const fields = signature ? `
    <p class="lead">Nama dan jabatan otomatis terisi di dokumen baru.</p>
    ${field('signature', 'Nama penandatangan', {placeholder:'Nama lengkap'})}
    ${field('role', 'Jabatan', {placeholder:'Jabatan di perusahaan'})}` : `
    ${field('name', 'Nama perusahaan')}
    ${field('address', 'Alamat perusahaan', {multiline:true, placeholder:'Jalan, kota, dan kode pos'})}
    <div class="contacts">
      ${field('email', 'Email', {type:'email', placeholder:'Email perusahaan'})}
      ${field('phone', 'Telepon', {type:'tel', placeholder:'Nomor telepon'})}
    </div>`;
  view.innerHTML = `<section class="desk preferences ${signature ? 'signing' : ''}">
    <div class="desk-left">
      <h1>Pengaturan<span>.</span></h1>
      <div class="desk-tabs" role="group" aria-label="Bagian pengaturan">
        ${sections.map(([id, label]) => `<button data-section="${id}" aria-pressed="${settingsSection === id}">${label}</button>`).join('')}
      </div>
      ${backup ? `<div class="transfer">
        <h2>${state.docs.length} dokumen</h2>
        <p>Ekspor profil tersimpan dan semua dokumen ke satu file JSON.</p>
        ${button('Ekspor cadangan', 'backup', 'download', 'primary')}
        <p>Impor menambahkan salinan dokumen. Profil dari cadangan hanya digunakan bila profil saat ini masih bawaan.</p>
        ${button('Impor cadangan', 'import', 'folder')}
      </div>` : `<div class="identity-fields">${fields}</div>`}
      <div class="desk-actions" id="profile-actions">
        ${button('Simpan profil', 'profile', 'check', 'primary')}
        <button class="btn quiet" id="revert-profile">Batalkan perubahan</button>
      </div>
    </div>
    <div class="proof" id="profile-proof">
      ${backup ? folderArt() : sheetPreview(profileExample(), 'Lihat contoh surat', 'seal')}
    </div>
  </section>`;
  const tabs = view.querySelector('.desk-tabs');
  tabs.onclick = event => {
    const tab = event.target.closest('button');
    if (!tab) return;
    settingsSection = tab.dataset.section;
    showSettings(view);
    view.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  };
  function refreshActions() {
    const dirty = hasProfileChanges();
    $('revert-profile').hidden = !dirty;
    $('profile-actions').hidden = backup && !dirty;
    view.querySelector('[data-action="profile"]').disabled = !dirty;
  }
  $('revert-profile').onclick = () => {
    profileDraft = null;
    showSettings(view);
  };
  refreshActions();
  if (backup) return;
  const proof = $('profile-proof');
  enablePreview(proof);
  view.querySelector('.identity-fields').oninput = event => {
    const input = event.target;
    profileDraft[input.dataset.company] = input.value;
    proof.querySelector('.sample-page').innerHTML = profileExample();
    refreshActions();
  };
}
