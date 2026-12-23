'use strict';

// All coordinates are in points, measured from the top left of a US Letter page.
const isLetterForm = doc => doc.layout === 'rni1' && ['quote','invoice'].includes(doc.type);
const emptyItem = () => ({ ...itemDefaults, qty: '' });
const blankForm = type => ({ type, layout:'rni1', items:[emptyItem()] });
const participantKeys = ['person','position','department'];
const baseParticipants = 8;
function participantCount(doc) {
  return Math.max(baseParticipants,Number(doc.participants)||0);
}

const defaultTerms = [
  'PT. Rainusa Indonesia will provide experienced trainer, module, certificate and souvenir.',
  'PT. Rainusa Indonesia will provide Lunch, snack, coffee/tea, classroom with equipment.',
  'The training will be held with a minimum of one (1) participants.',
  'Participants shall have own laptop',
  'Price include Tax PPh 23.',
  'Training cost can be transfer to bank account PT. Rainusa Indonesia, Bank Mandiri Batam Acc. No. 1090013501895 at least 1 week before class started.'
];
const clarification = 'Should you require any clarification and further information, please do not hesitate to call us at 0812-7040-689 or 0811 7708 876.';
const peoplePerExtraPage = 19;
const invoiceRows = 8;

function wrappedLines(value,width) {
  measure.font = '12px Calibri';
  const lines = [];
  for (const paragraph of value.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (line && measure.measureText(line+' '+word).width > width) {
        lines.push(line);
        line = '';
      }
      let rest = word;
      if (measure.measureText(word).width > width) {
        let chunk = '';
        for (const char of word) {
          if (measure.measureText(chunk+char).width > width) {
            lines.push(chunk);
            chunk = '';
          }
          chunk += char;
        }
        rest = chunk;
      }
      line = line ? line+' '+rest : rest;
    }
    lines.push(line);
  }
  return lines;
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

const programNames = [...new Set(Object.values(programs).flat())];
function programInput(item,i) {
  return `<div class="field wide program-search">
    <label for="program-${i}">Nama program</label>
    <input id="program-${i}" data-item="${i}" data-item-field="name" value="${esc(item.name)}"
      autocomplete="off" placeholder="Ketik nama atau kata kunci" role="combobox"
      aria-autocomplete="list" aria-controls="matches-${i}" aria-expanded="false">
    <div class="program-matches" role="listbox" id="matches-${i}" hidden></div>
  </div>`;
}

function showPrograms(input) {
  const list = input.nextElementSibling;
  const words = input.value.trim().toLowerCase().split(/\s+/);
  const matches = words[0] ? programNames.filter(name=>words.every(word=>name.toLowerCase().includes(word))) : [];
  matches.sort((a,b)=>a.toLowerCase().indexOf(words[0])-b.toLowerCase().indexOf(words[0]));
  list.innerHTML = matches.map((name,i)=>
    `<div role="option" id="${list.id}-${i}" aria-selected="false">${esc(name)}</div>`).join('');
  list.hidden = !matches.length;
  list.scrollTop = 0;
  input.removeAttribute('aria-activedescendant');
  input.setAttribute('aria-expanded',String(!list.hidden));
}

function closePrograms(input) {
  input.nextElementSibling.hidden = true;
  input.removeAttribute('aria-activedescendant');
  input.setAttribute('aria-expanded','false');
}

function selectProgram(input,name) {
  const doc = state.docs.find(d=>d.id===activeId);
  const item = doc.items[Number(input.dataset.item)];
  const row = input.closest('.item');
  item.name = input.value = name;
  const fee = trainingFees.get(name);
  if (!doc.sourceQuote) {
    item.price = fee === undefined ? '' : String(fee);
    row.querySelector('[data-item-field="price"]').value = fee === undefined ? '' : number(fee);
  }
  if (doc.type==='quote') {
    const days = trainingDays.get(name);
    item.duration = days ? days+' Days' : '';
    item.time = trainingTimes.get(name) || '';
    row.querySelector('[data-item-field="duration"]').value = item.duration;
    row.querySelector('[data-item-field="time"]').value = item.time;
  }
  closePrograms(input);
  edit(doc,'Program dipilih');
}

document.addEventListener('input',({target})=>{
  if (target.matches('.program-search input')) showPrograms(target);
});
document.addEventListener('focusout',({target})=>{
  if (target.matches('.program-search input')) closePrograms(target);
});
document.addEventListener('mousedown',event=>{
  if (event.target.closest('.program-matches')) event.preventDefault();
});
document.addEventListener('click',({target})=>{
  const option = target.closest('.program-matches [role="option"]');
  if (option) selectProgram(option.parentElement.previousElementSibling,option.textContent);
});
document.addEventListener('keydown',event=>{
  const input = event.target;
  if (event.isComposing || !input.matches('.program-search input')) return;
  const list = input.nextElementSibling;
  if (event.key==='Escape' && !list.hidden) {
    event.preventDefault();
    return closePrograms(input);
  }
  if (!['ArrowDown','ArrowUp','Enter'].includes(event.key)) return;
  if (list.hidden && event.key!=='Enter') showPrograms(input);
  if (list.hidden) return;
  const active = list.querySelector('[aria-selected="true"]');
  if (event.key==='Enter') {
    if (active) {
      event.preventDefault();
      selectProgram(input,active.textContent);
    }
    return;
  }
  event.preventDefault();
  const next = event.key==='ArrowDown' ? active?.nextElementSibling || list.firstElementChild
    : active?.previousElementSibling || list.lastElementChild;
  active?.setAttribute('aria-selected','false');
  next.setAttribute('aria-selected','true');
  input.setAttribute('aria-activedescendant',next.id);
  next.scrollIntoView({block:'nearest'});
});

document.addEventListener('keydown',event=>{
  if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.shiftKey ||
      event.ctrlKey || event.altKey || event.metaKey || page !== 'edit') return;
  const input = event.target;
  if (!input.matches('.form-body input, .form-body textarea')) return;
  const doc = state.docs.find(entry=>entry.id===activeId);
  if (!doc || !isLetterForm(doc)) return;
  event.preventDefault();
  if (event.repeat) return;

  const fields = [...input.closest('.form-body').querySelectorAll('input, textarea')]
    .filter(field=>!field.disabled && field.getClientRects().length);
  const next = fields[fields.indexOf(input)+1];
  if (input.dataset.itemField === 'price') {
    save();
    toast(storageMessage || 'Item '+(Number(input.dataset.item)+1)+' tersimpan di draf.');
    if (storageMessage) return;
  }
  if (next) {
    next.focus();
  } else if (tab === 'detail' || tab === 'terms') {
    tab = tab === 'detail' ? 'items' : 'notes';
    render();
    document.querySelector('.form-body input')?.focus();
  } else {
    input.blur();
  }
});

function letterEditor(doc) {
  const quote = doc.type === 'quote';
  const field = (key, label, options) => control(key,label,doc[key],options);
  if (tab === 'items') {
    const rows = doc.items.map((item,i) => {
      const cell = (key,label,options) => control(key,label,item[key],options,i);
      return `<div class="item"><div class="item-top"><strong>${quote?'Program':'Item'} ${i+1}</strong>
        ${doc.items.length>1 ? button('Hapus','remove-item','trash','',i) : ''}</div><div class="form-grid">
        ${programInput(item,i)}
        ${cell('qty','Qty',{decimal:true})}
        ${quote ? cell('duration','Durasi',{placeholder:'Isi manual'})+cell('schedule','Date',{placeholder:'TBA'})+cell('time','Time (WIB)',{placeholder:'Isi manual'}) : ''}
        ${cell('price','Harga satuan (Rp)',{decimal:true})}</div></div>`;
    }).join('');
    return `<div class="item-list">${rows}</div>`+button('Tambah item','add-item','plus','add-item');
  }
  if (tab === 'terms') {
    return '<h3>Term and Condition of Training</h3>'+defaultTerms.map((_,i)=>
      field('term'+i,'Syarat '+(i+1),{multiline:true})).join('');
  }
  if (tab === 'notes') {
    const count = participantCount(doc);
    return '<h3>Persetujuan pelanggan</h3><div class="form-grid">'+field('approver','Name')+field('job','Title')+field('approved','Date',{type:'date'})+
      '</div><h3 class="form-divider">Daftar peserta</h3>'+Array.from({length:count},(_,i) =>
        `<details class="trainee" open><summary>Peserta ${i+1}</summary><div class="form-grid">${field('person'+i,'Nama')+field('position'+i,'Jabatan')+field('department'+i,'Departemen')}</div>
        ${count>baseParticipants ? button('Hapus peserta','remove-person','trash','',i) : ''}</details>`).join('')+
      button('Tambah peserta','add-person','plus','add-item');
  }
  return '<h3>'+(quote?'Quotation':'Invoice')+'</h3><div class="form-grid">'+
    field('number','Nomor dokumen')+field('date','Tanggal',{type:'date'})+
    (quote?'':field('reference','PO. Ref. No')+field('pr','PR. Ref. No'))+
    '</div><h3 class="form-divider">Penerima</h3><div class="form-grid">'+field('clientContact',quote?'Nama penerima':'Ditujukan kepada',{placeholder:quote?'Ibu Maya':'Finance Manager'})+
    field('client','Perusahaan')+'</div><p>Stempel dan tanda tangan sudah tercantum. Ekspor hanya setelah mendapat persetujuan.</p>';
}

const measure = document.createElement('canvas').getContext('2d');
// Center on the signature rule (73–553 pt), independent of the text length.
const approvalCenter = 313;
const termSpacing = { line:14.5, gap:3 };
function approvalHeading(company) {
  const label = 'Agree & Approved for and behalf of';
  const name = company.trim() || '-';
  measure.font = 'bold 12px Calibri';
  const width = value => measure.measureText(value).width;
  const title = label+' '+name;
  const lines = width(title)<=470 ? [title] : [label,name];
  const scale = Math.max(1,Math.min(100,Math.floor(47000 / Math.max(...lines.map(width)))));
  return {lines,scale};
}

function letterPages(doc) {
  const quote = doc.type === 'quote';
  const pages = [];
  let layer = '';
  // Keep the printed table's outer edges and footer fixed on the Letter page.
  function itemRows(items, left, top, right, bottom, draw) {
    const height = (bottom - top) / Math.max(1, items.length);
    items.forEach((item, i) => {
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
  function zone(key,x,y,width,height=15) {
    layer += `<rect data-zone="${key}" x="${x}" y="${y}" width="${width}" height="${height}" fill="transparent"/>`;
  }
  function sheet(name,withHeading=false) {
    const background = withHeading
      ? '<img class="approval-frame" alt="" src="assets/approval.svg"><img class="approval-body" alt="" src="assets/approval.svg">'
      : `<img alt="" src="assets/${name}.svg">`;
    pages.push(`<article class="paper rni">${background}<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 792" font-family="Calibri" fill="black">${layer}</svg></article>`);
    layer = '';
  }
  let pageCount = Math.ceil(doc.items.length/invoiceRows);
  function continuation(title, edges, labels, rows, height) {
    // Use the original header and footer while replacing the body with a ruled table.
    layer += '<rect x="0" y="103" width="612" height="563" fill="white"/>';
    text(68,129,300,title,14,'b');
    text(550,129,180,doc.number,12,'b','end');
    text(68,150,480,doc.client);
    const left = edges[0], right = edges.at(-1);
    const top = 168, first = top+21, bottom = first+rows*height;
    layer += `<rect x="${left}" y="${top}" width="${right-left}" height="21" fill="#ddd"/>`;
    const rule = (x,y,endX,endY) => {
      layer += `<path d="M${x} ${y} L${endX} ${endY}" stroke="black" stroke-width=".48"/>`;
    };
    for (const x of edges) rule(x,top,x,bottom);
    rule(left,top,right,top);
    for(let j=0;j<=rows;j++) rule(left,first+j*height,right,first+j*height);
    labels.forEach((label,j)=>text((edges[j]+edges[j+1])/2,top+14,edges[j+1]-edges[j]-4,label,11,'b','middle'));
    text(552,653,100,(pages.length+1)+' / '+pageCount,10,'','end');
    return first+height/2;
  }
  const day = doc.date ? formatDate(doc.date) : '';
  if (quote) {
    text(67,123.1,300,'Batam, '+(day||'-'));
    text(67,140.9,350,'Quot. No: '+(doc.number||'-'));
    text(89.3,170.3,440,doc.clientContact);
    text(90,185.1,440,doc.client);
    zone('date',67,110,220);
    zone('number',67,127,290);
    zone('clientContact',88,158,440);
    zone('client',88,173,440);
    function programRow(item,i,center) {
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
        lines.forEach((line,j)=>text(94,center-2.3+j*10.8,130,line,single?11:9.5));
      } else text(98.4,y,108,item.name,11);
      text(234,y,45,item.duration,11);
      const lines = scheduleLines(item);
      if (lines.length === 3) {
        const spacing = single ? 11 : 8;
        lines.forEach((line,j)=>text(291,center+3+(j-1)*spacing,82,line,single?10:8));
      } else {
        text(291,single ? 349.2 : center-2.3,82,lines[0],size);
        text(291,single ? 362.7 : center+8.2,82,lines[1],size);
      }
      text(382,y,63,item.price && 'Rp. '+number(amount(item.price)),11);
      text(474,y,44,item.qty,11,'','middle');
      text(509,y,64,item.qty && item.price && 'Rp. '+number(lineTotal(item)),11);
    }
    const edges = [69,90,227.5,284.5,376.5,448.5,498,576];
    const labels = ['No','Program Training','Duration','Date & Time','Price','Qty','Total'];
    const limit = 655;
    let y = 310;
    function nextPage() {
      sheet('quotation');
      layer = '<rect y="103" width="612" height="563" fill="white"/>';
      text(67,124,460,'Quot. No: '+(doc.number||'-'),12,'b');
      y = 141;
    }
    function tableRow(height,header) {
      edges.slice(0,-1).forEach((x,i)=>{
        const width = edges[i+1]-x;
        layer += `<rect x="${x}" y="${y}" width="${width}" height="${height}" stroke="black" stroke-width=".45" fill="${header?'#ccc':'white'}"/>`;
        if (header) text(x+width/2,y+11,width-4,labels[i],11,'b','middle');
      });
    }
    doc.items.forEach((item,i)=>{
      const height = doc.items.length===1 ? 54 : 26;
      const startPage = y+height>limit;
      if (startPage) nextPage();
      if (i===0 || startPage) {
        tableRow(15,true);
        y += 15;
      }
      tableRow(height,false);
      programRow(item,i,y+height/2);
      zone('name:'+i,90,y,137,height);
      zone('duration:'+i,228,y,56,height);
      zone('schedule:'+i,285,y,91,height/2);
      zone('time:'+i,285,y+height/2,91,height/2);
      zone('price:'+i,377,y,71,height);
      zone('qty:'+i,449,y,49,height);
      y += height;
    });
    if (y+55>limit) nextPage();
    else y += 20;
    text(67,y,480,'Term and Condition of Training:',11,'b');
    y += 19;
    defaultTerms.forEach((_,i)=>{
      const lines = wrappedLines(doc['term'+i] || '-',476);
      if (y+termSpacing.line*(lines.length-1)>limit && lines.length<=35 && i>0) nextPage();
      lines.forEach((line,j)=>{
        if (y>limit) nextPage();
        if (!j) text(68,y,14,(i+1)+'.');
        if (line) text(82,y,476,line);
        zone('term'+i,67,y-12,493);
        y += termSpacing.line;
      });
      y += termSpacing.gap;
    });
    const closing = wrappedLines(clarification,495);
    if (y+15*(closing.length-1)>limit) nextPage();
    for (const line of closing) {
      text(67,y,495,line);
      y += 15;
    }
    // Move both heading lines to the approval form at four rows or on overflow.
    const headingOnApproval = doc.items.length >= 4 || y + 32 > limit;
    if (headingOnApproval) sheet('quotation');
    y = headingOnApproval ? 119 : Math.min(y + 23,limit - 17);
    layer += `<text x="67" y="${y}" font-family="Arial" font-size="14" font-weight="bold">PT. RAINUSA INDONESIA</text>`;
    text(67,y+17,134,'Training Centre & Certification',12,'bi');
    if (headingOnApproval) layer += '<g transform="translate(0 46)">';
    else sheet('quotation');
    pageCount = pages.length+1+Math.ceil((participantCount(doc)-baseParticipants)/peoplePerExtraPage);
    text(158.5,155.1,230,day);
    const heading = approvalHeading(doc.client);
    const top = heading.lines.length===1 ? 231.7 : 227.5;
    heading.lines.forEach((line,i)=>text(approvalCenter,top+i*13,470,line,12,'b','middle'));
    zone('client',78,top-11,470,heading.lines.length*13);
    if(doc.approver) text(158.5,260.6,350,doc.approver);
    if(doc.job) text(158.5,282.4,350,doc.job);
    if(doc.approved) text(158.5,304.1,350,doc.approved && formatDate(doc.approved));
    const count = participantCount(doc);
    if (count>baseParticipants) layer += '<rect x="56" y="579" width="492" height="34" fill="white"/>';
    zone('approver',155,245,360,20);
    zone('job',155,267,360,20);
    zone('approved',155,289,360,20);
    function participantRow(i,y) {
      zone('person'+i,90,y-14,198,22);
      zone('position'+i,289,y-14,127,22);
      zone('department'+i,416,y-14,124,22);
      const row=participantKeys.map(k=>doc[k+i]);
      if (!row.some(Boolean)) return;
      text(72,y,14,String(i+1));
      text(95,y,188,row[0]); text(294,y,117,row[1]); text(421,y,114,row[2]);
    }
    for(let i=0;i<Math.min(count,baseParticipants);i++) participantRow(i,413+i*22.45);
    if (headingOnApproval) layer += '</g>';
    sheet('approval',headingOnApproval);
    for(let offset=baseParticipants;offset<count;offset+=peoplePerExtraPage) {
      const rows = Math.min(peoplePerExtraPage,count-offset);
      const start = continuation('LIST PARTICIPANT / TRAINEE',[59.76,89.9,288.4,416,540.6],
        ['No','Participant / Trainee Name','Designation','Department'],rows,22.45);
      for(let j=0;j<rows;j++) participantRow(offset+j,start+3.6+j*22.45);
      if (offset+rows===count) {
        const note = 189+rows*22.45+14;
        text(59,note,480,'If it has been signed, please scan the training participant list / send it back to us via email');
        text(59,note+15,480,'john@rainusa.com or (WA) 0812-7040-689',12,'b');
      }
      sheet('quotation');
    }
  } else {
    for(let offset=0;offset<Math.max(1,doc.items.length);offset+=invoiceRows) {
      text(120.5,178.5,247,doc.clientContact);
      text(121.4,193.1,246,doc.client,11.5);
      text(454.6,178.5,119,doc.number,12,'b');
      text(454.1,193.1,120,day);
      text(454,207.7,120,doc.reference);
      text(454,222.4,120,doc.pr);
      zone('clientContact',118,166,249);
      zone('client',118,181,249);
      ['number','date','reference','pr'].forEach((key,i)=>zone(key,452,166+14.6*i,124,14.6));
      itemRows(doc.items.slice(offset,offset+invoiceRows),83.5,273.65,575.5,420.19,(item,i,center)=>{
        const y = doc.items.length === 1 ? 299.8 : center + 3.8;
        const height = 146.54/Math.min(doc.items.length-offset,invoiceRows);
        zone('name:'+(offset+i),125,center-height/2,189,height);
        zone('qty:'+(offset+i),315,center-height/2,56,height);
        zone('price:'+(offset+i),371,center-height/2,105,height);
        text(104.8,y,33,item.name && String(offset+i+1),12,'','middle');
        text(131.2,y,180,item.name);
        text(343,y,52,item.qty,12,'','middle');
        text(387.3,y,86,item.price && 'Rp.'+number(amount(item.price))+',-');
        text(489.8,y,83,item.qty && item.price && 'Rp.'+number(lineTotal(item))+',-');
      });
      if(pageCount>1) text(575,247,100,(pages.length+1)+' / '+pageCount,10,'','end');
      if(offset+invoiceRows < doc.items.length) {
        layer += '<rect x="0" y="420.43" width="612" height="280" fill="white"/>';
        text(575,438,250,'Continued on next page',11,'i','end');
        sheet('billing');
        continue;
      }
      const complete = doc.items.length && doc.items.every(i=>i.qty && i.price);
      const total = totals(doc).total;
      text(489.6,435.3,83,complete && 'Rp. '+number(total)+',-',12,'b');
      text(89.4,454.6,480,complete ? saidTotal(total) : '(Said: -)',12,'bi');
      sheet('billing');
    }
  }
  return pages;
}
function letterPreview(doc) {
  return letterPages(doc).join('');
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
    const bytes = word ? await editableWord(doc,pages) : undefined;
    if (action==='print') return window.print();
    if (await window.rainusaDesktop.saveFile(name+(word?'.docx':'.pdf'),word?'docx':'pdf',bytes)) toast('File disimpan.');
  } catch (err) {
    console.error(err);
    toast('Gagal menyimpan. Periksa berkas template dan folder tujuan.');
  } finally {
    root.replaceChildren();
    savingFile = false;
  }
}


function saidTotal(total) {
  const cents = Math.round(total*100)%100;
  return '(Said: '+inWords(Math.floor(total))+' Rupiahs'+(cents?' and '+inWords(cents)+' Sen':'')+')';
}
