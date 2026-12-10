(function () {
  'use strict';
  const R = window.SkillCheckRules;
  const $ = id => document.getElementById(id);
  let filename = '', last = null;

  const SAMPLE = `---
name: Claude_PDF Helper
description: Helps with PDFs.
---

# PDF helper

ALWAYS use the fast mode.
NEVER use the fast mode.

See [reference](docs/reference.md) for details.

API_KEY=sk-abcdefghijklmnopqrstuvwxyz123456
`;

  function run() {
    const text = $('text').value;
    const sel = $('type').value;
    last = R.analyze(text, { filename, type: sel === 'auto' ? null : sel, exists: () => false });
    const s = $('score'); s.textContent = last.score;
    s.className = 'score' + (last.score < 50 ? ' bad' : last.score < 80 ? ' mid' : '');
    const c = k => last.issues.filter(i => i.severity === k).length;
    $('meta').textContent = `${{ skill: 'SKILL.md', claude: 'CLAUDE.md', agents: 'AGENTS.md' }[last.type]} · ${c('error')} errors · ${c('warning')} warnings · ${c('tip')} tips · ~${last.tokens} tokens · ${last.lines} lines`;
    const ul = $('issues'); ul.textContent = '';
    if (!last.issues.length) { const li = document.createElement('li'); li.textContent = 'No issues found. Nice!'; ul.appendChild(li); }
    last.issues.forEach(i => {
      const li = document.createElement('li'); li.className = i.severity;
      const b = document.createElement('span'); b.className = 'badge'; b.textContent = i.severity;
      const l = document.createElement('span'); l.className = 'ln'; l.textContent = 'L' + i.line;
      const m = document.createElement('span'); m.textContent = i.message;
      li.append(b, l, m); ul.appendChild(li);
    });
    $('result').hidden = false; $('copied').textContent = '';
  }

  function share() {
    if (!last) run();
    const color = last.score >= 80 ? 'brightgreen' : last.score >= 50 ? 'yellow' : 'red';
    const md = `[![SkillCheck ${last.score}/100](https://img.shields.io/badge/SkillCheck-${last.score}%2F100-${color})](https://github.com/NevioCore)`;
    const done = () => { $('copied').textContent = 'Badge copied!'; };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(md).then(done, () => fallback(md, done));
    else fallback(md, done);
  }
  function fallback(md, done) {
    const t = document.createElement('textarea'); t.value = md; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); done(); } catch (e) { $('copied').textContent = md; }
    t.remove();
  }

  function loadFile(f) {
    filename = f.name;
    const r = new FileReader();
    r.onload = () => { $('text').value = r.result; run(); };
    r.readAsText(f);
  }

  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(e => document.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(e => document.addEventListener(e, ev => { ev.preventDefault(); drop.classList.remove('over'); }));
  document.addEventListener('drop', ev => { const f = ev.dataTransfer.files[0]; if (f) loadFile(f); });
  $('run').onclick = () => { filename = ''; run(); };
  $('sample').onclick = () => { $('text').value = SAMPLE; filename = 'SKILL.md'; run(); };
  $('share').onclick = share;
  $('theme').onclick = () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
  };
  if (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches) document.documentElement.dataset.theme = 'light';
  window.__skillcheck = { run };
})();
