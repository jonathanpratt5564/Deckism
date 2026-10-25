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
