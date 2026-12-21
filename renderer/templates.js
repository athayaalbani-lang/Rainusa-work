'use strict';

// Atur nama, kode, kolom formulir, dan urutan bagian dokumen di sini.
const templates = {
  invoice: { name: 'Invoice', title: 'INVOICE', code: 'INV', icon: 'receipt', color: 'amber', description: 'Tagihan barang atau jasa dengan rincian biaya dan jatuh tempo.', items: true, fields: ['due', 'reference', 'payment'], recipient: 'Ditagihkan kepada' },
  quote: { name: 'Surat Penawaran', title: 'SURAT PENAWARAN', code: 'SPH', icon: 'mail', color: 'blue', description: 'Penawaran harga dengan daftar barang atau jasa dan masa berlaku.', items: true, fields: ['due', 'subject', 'opening', 'closing'], recipient: 'Ditujukan kepada' },
  delivery: { name: 'Surat Jalan', title: 'SURAT JALAN', code: 'SJ', icon: 'truck', color: 'orange', description: 'Daftar barang yang dikirim beserta tujuan dan tanda terima.', items: true, quantityOnly: true, fields: ['reference', 'courier'], recipient: 'Dikirim kepada' },
  letter: { name: 'Surat Umum', title: 'SURAT', code: 'SU', icon: 'file', color: 'purple', description: 'Surat resmi untuk korespondensi dengan isi yang dapat diedit.', items: false, fields: ['subject', 'opening', 'closing'], recipient: 'Ditujukan kepada' },
};

const fields = {
  due: { label: 'Jatuh tempo', type: 'date' },
  reference: { label: 'Nomor referensi', placeholder: 'Nomor PO / kontrak' },
  payment: { label: 'Informasi pembayaran', multiline: true, placeholder: 'Bank, nomor rekening, dan nama pemilik rekening' },
  subject: { label: 'Perihal', placeholder: 'Judul atau perihal surat' },
  opening: { label: 'Isi surat', multiline: true, placeholder: 'Tulis isi atau pembuka surat' },
  closing: { label: 'Penutup', multiline: true, placeholder: 'Tulis penutup surat' },
  courier: { label: 'Pengirim / kurir', placeholder: 'Nama kurir atau nomor kendaraan' },
};

const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const number = value => numberFormat.format(value);
const money = value => `Rp${number(value)}`;
const formatDate = value => value && !Number.isNaN(Date.parse(`${value}T12:00:00`)) ? dateFormat.format(new Date(`${value}T12:00:00`)) : '—';
const amount = value => {
  const parsed = Number(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};
const percent = value => Math.min(100, amount(value));
const rupiah = value => Math.round(value * 100) / 100;
const lineTotal = item => rupiah(amount(item.qty) * amount(item.price));

function totals(doc) {
  const subtotal = rupiah(doc.items.reduce((sum, item) => sum + lineTotal(item), 0));
  const discount = rupiah(subtotal * percent(doc.discount) / 100);
  const tax = rupiah((subtotal - discount) * percent(doc.tax) / 100);
  return { subtotal, discount, tax, total: rupiah(subtotal - discount + tax) };
}

// Struktur yang sama dipakai oleh pratinjau, cetak PDF, dan ekspor Word.
function documentContent(doc, company) {
  if (isLetterForm(doc)) return {form:doc};
  const template = templates[doc.type];
  const extra = key => template.fields.includes(key) ? doc[key] : '';
  const sums = totals(doc);
  return {
    company: company.name || 'PT Rainusa',
    contact: [company.address, [company.email, company.phone].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
    title: template.title,
    number: doc.number,
    recipientLabel: template.recipient,
    recipient: doc.client || 'Nama penerima',
    recipientDetails: [doc.address, doc.clientContact].filter(Boolean).join('\n'),
    meta: [['Tanggal', formatDate(doc.date)], ...(extra('due') ? [[doc.type === 'quote' ? 'Berlaku sampai' : 'Jatuh tempo', formatDate(doc.due)]] : []), ...(extra('reference') ? [['Referensi', doc.reference]] : []), ...(extra('courier') ? [['Pengirim', doc.courier]] : [])],
    subject: extra('subject'),
    opening: extra('opening'),
    headers: template.items ? (template.quantityOnly ? ['No.', 'Deskripsi', 'Jumlah', 'Satuan'] : ['No.', 'Deskripsi', 'Jumlah', 'Harga satuan', 'Total']) : [],
    rows: template.items ? doc.items.map((item, index) => {
      const quantity = number(amount(item.qty));
      const base = [String(index + 1), item.name || '—'];
      return template.quantityOnly ? [...base, quantity, item.unit || '—'] : [...base, [quantity, item.unit].filter(Boolean).join(' '), money(amount(item.price)), money(lineTotal(item))];
    }) : [],
    sums: template.items && !template.quantityOnly ? [['Subtotal', money(sums.subtotal)], ...(sums.discount ? [[`Diskon (${number(percent(doc.discount))}%)`, `−${money(sums.discount)}`]] : []), ...(sums.tax ? [[`Pajak (${number(percent(doc.tax))}%)`, money(sums.tax)]] : []), ['Total', money(sums.total)]] : [],
    notes: doc.notes,
    payment: extra('payment'),
    closing: extra('closing'),
    signature: doc.signature,
    role: doc.role,
    acknowledgement: doc.type === 'delivery',
  };
}
