# Domain docs

This repo has one context: `GLOSSARY.md` at the root, and the ADRs in `docs/adr/`. Before you explore the code, read the glossary and each ADR about the area of your task.

## Use the words of the glossary

When you name a domain concept (an issue title, a proposal, a test name), use the term as `GLOSSARY.md` defines it. Never use a word that the glossary lists under "Avoid".

If a concept is not in the glossary, either the project does not use that word, so choose another one, or the glossary has a gap. Report a gap for `/domain-modeling`.

## Name a conflict with an ADR

If your output contradicts an ADR, say so. Do not override the ADR without a word. For example:

> _Contradicts ADR 0002 (Supabase with PowerSync), but worth reopening because…_
