# Cosmic Drift — Agent Instructions

The full specification is docs/MASTER_SPEC.md. It overrides anything you assume. The game design is
docs/GAME_DESIGN.md (spec §0.9): once the owner approves it, it overrides the spec's Parts I–III where they disagree.

## Every session
1. Read this file, docs/PROGRESS.md, and docs/HANDOFF.md.
2. Run `npm ci` and `npm run verify`; report the baseline before changing anything.
3. Work on the milestone marked IN PROGRESS. Start the next one (spec §22.6 order) only after the owner approves.
4. Read only the spec sections listed for that milestone in §23.

## Rules
- Follow the Sequential Build Protocol (spec §22). **Manual mode** (owner decision, 2026-11-27 evening, latest):
  finish one step completely (green locally and in CI, docs updated, pushed), then STOP, report, and wait for the
  owner's OK. One milestone per commit series; never mix milestones.
- Save tokens: start each step in a fresh session (this file and docs/HANDOFF.md carry the context); read only the
  files and spec sections the step needs; keep replies short.
- Never claim success without running the command. Report exact commands and results.
- Never add `any`, `@ts-ignore`, disabled tests, or loosened lint/tsconfig rules to get green.
- `src/core/**` never imports Phaser, Three.js, the DOM, Capacitor, PeerJS, or Web Audio.
- Rendering: the world moves from Phaser 4 to Three.js (owner, 2026-12-11; docs/RENDER_3D_PLAN.md). Until step 5R4
  removes Phaser, Phaser code follows Phaser 4 (read the v3→v4 migration guide and Phaser's agent skills first).
- New dependency = one line in docs/DECISIONS.md first.
- Before the session ends: get to green or revert, commit, update docs/HANDOFF.md, push.

## Commands
npm run dev | npm run verify | npm run test:e2e | npm run levels:lint | npm run assets:build
