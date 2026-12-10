// node --test tests/*.test.mjs  (braucht: npm i --no-save @xmldom/xmldom)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import { parseInvoiceXml, extractXmlFromPdf, ibanValid } from '../e-rechnung-viewer/parse.js';

const demo = fs.readFileSync(new URL('../e-rechnung-viewer/beispiel-xrechnung.xml', import.meta.url), 'utf8');

test('Beispiel-XRechnung (UBL) wird gelesen', () => {
  const inv = parseInvoiceXml(demo, DOMParser);
  assert.equal(inv.number, 'RE-2026-0142');
  assert.equal(inv.seller.name, 'Muster Handwerk GmbH');
  assert.equal(inv.lines.length, 2);
  assert.equal(inv.totals.payable, '952.00');
  assert.ok(!inv.checks.some((c) => c.level === 'error'));
});

test('Rechenfehler wird erkannt', () => {
  const inv = parseInvoiceXml(demo.replace('<cbc:PayableAmount currencyID="EUR">952.00', '<cbc:PayableAmount currencyID="EUR">952.00').replace('TaxInclusiveAmount currencyID="EUR">952.00', 'TaxInclusiveAmount currencyID="EUR">999.00'), DOMParser);
  assert.ok(inv.checks.some((c) => c.key === 'grossBad'));
});

test('IBAN-Prüfziffer', () => {
  assert.equal(ibanValid('DE89 3704 0044 0532 0130 00'), true);
  assert.equal(ibanValid('DE12123456781234567890'), false);
});

test('CII aus ZUGFeRD-PDF (Flate) wird gefunden', async () => {
  const cii = `<?xml version="1.0"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"><rsm:ExchangedDocument><ram:ID>Z-1</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">20261201</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument><rsm:SupplyChainTradeTransaction><ram:ApplicableHeaderTradeAgreement><ram:SellerTradeParty><ram:Name>A GmbH</ram:Name></ram:SellerTradeParty></ram:ApplicableHeaderTradeAgreement><ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode></ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`;
  const zlib = await import('node:zlib');
  const z = zlib.deflateSync(Buffer.from(cii));
  const pdf = Buffer.concat([Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /EmbeddedFile /Filter /FlateDecode /Length ${z.length} >>\nstream\n`), z, Buffer.from('\nendstream\nendobj\n%%EOF')]);
  const xml = await extractXmlFromPdf(pdf);
  const inv = parseInvoiceXml(xml, DOMParser);
  assert.equal(inv.number, 'Z-1');
  assert.equal(inv.issueDate, '2026-12-01');
});
