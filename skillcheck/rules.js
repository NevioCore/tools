/* SkillCheck rules: plain data + small check functions. Add a rule by pushing an object to RULES.
   Rule: { id, severity: 'error'|'warning'|'tip', types: ['skill','claude','agents'] | null, penalty, check(ctx) -> [{line, message}] }
   ctx: { text, lines, type, fm (frontmatter or null), fmEnd, body, bodyStart, exists(path) } */
(function (root) {
  'use strict';

  function parseFrontmatter(lines) {
    if (!lines.length || lines[0].trim() !== '---') return null;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') {
        const data = {}, lineOf = {};
        let key = null;
        for (let j = 1; j < i; j++) {
          const m = lines[j].match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
          if (m) {
            key = m[1]; let v = m[2].trim();
            if (/^[>|][+-]?$/.test(v)) v = '';
            v = v.replace(/^(["'])(.*)\1$/, '$2');
            data[key] = v; lineOf[key] = j + 1;
          } else if (key && /^\s+\S/.test(lines[j])) {
            data[key] = (data[key] + ' ' + lines[j].trim()).trim();
          }
        }
        return { data, lineOf, end: i };
      }
    }
    return { data: {}, lineOf: {}, end: -1, unclosed: true };
  }

  function detectType(text, filename) {
    const f = (filename || '').toLowerCase();
    if (/skill\.md$/.test(f)) return 'skill';
    if (/claude\.md$/.test(f)) return 'claude';
    if (/agents\.md$/.test(f)) return 'agents';
    const lines = text.split(/\r?\n/);
    const fm = parseFrontmatter(lines);
    if (fm && fm.data.name !== undefined && fm.data.description !== undefined) return 'skill';
    if (/claude code|claude\.md|\/init\b/i.test(text)) return 'claude';
    return 'agents';
  }

  const TRIGGER_RE = /\b(use (this )?(skill )?(when|if|for)|when (the )?(user|you)|whenever|trigger(s|ed)? (on|when)|use when|if the user|invoke when|should be used)\b/i;
  const SECRET_PATTERNS = [
    [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/, 'API key (sk-...)'],
    [/\bghp_[A-Za-z0-9]{30,}/, 'GitHub token (ghp_...)'],
    [/\bgithub_pat_[A-Za-z0-9_]{40,}/, 'GitHub fine-grained token'],
    [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key (AKIA...)'],
    [/\bAIza[0-9A-Za-z_-]{35}\b/, 'Google API key'],
    [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
    [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, 'Private key block']
  ];

  const RULES = [
    { id: 'fm-missing', severity: 'error', types: ['skill'], penalty: 25,
      check: c => c.fm && !c.fm.unclosed ? [] : [{ line: 1, message: c.fm ? 'Frontmatter is not closed with a second "---".' : 'Missing YAML frontmatter (--- name / description ---) at the top of SKILL.md.' }] },
    { id: 'name-missing', severity: 'error', types: ['skill'], penalty: 15,
      check: c => c.fm && !c.fm.unclosed && !c.fm.data.name ? [{ line: 1, message: 'Frontmatter has no "name".' }] : [] },
    { id: 'name-format', severity: 'error', types: ['skill'], penalty: 12,
      check: c => {
        const n = c.fm && c.fm.data.name; if (!n) return [];
        const out = [], line = c.fm.lineOf.name;
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n)) out.push({ line, message: `name "${n}" must be kebab-case (lowercase letters, digits, single hyphens).` });
        if (n.length > 64) out.push({ line, message: `name is ${n.length} chars; max is 64.` });
        if (/claude|anthropic/i.test(n)) out.push({ line, message: 'name must not contain "claude" or "anthropic".' });
        return out;
      } },
    { id: 'desc-missing', severity: 'error', types: ['skill'], penalty: 15,
      check: c => c.fm && !c.fm.unclosed && !c.fm.data.description ? [{ line: 1, message: 'Frontmatter has no "description".' }] : [] },
    { id: 'desc-length', severity: 'error', types: ['skill'], penalty: 12,
      check: c => { const d = c.fm && c.fm.data.description; return d && d.length > 1024 ? [{ line: c.fm.lineOf.description, message: `description is ${d.length} chars; max is 1024.` }] : []; } },
    { id: 'desc-short', severity: 'warning', types: ['skill'], penalty: 6,
      check: c => { const d = c.fm && c.fm.data.description; return d && d.length < 40 ? [{ line: c.fm.lineOf.description, message: 'description is very short; say what the skill does and when to use it.' }] : []; } },
    { id: 'desc-trigger', severity: 'warning', types: ['skill'], penalty: 10,
      check: c => { const d = c.fm && c.fm.data.description; return d && !TRIGGER_RE.test(d) ? [{ line: c.fm.lineOf.description, message: 'description is vague: it does not say WHEN to use the skill (e.g. "Use when the user asks to ...").' }] : []; } },
    { id: 'body-empty', severity: 'warning', types: ['skill'], penalty: 8,
      check: c => c.body.trim().length < 20 ? [{ line: c.bodyStart + 1, message: 'Body is (almost) empty; add instructions.' }] : [] },
    { id: 'no-examples', severity: 'tip', types: ['skill', 'claude', 'agents'], penalty: 3,
      check: c => !/(^#+\s*examples?\b|\bexample[s]?:|```)/im.test(c.body) ? [{ line: 1, message: 'No examples or code blocks found; concrete examples improve reliability.' }] : [] },
    { id: 'body-long', severity: 'warning', types: ['skill'], penalty: 8,
      check: c => { const n = c.lines.length - c.bodyStart; return n > 500 ? [{ line: c.bodyStart + 501, message: `Body is ${n} lines; keep SKILL.md under 500 and move details to referenced files.` }] : []; } },
    { id: 'file-long', severity: 'tip', types: ['claude', 'agents'], penalty: 3,
      check: c => c.lines.length > 300 ? [{ line: 301, message: `File is ${c.lines.length} lines; long instruction files dilute attention. Consider trimming.` }] : [] },
    { id: 'dead-links', severity: 'warning', types: null, penalty: 4,
      check: c => {
        const out = [];
        c.lines.forEach((l, i) => {
          const re = /\[[^\]]*\]\(([^)\s]+)\)/g; let m;
          while ((m = re.exec(l))) {
            const t = m[1].split('#')[0];
            if (!t || /^([a-z]+:|\/\/|#)/i.test(m[1])) continue;
            if (!c.exists(t)) out.push({ line: i + 1, message: `Relative link "${t}" not found in the provided files.` });
          }
        });
        return out;
      } },
    { id: 'secrets', severity: 'error', types: null, penalty: 30,
      check: c => {
        const out = [];
        c.lines.forEach((l, i) => SECRET_PATTERNS.forEach(([re, label]) => { if (re.test(l)) out.push({ line: i + 1, message: `Possible secret: ${label}. Remove it and rotate the key.` }); }));
        return out;
      } },
    { id: 'conflicting-must', severity: 'warning', types: null, penalty: 6,
      check: c => {
        const out = [], seen = {};
        c.lines.forEach((l, i) => {
          const m = l.match(/\b(ALWAYS|NEVER|MUST NOT|MUST)\b\s+(.{3,60}?)(?:[.,;:!]|$)/);
          if (!m) return;
          const kind = /^(NEVER|MUST NOT)$/.test(m[1]) ? 'neg' : 'pos';
          const key = m[2].toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
          const o = seen[key];
          if (o && o.kind !== kind) out.push({ line: i + 1, message: `Contradicts line ${o.line}: "${m[1]} ${m[2].trim()}".` });
          else if (!o) seen[key] = { kind, line: i + 1 };
        });
        return out;
      } },
    { id: 'shouting', severity: 'tip', types: null, penalty: 2,
      check: c => { const n = (c.text.match(/\b(ALWAYS|NEVER|MUST|CRITICAL|IMPORTANT)\b/g) || []).length; return n > 8 ? [{ line: 1, message: `${n} ALL-CAPS directives; overuse weakens emphasis. Explain the why instead.` }] : []; } },
    { id: 'long-lines', severity: 'tip', types: null, penalty: 2,
      check: c => { const out = []; c.lines.forEach((l, i) => { if (l.length > 300 && !/^\s*(```|\|)/.test(l) && out.length < 5) out.push({ line: i + 1, message: `Very long line (${l.length} chars); split it for readability.` }); }); return out; } },
    { id: 'empty-file', severity: 'error', types: null, penalty: 50,
      check: c => c.text.trim().length === 0 ? [{ line: 1, message: 'File is empty.' }] : [] },
    { id: 'no-heading', severity: 'tip', types: ['claude', 'agents'], penalty: 3,
      check: c => c.text.trim() && !/^#\s+\S/m.test(c.text) ? [{ line: 1, message: 'No top-level "# Heading"; structure the file with headings.' }] : [] }
  ];

  function estimateTokens(text) { return Math.ceil(text.length / 4); }

  function analyze(text, opts) {
    opts = opts || {};
    text = String(text || '');
    const lines = text.split(/\r?\n/);
    const type = opts.type || detectType(text, opts.filename);
    const fm = type === 'skill' ? parseFrontmatter(lines) : null;
    const bodyStart = fm && fm.end >= 0 ? fm.end + 1 : 0;
    const ctx = { text, lines, type, fm, bodyStart, body: lines.slice(bodyStart).join('\n'),
      exists: opts.exists || (() => true) };
    const issues = []; let score = 100;
    for (const r of RULES) {
      if (r.types && !r.types.includes(type)) continue;
      const found = r.check(ctx);
      if (found.length) score -= Math.min(r.penalty * found.length, r.penalty * 2.5);
      found.forEach(f => issues.push({ id: r.id, severity: r.severity, line: f.line, message: f.message }));
    }
    const order = { error: 0, warning: 1, tip: 2 };
    issues.sort((a, b) => order[a.severity] - order[b.severity] || a.line - b.line);
    return { type, score: Math.max(0, Math.round(score)), issues, tokens: estimateTokens(text), lines: lines.length };
  }

  const api = { RULES, analyze, detectType, parseFrontmatter, estimateTokens };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SkillCheckRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
