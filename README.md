# Deckism

Saved decks require applying `Supabase/migrations/20261025_create_decks.sql`
in the project's Supabase SQL editor before starting the updated server.
The authenticated `GET /decks` and `POST /decks` endpoints load and create
account-owned decks. New decks are empty drafts with a trimmed 1–50 character
name. Open `/decks` to create a deck or load previously saved decks.

Then apply `Supabase/migrations/20261025_deck_capacity.sql` to enforce the
10-deck account limit. It assigns slots to existing decks without deleting any;
if an account already exceeds 10 decks, the migration aborts for manual resolution.
`PATCH /decks/:id` renames an owned deck using the same name validation.

All deck operations are implemented through the authenticated HTTP API:

| Method | Path | Request | Result |
| --- | --- | --- | --- |
| GET | `/decks` | None | `{ decks, maxDecks }`, ordered by slot |
| POST | `/decks` | `{ "name": "My deck" }` | Creates an empty draft in the first free slot |
| PATCH | `/decks/:id` | `{ "name": "New name" }` | Renames without changing cards or slot |
| POST | `/decks/:id/duplicate` | Optional `{ "name": "Copy name" }` | Copies saved cards/AP cards to the first free slot; defaults to `<name> Copy` |
| DELETE | `/decks/:id` | `{ "confirm": true }` | Deletes the owned deck and frees its slot; returns 204 |

Saved deck responses include `id`, `name`, `cards`, `apCardIds`, `slot`, and
`createdAt`. Owners come from the verified session, never request bodies.
Creation and duplication return 409 at capacity. Invalid names/IDs and missing
delete confirmation return 400; missing or unowned decks return 404.
The basic `/decks` screen includes all operations and a delete confirmation prompt.
Card editing and selecting decks for matches are outside this feature.

Run `npm run test:decks` from the repository root. Tests cover service validation,
HTTP routing/authentication, frontend actions, and the actual SQL migrations using
PGlite (PostgreSQL in process). PGlite uses one connection; it verifies capacity
constraints and slot reuse but does not simulate multiple database connections.
These tests do not modify live Supabase. Apply both deck migrations in the order
listed above to enable the feature in a deployed environment.
