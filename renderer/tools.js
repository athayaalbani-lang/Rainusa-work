'use strict';

const statuses = {draft:'Draf',ready:'Siap',sent:'Terkirim',approved:'Disetujui',paid:'Lunas'};
let undoStack = [], redoStack = [], snapshot, previousField, previousTime;
let zoom = 100;
let previewPage = 0;

function snapshotOf(doc) {
  const {history,...content} = doc;
  return structuredClone(content);
}

function beginSession(doc) {
  snapshot = snapshotOf(doc);
  undoStack = [];
  redoStack = [];
  previousField = null;
  zoom = 100;
  previewPage = 0;
}

function logChange(doc,description) {
  doc.history.unshift({time:stamp(),by:editorName,description});
  doc.history.length = Math.min(doc.history.length,50);
}

function remember(doc,action) {
  const field = document.activeElement;
  const group = !action && field===previousField && Date.now()-previousTime<1200;
  if (!group && snapshot?.id===doc.id) {
    undoStack.push(snapshot);
    if (undoStack.length>60) undoStack.shift();
    const label = field.closest('label')?.querySelector('span')?.textContent ||
      (field.matches('.program-search input') ? 'Nama program' : 'Dokumen');
    const row = field.dataset.item;
    logChange(doc,action || label+(row===undefined?'':' · Item '+(Number(row)+1))+' diubah');
  }
  previousField = action ? null : field;
  previousTime = Date.now();
  redoStack = [];
  snapshot = snapshotOf(doc);
}

function undoEdit(redo) {
  if (page!=='edit' || document.querySelector('.editor-card').inert) return;
  const source = redo ? redoStack : undoStack;
  if (!source.length) return toast(redo?'Tidak ada perubahan untuk diulang.':'Tidak ada perubahan untuk dibatalkan.');
  const index = state.docs.findIndex(d=>d.id===activeId);
  const current = state.docs[index];
  const focused = fieldKey(document.activeElement);
  (redo?undoStack:redoStack).push(snapshotOf(current));
  const doc = {...source.pop(),updated:stamp(),history:current.history};
  state.docs[index] = doc;
  snapshot = snapshotOf(doc);
  previousField = null;
  logChange(doc,redo?'Perubahan diulang':'Perubahan dibatalkan');
  save();
  render();
  if (focused) {
    const input = [...document.querySelectorAll('.form-body input,.form-body textarea')].find(el=>fieldKey(el)===focused);
    input?.focus();
  }
}

function dialogBox(title,body) {
  const dialog = document.createElement('dialog');
  dialog.className = 'studio-dialog';
  dialog.innerHTML = `<form method="dialog"><header><h2>${esc(title)}</h2><button aria-label="Tutup" value="close">×</button></header>${body}</form>`;
  dialog.addEventListener('close',()=>dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

function historyDialog(doc) {
  const entries = doc.history.map(entry=>`<li><strong>${esc(entry.description)}</strong>
    <small>${esc(entry.by)} · ${esc(new Date(entry.time).toLocaleString('id-ID'))}</small></li>`).join('');
  dialogBox('Riwayat perubahan',entries ? `<ol>${entries}</ol>` : '<p>Belum ada perubahan tercatat.</p>');
}

function relatedDocs(doc) {
  if (doc.type==='quote') return state.docs.filter(d=>d.type==='invoice' && d.sourceQuote===doc.id);
  return doc.sourceQuote ? state.docs.filter(d=>d.id===doc.sourceQuote && d.type==='quote') : [];
}

function linksFor(doc) {
  return relatedDocs(doc).map(d=>`<button class="link-doc" data-action="open" data-value="${esc(d.id)}">${esc(templates[d.type].name)} · ${esc(d.number || 'Tanpa nomor')} ↗</button>`).join('');
}

function requestInvoice(doc) {
  const invoices = relatedDocs(doc);
  if (!invoices.length) return createDoc('invoice',doc);
  const dialog = dialogBox('Invoice sudah dibuat',`<p>Buka invoice terkait atau lanjutkan untuk membuat invoice tambahan.</p>
    ${linksFor(doc)}<footer><button class="btn" value="close">Batal</button><button class="btn primary" value="create">Buat lagi</button></footer>`);
  dialog.onsubmit = e=>{ if (e.submitter?.value==='create') createDoc('invoice',doc); };
}

function docMenu(event,doc) {
  event.preventDefault();
  const menu = document.createElement('div');
  menu.className = 'doc-menu';
  menu.popover = 'auto';
  const actions = [['open','Edit'],['duplicate','Duplikat'],['pdf','Ekspor PDF'],['word','Ekspor Word'],['history','Riwayat'],['delete','Hapus']];
  for (const [action,label] of actions) {
    const option = document.createElement('button');
    option.textContent = label;
    option.onclick = ()=>{
      menu.hidePopover();
      if (action==='history') return historyDialog(doc);
      if (action==='word' || action==='pdf') return exportDocument(doc,action);
      performAction(action,doc.id);
    };
    menu.append(option);
  }
  document.body.append(menu);
  menu.ontoggle = e=>{if(e.newState==='closed') menu.remove();};
  menu.showPopover();
  menu.style.left = Math.max(0,Math.min(event.clientX,innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top = Math.max(0,Math.min(event.clientY,innerHeight-menu.offsetHeight-8))+'px';
  menu.firstChild.focus();
}

function clientOptions(input) {
  const query = input.value.trim().toLowerCase();
  const list = input.nextElementSibling;
  list.replaceChildren();
  const seen = new Set();
  for (const doc of [...state.docs].sort((a,b)=>b.updated.localeCompare(a.updated))) {
    const pair = [doc.client,doc.clientContact].join(' · ');
    if (!query || !doc.client || doc.id===activeId || seen.has(pair) || !pair.toLowerCase().includes(query)) continue;
    seen.add(pair);
    const option = document.createElement('button');
    option.type = 'button';
    option.tabIndex = -1;
    option.textContent = pair;
    option.onmousedown = e=>e.preventDefault();
    option.onclick = ()=>{
      const current = state.docs.find(d=>d.id===activeId);
      for (const key of ['client','clientContact']) {
        current[key] = doc[key];
        document.querySelector('[data-doc="'+key+'"]').value = doc[key];
      }
      list.hidden = true;
      edit(current,'Pelanggan dipilih');
    };
    list.append(option);
    if (seen.size===8) break;
  }
  list.hidden = !list.childElementCount;
}

function picker(input) {
  const time = input.dataset.itemField==='time';
  const values = input.value.match(/[0-2]?\d[.:][0-5]\d/g) || [];
  const clock = i=>(values[i] || (i?'16:00':'09:00')).replace('.',':').padStart(5,'0');
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(input.value) ? input.value : today();
  const fields = time ? `<label>Mulai (WIB)<input type="time" required value="${clock(0)}"></label>
    <label>Selesai (WIB)<input type="time" required value="${clock(1)}"></label>`
    : `<label>Tanggal pelatihan<input type="date" required value="${initialDate}"></label>`;
  const dialog = dialogBox(time?'Jam pelatihan':'Tanggal pelatihan',fields+'<footer><button value="apply" class="btn primary">Terapkan</button></footer>');
  dialog.querySelector('header button').formNoValidate = true;
  dialog.onsubmit = event=>{
    if (event.submitter?.value!=='apply' || !input.isConnected || input.closest('[inert]')) return;
    const values = [...dialog.querySelectorAll('input')].map(el=>el.value);
    event.preventDefault();
    dialog.close();
    input.focus();
    input.value = time ? values.join('-').replaceAll(':','.') : formatDate(values[0]);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
}

function formExtras() {
  for (const input of document.querySelectorAll('.form-body [data-doc="client"],.form-body [data-doc="clientContact"]')) {
    const list = document.createElement('div');
    list.className = 'program-matches clients';
    list.hidden = true;
    input.parentElement.classList.add('client-field');
    input.after(list);
    input.oninput = ()=>clientOptions(input);
    input.onkeydown = event=>{
      if (list.hidden || event.isComposing) return;
      const current = list.querySelector('.chosen');
      if (event.key==='Enter' && current) {
        event.preventDefault();
        current.click();
      } else if (['ArrowUp','ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const next = event.key==='ArrowDown' ? current?.nextElementSibling || list.firstChild
          : current?.previousElementSibling || list.lastChild;
        current?.classList.remove('chosen');
        next.classList.add('chosen');
        next.scrollIntoView({block:'nearest'});
      }
    };
    input.onblur = ()=>{list.hidden=true;};
  }
  for (const input of document.querySelectorAll('[data-item-field="schedule"],[data-item-field="time"]')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'picker-link';
    button.textContent = input.dataset.itemField==='time'?'Pilih jam':'Kalender';
    button.onclick = ()=>picker(input);
    input.parentElement.querySelector('span').append(button);
  }
}

function previewTools() {
  return `<div class="paper-tools">
    <button data-tool="previous" title="Sebelumnya">‹</button><output id="page-index"></output><button data-tool="next" title="Berikutnya">›</button>
    <button data-tool="minus" title="Perkecil">−</button><button data-tool="fit" title="Ukuran awal" id="zoom-level"></button><button data-tool="plus" title="Perbesar">+</button>
    <button data-tool="expand" title="Layar penuh">⛶</button></div>`;
}

function showPage(index) {
  const paper = $('preview-paper');
  previewPage = Math.max(0,Math.min(index,paper.childElementCount-1));
  for (const [i,sheet] of [...paper.children].entries()) {
    sheet.hidden = i!==previewPage;
    sheet.style.width = zoom+'%';
  }
  $('page-index').textContent = (previewPage+1)+' / '+paper.childElementCount;
  $('zoom-level').textContent = zoom+'%';
  document.querySelector('[data-tool=previous]').disabled = !previewPage;
  document.querySelector('[data-tool=next]').disabled = previewPage===paper.childElementCount-1;
}

function fieldKey(input) {
  return input.dataset.doc || (input.dataset.itemField ? input.dataset.itemField+':'+input.dataset.item : '');
}

function highlight(input,scroll=false) {
  const paper = $('preview-paper');
  if (!paper) return;
  const key = fieldKey(input);
  const zones = [...paper.querySelectorAll('[data-zone]')];
  for (const zone of zones) zone.classList.toggle('active',zone.dataset.zone===key);
  const zone = zones.find(zone=>zone.dataset.zone===key);
  if (!zone) return;
  showPage([...paper.children].indexOf(zone.closest('.paper')));
  if (scroll) {
    const box = zone.getBoundingClientRect();
    const viewport = paper.getBoundingClientRect();
    if (box.bottom>viewport.bottom || box.top<viewport.top) paper.scrollTop += box.top-viewport.top-viewport.height/2;
    if (box.right>viewport.right || box.left<viewport.left) paper.scrollLeft += box.left-viewport.left-viewport.width/2;
  }
}

function jumpToField(key) {
  if (document.querySelector('.editor-card').inert) return;
  tab = key.includes(':') ? 'items' : key.startsWith('term') ? 'terms' :
    /^(person|position|department|approver|job|approved)/.test(key) ? 'notes' : 'detail';
  mobilePreview = false;
  render();
  const field = [...document.querySelectorAll('.form-body input,.form-body textarea')].find(input=>fieldKey(input)===key);
  if (field) {
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'center'});
  }
}

function bindEditor(doc) {
  refreshAccess();
  formExtras();
  const status = $('status-select');
  status.onchange = ()=>{
    if (status.value!=='draft' && ![doc.number,doc.date,doc.client].every(v=>v.trim())) {
      status.value = doc.status;
      return toast('Isi nomor, tanggal, dan perusahaan dahulu.');
    }
    doc.status = status.value;
    edit(doc,'Status menjadi '+statuses[doc.status]);
  };
  const paper = $('preview-paper');
  showPage(previewPage);
  document.querySelector('.form-body').onfocusin = e=>highlight(e.target,true);
  paper.onclick = event=>{
    const zone = event.target.closest('[data-zone]');
    if (zone) jumpToField(zone.dataset.zone);
  };
  document.querySelector('.paper-tools').onclick = event=>{
    const tool = event.target.dataset.tool;
    if (!tool) return;
    if (tool==='expand') paper.parentElement.classList.toggle('expanded');
    if (tool==='fit') zoom=100;
    if (tool==='plus') zoom=Math.min(250,zoom+25);
    if (tool==='minus') zoom=Math.max(50,zoom-25);
    const delta = tool==='previous'? -1 : tool==='next'?1:0;
    showPage(previewPage+delta);
    if (delta) paper.scrollTo(0,0);
  };
}

async function exportDocument(doc,action) {
  if (savingFile || !doc) return;
  if (isLetterForm(doc)) return exportForm(doc,action);
  const content = documentContent(doc,state.company);
  if (action==='word') return saveFile(fileName(doc)+'.docx','docx',buildWord(content));
  $('print-root').innerHTML = preview(content);
  try {
    if (action==='print') window.print();
    else await saveFile(fileName(doc)+'.pdf','pdf');
  } finally {
    $('print-root').replaceChildren();
  }
}

document.addEventListener('keydown',event=>{
  if (event.defaultPrevented || event.isComposing || event.altKey || document.querySelector('dialog[open],:popover-open')) return;
  const key = event.key.toLowerCase();
  const doc = state.docs.find(d=>d.id===(page==='edit'?activeId:selectedId));
  if (key==='f11') {
    event.preventDefault();
    return window.rainusaDesktop?.fullscreen();
  }
  if (key==='escape') {
    if (event.target.closest('.program-search,.client-field') && event.target.nextElementSibling?.hidden===false) {
      event.target.nextElementSibling.hidden=true;
      return;
    }
    const full = document.querySelector('.preview-panel.expanded');
    if (full) full.classList.remove('expanded');
    else if (mobilePreview && page==='edit') { mobilePreview=false; render(); }
    else if (page!=='home') navigate(page==='edit'?'documents':'home');
    return;
  }
  if (!event.ctrlKey || !['n','s','p','f','z','y'].includes(key)) return;
  if (['z','y'].includes(key) && page!=='edit') return;
  event.preventDefault();
  if (key==='n') navigate('templates');
  else if (key==='f') {
    if (page!=='documents') navigate('documents');
    if ($('search')) $('search').select();
    else toast('Belum ada dokumen.');
  } else if (key==='z' || key==='y') undoEdit(key==='y'||event.shiftKey);
  else if (doc && ['documents','edit'].includes(page)) {
    if (key==='p' || event.shiftKey) exportDocument(doc,key==='p'?'print':'pdf');
    else if (page==='edit' && !document.querySelector('.editor-card').inert) {
      save();
      toast(storageMessage || 'Dokumen tersimpan.');
    }
  }
});
