# Deckism

## Tests

All automated tests live in `tests/`. Run these commands from the repository root.

| Directory | Coverage | Command |
| --- | --- | --- |
| `tests/engine/` | Abilities, deck rules, and gameplay | `npm test -- tests/engine` |
| `tests/frontend/` | Screens, components, game UI, and frontend helpers | `npm --prefix frontend test` |
| `tests/server/` | Accounts, saved decks, and match services | `npm test -- tests/server` |
| `tests/server/matches/` | Socket.IO integration | `npm run test:socket` |

`npm test` runs the Node-based Vitest suites, including the frontend local-engine suite. To run a single file, pass its path after `--` to the corresponding test command. The manual engine demo lives in `tests/engine/manual/`.

Saved decks require applying `Supabase/migrations/20261025_create_decks.sql`
in the project's Supabase SQL editor before starting the updated server.
The authenticated `GET /decks` and `POST /decks` endpoints load and create
account-owned decks. New decks are empty drafts with a trimmed 1–50 character
name. Open `/decks` to create a deck or load previously saved decks.

Then apply `Supabase/migrations/20261025_deck_capacity.sql` to enforce the
10-deck account limit. It assigns slots to existing decks without deleting any;
if an account already exceeds 10 decks, the migration aborts for manual resolution.
`PATCH /decks/:id` renames an owned deck using the same name validation.
`GET /decks/:id` loads one owned deck, and `PUT /decks/:id` saves its card
contents. Main-deck entries must reference known non-AP cards, contain 1–4 copies
each, and total no more than 50 cards; AP lists accept up to three known AP cards.
Incomplete decks can be saved as drafts.

All deck operations are implemented through the authenticated HTTP API:

| Method | Path | Request | Result |
| --- | --- | --- | --- |
| GET | `/decks` | None | `{ decks, maxDecks }`, ordered by slot |
| POST | `/decks` | `{ "name": "My deck" }` | Creates an empty draft in the first free slot |
| PATCH | `/decks/:id` | `{ "name": "New name" }` | Renames without changing cards or slot |
| GET | `/decks/:id` | None | `{ deck }`, for the authenticated owner |
| PUT | `/decks/:id` | `{ "cards": [{ "cardId": "JJK-1-036", "quantity": 4 }], "apCardIds": ["JJK-1-AP01"] }` | Replaces the saved card contents without changing name or slot |
| POST | `/decks/:id/duplicate` | Optional `{ "name": "Copy name" }` | Copies saved cards/AP cards to the first free slot; defaults to `<name> Copy` |
| DELETE | `/decks/:id` | `{ "confirm": true }` | Deletes the owned deck and frees its slot; returns 204 |

Saved deck responses include `id`, `name`, `cards`, `apCardIds`, `slot`, and
`createdAt`. Owners come from the verified session, never request bodies.
Creation and duplication return 409 at capacity. Invalid names/IDs and missing
delete confirmation return 400; missing or unowned decks return 404.
The `/decks` screen includes deck management; use Edit to open a saved deck and
change its card contents.

Run `npm run test:decks` from the repository root. Tests cover service validation,
HTTP routing/authentication, frontend actions, and the actual SQL migrations using
PGlite (PostgreSQL in process). PGlite uses one connection; it verifies capacity
constraints and slot reuse but does not simulate multiple database connections.
These tests do not modify live Supabase. Apply both deck migrations in the order
listed above to enable the feature in a deployed environment.

Run `npm run test:deck-history` to run only version history and undo/redo tests.
`tests/server/decks/deckHistory.test.mjs` exercises the real SQL migrations, saved
snapshots, restore transactions, database reopen, account isolation, and HTTP
endpoints. `tests/frontend/screens/DeckHistory.test.tsx` covers the state hook,
history comparisons, restore confirmation/cancellation, and builder controls,
including errors, limits, navigation, and immediate validation updates. Each
file also includes its individual run command at the top. These suites are
included in `npm run test:decks` and require no live account or credentials.

Deck validation and completion require applying
`Supabase/migrations/20261104_deck_drafts.sql` after the two deck migrations.
It adds `is_draft` (existing decks remain drafts) and prevents authenticated
clients from inserting unvalidated complete decks directly. Completion goes
through the authenticated API using its trusted card catalog.

`PUT /decks/:id` accepts `isDraft: true` (default for older clients) or
`isDraft: false`. Drafts may be unfinished or exceed limited-trigger totals;
card IDs, quantities, maximum deck size, and AP types remain checked.
Complete decks must have exactly 50 main cards, three AP cards, a single main-deck
source title, legal card-number copy counts, and at most four each of Special,
Color, and Final triggers. Other triggers and mixed colors are allowed. Current
North American restricted-copy limits are recorded in `shared/src/deck.ts`;
review those against the official list when importing additional titles.

The editor displays every validation issue and limited-trigger count at the top,
and also flags invalid decks that were previously marked complete. The API
independently rejects invalid completion requests with HTTP 400 and rule details.
The engine uses the same validator before creating deck instances.

Gameplay deck selection uses `GET /game-deck` and
`PUT /game-deck` with `{ "deckId": "owned-deck-id" }`. Only a valid complete
saved deck can be selected. Selection lasts for the server session; after a
server restart, select a deck again. The reusable selector on Play and lobby
screens labels and disables drafts and invalid decks. The saved deck list labels
Draft, Invalid, and Complete decks, and keeps every deck available for editing.

The server reloads selected decks using authenticated owner IDs before public,
private, tournament, and rematch games. Queue entry also checks eligibility;
match creation checks again in case a waiting deck was edited or deleted.
Gameplay uses those saved contents, with no automatic starter-deck fallback. The built-in Blue JJK Starter Deck is
always an explicit selection option and does not consume a saved-deck slot.
First-round tournament decks are loaded for the entire roster before locking
the bracket. Later rounds revalidate through the same match-start path.

Deck version history requires applying
`Supabase/migrations/20261115_deck_versions.sql` after the draft migration.
Every change to a saved deck's name, main cards, AP cards, or draft status
archives the previous saved contents and their timestamp in the same database
transaction. Unchanged saves do not add versions. History starts when this
migration is applied; earlier overwritten contents cannot be recovered.

Deck favorites and archives require applying
`Supabase/migrations/20261122_deck_settings.sql` before deploying the updated API.
Existing saved decks start active and unfavorited. Archived decks keep their
slot and favorite setting. Restoring an archived deck makes it active again
and eligible for gameplay if it passes the usual validation.

In the deck editor, open **Version history** to inspect previous contents and
quantity changes relative to the current saved deck. Confirming **Restore this
version** saves that snapshot as current and preserves the replaced saved deck
in history. Cancel leaves the saved deck and unsaved edits untouched. Restoring
discards unsaved edits after warning and resets session undo/redo. History is
account-owned, persists across sessions, and is removed when its deck is deleted.

The authenticated API exposes `GET /decks/:id/versions` and
`POST /decks/:id/versions/:versionId/restore` with `{ "confirm": true }`.
The restore database function is restricted to the server's service role and
checks deck and version ownership together.

**Undo** and **Redo** in the builder cover main-card additions, removals,
quantities, AP-card edits, and draft status. Cards, totals, analytics, and
validation update immediately. A new edit clears redo; unavailable controls
are disabled. Saving keeps session undo/redo available, while leaving the
editor starts a fresh editing session. Undo/redo edits must be saved to persist.
