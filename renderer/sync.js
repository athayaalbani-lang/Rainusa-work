'use strict';

// Device-specific revisions belong to local storage, never to an exported backup.
const syncState = { versions:Object.create(null), synced:Object.create(null), deleted:Object.create(null) };
let syncMessage = 'Tersimpan di perangkat';
let syncing = false;
let syncTimer;
let deferredRemote = false;

function restoreSync(raw) {
  for (const key of Object.keys(syncState)) {
    if (raw?.[key] && typeof raw[key] === 'object') Object.assign(syncState[key],raw[key]);
  }
}

function syncStatus(message) {
  syncMessage = message;
  const button = $('sync-status');
  if (button) {
    button.textContent = message;
    button.disabled = syncing;
  }
  showSaveState();
}

function scheduleSync() {
  if (!window.rainusaDesktop?.sync) return;
  syncStatus('Tersimpan di perangkat · Menunggu sinkronisasi');
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow,750);
}

function pendingChanges() {
  const {versions,synced,deleted} = syncState;
  const changes = Object.keys(deleted).map(id=>({id,revision:versions[id]||0,payload:null}));
  for (const doc of state.docs) {
    if (synced[doc.id] !== doc.updated) changes.push({id:doc.id,revision:versions[doc.id]||0,payload:doc});
  }
  return changes;
}

function applySync(response,batch) {
  const {versions,synced,deleted} = syncState;
  let changed = false;
  let conflicts = false;
  deferredRemote = false;
  for (const change of batch) {
    const revision = response.accepted[change.id];
    if (!revision) continue;
    versions[change.id] = revision;
    if (change.payload) synced[change.id] = change.payload.updated;
    else {
      delete deleted[change.id];
      delete synced[change.id];
    }
  }
  for (const {id,revision,payload} of response.updates) {
    const index = state.docs.findIndex(d=>d.id===id);
    const local = state.docs[index];
    const active = page === 'edit' && activeId === id;
    if (local && synced[id] !== local.updated) {
      // Preserve both edits. A conflicting draft needs a new number before export.
      const copy = normalizeDoc({...local,number:'',autoNumber:false,status:'draft',updated:stamp()},uid());
      state.docs.push(copy);
      if (active) { activeId = copy.id; selectedId = copy.id; }
      conflicts = true;
    } else if (active) {
      // Never replace a focused form while the user is typing.
      deferredRemote = true;
      continue;
    }
    if (deleted[id] && payload) conflicts = true;
    delete deleted[id];
    versions[id] = revision;
    if (payload) {
      const doc = normalizeDoc(payload,id);
      if (local) state.docs[index] = doc;
      else state.docs.push(doc);
      synced[id] = doc.updated;
      mergeCounters(null,[doc]);
    } else {
      if (local) state.docs.splice(index,1);
      delete synced[id];
    }
    changed = true;
  }
  if (changed || Object.keys(response.accepted).length) save(false);
  if (changed && page === 'documents' && !document.querySelector('.example-dialog[open]')) {
    const focus = document.activeElement?.id;
    const cursor = $('search')?.selectionStart;
    showDocuments($('view'));
    if (focus === 'search' && $('search')) {
      $('search').focus();
      $('search').setSelectionRange(cursor,cursor);
    }
  }
  if (conflicts) {
    if (page === 'edit' && !state.docs.find(d=>d.id===activeId)?.number) render();
    toast('Ada perubahan bersamaan. Periksa versi server dan draf tanpa nomor di Dokumen.');
  }
}

async function syncNow() {
  if (syncing || !window.rainusaDesktop?.sync || storageMessage) return;
  syncing = true;
  clearTimeout(syncTimer);
  const batch = structuredClone(pendingChanges().slice(0,50));
  let message;
  try {
    if (batch.length) syncStatus('Menyinkronkan dokumen…');
    const response = await window.rainusaDesktop.sync({known:syncState.versions,changes:batch});
    if (!Array.isArray(response.updates) || !response.accepted) {
      message = response.error === 'configuration' ? 'Server belum diatur'
        : response.error === '401' ? 'Akses server ditolak'
        : response.error === 'offline' ? 'Offline · Tersimpan di perangkat'
        : 'Sinkronisasi tertunda · Coba lagi';
      return;
    }
    applySync(response,batch);
    message = deferredRemote ? 'Ada pembaruan · Buka ulang dari Dokumen' :
      'Tersinkron · '+new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
    if (pendingChanges().length) {
      message = 'Menunggu sinkronisasi';
      syncTimer = setTimeout(syncNow,1000);
    }
  } catch (error) {
    console.warn('Sinkronisasi gagal',error.message);
    message = 'Sinkronisasi tertunda · Coba lagi';
  } finally {
    syncing = false;
    syncStatus(message);
  }
}

function startSync() {
  if (!window.rainusaDesktop?.sync) return;
  syncNow();
  setInterval(syncNow,15000);
  window.addEventListener('online',syncNow);
  window.addEventListener('focus',syncNow);
}
