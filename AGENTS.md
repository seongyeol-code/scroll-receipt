# Team context

Before making changes, read the complete `docs/context/for-teammates.md`.
Follow its schema, client/server boundaries, scope and branch rules.
Do not print secrets or commit `.env.local`. Receipt stats are provisional until A confirms them.

# Checks

Run `pnpm lint`, `pnpm typecheck`, and `pnpm build` for code changes.
Use `pnpm format` before committing. Keep receipt rendering separate from sample data.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
