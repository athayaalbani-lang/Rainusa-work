'use strict';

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
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const assets = [...document.images].map(image => image.decode());
  Promise.allSettled([document.fonts.ready, ...assets, delay(paused ? 0 : 1250)]).then(finish);
  setTimeout(finish, 2600);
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
