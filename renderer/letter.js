'use strict';

// All coordinates are in points, measured from the top left of a US Letter page.
const isLetterForm = doc => doc.layout === 'rni1' && ['quote','invoice'].includes(doc.type);
const emptyItem = () => ({ ...itemDefaults, qty: '' });
const blankForm = type => ({ type, layout:'rni1', items:[emptyItem()] });
const participantKeys = ['person','position','department'];
const participantEdges = [421.15,443.71,466.15,488.59,510.91,533.5,555.94,578.38];
function participantCount(doc) {
  const filled = participantEdges.findLastIndex((_,i)=>participantKeys.some(k=>doc[k+i]));
  return Math.min(participantEdges.length, Math.max(2,filled+1,parseInt(doc.participants,10)||0));
}

function inWords(n) {
  const names = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
  if (n < 20) return names[n];
  if (n < 100) return 'X X Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ')[Math.floor(n/10)] +
    (n%10 ? ' '+names[n%10] : '');
  for (const [base,label] of [[1e15,'Quadrillion'],[1e12,'Trillion'],[1e9,'Billion'],[1e6,'Million'],[1e3,'Thousand'],[100,'Hundred']]) {
    if (n >= base) return inWords(Math.floor(n/base))+' '+label+(n%base ? ' '+inWords(n%base) : '');
  }
}

const programNames = new Set(Object.values(programs).flat());
function programPicker(item,i) {
  const custom = item.programMode === 'custom' || (item.name && !programNames.has(item.name));
  const groups = Object.entries(programs).map(([category,names]) =>
    `<optgroup label="${esc(category)}">${names.map(name =>
      `<option ${!custom && name===item.name?'selected':''}>${esc(name)}</option>`).join('')}</optgroup>`).join('');
  return `<label class="field wide"><span>Program pelatihan</span>
    <select data-program="${i}">
      <option value="">Pilih program dari silabus</option>
      <option value="custom" ${custom?'selected':''}>Custom — ketik sendiri</option>
      ${groups}
    </select></label>
    <label class="field wide custom-program" ${custom?'':'hidden'}><span>Nama program</span>
      <input data-item="${i}" data-item-field="name" placeholder="Ketik nama program" value="${custom?esc(item.name):''}">
    </label>`;
}

document.addEventListener('change', ({target}) => {
  if (!target.matches('select[data-program]') || page !== 'edit') return;
  const doc = state.docs.find(d=>d.id===activeId);
  const item = doc.items[Number(target.dataset.program)];
  const custom = target.value === 'custom';
  const field = target.closest('label').nextElementSibling;
  const input = field.querySelector('input');
  // Apply defaults only when choosing a program, never on draft load or re-render.
  const row = target.closest('.item');
  const fee = trainingFees.get(target.value);
  item.price = fee === undefined ? '' : String(fee);
  row.querySelector('[data-item-field="price"]').value = fee === undefined ? '' : number(fee);
  if (doc.type === 'quote') {
    const days = trainingDays.get(target.value);
    const duration = row.querySelector('[data-item-field="duration"]');
    item.duration = days ? days+' Days' : '';
    duration.value = item.duration;
    duration.placeholder = days ? 'Sesuai silabus' : 'Isi manual';
  }
  item.programMode = custom ? 'custom' : '';
  item.name = custom ? input.value : target.value;
  field.hidden = !custom;
  edit(doc);
  if (custom) input.focus();
});

function letterEditor(doc) {
  const quote = doc.type === 'quote';
  const field = (key, label, options) => control(key,label,doc[key],options);
  if (tab === 'items') {
    const rows = doc.items.map((item,i) => {
      const cell = (key,label,options) => control(key,label,item[key],options,i);
      return `<div class="item"><div class="item-top"><strong>${quote?'Program':'Item'} ${i+1}</strong>
        ${doc.items.length>1 ? button('Hapus','remove-item','trash','',i) : ''}</div><div class="form-grid">
        ${programPicker(item,i)}
        ${cell('qty','Qty',{decimal:true})}
        ${quote ? cell('duration','Durasi',{placeholder:trainingDays.has(item.name) && item.programMode !== 'custom' ? 'Sesuai silabus' : 'Isi manual'})+cell('schedule','Date',{placeholder:'TBA'})+cell('time','Time',{placeholder:'09.00-16.00'}) : ''}
        ${cell('price','Harga satuan (Rp)',{decimal:true})}</div></div>`;
    }).join('');
    return `<div class="item-list">${rows}</div>`+(doc.items.length < (quote?2:8) ? button('Tambah item','add-item','plus','add-item') : '');
  }
  if (tab === 'notes') {
    const count = participantCount(doc);
    return '<h3>Persetujuan pelanggan</h3><div class="form-grid">'+field('approver','Name')+field('job','Title')+field('approved','Date',{type:'date'})+
      '</div><h3 class="form-divider">Daftar peserta</h3>'+Array.from({length:count},(_,i) =>
        `<details class="trainee" open><summary>Peserta ${i+1}</summary><div class="form-grid">${field('person'+i,'Nama')+field('position'+i,'Jabatan')+field('department'+i,'Departemen')}</div>
        ${count>2 ? button('Hapus peserta','remove-person','trash','',i) : ''}</details>`).join('')+
      (count<participantEdges.length ? button('Tambah peserta','add-person','plus','add-item') : '<p>Delapan baris peserta sudah terpakai.</p>');
  }
  return '<h3>'+(quote?'Quotation':'Invoice')+'</h3><div class="form-grid">'+
    field('number','Nomor dokumen')+field('date','Tanggal',{type:'date'})+
    (quote?'':field('reference','PO. Ref. No')+field('pr','PR. Ref. No'))+
    '</div><h3 class="form-divider">Penerima</h3><div class="form-grid">'+field('clientContact',quote?'Nama penerima':'Ditujukan kepada',{placeholder:quote?'Ibu Maya':'Finance Manager'})+
    field('client','Perusahaan')+'</div><p>Stempel dan tanda tangan sudah tercantum. Ekspor hanya setelah mendapat persetujuan.</p>';
}

const measure = document.createElement('canvas').getContext('2d');
function letterPreview(doc) {
  const quote = doc.type === 'quote';
  const pages = [];
  let layer = '';
  // Keep the printed table's outer edges and footer fixed on the Letter page.
  function itemRows(left, top, right, bottom, draw) {
    const height = (bottom - top) / Math.max(1, doc.items.length);
    doc.items.forEach((item, i) => {
      const y = top + i * height;
      if (i) layer += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="black" stroke-width="0.48"/>`;
      draw(item, i, y + height / 2);
    });
  }
  function text(x,y,width,value,size=12,style='',anchor='start') {
    if (!value) value = '-';
    const weight = style.includes('b') ? 'bold' : 'normal';
    const italic = style.includes('i') ? 'italic' : 'normal';
    measure.font = italic+' '+weight+' '+size+'px Calibri';
    const fit = Math.min(1,width/measure.measureText(String(value)).width);
    layer += `<text transform="translate(${x} ${y}) scale(${fit} 1)" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" font-style="${italic}">${esc(value)}</text>`;
  }
  function sheet(name) {
    pages.push(`<article class="paper rni"><img alt="" src="assets/${name}.svg"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 792" font-family="Calibri" fill="black">${layer}</svg></article>`);
    layer = '';
  }
  const day = doc.date ? (quote ? new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric'}).format(new Date(doc.date+'T12:00:00')) : formatDate(doc.date)) : '';
  if (quote) {
    text(67,123.1,300,'Batam, '+(day||'-'));
    text(67,140.9,350,'Quot. No: '+(doc.number||'-'));
    text(89.3,170.3,440,doc.clientContact);
    text(90,185.1,440,doc.client);
    itemRows(69,325.13,572.5,379.39,(item,i,center) => {
      const single = doc.items.length === 1;
      const y = single ? 349.6 : center + 3.6;
      const size = single ? 11 : 9.5;
      text(76.6,y,12,item.name && (i+1)+'.');
      measure.font = '11px Calibri';
      const words = item.name.trim().split(/\s+/);
      if (words.length > 1 && measure.measureText(item.name).width > 108) {
        const widths = words.map(word=>measure.measureText(word).width);
        const space = measure.measureText(' ').width;
        const half = widths.reduce((sum,w)=>sum+w+space,0)/2;
        let split = 1, left = widths[0]+space;
        while (split < words.length-1 && left+(widths[split]+space)/2 < half) {
          left += widths[split++]+space;
        }
        const lines = [words.slice(0,split).join(' '),words.slice(split).join(' ')];
        lines.forEach((line,j)=>text(94,center-2.3+j*10.8,112,line,single?11:9.5));
      } else text(98.4,y,108,item.name,11);
      text(223,y,41,item.duration,11);
      text(272.9,single ? 349.2 : center-2.3,92,'Date: '+(item.schedule||'-'),size);
      text(273.8,single ? 362.7 : center+8.2,91,'Time: '+(item.time||'-'),size);
      text(375.5,y,66,item.price && 'Rp. '+number(amount(item.price)),11);
      text(470.4,y,44,item.qty,11,'','middle');
      text(505.9,y,64,item.qty && item.price && 'Rp. '+number(lineTotal(item)),11);
    });
    sheet('quotation');
    text(158.5,155.1,230,day);
    text(193.1,231.7,354,'Agree & Approved for and behalf of '+(doc.client||'-'),12,'b');
    if(doc.approver) text(158.5,260.6,350,doc.approver);
    if(doc.job) text(158.5,282.4,350,doc.job);
    if(doc.approved) text(158.5,304.1,350,doc.approved && formatDate(doc.approved));
    const count = participantCount(doc);
    // Hide only the unused ruled area of the original eight-row form.
    const edge = participantEdges[count-1];
    if (count < participantEdges.length) layer += `<rect x="58" y="${edge}" width="484" height="${579-edge}" fill="white"/>`;
    for(let i=0;i<count;i++) {
      const y=413+i*22.45;
      const row=participantKeys.map(k=>doc[k+i]);
      if (!row.some(Boolean)) continue;
      text(72,y,14,String(i+1));
      text(95,y,188,row[0]); text(294,y,117,row[1]); text(421,y,114,row[2]);
    }
    sheet('approval');
  } else {
    text(120.5,178.5,247,doc.clientContact);
    text(121.4,193.1,246,doc.client,11.5);
    text(454.6,178.5,119,doc.number,12,'b');
    text(454.1,193.1,120,day);
    text(454,207.7,120,doc.reference);
    text(454,222.4,120,doc.pr);
    itemRows(83.5,273.65,575.5,420.19,(item,i,center)=>{
      const y = doc.items.length === 1 ? 299.8 : center + 3.8;
      text(104.8,y,33,item.name && String(i+1),12,'','middle');
      text(131.2,y,180,item.name);
      text(343,y,52,item.qty,12,'','middle');
      text(387.3,y,86,item.price && 'Rp.'+number(amount(item.price))+',-');
      text(489.8,y,83,item.qty && item.price && 'Rp.'+number(lineTotal(item))+',-');
    });
    const complete = doc.items.length && doc.items.every(i=>i.qty && i.price);
    const total = totals(doc).total;
    text(489.6,435.3,83,complete && 'Rp. '+number(total)+',-',12,'b');
    const cents = Math.round(total*100)%100;
    text(89.4,454.6,480,complete ? '(Said: '+inWords(Math.floor(total))+' Rupiahs'+(cents?' and '+inWords(cents)+' Sen':'')+')' : '(Said: -)',12,'bi');
    sheet('billing');
  }
  return pages.join('');
}
async function exportForm(doc, action) {
  const root = $('print-root');
  const word = action === 'word';
  const name = fileName(doc);
  savingFile = true;
  try {
    root.innerHTML = letterPreview(doc);
    await Promise.all([...root.querySelectorAll('img')].map(img => img.decode()));
    const pages = [...root.querySelectorAll('.rni')];
    const bytes = word ? await fixedWord(pages) : undefined;
    if (await window.rainusaDesktop.saveFile(name+(word?'.docx':'.pdf'),word?'docx':'pdf',bytes)) toast('File disimpan.');
  } catch (err) {
    console.error(err);
    toast('Gagal menyimpan. Periksa berkas template dan folder tujuan.');
  } finally {
    root.replaceChildren();
    savingFile = false;
  }
}

// Fixed-layout Word pages keep the original typography on computers without Calibri.
async function fixedWord(pages) {
  const ns = 'http://schemas.openxmlformats.org';
  const rel = ns+'/officeDocument/2006/relationships';
  const pkg = ns+'/package/2006/relationships';
  const files = {
    '[Content_Types].xml': `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`
  };
  let links = '', body = '';
  for (const [index,page] of pages.entries()) {
    const id = index+1;
    const canvas = document.createElement('canvas');
    canvas.width = 2448;
    canvas.height = 3168;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(page.querySelector('img'),0,0,canvas.width,canvas.height);
    const svg = page.querySelector('svg').cloneNode(true);
    svg.setAttribute('width',canvas.width);
    svg.setAttribute('height',canvas.height);
    const ink = new Image();
    ink.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
    try {
      await ink.decode();
      ctx.drawImage(ink,0,0);
    } finally {
      URL.revokeObjectURL(ink.src);
    }
    const png = await new Promise(resolve=>canvas.toBlob(resolve));
    files['word/media/page'+id+'.png'] = new Uint8Array(await png.arrayBuffer());
    links += `<Relationship Id="rId${id}" Type="${rel}/image" Target="media/page${id}.png"/>`;
    const size = 'cx="7772400" cy="10058400"';
    body += `<w:p><w:pPr>${index?'<w:pageBreakBefore/>':''}<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>
    <w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">
    <wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>
    <wp:extent ${size}/><wp:wrapNone/><wp:docPr id="${id}" name="Page ${id}"/>
    <a:graphic><a:graphicData uri="${ns}/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="page${id}.png"/><pic:cNvPicPr/></pic:nvPicPr>
    <pic:blipFill><a:blip r:embed="rId${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
    <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
    </pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p>`;
  }
  files['word/_rels/document.xml.rels'] = `<Relationships xmlns="${pkg}">${links}</Relationships>`;
  files['word/document.xml'] = `<w:document xmlns:w="${ns}/wordprocessingml/2006/main" xmlns:r="${rel}" xmlns:wp="${ns}/drawingml/2006/wordprocessingDrawing" xmlns:pic="${ns}/drawingml/2006/picture" xmlns:a="${ns}/drawingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>`;
  return wordZip(files);
}
