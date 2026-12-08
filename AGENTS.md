<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Repository workflow

Start changes on a branch from the latest `main`. Run the checks in [协作开发与发布](README.md#协作开发与发布), commit, push to GitHub, and open a Pull Request.

Carry each release through GitHub and Vercel. Merge the reviewed PR into `main`, then wait for the linked Vercel Production deployment for that Git commit to reach Ready. Confirm the production domain serves the release and check the affected paths. If Vercel fails or still serves an older version, diagnose the deployment and retry when possible. Report the GitHub PR or commit and production URL with the release status.
