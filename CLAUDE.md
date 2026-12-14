## Agent skills

### Issue tracker

Issues live in GitHub Issues on ausdotsn50/alzar-web-migrate, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each named after its role. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Wizards

Every `/wizard` script opens its links in Firefox. Keep the template library as it is. Below the STAGES marker, redefine `open_url` to run `open -a Firefox "$url"`. If Firefox fails, print the library's manual-visit warning. End each stage that changes a remote service on a check that reads the result, from `docs/agents/wizards.md`.
