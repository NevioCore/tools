import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { analyze, detectType, estimateTokens } = createRequire(import.meta.url)('../rules.js');
const ids = r => r.issues.map(i => i.id);
const GOOD = `---
name: pdf-helper
description: Extracts text from PDF files. Use when the user asks to read, summarize or convert a PDF document.
---
# PDF helper
Run the script.
\`\`\`bash
pdftotext in.pdf
\`\`\`
`;

test('good skill scores 100', () => { const r = analyze(GOOD, { filename: 'SKILL.md' }); assert.equal(r.score, 100); assert.deepEqual(r.issues, []); });
test('missing frontmatter', () => { const r = analyze('# x\nhello world body text here', { filename: 'SKILL.md' }); assert.ok(ids(r).includes('fm-missing')); });
test('bad name: not kebab, contains claude', () => { const r = analyze(GOOD.replace('pdf-helper', 'Claude_PDF'), { filename: 'SKILL.md' }); assert.equal(ids(r).filter(i => i === 'name-format').length, 2); });
test('name too long', () => { const r = analyze(GOOD.replace('pdf-helper', 'a'.repeat(65)), { filename: 'SKILL.md' }); assert.ok(r.issues.some(i => /65 chars/.test(i.message))); });
test('description too long', () => { const r = analyze(GOOD.replace(/description:.*/, 'description: Use when ' + 'x'.repeat(1100)), { filename: 'SKILL.md' }); assert.ok(ids(r).includes('desc-length')); });
test('vague description without trigger', () => { const r = analyze(GOOD.replace(/description:.*/, 'description: A tool that handles documents of many kinds'), { filename: 'SKILL.md' }); assert.ok(ids(r).includes('desc-trigger')); });
test('missing description', () => { const r = analyze('---\nname: a-b\n---\nbody body body body body body', { filename: 'SKILL.md' }); assert.ok(ids(r).includes('desc-missing')); });
test('body over 500 lines', () => { const r = analyze(GOOD + 'line\n'.repeat(510), { filename: 'SKILL.md' }); assert.ok(ids(r).includes('body-long')); });
test('secrets detected with line number', () => {
  const r = analyze('# T\n\nkey sk-abcdefghijklmnopqrstuvwx\nghp_' + 'a'.repeat(36) + '\nAKIAABCDEFGHIJKLMNOP', { type: 'claude' });
  const s = r.issues.filter(i => i.id === 'secrets'); assert.equal(s.length, 3); assert.equal(s[0].line, 3);
});
test('conflicting MUST rules', () => { const r = analyze('# T\nALWAYS use tabs.\nNEVER use tabs.', { type: 'agents' }); assert.ok(ids(r).includes('conflicting-must')); });
test('dead relative link, existing link ok', () => {
  const t = '# T\n[a](docs/a.md) [b](https://x.com) [c](#top)';
  assert.equal(analyze(t, { type: 'claude', exists: () => false }).issues.filter(i => i.id === 'dead-links').length, 1);
  assert.equal(analyze(t, { type: 'claude', exists: () => true }).issues.filter(i => i.id === 'dead-links').length, 0);
});
test('very long line', () => { assert.ok(ids(analyze('# T\n' + 'a '.repeat(200), { type: 'agents' })).includes('long-lines')); });
test('type detection', () => {
  assert.equal(detectType('x', 'CLAUDE.md'), 'claude'); assert.equal(detectType('x', 'AGENTS.md'), 'agents');
  assert.equal(detectType(GOOD, ''), 'skill'); assert.equal(detectType('Use Claude Code here', ''), 'claude');
});
test('token estimate', () => { assert.equal(estimateTokens('a'.repeat(401)), 101); });
test('empty file is error', () => { assert.ok(ids(analyze('', { type: 'agents' })).includes('empty-file')); });
