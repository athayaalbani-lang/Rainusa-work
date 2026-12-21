'use strict';

const wordEncoder = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

// OOXML uses a ZIP package. Stored entries avoid any runtime dependencies.
function wordZip(files) {
  const local = [];
  const central = [];
  let offset = 0;
  let centralSize = 0;
  for (const [path, source] of Object.entries(files)) {
    const name = wordEncoder.encode(path);
    const data = source instanceof Uint8Array ? source : wordEncoder.encode(source);
    let crc = 0xffffffff;
    for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
    crc ^= 0xffffffff;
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
