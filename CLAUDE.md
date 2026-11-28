# Zenith

Habit tracker: Expo app (`apps/mobile`), Fastify API (`apps/api`), shared logic (`packages/core`).
The API uses Supabase **only through its API** (Auth + REST, secret key on the server). No direct DB
connection. Schema lives in `supabase/schema.sql` (run in the Supabase SQL Editor).
Read `docs/ARCHITECTURE.md` and `docs/SECURITY.md` before changing sync, auth, or streak rules.

- Streak, shield, and analytics rules live only in `packages/core`. Change them there, with tests first.
- The app is offline-first: screens read SQLite through `src/db/repo.ts`; never call the API from a screen except auth and profile.
- Add native packages with `npx expo install` inside `apps/mobile`. Expo SDK 58 — check versioned docs, not memory (see `apps/mobile/AGENTS.md`).
- Every API route validates input with Zod and scopes queries by `req.userId`.
- Before finishing: `npm test`, `npm run typecheck`, and `npx expo lint` in `apps/mobile`.
- Colours, type, and spacing come from `apps/mobile/src/theme/tokens.ts` (see `docs/DESIGN_SYSTEM.md`).

<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

**IMPORTANT: This project has a knowledge graph. ALWAYS use the
code-review-graph MCP tools BEFORE using Grep/Glob/Read to explore
the codebase.** The graph is faster, cheaper (fewer tokens), and gives
you structural context (callers, dependents, test coverage) that file
scanning cannot.

### When to use graph tools FIRST

- **Exploring code**: `semantic_search_nodes` or `query_graph` instead of Grep
- **Understanding impact**: `get_impact_radius` instead of manually tracing imports
- **Code review**: `detect_changes` + `get_review_context` instead of reading entire files
- **Finding relationships**: `query_graph` with callers_of/callees_of/imports_of/tests_for
- **Architecture questions**: `get_architecture_overview` + `list_communities`

Fall back to Grep/Glob/Read **only** when the graph doesn't cover what you need.

### Key Tools

| Tool | Use when |
| ------ | ---------- |
| `detect_changes` | Reviewing code changes — gives risk-scored analysis |
| `get_review_context` | Need source snippets for review — token-efficient |
| `get_impact_radius` | Understanding blast radius of a change |
| `get_affected_flows` | Finding which execution paths are impacted |
| `query_graph` | Tracing callers, callees, imports, tests, dependencies |
| `semantic_search_nodes` | Finding functions/classes by name or keyword |
| `get_architecture_overview` | Understanding high-level codebase structure |
| `refactor_tool` | Planning renames, finding dead code |

### Workflow

1. The graph auto-updates on file changes (via hooks).
2. Use `detect_changes` for code review.
3. Use `get_affected_flows` to understand impact.
4. Use `query_graph` pattern="tests_for" to check coverage.
