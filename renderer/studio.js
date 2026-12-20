'use strict';

let selectedTemplate = 'invoice';

function templateExample(type) {
  const date = today();
  const [year, month] = date.split('-');
  const closing = 'Terima kasih atas perhatian dan kerja sama Bapak dan Ibu.';
  const example = {
    type, date,
    number: `${templates[type].code}/${year}/${month}/001`,
    client: 'PT Contoh Nusantara',
    address: 'Jl. Melati No. 12, Batam',
    signature: 'Tim Rainusa',
    reference: 'PO-024',
    items: [
      { name: 'Modul pelatihan jaringan', qty: '12', unit: 'buku', price: '85000' },
      { name: 'Perangkat praktik', qty: '3', unit: 'set', price: '450000' },
      { name: 'Kabel jaringan', qty: '12', unit: 'pcs', price: '35000' },
    ],
  };
  const variations = {
    invoice: { notes: 'Mohon cantumkan nomor invoice saat melakukan pembayaran.' },
    delivery: { courier: 'Logistik Rainusa', notes: 'Mohon periksa jumlah dan kondisi barang saat diterima.' },
    quote: {
      subject: 'Penawaran perlengkapan pelatihan',
      opening: 'Dengan hormat,\nBerikut penawaran perlengkapan untuk pelatihan jaringan di perusahaan Bapak dan Ibu.',
      closing,
    },
    letter: {
      subject: 'Konfirmasi jadwal pelatihan jaringan',
      opening: 'Dengan hormat,\n\nMenindaklanjuti pembicaraan kita, kami mengonfirmasi pelaksanaan pelatihan jaringan di ruang pelatihan Rainusa, Batam.\n\nSesi pertama dimulai pukul 09.00 WIB. Peserta dapat melakukan registrasi mulai pukul 08.30 WIB di meja penerima tamu.\n\nMohon kirimkan daftar peserta paling lambat dua hari sebelum pelatihan agar kami dapat menyiapkan modul dan perangkat praktik.',
      closing,
    },
  };
  const doc = normalizeDoc({ ...example, ...variations[type] }, 'preview');
  return preview(documentContent(doc, state.company));
}

function showTemplates(view) {
  const options = Object.entries(templates).map(([type, template]) => `
    <label class="format-row">
      <input type="radio" name="format" value="${type}" ${type === selectedTemplate ? 'checked' : ''}>
      <span>${esc(template.name)}</span>${icon('arrow')}
    </label>`).join('');
  view.innerHTML = `<section class="catalogue">
    <div class="picker">
      <h1 id="pick-title">Pilih template<span>.</span></h1>
      <div class="formats" role="radiogroup" aria-labelledby="pick-title">${options}</div>
      <button class="create-format" data-action="new"></button>
    </div>
    <div class="proof">
      <div class="sheets">
        <div class="sample-page" aria-hidden="true"></div>
        <img class="fastener" src="assets/clip.webp" alt="">
        <button class="zoom-sheet" aria-label="Perbesar contoh"></button>
      </div>
      <button class="view-example">${icon('eye')} Lihat contoh</button>
    </div>
    <dialog class="example-dialog" aria-label="Contoh dokumen">
      <form method="dialog"><button class="btn" autofocus>Tutup</button></form>
      <div class="example-body"></div>
    </dialog>
  </section>`;
  const create = view.querySelector('.create-format');
  const sample = view.querySelector('.sample-page');
  const dialog = view.querySelector('.example-dialog');
  function select(type) {
    selectedTemplate = type;
    create.dataset.value = type;
    create.innerHTML = `Buat ${esc(templates[type].name.toLowerCase())} ${icon('arrow')}`;
    sample.innerHTML = templateExample(type);
  }
  function expand() {
    dialog.querySelector('.example-body').innerHTML = sample.innerHTML;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  view.querySelector('.formats').onchange = event => select(event.target.value);
  view.querySelector('.view-example').onclick = expand;
  view.querySelector('.zoom-sheet').onclick = expand;
  dialog.onclick = event => {
    if (event.target === dialog) dialog.close();
  };
  select(selectedTemplate);
}

const props = [
  ['folder', 'documents', 'Buka dokumen saya'],
  ['receipt', 'new', 'Buat invoice', 'invoice'],
  ['clip', 'templates', 'Pilih template'],
  ['seal', 'documents', 'Buka dokumen saya'],
  ['star'], ['ring'],
];

function studioHome() {
  const recent = state.docs.reduce((last, doc) => !last || doc.updated > last.updated ? doc : last, null);
  const shortcuts = props.map(([name, action, label, type]) => {
    const image = `<img src="assets/${name}.webp" alt="" draggable="false">`;
    if (!action) return `<div class="prop ${name}" aria-hidden="true">${image}</div>`;
    return `<button class="prop ${name}" data-action="${action}" data-value="${type || ''}"
      aria-label="${label}" title="${label}">${image}</button>`;
  }).join('');
  return `<section class="landing">
    <div class="stage">
      ${shortcuts}
      <div class="headline">
        <h1>Studio<br>Dokumen<span>.</span></h1>
        <div class="start-actions">
          <button class="launch" data-action="templates">Buat dokumen ${icon('arrow')}</button>
          <button class="library" data-action="documents">${icon('folder')} Dokumen saya</button>
        </div>
      </div>
    </div>
    <footer>
      <span class="offline">Mode lokal</span>
      ${recent ? `<button data-action="open" data-value="${esc(recent.id)}">Lanjutkan <strong>${esc(recent.number || templates[recent.type].name)}</strong> ${icon('arrow')}</button>` :
        `<button data-action="sample">Buka contoh penawaran ${icon('arrow')}</button>`}
    </footer>
  </section>`;
}

function updateMotion(paused) {
  document.body.classList.toggle('paused', paused);
  const toggle = $('motion');
  toggle.title = paused ? 'Aktifkan animasi' : 'Jeda animasi';
  toggle.setAttribute('aria-label', toggle.title);
  toggle.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <path d="${paused ? 'M6 4l14 8-14 8Z' : 'M6 4h4v16H6z M14 4h4v16h-4z'}"/></svg>`;
}

function startStudio() {
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    const setting = localStorage.getItem('rainusa-motion');
    if (setting !== null) paused = setting === 'paused';
  } catch { /* Use the system preference. */ }
  updateMotion(paused);
  $('settings').innerHTML = icon('settings');
  $('motion').onclick = () => {
    paused = !paused;
    updateMotion(paused);
    try { localStorage.setItem('rainusa-motion', paused ? 'paused' : 'active'); }
    catch { /* Keep this preference for the current session. */ }
  };
  const intro = $('intro');
  function finish() {
    if (!intro.isConnected) return;
    intro.remove();
    document.querySelector('.shell').inert = false;
    document.body.classList.add('loaded');
  }
  $('skip').onclick = finish;
  // Decorative illustrations can finish decoding after navigation is available.
  const fallback = setTimeout(finish, 500);
  Promise.allSettled([document.fonts.ready, intro.querySelector('img').decode()]).then(() => {
    clearTimeout(fallback);
    finish();
  });
}

function enableStage(stage) {
  const objects = [...stage.querySelectorAll('.prop')];
  let drag = null;
  let ignoreClick = false;
  stage.onpointerdown = event => {
    const item = event.target.closest('button.prop');
    if (!item || event.button !== 0 || !event.isPrimary) return;
    ignoreClick = false;
    drag = { item, x: event.clientX, y: event.clientY };
    item.setPointerCapture(event.pointerId);
    item.classList.add('dragging');
  };
  stage.onpointermove = event => {
    if (!event.isPrimary) return;
    if (drag) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) > 6) ignoreClick = true;
      drag.item.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 12}deg)`;
      return;
    }
    if (document.body.classList.contains('paused')) return;
    const x = event.clientX / innerWidth - .5;
    const y = event.clientY / innerHeight - .5;
    objects.forEach((obj, i) => {
      const depth = (i % 2 ? -1 : 1) * (13 + i * 5);
      obj.style.transform = `translate(${x * depth}px, ${y * depth}px)`;
    });
  };
  stage.onlostpointercapture = () => {
    if (!drag) return;
    drag.item.classList.remove('dragging');
    drag.item.style.transform = '';
    drag = null;
    setTimeout(() => { ignoreClick = false; }, 0);
  };
  stage.onclick = event => {
    if (ignoreClick && event.detail && event.target.closest('.prop')) event.stopPropagation();
  };
}
