// E-Rechnung lesen: XRechnung (UBL + CII) und ZUGFeRD/Factur-X.
// Läuft komplett im Browser. Keine Daten verlassen das Gerät.
// Kein Ersatz für den offiziellen KoSIT-Validator: nur Anzeige + Plausibilitätschecks.

const kids = (el, name) => (el ? [...el.childNodes].filter((n) => n.nodeType === 1 && n.localName === name) : []);
const first = (el, path) => {
  let cur = el;
  for (const part of path.split('/')) {
    if (!cur) return null;
    cur = kids(cur, part)[0] || null;
  }
  return cur;
};
const all = (el, path) => {
  const parts = path.split('/');
  const last = parts.pop();
  const parent = parts.length ? first(el, parts.join('/')) : el;
  return kids(parent, last);
};
const txt = (el, path) => {
  const n = path ? first(el, path) : el;
  return n ? n.textContent.trim() : '';
};
const attr = (el, path, a) => {
  const n = first(el, path);
  return n ? n.getAttribute(a) || '' : '';
};

// CII-Datum 102 = JJJJMMTT -> JJJJ-MM-TT
const ciiDate = (s) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s);

function ublParty(p) {
  if (!p) return {};
  return {
    name: txt(p, 'PartyLegalEntity/RegistrationName') || txt(p, 'PartyName/Name'),
    street: [txt(p, 'PostalAddress/StreetName'), txt(p, 'PostalAddress/AdditionalStreetName')].filter(Boolean).join(', '),
    zip: txt(p, 'PostalAddress/PostalZone'),
    city: txt(p, 'PostalAddress/CityName'),
    country: txt(p, 'PostalAddress/Country/IdentificationCode'),
    vatId: all(p, 'PartyTaxScheme').map((t) => txt(t, 'CompanyID')).filter(Boolean).join(' / '),
    contact: txt(p, 'Contact/Name'),
    phone: txt(p, 'Contact/Telephone'),
    email: txt(p, 'Contact/ElectronicMail') || txt(p, 'EndpointID'),
  };
}

function ciiParty(p) {
  if (!p) return {};
  return {
    name: txt(p, 'Name'),
    street: [txt(p, 'PostalTradeAddress/LineOne'), txt(p, 'PostalTradeAddress/LineTwo')].filter(Boolean).join(', '),
    zip: txt(p, 'PostalTradeAddress/PostcodeCode'),
    city: txt(p, 'PostalTradeAddress/CityName'),
    country: txt(p, 'PostalTradeAddress/CountryID'),
    vatId: all(p, 'SpecifiedTaxRegistration').map((t) => txt(t, 'ID')).filter(Boolean).join(' / '),
    contact: txt(p, 'DefinedTradeContact/PersonName'),
    phone: txt(p, 'DefinedTradeContact/TelephoneUniversalCommunication/CompleteNumber'),
    email: txt(p, 'DefinedTradeContact/EmailURIUniversalCommunication/URIID') || txt(p, 'URIUniversalCommunication/URIID'),
  };
}

function parseUbl(root) {
  const credit = root.localName === 'CreditNote';
  const lm = first(root, 'LegalMonetaryTotal');
  const taxTotal = all(root, 'TaxTotal').find((t) => kids(t, 'TaxSubtotal').length) || first(root, 'TaxTotal');
  const pm = first(root, 'PaymentMeans');
  return {
    syntax: credit ? 'UBL CreditNote' : 'UBL Invoice',
    customization: txt(root, 'CustomizationID'),
    number: txt(root, 'ID'),
    typeCode: txt(root, credit ? 'CreditNoteTypeCode' : 'InvoiceTypeCode'),
    issueDate: txt(root, 'IssueDate'),
    dueDate: txt(root, 'DueDate') || txt(root, 'PaymentMeans/PaymentDueDate'),
    deliveryDate: txt(root, 'Delivery/ActualDeliveryDate'),
    currency: txt(root, 'DocumentCurrencyCode'),
    buyerReference: txt(root, 'BuyerReference'),
    orderReference: txt(root, 'OrderReference/ID'),
    notes: all(root, 'Note').map((n) => txt(n)).filter(Boolean),
    seller: ublParty(first(root, 'AccountingSupplierParty/Party')),
    buyer: ublParty(first(root, 'AccountingCustomerParty/Party')),
    payment: {
      code: txt(pm, 'PaymentMeansCode'),
      iban: txt(pm, 'PayeeFinancialAccount/ID'),
      accountName: txt(pm, 'PayeeFinancialAccount/Name'),
      bic: txt(pm, 'PayeeFinancialAccount/FinancialInstitutionBranch/ID'),
      reference: txt(pm, 'PaymentID'),
      terms: all(root, 'PaymentTerms').map((t) => txt(t, 'Note')).filter(Boolean).join(' '),
    },
    lines: all(root, credit ? 'CreditNoteLine' : 'InvoiceLine').map((l) => ({
      id: txt(l, 'ID'),
      name: txt(l, 'Item/Name'),
      description: txt(l, 'Item/Description'),
      quantity: txt(l, credit ? 'CreditedQuantity' : 'InvoicedQuantity'),
      unit: attr(l, credit ? 'CreditedQuantity' : 'InvoicedQuantity', 'unitCode'),
      price: txt(l, 'Price/PriceAmount'),
      net: txt(l, 'LineExtensionAmount'),
      vat: txt(l, 'Item/ClassifiedTaxCategory/Percent'),
    })),
    taxes: kids(taxTotal, 'TaxSubtotal').map((s) => ({
      category: txt(s, 'TaxCategory/ID'),
      percent: txt(s, 'TaxCategory/Percent'),
      base: txt(s, 'TaxableAmount'),
      amount: txt(s, 'TaxAmount'),
    })),
    totals: {
      lines: txt(lm, 'LineExtensionAmount'),
      allowances: txt(lm, 'AllowanceTotalAmount'),
      charges: txt(lm, 'ChargeTotalAmount'),
      net: txt(lm, 'TaxExclusiveAmount'),
      vat: txt(taxTotal, 'TaxAmount'),
      gross: txt(lm, 'TaxInclusiveAmount'),
      prepaid: txt(lm, 'PrepaidAmount'),
      payable: txt(lm, 'PayableAmount'),
    },
  };
}

function parseCii(root) {
  const doc = first(root, 'ExchangedDocument');
  const tx = first(root, 'SupplyChainTradeTransaction');
  const ag = first(tx, 'ApplicableHeaderTradeAgreement');
  const st = first(tx, 'ApplicableHeaderTradeSettlement');
  const sum = first(st, 'SpecifiedTradeSettlementHeaderMonetarySummation');
  const pm = first(st, 'SpecifiedTradeSettlementPaymentMeans');
  const currency = txt(st, 'InvoiceCurrencyCode');
  // TaxTotalAmount kann zweimal vorkommen (Rechnungs- und Buchungswährung)
  const vatNodes = kids(sum, 'TaxTotalAmount');
  const vatNode = vatNodes.find((n) => !n.getAttribute('currencyID') || n.getAttribute('currencyID') === currency) || vatNodes[0];
  return {
    syntax: 'UN/CEFACT CII',
    customization: txt(root, 'ExchangedDocumentContext/GuidelineSpecifiedDocumentContextParameter/ID'),
    number: txt(doc, 'ID'),
    typeCode: txt(doc, 'TypeCode'),
    issueDate: ciiDate(txt(doc, 'IssueDateTime/DateTimeString')),
    dueDate: ciiDate(txt(st, 'SpecifiedTradePaymentTerms/DueDateDateTime/DateTimeString')),
    deliveryDate: ciiDate(txt(tx, 'ApplicableHeaderTradeDelivery/ActualDeliverySupplyChainEvent/OccurrenceDateTime/DateTimeString')),
    currency,
    buyerReference: txt(ag, 'BuyerReference'),
    orderReference: txt(ag, 'BuyerOrderReferencedDocument/IssuerAssignedID'),
    notes: all(doc, 'IncludedNote').map((n) => txt(n, 'Content')).filter(Boolean),
    seller: ciiParty(first(ag, 'SellerTradeParty')),
    buyer: ciiParty(first(ag, 'BuyerTradeParty')),
    payment: {
      code: txt(pm, 'TypeCode'),
      iban: txt(pm, 'PayeePartyCreditorFinancialAccount/IBANID'),
      accountName: txt(pm, 'PayeePartyCreditorFinancialAccount/AccountName'),
      bic: txt(pm, 'PayeeSpecifiedCreditorFinancialInstitution/BICID'),
      reference: txt(st, 'PaymentReference'),
      terms: all(st, 'SpecifiedTradePaymentTerms').map((t) => txt(t, 'Description')).filter(Boolean).join(' '),
    },
    lines: all(tx, 'IncludedSupplyChainTradeLineItem').map((l) => ({
      id: txt(l, 'AssociatedDocumentLineDocument/LineID'),
      name: txt(l, 'SpecifiedTradeProduct/Name'),
      description: txt(l, 'SpecifiedTradeProduct/Description'),
      quantity: txt(l, 'SpecifiedLineTradeDelivery/BilledQuantity'),
      unit: attr(l, 'SpecifiedLineTradeDelivery/BilledQuantity', 'unitCode'),
      price: txt(l, 'SpecifiedLineTradeAgreement/NetPriceProductTradePrice/ChargeAmount'),
      net: txt(l, 'SpecifiedLineTradeSettlement/SpecifiedTradeSettlementLineMonetarySummation/LineTotalAmount'),
      vat: txt(l, 'SpecifiedLineTradeSettlement/ApplicableTradeTax/RateApplicablePercent'),
    })),
    taxes: all(st, 'ApplicableTradeTax').map((t) => ({
      category: txt(t, 'CategoryCode'),
      percent: txt(t, 'RateApplicablePercent'),
      base: txt(t, 'BasisAmount'),
      amount: txt(t, 'CalculatedAmount'),
    })),
    totals: {
      lines: txt(sum, 'LineTotalAmount'),
      allowances: txt(sum, 'AllowanceTotalAmount'),
      charges: txt(sum, 'ChargeTotalAmount'),
      net: txt(sum, 'TaxBasisTotalAmount'),
      vat: vatNode ? vatNode.textContent.trim() : '',
      gross: txt(sum, 'GrandTotalAmount'),
      prepaid: txt(sum, 'TotalPrepaidAmount'),
      payable: txt(sum, 'DuePayableAmount'),
    },
  };
}

export function ibanValid(iban) {
  const s = (iban || '').replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const r = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of r) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

const num = (s) => (s === '' || s == null ? null : Number(s));
const near = (a, b) => Math.abs(a - b) < 0.011;

// Plausibilitätschecks: Hinweise, keine rechtliche Prüfung.
export function checks(inv) {
  const out = [];
  const add = (level, key, detail = '') => out.push({ level, key, detail });
  if (!inv.number) add('error', 'noNumber');
  if (!inv.issueDate) add('error', 'noDate');
  if (!inv.seller.name) add('error', 'noSeller');
  if (!inv.seller.vatId) add('warn', 'noVatId');
  if (/xrechnung/i.test(inv.customization) && !inv.buyerReference) add('error', 'noLeitweg');
  const lineSum = inv.lines.reduce((s, l) => s + (num(l.net) || 0), 0);
  const tl = num(inv.totals.lines);
  if (inv.lines.length && tl != null) {
    if (near(lineSum, tl)) add('ok', 'lineSumOk');
    else add('error', 'lineSumBad', `${lineSum.toFixed(2)} ≠ ${tl.toFixed(2)}`);
  }
  const n = num(inv.totals.net);
  const v = num(inv.totals.vat);
  const g = num(inv.totals.gross);
  if (n != null && v != null && g != null) {
    if (near(n + v, g)) add('ok', 'grossOk');
    else add('error', 'grossBad', `${n.toFixed(2)} + ${v.toFixed(2)} ≠ ${g.toFixed(2)}`);
  }
  if (inv.taxes.length && v != null) {
    const ts = inv.taxes.reduce((s, t) => s + (num(t.amount) || 0), 0);
    if (!near(ts, v)) add('warn', 'taxSumBad', `${ts.toFixed(2)} ≠ ${v.toFixed(2)}`);
  }
  if (inv.payment.iban) {
    if (ibanValid(inv.payment.iban)) add('ok', 'ibanOk');
    else add('error', 'ibanBad', inv.payment.iban);
  }
  if (inv.dueDate && inv.issueDate && inv.dueDate < inv.issueDate) add('warn', 'dueBeforeIssue');
  return out;
}

export function parseInvoiceXml(xml, DOMParserImpl = globalThis.DOMParser) {
  const dom = new DOMParserImpl().parseFromString(xml, 'application/xml');
  const root = dom.documentElement;
  if (!root || root.localName === 'parsererror' || dom.getElementsByTagName('parsererror').length) {
    throw new Error('XML_INVALID');
  }
  let inv;
  if (root.localName === 'Invoice' || root.localName === 'CreditNote') inv = parseUbl(root);
  else if (root.localName === 'CrossIndustryInvoice') inv = parseCii(root);
  else throw new Error('NOT_EINVOICE');
  inv.checks = checks(inv);
  return inv;
}

// ZUGFeRD/Factur-X: eingebettete XML aus der PDF holen.
// Geht alle Streams durch, entpackt Flate-Streams und sucht nach CrossIndustryInvoice.
async function inflate(bytes) {
  for (const fmt of ['deflate', 'deflate-raw']) {
    try {
      const ds = new DecompressionStream(fmt);
      const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
      return new Uint8Array(await out.arrayBuffer());
    } catch {
      /* nächstes Format */
    }
  }
  return null;
}

export async function extractXmlFromPdf(buffer) {
  const bytes = new Uint8Array(buffer);
  const latin = new TextDecoder('latin1').decode(bytes);
  const dec = new TextDecoder('utf-8');
  const re = /(?<!end)stream\r?\n/g;
  let m;
  while ((m = re.exec(latin))) {
    const start = m.index + m[0].length;
    const end = latin.indexOf('endstream', start);
    if (end < 0) break;
    const dictStart = latin.lastIndexOf('<<', m.index);
    const dict = latin.slice(Math.max(0, dictStart - 200), m.index);
    let stop = end;
    const len = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(latin.slice(dictStart, m.index));
    if (len && start + Number(len[1]) <= end) stop = start + Number(len[1]);
    else while (stop > start && (bytes[stop - 1] === 10 || bytes[stop - 1] === 13)) stop--;
    const raw = bytes.subarray(start, stop);
    let data = raw;
    if (/FlateDecode/.test(dict)) data = (await inflate(raw)) || raw;
    const head = dec.decode(data.subarray(0, 65536));
    if (/CrossIndustryInvoice|<(\w+:)?Invoice[\s>]/.test(head)) {
      return dec.decode(data).replace(/^﻿/, '').trim();
    }
    re.lastIndex = end + 9;
  }
  return null;
}
