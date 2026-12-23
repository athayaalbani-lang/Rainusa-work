'use strict';

const wordEncoder = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

// Load the local Rust module only when exporting a Word document.
let checksumModule;
async function loadChecksum() {
  const {instance} = await WebAssembly.instantiateStreaming(fetch('crc.wasm'));
  const {memory,buffer,update} = instance.exports;
  const chunk = new Uint8Array(memory.buffer,buffer(),65536);
  return data=>{
    let crc = -1;
    for (let offset=0; offset<data.length; offset+=chunk.length) {
      const part = data.subarray(offset,offset+chunk.length);
      chunk.set(part);
      crc = update(crc,part.length);
    }
    return crc ^ -1;
  };
}

function checksumJS(data) {
  let crc = -1;
  for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return crc ^ -1;
}

// OOXML uses a ZIP package. Stored entries avoid any runtime dependencies.
function wordZip(files,checksum=checksumJS) {
  const local = [];
  const central = [];
  let offset = 0;
  let centralSize = 0;
  for (const [path, source] of Object.entries(files)) {
    const name = wordEncoder.encode(path);
    const data = source instanceof Uint8Array ? source : wordEncoder.encode(source);
    const crc = checksum(data);
    const header = new Uint8Array(30 + name.length);
    const h = new DataView(header.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(12, 33, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true);
    header.set(name, 30);
    const entry = new Uint8Array(46 + name.length);
    const e = new DataView(entry.buffer);
    e.setUint32(0, 0x02014b50, true);
    e.setUint16(4, 20, true);
    entry.set(header.subarray(4, 30), 6);
    e.setUint32(42, offset, true);
    entry.set(name, 46);
    local.push(header, data);
    central.push(entry);
    offset += header.length + data.length;
    centralSize += entry.length;
  }
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, central.length, true);
  e.setUint16(10, central.length, true);
  e.setUint32(12, centralSize, true);
  e.setUint32(16, offset, true);
  const zip = new Uint8Array(offset + centralSize + end.length);
  let position = 0;
  for (const part of [...local, ...central, end]) { zip.set(part, position); position += part.length; }
  return zip;
}

const xml = value => String(value ?? '').replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);

function wordParagraph(value, { bold = false, size = 21, color = '2D2620', after = 95, before = 0, keepNext = false } = {}) {
  const lines = String(value ?? '').split(/\r\n|\r|\n/).map(line => `<w:t xml:space="preserve">${xml(line)}</w:t>`).join('<w:br/>');
  return `<w:p><w:pPr>${keepNext ? '<w:keepNext/>' : ''}<w:spacing w:before="${before}" w:after="${after}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${bold ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr>${lines}</w:r></w:p>`;
}

function wordTable(headers, rows) {
  if (!headers.length) return '';
  const widths = headers.length === 5 ? [630, 3500, 1350, 1600, 1560] : [630, 5100, 1410, 1500];
  const body = [headers, ...rows].map((row, i) => `<w:tr><w:trPr><w:cantSplit/>${i === 0 ? '<w:tblHeader/>' : ''}</w:trPr>${row.map((value, col) => `<w:tc><w:tcPr><w:tcW w:w="${widths[col]}" w:type="dxa"/>${i === 0 ? '<w:shd w:fill="FFF0E2"/>' : ''}</w:tcPr>${wordParagraph(value, { bold: i === 0, size: 19, after: 50 })}</w:tc>`).join('')}</w:tr>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="8640" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="5" w:color="E8DED4"/><w:insideH w:val="single" w:sz="5" w:color="E8DED4"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map(width => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>${body}</w:tbl>`;
}

function buildWord(content) {
  const p = wordParagraph;
  const body = [
    p(content.company, { bold: true, size: 30, color: '763100', keepNext: true }),
    content.contact ? p(content.contact, { size: 18 }) : '',
    p(content.title, { size: 36, before: 170, bold: true, color: '763100', keepNext: true }),
    p(content.number || '—', { after: 160 }),
    p(content.recipientLabel, { size: 19, bold: true, keepNext: true }),
    p([content.recipient, content.recipientDetails].filter(Boolean).join('\n')),
    ...content.meta.map(([label, value]) => p(`${label}: ${value}`, { after: 35 })),
    content.subject ? p(`Perihal: ${content.subject}`, { bold: true, before: 140 }) : '',
    content.opening ? p(content.opening, { before: 120 }) : '',
    content.headers.length ? p('', { after: 25, keepNext: true }) : '',
    wordTable(content.headers, content.rows),
    ...content.sums.map(([label, value], index) => p(`${label}: ${value}`, { bold: index === content.sums.length - 1, after: 45 })),
    content.notes ? p(`Catatan\n${content.notes}`, { before: 120 }) : '',
    content.payment ? p(`Informasi pembayaran\n${content.payment}`, { before: 120 }) : '',
    content.closing ? p(content.closing, { before: 120 }) : '',
    p(content.acknowledgement ? 'Diserahkan oleh' : 'Hormat kami,', { before: 150, after: 380, keepNext: true }),
    p(content.signature || '________________', { bold: true, keepNext: true }),
    p(content.role || content.company),
    content.acknowledgement ? p('Diterima oleh\n\n________________', { before: 100 }) : '',
  ].join('');
  return wordZip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="950" w:bottom="850" w:left="950" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  });
}

// Keep text and tables in Word's document flow. Only stationery and signatures are images.
async function editableWord(doc,pages) {
  checksumModule ??= loadChecksum().catch(()=>checksumJS);
  const quote = doc.type === 'quote';
  const ns = 'http://schemas.openxmlformats.org';
  const rel = ns+'/officeDocument/2006/relationships';
  const pkg = ns+'/package/2006/relationships';
  const types = ['document','header','footer'];
  const files = {
    '[Content_Types].xml': `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/>${types.map(name=>`<Override PartName="/word/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${name==='document'?'document.main':name}+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`
  };
  const namespaces = `xmlns:w="${ns}/wordprocessingml/2006/main" xmlns:r="${rel}" xmlns:wp="${ns}/drawingml/2006/wordprocessingDrawing" xmlns:pic="${ns}/drawingml/2006/picture" xmlns:a="${ns}/drawingml/2006/main"`;
  const links = {document:'',header:'',footer:''};
  const link = (name,type,target) => `<Relationship Id="${name}" Type="${rel}/${type}" Target="${target}"/>`;
  let id = 0;
  async function artwork(part,img,x,y,width,height) {
    const canvas = document.createElement('canvas');
    canvas.width = width*4;
    canvas.height = height*4;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img,-x*4,-y*4,2448,3168);
    const png = await new Promise(resolve=>canvas.toBlob(resolve));
    const name = part+'.png';
    files['word/media/'+name] = new Uint8Array(await png.arrayBuffer());
    links[part] += link('image','image','media/'+name);
    const size = `cx="${width*12700}" cy="${height*12700}"`;
    return `<w:r><w:drawing><wp:inline><wp:extent ${size}/><wp:docPr id="${++id}" name="${name}"/>
      <a:graphic><a:graphicData uri="${ns}/drawingml/2006/picture"><pic:pic>
      <pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>
      <pic:blipFill><a:blip r:embed="image"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
      <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
      </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
  const source = pages[0].querySelector('img');
  const approval = pages.find(page=>page.querySelector('img').src.endsWith('/approval.svg'));
  const headingOnApproval = Boolean(approval?.querySelector('.approval-frame'));
  const signature = quote ? await artwork('document',approval.querySelector('img'),161,160,98,44)
    : await artwork('document',source,81,609,102,57);
  for (const part of ['header','footer']) {
    const header = part==='header';
    const tag = header?'hdr':'ftr';
    const image = await artwork(part,source,quote?60:76,header?31:quote?667:701,quote?501:492,header?72:54);
    files['word/'+part+'.xml'] = `<w:${tag} ${namespaces}><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${image}</w:p></w:${tag}>`;
    links.document += link(part,part,part+'.xml');
  }
  for (const part of types) files['word/_rels/'+part+'.xml.rels'] = `<Relationships xmlns="${pkg}">${links[part]}</Relationships>`;
  function p(value,{size=12,bold=false,italic=false,after=0,before=0,center=false,next=false,page=false,indent=0,right=0,scale=100,lineHeight=0}={}) {
    const text = String(value).split('\n').map(line=>`<w:t xml:space="preserve">${xml(line)}</w:t>`).join('<w:br/>');
    return `<w:p><w:pPr>${next?'<w:keepNext/>':''}${page?'<w:pageBreakBefore/>':''}<w:spacing w:before="${before*20}" w:after="${after*20}" w:line="${lineHeight?lineHeight*20:240}" w:lineRule="${lineHeight?"exact":"auto"}"/><w:ind w:left="${indent*20}" w:right="${right*20}"/>${center?'<w:jc w:val="center"/>':''}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${bold?'<w:b/>':''}${italic?'<w:i/>':''}<w:w w:val="${scale}"/><w:sz w:val="${size*2}"/></w:rPr>${text}</w:r></w:p>`;
  }
  function table(widths,rows,height=0,grid=true,shade=true,summary=null) {
    const lines = ['top','left','bottom','right','insideH','insideV'].map(side=>`<w:${side} w:val="single" w:sz="4"/>`).join('');
    const borders = grid ? `<w:tblBorders>${lines}</w:tblBorders>` : '';
    const columns = widths.map(w=>`<w:gridCol w:w="${w*20}"/>`).join('');
    let body = rows.map((row,i)=>{
      const heading = grid && i===0;
      const cells = row.map((value,j)=>{
        const fill = heading && shade ? '<w:shd w:fill="D3D3D3"/>' : '';
        const singleInvoice = summary && !heading && rows.length===2;
        const align = singleInvoice ? 'top' : 'center';
        const content = p(value || (grid?'':'-'),{before:singleInvoice?13:0,bold:heading,size:widths.length===7 && !heading ? 9.5 : grid?11:12,center:grid && (heading || j!==1)});
        return `<w:tc><w:tcPr><w:tcW w:w="${widths[j]*20}" w:type="dxa"/>${fill}<w:vAlign w:val="${align}"/></w:tcPr>${content}</w:tc>`;
      }).join('');
      return `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${heading?320:height*20}"/>${heading?'<w:tblHeader/>':''}</w:trPr>${cells}</w:tr>`;
    }).join('');
    if (summary) {
      const cell = (span,content) => `<w:tc><w:tcPr><w:gridSpan w:val="${span}"/></w:tcPr>${content}</w:tc>`;
      const row = cells => `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="380"/></w:trPr>${cells}</w:tr>`;
      body += row(cell(4,p('Total',{indent:335,bold:true,next:true}))+cell(1,p(summary.price,{center:true,bold:true,next:true})));
      body += row(cell(5,p(summary.words,{bold:true,italic:true})));
      body += row(cell(5,p('')));
    }
    return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a,b)=>a+b)*20}" w:type="dxa"/>${borders}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${columns}</w:tblGrid>${body}</w:tbl>`;
  }
  const day = doc.date ? formatDate(doc.date) : '-';
  const rows = doc.items.map((item,i)=>{
    const price = value=>value ? (quote?'Rp. ':'Rp.')+number(value)+(quote?'':',-') : '-';
    const details = quote ? [item.duration||'-',scheduleLines(item).join('\n'),price(amount(item.price)),item.qty||'-']
      : [item.qty||'-',price(amount(item.price))];
    return [String(i+1),item.name||'-',...details,price(lineTotal(item))];
  });
  const stamp = `<w:p><w:pPr><w:keepNext/><w:spacing w:after="0"/></w:pPr>${signature}</w:p>`;
  const bold = {bold:true};
  let body;
  if (quote) {
    const heading = approvalHeading(doc.client);
    measure.font = '12px Calibri';
    const clientScale = Math.max(1,Math.min(100,Math.floor(44000/measure.measureText(doc.client||'-').width)));
    body = [
      p('Batam, '+day,{before:5,after:3}),p('Quot. No: '+(doc.number||'-'),{after:14}),
      p('To:   '+(doc.clientContact||'-')),p(doc.client||'-',{indent:23,scale:clientScale}),
      p('QUOTATION',{center:true,bold:true,size:17,before:8,after:12}),
      p('PT. Rainusa Companies is the IT Solutions, Training and Testing Center in Batam also recognized as Person VUE, Certiport and CompTIA Authorized Training Partner.',{after:6}),
      p('We hereby to offering you program IT Training as the listed below will make you more valuable to your current organization.',{after:18}),
      table([22,136,57,92,72,48,76],[['No','Program Training','Duration','Date & Time','Price','Qty','Total'],...rows],rows.length===1?54:26),
      p('Term and Condition of Training:',{before:7,after:4,bold:true,next:true}),
      ...defaultTerms.map((_,i)=>p((i+1)+'.  '+(doc['term'+i]||'-'),{after:termSpacing.gap,lineHeight:termSpacing.line})),
      p(clarification),
      p('PT. RAINUSA INDONESIA',{page:headingOnApproval,before:headingOnApproval?0:22,size:14,bold:true,next:true}),
      p('Training Centre & Certification',{italic:true,bold:true,next:headingOnApproval,after:headingOnApproval?14:0}),
      p('Name                 :    John Friadi',{page:!headingOnApproval,next:true,after:7}),p('Title                    :    Business Manager',{after:7,next:true}),
      p('Date                   :    '+day,{next:true}),'<w:p><w:pPr><w:pBdr><w:bottom w:val="double" w:sz="5" w:space="2"/></w:pBdr></w:pPr><w:r><w:rPr><w:position w:val="60"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">Sign Stempel/cap  :  </w:t></w:r>'+signature+'</w:p>',
      ...heading.lines.map((line,i)=>p(line,{
        center:true,bold:true,indent:7,right:19,scale:i===0?100:Math.max(1,heading.scale),
        lineHeight:14,after:heading.lines.length===1?14:0,next:true
      })),
      ...['Name                 :    '+doc.approver,'Title                    :    '+doc.job,'Date                   :    '+(doc.approved?formatDate(doc.approved):''),'Sign                    :','Stempel/cap     :'].map(line=>p(line,{after:7})),
      p('List Participant / Trainee',{bold:true,center:true,next:true}),
      table([31,199,127,125],[['No','Participant / Trainee Name','Designation','Department'],...Array.from({length:participantCount(doc)},(_,i)=>[String(i+1),...participantKeys.map(k=>doc[k+i]||'')])],22.45,true,false),
      p('If it has been signed, please scan the training participant list / send it back to us via email'),
      p('john@rainusa.com or (WA) 0812-7040-689',bold)
    ].join('');
  } else {
    const complete = rows.length && doc.items.every(item=>item.price && item.qty);
    const total = totals(doc).total;
    body = [
      p('INVOICE',{size:17,bold:true,center:true,before:14,after:22}),
      table([38,254,82,121],[['To :',doc.clientContact,'Invoice',doc.number],[' ',doc.client,'Invoice Date',day],[' ',' ','PO. Ref. No',doc.reference],[' ',' ','PR. Ref. No',doc.pr]],15,false),
      p('',{after:20}),
      table([42,189,56,105,103],[['No','Description','Qty','Amount','Total'],...rows],Math.max(20,Math.floor(146/rows.length)),true,true,{
        price:complete?'Rp. '+number(total)+',-':'-',words:complete?saidTotal(total):'(Said: -)'
      }),
      p('All payment shall be made by crossed cheque or TT in favour of PT. Rainusa Indonesia.',{italic:true,before:14}),
      p('Bank Mandiri Acct No. 109-00-1350189-5 (IDR).',{bold:true,italic:true}),
      p('NPWP: 03.169.745.1-215.000',{bold:true,italic:true}),
      p('PT. RAINUSA INDONESIA',{before:29,next:true}),p('IT Solutions, Training & Certification',{italic:true,next:true,after:8}),
      stamp,p('John Friadi',{before:16,bold:true})
    ].join('');
  }
  const margins = quote ? 'w:left="1320" w:right="800" w:bottom="2640" w:footer="1380"' : 'w:left="1560" w:right="720" w:bottom="1900" w:footer="670"';
  files['word/document.xml'] = `<w:document ${namespaces}><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="header"/><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="2100" w:header="620" ${margins} w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return wordZip(files,await checksumModule);
}
