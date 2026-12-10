import { parseInvoiceXml, extractXmlFromPdf } from './parse.js';
import { setupLang, t, onLang } from '../i18n.js';

const STR = {
  de: {
    title: 'E-Rechnung lesen',
    lead: 'XRechnung (XML) oder ZUGFeRD/Factur-X (PDF) hier reinziehen. Du siehst sofort eine lesbare Rechnung mit Plausibilitätscheck. Nichts wird hochgeladen.',
    drop: 'Datei hierher ziehen oder klicken',
    dropHint: '.xml (XRechnung UBL/CII) oder .pdf (ZUGFeRD/Factur-X)',
    demo: 'Beispielrechnung ansehen',
    whyTitle: 'Wozu?',
    why: 'Seit 2025 müssen Firmen in Deutschland E-Rechnungen empfangen können. Eine XRechnung ist aber nur XML, ohne Programm nicht lesbar. Dieses Werkzeug zeigt sie als normale Rechnung an, mit Druckansicht und CSV-Export der Positionen.',
    disclaimer: 'Hinweis: Das ist eine Lesehilfe mit einfachen Rechenchecks, keine rechtliche oder steuerliche Prüfung. Für die formale Prüfung gibt es den offiziellen KoSIT-Validator.',
    free: 'Kostenlos und Open Source.',
    donate: 'Kaffee spendieren ☕',
    kit: 'E-Rechnung Starter-Paket (Leitfaden + Excel-Werkzeug)',
    invoice: 'Rechnung', creditNote: 'Gutschrift', seller: 'Verkäufer', buyer: 'Käufer',
    number: 'Nummer', date: 'Datum', due: 'Fällig', delivery: 'Leistung', leitweg: 'Käuferreferenz / Leitweg-ID', order: 'Bestellung',
    pos: 'Pos.', item: 'Artikel', qty: 'Menge', price: 'Einzelpreis', net: 'Netto', vat: 'USt.',
    sumLines: 'Summe Positionen', allowances: 'Nachlässe', charges: 'Zuschläge', sumNet: 'Netto gesamt', sumVat: 'Umsatzsteuer', gross: 'Brutto', prepaid: 'Bereits bezahlt', payable: 'Zu zahlen',
    payment: 'Zahlung', terms: 'Bedingungen', reference: 'Verwendungszweck', notes: 'Hinweise', checksTitle: 'Plausibilitätscheck',
    print: 'Drucken / als PDF', csv: 'Positionen als CSV', vatId: 'USt-IdNr.',
    noNumber: 'Rechnungsnummer fehlt', noDate: 'Rechnungsdatum fehlt', noSeller: 'Verkäufername fehlt', noVatId: 'Keine USt-IdNr./Steuernummer beim Verkäufer',
    noLeitweg: 'XRechnung ohne Käuferreferenz (Leitweg-ID)', lineSumOk: 'Positionen ergeben die Summe', lineSumBad: 'Positionen ergeben NICHT die Summe',
    grossOk: 'Netto + USt. = Brutto', grossBad: 'Netto + USt. ergibt NICHT Brutto', taxSumBad: 'Steueraufschlüsselung passt nicht zur USt.-Summe',
    ibanOk: 'IBAN-Prüfziffer stimmt', ibanBad: 'IBAN-Prüfziffer falsch – vor Zahlung prüfen!', dueBeforeIssue: 'Fälligkeit liegt vor dem Rechnungsdatum',
    XML_INVALID: 'Die Datei ist kein gültiges XML.', NOT_EINVOICE: 'Das ist keine XRechnung/ZUGFeRD-Rechnung (UBL oder CII).', NO_XML_IN_PDF: 'In dieser PDF wurde keine eingebettete E-Rechnung gefunden. Normale PDF-Rechnungen sind keine E-Rechnung.',
  },
  en: {
    title: 'Read an e-invoice',
    lead: 'Drop an XRechnung (XML) or ZUGFeRD/Factur-X (PDF) file here. You get a readable invoice with plausibility checks right away. Nothing is uploaded.',
    drop: 'Drop file here or click',
    dropHint: '.xml (XRechnung UBL/CII) or .pdf (ZUGFeRD/Factur-X)',
    demo: 'Show a sample invoice',
    whyTitle: 'Why?',
    why: 'Since 2025, businesses in Germany must be able to receive e-invoices. An XRechnung is plain XML and unreadable without software. This tool shows it as a normal invoice, with a print view and CSV export of the line items.',
    disclaimer: 'Note: this is a reading aid with simple arithmetic checks, not a legal or tax validation. For formal validation use the official KoSIT validator.',
    free: 'Free and open source.',
    donate: 'Buy me a coffee ☕',
    kit: 'E-invoice starter kit (German guide + Excel tool)',
    invoice: 'Invoice', creditNote: 'Credit note', seller: 'Seller', buyer: 'Buyer',
    number: 'Number', date: 'Date', due: 'Due', delivery: 'Delivery', leitweg: 'Buyer reference / Leitweg-ID', order: 'Order',
    pos: 'No.', item: 'Item', qty: 'Qty', price: 'Unit price', net: 'Net', vat: 'VAT',
    sumLines: 'Sum of lines', allowances: 'Allowances', charges: 'Charges', sumNet: 'Total net', sumVat: 'VAT', gross: 'Gross', prepaid: 'Prepaid', payable: 'Amount due',
    payment: 'Payment', terms: 'Terms', reference: 'Reference', notes: 'Notes', checksTitle: 'Plausibility check',
    print: 'Print / save as PDF', csv: 'Line items as CSV', vatId: 'VAT ID',
    noNumber: 'Invoice number missing', noDate: 'Invoice date missing', noSeller: 'Seller name missing', noVatId: 'No VAT ID / tax number for seller',
    noLeitweg: 'XRechnung without buyer reference (Leitweg-ID)', lineSumOk: 'Line items add up', lineSumBad: 'Line items do NOT add up',
    grossOk: 'Net + VAT = gross', grossBad: 'Net + VAT does NOT equal gross', taxSumBad: 'VAT breakdown does not match VAT total',
    ibanOk: 'IBAN checksum valid', ibanBad: 'IBAN checksum invalid – check before paying!', dueBeforeIssue: 'Due date is before invoice date',
    XML_INVALID: 'The file is not valid XML.', NOT_EINVOICE: 'This is not an XRechnung/ZUGFeRD invoice (UBL or CII).', NO_XML_IN_PDF: 'No embedded e-invoice found in this PDF. A normal PDF invoice is not an e-invoice.',
  },
};

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let current = [];
const UNITS = { HUR: 'h', H87: 'Stk.', C62: 'Stk.', XPP: 'Stk.', DAY: 'd', KGM: 'kg', MTR: 'm', LTR: 'l', MON: 'Mon.', LS: 'psch.', MIN: 'min', KMT: 'km', MTK: 'm²', TNE: 't', WEE: 'Wo.', ANN: 'J.' };
const unit = (u) => UNITS[u] || u;

function money(v, cur) {
  if (v === '' || v == null) return '';
  const n = Number(v);
  if (Number.isNaN(n)) return esc(v);
  try {
    return n.toLocaleString(t('_locale'), { style: 'currency', currency: cur || 'EUR' });
  } catch {
    return `${n.toFixed(2)} ${esc(cur)}`;
  }
}

function party(title, p) {
  const lines = [p.name, p.street, [p.zip, p.city].filter(Boolean).join(' '), p.country, p.vatId && `${t('vatId')}: ${p.vatId}`, p.contact, p.phone, p.email].filter(Boolean);
  return `<div class="party"><h3>${esc(title)}</h3>${lines.map((l) => `<div>${esc(l)}</div>`).join('')}</div>`;
}

function render(inv, fileName) {
  const c = inv.currency;
  const isCredit = /CreditNote/.test(inv.syntax) || inv.typeCode === '381';
  const meta = [
    ['number', inv.number], ['date', inv.issueDate], ['due', inv.dueDate], ['delivery', inv.deliveryDate],
    ['leitweg', inv.buyerReference], ['order', inv.orderReference],
  ].filter(([, v]) => v);
  const totals = [
    ['sumLines', inv.totals.lines], ['allowances', inv.totals.allowances], ['charges', inv.totals.charges],
    ['sumNet', inv.totals.net], ['sumVat', inv.totals.vat], ['gross', inv.totals.gross],
    ['prepaid', inv.totals.prepaid], ['payable', inv.totals.payable],
  ].filter(([, v]) => v !== '' && v != null);
  const pay = inv.payment;
  const icon = { ok: '✓', warn: '!', error: '✗' };
  return `
  <article class="inv">
    <div class="inv-head">
      <div><h2>${esc(t(isCredit ? 'creditNote' : 'invoice'))} ${esc(inv.number)}</h2>
      <div class="small">${esc(fileName)} · ${esc(inv.syntax)}${inv.customization ? ' · ' + esc(inv.customization) : ''}</div></div>
      <div class="actions no-print">
        <button type="button" data-act="print">${esc(t('print'))}</button>
        <button type="button" data-act="csv">${esc(t('csv'))}</button>
      </div>
    </div>
    <ul class="checks">${inv.checks.map((k) => `<li class="${k.level}"><b>${icon[k.level]}</b> ${esc(t(k.key))}${k.detail ? ` <span class="small">(${esc(k.detail)})</span>` : ''}</li>`).join('')}</ul>
    <div class="parties">${party(t('seller'), inv.seller)}${party(t('buyer'), inv.buyer)}</div>
    <dl class="meta">${meta.map(([k, v]) => `<div><dt>${esc(t(k))}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <div class="table-wrap"><table>
      <thead><tr><th>${t('pos')}</th><th>${t('item')}</th><th class="r">${t('qty')}</th><th class="r">${t('price')}</th><th class="r">${t('vat')}</th><th class="r">${t('net')}</th></tr></thead>
      <tbody>${inv.lines.map((l) => `<tr><td>${esc(l.id)}</td><td>${esc(l.name)}${l.description ? `<div class="small">${esc(l.description)}</div>` : ''}</td><td class="r">${esc(l.quantity)} ${esc(unit(l.unit))}</td><td class="r">${money(l.price, c)}</td><td class="r">${l.vat ? esc(l.vat) + ' %' : ''}</td><td class="r">${money(l.net, c)}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="bottom">
      <div>
        ${pay.iban || pay.terms ? `<h3>${t('payment')}</h3>` : ''}
        ${pay.accountName ? `<div>${esc(pay.accountName)}</div>` : ''}
        ${pay.iban ? `<div>IBAN ${esc(pay.iban)}${pay.bic ? ' · BIC ' + esc(pay.bic) : ''}</div>` : ''}
        ${pay.reference ? `<div>${t('reference')}: ${esc(pay.reference)}</div>` : ''}
        ${pay.terms ? `<div class="small">${t('terms')}: ${esc(pay.terms)}</div>` : ''}
        ${inv.notes.length ? `<h3>${t('notes')}</h3>${inv.notes.map((n) => `<p class="small pre">${esc(n)}</p>`).join('')}` : ''}
      </div>
      <table class="totals">${totals.map(([k, v]) => `<tr class="${k === 'payable' ? 'strong' : ''}"><td>${t(k)}</td><td class="r">${money(v, c)}</td></tr>`).join('')}
      ${inv.taxes.map((x) => `<tr class="small"><td>${t('vat')} ${esc(x.percent)} % (${esc(x.category)}) ${t('net')} ${money(x.base, c)}</td><td class="r">${money(x.amount, c)}</td></tr>`).join('')}</table>
    </div>
  </article>`;
}

function csvFor(inv) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Rechnung', 'Pos', 'Artikel', 'Beschreibung', 'Menge', 'Einheit', 'Einzelpreis', 'USt %', 'Netto', 'Waehrung']];
  inv.lines.forEach((l) => rows.push([inv.number, l.id, l.name, l.description, l.quantity, l.unit, l.price, l.vat, l.net, inv.currency]));
  return '﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n');
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function showAll() {
  $('#out').innerHTML = current.map(({ inv, name }, i) => `<div data-i="${i}">${render(inv, name)}</div>`).join('');
}

async function handle(files) {
  $('#error').hidden = true;
  current = [];
  const errors = [];
  for (const f of files) {
    try {
      let xml;
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        xml = await extractXmlFromPdf(await f.arrayBuffer());
        if (!xml) throw new Error('NO_XML_IN_PDF');
      } else {
        xml = await f.text();
      }
      current.push({ inv: parseInvoiceXml(xml), name: f.name });
    } catch (e) {
      errors.push(`${f.name}: ${t(e.message) || e.message}`);
    }
  }
  if (errors.length) {
    $('#error').textContent = errors.join('\n');
    $('#error').hidden = false;
  }
  showAll();
}

$('#file').addEventListener('change', (e) => handle([...e.target.files]));
const drop = $('#drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => handle([...e.dataTransfer.files]));
$('#out').addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  if (!act) return;
  const box = e.target.closest('[data-i]');
  const { inv } = current[Number(box.dataset.i)];
  if (act === 'print') {
    document.querySelectorAll('[data-i]').forEach((el) => el.classList.toggle('no-print', el !== box));
    window.print();
  }
  if (act === 'csv') download(`${inv.number || 'rechnung'}_positionen.csv`, csvFor(inv));
});
$('#demo').addEventListener('click', async () => {
  const res = await fetch('beispiel-xrechnung.xml');
  const file = new File([await res.text()], 'beispiel-xrechnung.xml', { type: 'application/xml' });
  handle([file]);
});

setupLang(STR);
onLang(() => current.length && showAll());
