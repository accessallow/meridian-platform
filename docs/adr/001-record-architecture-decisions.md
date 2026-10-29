# ADR 001: Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

Meridian Platform translates the Apache NetBeans Platform into Angular. The specification
(`docs/spec/02-claude-code-prompt.md`) leaves many design choices open and asks that each one be
recorded. The work spans many sessions, human and AI, so the reasoning must live in the repository
rather than in anyone's memory.

## Decision

We record every significant decision as a short Architecture Decision Record in `docs/adr/`.

- File name: `NNN-kebab-case-title.md`, numbered sequentially and never renumbered.
- Sections: a header with **Status** (Proposed, Accepted, Superseded by ADR NNN, or Deprecated)
  and **Date**, then **Context**, **Decision** and **Consequences**.
- ADRs are short. They record what was decided and why, not a tutorial.
- An accepted ADR is not edited to change its decision. A new ADR supersedes it, and the old one
  gets a "Superseded by" status line.
- Renaming or reshaping a contract from the specification's "Core API design" section requires an
  ADR, as the specification demands.

## Consequences

- Future sessions read `docs/adr/` before changing an area. `CLAUDE.md` points there.
- A decision that is not written down is not a decision. Reviewers can ask for an ADR.
