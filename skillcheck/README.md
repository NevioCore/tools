# SkillCheck

Lint your agent instruction files: `SKILL.md` (Claude Agent Skills), `CLAUDE.md` and `AGENTS.md`.
Static, offline, no build, no network requests. Works on GitHub Pages.

![Screenshot](screenshot.png) <!-- placeholder: replace with a real screenshot -->

## Features
- Paste text or drag & drop a file; file type is auto-detected
- Score 0-100 with errors, warnings and tips, each with a line number
- Checks: frontmatter, kebab-case `name` (max 64, no "claude"/"anthropic"), `description` (max 1024, must say WHEN to use), missing examples, body over 500 lines, dead relative links, secrets (`sk-`, `ghp_`, `AKIA`...), contradictory ALWAYS/NEVER rules, very long lines
- Token estimate (~chars/4)
- "Share" copies a Markdown badge
- Dark/light theme, mobile friendly

## Run locally
Open `index.html` in your browser. Run tests with `node --test`.

## Contributing
Rules live in `rules.js` as plain data (`RULES` array: `id`, `severity`, `types`, `penalty`, `check(ctx)`). Add a rule, add a test in `tests/rules.test.mjs`, open a PR.

## License
MIT, see [LICENSE](LICENSE).

Made by NevioCore - [Sponsor](https://github.com/sponsors/NevioCore) - [Hire me](https://github.com/NevioCore)
