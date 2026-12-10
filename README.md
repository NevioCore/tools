# NevioCore Tools

Free little tools that run **entirely in your browser**. No account, no upload, no ads.
Kostenlose kleine Werkzeuge, die **komplett im Browser** laufen. Kein Konto, kein Upload, keine Werbung.

**Live:** https://neviocore.github.io/tools/

| Tool | What it does |
| --- | --- |
| [E-Rechnung lesen / Read an e-invoice](https://neviocore.github.io/tools/e-rechnung-viewer/) | Shows XRechnung (UBL + CII) and ZUGFeRD/Factur-X PDF invoices as a readable invoice, with arithmetic checks, IBAN checksum, print view and CSV export of line items. DE/EN. |
| [SkillCheck](https://neviocore.github.io/tools/skillcheck/) | Lints `SKILL.md`, `CLAUDE.md` and `AGENTS.md` files for AI agents. |

The e-invoice viewer is a reading aid, not a legal validation. For formal validation use the official KoSIT validator.
It was tested against the 148 sample invoices of the KoSIT XRechnung test suite and python-drafthorse.
The sample invoice in `e-rechnung-viewer/beispiel-xrechnung.xml` is fictitious.

## Run locally

```bash
python3 -m http.server 8765   # open http://localhost:8765
npm i --no-save @xmldom/xmldom && node --test tests/*.test.mjs skillcheck/tests/*.mjs
```

## Support

If a tool saves you time: [buy me a coffee on Ko-fi](https://ko-fi.com/neviocore).
Ideas and bugs: open an issue.

Built by [NevioCore](https://github.com/NevioCore) with help from an AI coding assistant. MIT license.
