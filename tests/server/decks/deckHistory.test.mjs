// npm test -- tests/server/decks/deckHistory.test.mjs
// - Starts a new deck with no previous versions.
// - Archives exact previous contents and timestamps, newest first, on each changed save.
// - Archives main-card removals, AP removals and duplicates, and quantity changes as independent snapshots.
// - Archives renames and complete/draft transitions.
// - Does not add history or change the timestamp on identical saves or trimmed identical renames.
// - Preserves the deck and history after rejecting unknown cards, zero, negative, or fractional quantities,
//   excess copies, missing arrays, invalid or excess AP cards, invalid completion, and nonboolean draft status.
// - Restores all saved fields and preserves deck identity, creation date, slot, and the replaced version.
// - Can restore the replaced deck again, including duplicate AP cards and complete status.
// - Rejects restore confirmation when missing, null, empty, false, the string 'true', or the number 1.
// - Rejects missing versions/decks and versions belonging to a different deck of the same owner.
// - Rejects empty IDs, arbitrary strings, an SQL-like string, and a malformed UUID before querying decks or
//   versions.
// - Hides history and rejects restoration by another account, even with known IDs.
// - Retains saved versions and restored current contents across fresh service/account sessions.
// - Retains current contents and usable history after exporting and reopening the actual database.
// - Restores at full deck capacity without allocating a new slot or consuming another deck.
// - Uses deterministic ID ordering for versions with the same archive timestamp.
// - Lists only the requested deck's history even when the account owns several decks with versions.
// - Does not copy source history when duplicating a deck and cascades history on deletion.
// - Rolls back both the changed deck and archive if the save transaction fails.
// - Rolls back restoration if archiving the replaced deck fails.
// - Handles a restore to identical contents without generating a duplicate history entry.
// - Enforces history RLS and prevents authenticated clients from forging/deleting history or calling restore
//   RPC.
// - Requires authentication for history listing and version restoration.
// - Serves owner-scoped history without caching and restores through the HTTP endpoint.
// - Returns 400/404 through HTTP for unconfirmed, missing, and cross-account restore/history requests.
// - Hides internal history-list and restore failures in HTTP responses.
// - Treats an empty/null history query result as no previous versions.
// - Propagates archive read failures after verifying ownership.
// - Passes only trusted owner/deck/version parameters to the atomic restore RPC.
// - Reports restore database errors and null results.

import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { once } from "node:events";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDeckService } from "../../../server/services/deckService.js";
import { createDeckRouter } from "../../../server/services/deckRoutes.js";
import { createDeckTestDatabase, ownerId, otherId } from "../helpers/deckTestDatabase.mjs";
import { jjkBlueSukunaStarterDeck } from "../../../shared/src/starterDecks/jjkBlueSukunaStarterDeck.ts";

const missingId = "99999999-9999-9999-9999-999999999999";
const contents = (quantity = 2) => ({
  cards: [{ cardId: "JJK-1-036", quantity }], apCardIds: ["JJK-1-AP01"], isDraft: true,
});
const snapshot = (deck) => ({ name: deck.name, cards: deck.cards, apCardIds: deck.apCardIds, isDraft: deck.isDraft });

describe("deck history acceptance criteria: real persistence and authenticated API", () => {
  let pg, database, service, server, base;
  beforeAll(async () => {
    ({ pg, database } = await createDeckTestDatabase({ versions: true }));
    service = createDeckService(database);
    const app = express();
    app.use(express.json());
    app.use("/decks", createDeckRouter(service, (req, res, next) => {
      const userId = req.headers.authorization?.replace("Bearer ", "");
      if (![ownerId, otherId].includes(userId)) return res.sendStatus(401);
      req.user = { id: userId };
      next();
    }));
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${server.address().port}/decks`;
  }, 20000);
  beforeEach(async () => { await pg.exec("TRUNCATE public.decks CASCADE"); });
  afterAll(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await pg?.close();
  });
  const request = (path, { method = "GET", body, userId = ownerId } = {}) => fetch(base + path, {
    method, headers: { Authorization: `Bearer ${userId}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  async function seeded() {
    const initial = await service.createDeck(ownerId, { name: "Original" });
    const saved = await service.updateDeckContents(ownerId, initial.id, contents());
    return { initial, saved, version: (await service.listVersions(ownerId, initial.id))[0] };
  }

  it("starts a new deck with no previous versions", async () => {
    const initial = await service.createDeck(ownerId, { name: "New" });
    expect(await service.listVersions(ownerId, initial.id)).toEqual([]);
  });

  it("archives exact previous contents and timestamps, newest first, on each changed save", async () => {
    const { initial, saved } = await seeded();
    await service.updateDeckContents(ownerId, saved.id, contents(3));
    const history = await service.listVersions(ownerId, saved.id);
    expect(history).toHaveLength(2);
    expect(history.map(snapshot)).toEqual([snapshot(saved), snapshot(initial)]);
    expect(new Date(history[1].savedAt).toISOString()).toBe(new Date(initial.createdAt).toISOString());
    for (const version of history) {
      expect(Number.isFinite(Date.parse(version.savedAt))).toBe(true);
      expect(Date.parse(version.archivedAt)).toBeGreaterThanOrEqual(Date.parse(version.savedAt));
      expect(version.id).not.toBe(saved.id);
      expect(version).not.toHaveProperty("user_id");
    }
    expect(Date.parse(history[0].archivedAt)).toBeGreaterThanOrEqual(Date.parse(history[1].archivedAt));
  });

  it.each([
    ["main-card removal", { cards: [], apCardIds: ["JJK-1-AP01"], isDraft: true }],
    ["AP removal", { ...contents(), apCardIds: [] }],
    ["AP duplicates", { ...contents(), apCardIds: ["JJK-1-AP01", "JJK-1-AP01"] }],
    ["quantity change", contents(4)],
  ])("records %s and keeps snapshots independent of subsequent saves", async (_label, next) => {
    const { saved } = await seeded();
    await service.updateDeckContents(ownerId, saved.id, next);
    const archived = (await service.listVersions(ownerId, saved.id))[0];
    expect(snapshot(archived)).toEqual(snapshot(saved));
    await service.updateDeckContents(ownerId, saved.id, contents(1));
    expect((await service.listVersions(ownerId, saved.id)).find((v) => v.id === archived.id)).toEqual(archived);
  });

  it("archives renames and complete/draft transitions", async () => {
    const initial = await service.createDeck(ownerId, { name: "Draft" });
    const complete = await service.updateDeckContents(ownerId, initial.id, {
      cards: jjkBlueSukunaStarterDeck.cards, apCardIds: jjkBlueSukunaStarterDeck.apCardIds, isDraft: false,
    });
    await service.renameDeck(ownerId, initial.id, { name: "Renamed" });
    await service.updateDeckContents(ownerId, initial.id, { ...complete, isDraft: true });
    const history = await service.listVersions(ownerId, initial.id);
    expect(history.map((v) => [v.name, v.isDraft])).toEqual([["Renamed", false], ["Draft", false], ["Draft", true]]);
  });

  it("does not add history or change the timestamp on identical saves or trimmed identical renames", async () => {
    const { saved } = await seeded();
    const before = (await pg.query("SELECT updated_at FROM decks WHERE id=$1", [saved.id])).rows;
    await service.updateDeckContents(ownerId, saved.id, contents());
    await service.renameDeck(ownerId, saved.id, { name: "  Original  " });
    expect(await service.listVersions(ownerId, saved.id)).toHaveLength(1);
    expect((await pg.query("SELECT updated_at FROM decks WHERE id=$1", [saved.id])).rows).toEqual(before);
  });

  it.each([
    ["unknown card", { ...contents(), cards: [{ cardId: "missing", quantity: 1 }] }],
    ["zero quantity", contents(0)], ["negative quantity", contents(-1)],
    ["fractional quantity", contents(1.5)], ["too many copies", contents(5)],
    ["missing card arrays", {}], ["invalid AP", { ...contents(), apCardIds: ["JJK-1-036"] }],
    ["too many AP", { ...contents(), apCardIds: Array(4).fill("JJK-1-AP01") }],
    ["invalid completion", { ...contents(), isDraft: false }],
    ["invalid draft type", { ...contents(), isDraft: "true" }],
  ])("rejected %s saves leave both the deck and history untouched", async (_label, input) => {
    const { saved } = await seeded();
    const history = await service.listVersions(ownerId, saved.id);
    await expect(service.updateDeckContents(ownerId, saved.id, input)).rejects.toMatchObject({ status: 400 });
    expect(await service.getDeck(ownerId, saved.id)).toEqual(saved);
    expect(await service.listVersions(ownerId, saved.id)).toEqual(history);
  });

  it("restores all saved fields and preserves deck identity, creation date, slot, and the replaced version", async () => {
    const { initial, saved, version } = await seeded();
    await service.renameDeck(ownerId, saved.id, { name: "Current name" });
    const replaced = await service.getDeck(ownerId, saved.id);
    const result = await service.restoreVersion(ownerId, saved.id, version.id, { confirm: true });
    expect(snapshot(result)).toEqual(snapshot(initial));
    expect(result).toMatchObject({ id: saved.id, slot: saved.slot, createdAt: saved.createdAt });
    const history = await service.listVersions(ownerId, saved.id);
    expect(history[0]).toMatchObject(snapshot(replaced));
    expect(history.some((v) => v.id === version.id)).toBe(true);
    expect(history).toHaveLength(3);
  });

  it("can restore the replaced deck again, including duplicate AP cards and complete status", async () => {
    const initial = await service.createDeck(ownerId, { name: "Complete" });
    const complete = await service.updateDeckContents(ownerId, initial.id, {
      cards: jjkBlueSukunaStarterDeck.cards, apCardIds: jjkBlueSukunaStarterDeck.apCardIds, isDraft: false,
    });
    await service.updateDeckContents(ownerId, initial.id, contents());
    const selected = (await service.listVersions(ownerId, initial.id))[0];
    const restored = await service.restoreVersion(ownerId, initial.id, selected.id, { confirm: true });
    expect(snapshot(restored)).toEqual(snapshot(complete));
    const replaced = (await service.listVersions(ownerId, initial.id))[0];
    expect(snapshot(await service.restoreVersion(ownerId, initial.id, replaced.id, { confirm: true })))
      .toEqual({ name: initial.name, ...contents() });
  });

  it.each([undefined, null, {}, { confirm: false }, { confirm: "true" }, { confirm: 1 }])(
    "does not restore without literal confirmation: %j", async (input) => {
      const { saved, version } = await seeded();
      const history = await service.listVersions(ownerId, saved.id);
      await expect(service.restoreVersion(ownerId, saved.id, version.id, input)).rejects.toMatchObject({ status: 400 });
      expect(await service.getDeck(ownerId, saved.id)).toEqual(saved);
      expect(await service.listVersions(ownerId, saved.id)).toEqual(history);
    },
  );

  it("rejects missing versions/decks and versions belonging to a different deck of the same owner", async () => {
    const { saved, version } = await seeded();
    const second = await service.createDeck(ownerId, { name: "Second" });
    for (const [deckId, versionId] of [[saved.id, missingId], [missingId, version.id], [second.id, version.id]]) {
      await expect(service.restoreVersion(ownerId, deckId, versionId, { confirm: true })).rejects.toMatchObject({ status: 404 });
    }
    await expect(service.listVersions(ownerId, missingId)).rejects.toMatchObject({ status: 404 });
    expect(await service.getDeck(ownerId, saved.id)).toEqual(saved);
    expect(await service.getDeck(ownerId, second.id)).toEqual(second);
  });

  it.each(["", "bad-id", "' OR 1=1 --", "11111111-1111-1111-1111-11111111111Z"])(
    "rejects malformed deck and version IDs before querying: %s", async (invalid) => {
      const rpc = vi.fn();
      const from = vi.fn();
      const isolated = createDeckService({ rpc, from });
      await expect(isolated.listVersions(ownerId, invalid)).rejects.toMatchObject({ status: 400 });
      await expect(isolated.restoreVersion(ownerId, invalid, missingId, { confirm: true })).rejects.toMatchObject({ status: 400 });
      await expect(isolated.restoreVersion(ownerId, missingId, invalid, { confirm: true })).rejects.toMatchObject({ status: 400 });
      expect(rpc).not.toHaveBeenCalled();
      expect(from).not.toHaveBeenCalled();
    },
  );

  it("hides history and rejects restoration by another account, even with known IDs", async () => {
    const { saved, version } = await seeded();
    await expect(service.listVersions(otherId, saved.id)).rejects.toMatchObject({ status: 404 });
    await expect(service.restoreVersion(otherId, saved.id, version.id, { confirm: true })).rejects.toMatchObject({ status: 404 });
    expect(await service.getDeck(ownerId, saved.id)).toEqual(saved);
  });

  it("retains saved versions and restored current contents across fresh service/account sessions", async () => {
    const { saved, version } = await seeded();
    const restored = await service.restoreVersion(ownerId, saved.id, version.id, { confirm: true });
    const history = await service.listVersions(ownerId, saved.id);
    const fresh = createDeckService(database);
    expect(await fresh.getDeck(ownerId, saved.id)).toEqual(restored);
    expect(await fresh.listVersions(ownerId, saved.id)).toEqual(history);
    expect(await fresh.listDecks(otherId)).toEqual([]);
    expect(await fresh.listDecks(ownerId)).toEqual([restored]);
  });

  it("retains current contents and usable history after exporting and reopening the actual database", async () => {
    const { saved, version } = await seeded();
    await service.restoreVersion(ownerId, saved.id, version.id, { confirm: true });
    const history = await service.listVersions(ownerId, saved.id);
    const reopened = new PGlite({ loadDataDir: await pg.dumpDataDir() });
    try {
      const { rows: [current] } = await reopened.query("SELECT name,cards,ap_card_ids,is_draft FROM decks WHERE id=$1", [saved.id]);
      expect(current).toEqual({ name: "Original", cards: [], ap_card_ids: [], is_draft: true });
      const { rows } = await reopened.query("SELECT id FROM deck_versions WHERE deck_id=$1 ORDER BY archived_at DESC,id DESC", [saved.id]);
      expect(rows.map((row) => row.id)).toEqual(history.map((v) => v.id));
      const { rows: [again] } = await reopened.query("SELECT * FROM restore_deck_version($1,$2,$3)", [ownerId, saved.id, history[0].id]);
      expect(again.cards).toEqual(saved.cards);
      expect(again.ap_card_ids).toEqual(saved.apCardIds);
    } finally { await reopened.close(); }
  }, 20000);

  it("restores at full deck capacity without allocating a new slot or consuming another deck", async () => {
    const { saved, version } = await seeded();
    for (let i = 1; i < 10; i++) await service.createDeck(ownerId, { name: `Deck ${i}` });
    const restored = await service.restoreVersion(ownerId, saved.id, version.id, { confirm: true });
    expect(restored.slot).toBe(saved.slot);
    expect(await service.listDecks(ownerId)).toHaveLength(10);
    expect(await service.listVersions(ownerId, saved.id)).toHaveLength(2);
  });

  it("uses deterministic ID ordering for versions with the same archive timestamp", async () => {
    const { saved } = await seeded();
    await service.updateDeckContents(ownerId, saved.id, contents(3));
    await pg.query("UPDATE deck_versions SET archived_at=$1 WHERE deck_id=$2", ["2026-11-15T12:00:00Z", saved.id]);
    const history = await service.listVersions(ownerId, saved.id);
    expect(history.map((v) => v.id)).toEqual(history.map((v) => v.id).sort().reverse());
  });

  it("lists only the requested deck's history even when the account owns several decks with versions", async () => {
    const { saved, version } = await seeded();
    const second = await service.createDeck(ownerId, { name: "Other deck" });
    await service.updateDeckContents(ownerId, second.id, contents(4));
    const ownOther = (await service.listVersions(ownerId, second.id))[0];
    const foreign = await service.createDeck(otherId, { name: "Foreign deck" });
    await service.updateDeckContents(otherId, foreign.id, contents(1));
    expect(await service.listVersions(ownerId, saved.id)).toEqual([version]);
    expect(await service.listVersions(ownerId, second.id)).toEqual([ownOther]);
  });

  it("does not copy source history when duplicating a deck and cascades history on deletion", async () => {
    const { saved, version } = await seeded();
    const copy = await service.duplicateDeck(ownerId, saved.id);
    expect(await service.listVersions(ownerId, copy.id)).toEqual([]);
    await service.deleteDeck(ownerId, saved.id, { confirm: true });
    expect((await pg.query("SELECT * FROM deck_versions WHERE deck_id=$1", [saved.id])).rows).toEqual([]);
    await expect(service.restoreVersion(ownerId, saved.id, version.id, { confirm: true })).rejects.toMatchObject({ status: 404 });
    expect(await service.getDeck(ownerId, copy.id)).toEqual(copy);
  });

  it("rolls back both the changed deck and archive if the save transaction fails", async () => {
    const { saved } = await seeded();
    const history = await service.listVersions(ownerId, saved.id);
    await pg.exec("BEGIN");
    try {
      await pg.query("UPDATE decks SET name='Must roll back', slot=11 WHERE id=$1", [saved.id]);
      throw new Error("Expected slot constraint to reject update");
    } catch (error) {
      expect(error.code).toBe("23514");
    } finally { await pg.exec("ROLLBACK"); }
    expect(await service.getDeck(ownerId, saved.id)).toEqual(saved);
    expect(await service.listVersions(ownerId, saved.id)).toEqual(history);
  });

  it("rolls back restoration if archiving the replaced deck fails", async () => {
    const { saved, version } = await seeded();
    const history = await service.listVersions(ownerId, saved.id);
    await pg.exec("ALTER TABLE deck_versions ADD CONSTRAINT reject_archive CHECK (name <> 'Original') NOT VALID");
    try {
      await expect(service.restoreVersion(ownerId, saved.id, version.id, { confirm: true })).rejects.toThrow("Could not restore deck");
      expect(await service.getDeck(ownerId, saved.id)).toEqual(saved);
      expect(await service.listVersions(ownerId, saved.id)).toEqual(history);
    } finally { await pg.exec("ALTER TABLE deck_versions DROP CONSTRAINT reject_archive"); }
  });

  it("handles a restore to identical contents without generating a duplicate history entry", async () => {
    const { saved, version } = await seeded();
    await service.restoreVersion(ownerId, saved.id, version.id, { confirm: true });
    const history = await service.listVersions(ownerId, saved.id);
    await service.restoreVersion(ownerId, saved.id, version.id, { confirm: true });
    expect(await service.listVersions(ownerId, saved.id)).toEqual(history);
  });

  it("enforces history RLS and prevents authenticated clients from forging/deleting history or calling restore RPC", async () => {
    const { saved, version } = await seeded();
    await pg.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${otherId}', false);`);
    try {
      expect((await pg.query("SELECT * FROM deck_versions")).rows).toEqual([]);
      await pg.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [ownerId]);
      expect((await pg.query("SELECT id FROM deck_versions")).rows).toEqual([{ id: version.id }]);
      await expect(pg.query("DELETE FROM deck_versions WHERE id=$1", [version.id])).rejects.toMatchObject({ code: "42501" });
      await expect(pg.query("UPDATE deck_versions SET name='Forged' WHERE id=$1", [version.id])).rejects.toMatchObject({ code: "42501" });
      await expect(pg.query("INSERT INTO deck_versions SELECT * FROM deck_versions")).rejects.toMatchObject({ code: "42501" });
      await expect(pg.query("SELECT * FROM restore_deck_version($1,$2,$3)", [ownerId, saved.id, version.id]))
        .rejects.toMatchObject({ code: "42501" });
    } finally { await pg.exec("RESET ROLE"); }
  });

  it.each(["/id/versions", "/id/versions/version/restore"])("requires authentication on %s", async (path) => {
    expect((await request(path, { userId: "invalid", method: path.endsWith("restore") ? "POST" : "GET" })).status).toBe(401);
  });

  it("serves owner-scoped history without caching and restores through the HTTP endpoint", async () => {
    const { saved, initial, version } = await seeded();
    const history = await request(`/${saved.id}/versions`);
    expect(history.status).toBe(200);
    expect(history.headers.get("cache-control")).toBe("no-store");
    expect(await history.json()).toEqual({ versions: [version] });
    const result = await request(`/${saved.id}/versions/${version.id}/restore`, { method: "POST", body: { confirm: true, user_id: otherId } });
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect((await result.json()).deck).toEqual(initial);
    expect((await service.listVersions(ownerId, saved.id))[0]).toMatchObject(snapshot(saved));
  });

  it("returns 400/404 through HTTP for unconfirmed, missing, and cross-account restore/history requests", async () => {
    const { saved, version } = await seeded();
    expect((await request(`/${saved.id}/versions/${version.id}/restore`, { method: "POST", body: { confirm: false } })).status).toBe(400);
    expect((await request(`/${saved.id}/versions/${missingId}/restore`, { method: "POST", body: { confirm: true } })).status).toBe(404);
    expect((await request(`/${saved.id}/versions`, { userId: otherId })).status).toBe(404);
    expect((await request(`/${saved.id}/versions/${version.id}/restore`, { method: "POST", body: { confirm: true }, userId: otherId })).status).toBe(404);
    expect(await service.getDeck(ownerId, saved.id)).toEqual(saved);
  });

  it.each(["listVersions", "restoreVersion"])("hides internal %s failures over HTTP", async (operation) => {
    const spy = vi.spyOn(service, operation).mockRejectedValue(new Error("secret database detail"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await request(operation === "listVersions" ? "/id/versions" : "/id/versions/version/restore", {
        method: operation === "listVersions" ? "GET" : "POST", body: operation === "listVersions" ? undefined : { confirm: true },
      });
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: operation === "listVersions" ? "Could not load version history." : "Could not restore deck." });
    } finally { spy.mockRestore(); log.mockRestore(); }
  });
});

describe("deck history service error boundaries", () => {
  it("treats an empty/null history query result as no previous versions", async () => {
    const query = { eq: () => query, order: () => query,
      then: (resolve) => resolve({ data: null, error: null }) };
    const service = createDeckService({ from: () => ({ select: () => query }) });
    vi.spyOn(service, "getDeck").mockResolvedValue({ id: missingId });
    expect(await service.listVersions(ownerId, missingId)).toEqual([]);
  });

  it("propagates archive read failures after verifying ownership", async () => {
    const service = createDeckService({ from: () => ({ select: () => query }) });
    const query = { eq: () => query, order: () => query,
      then: (resolve) => resolve({ data: null, error: { message: "offline" } }) };
    const get = vi.spyOn(service, "getDeck").mockResolvedValue({ id: missingId });
    await expect(service.listVersions(ownerId, missingId)).rejects.toThrow("Could not load version history: offline");
    expect(get).toHaveBeenCalledWith(ownerId, missingId);
  });

  it("passes only trusted owner/deck/version parameters to the atomic restore RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const service = createDeckService({ rpc });
    await expect(service.restoreVersion(ownerId, missingId, missingId, { confirm: true, owner_id: otherId, cards: [] }))
      .rejects.toMatchObject({ status: 404 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("restore_deck_version", {
      owner_id: ownerId, target_deck_id: missingId, version_id: missingId,
    });
  });

  it("reports restore database errors and null results", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "offline" } })
      .mockResolvedValueOnce({ data: null, error: null });
    const service = createDeckService({ rpc });
    await expect(service.restoreVersion(ownerId, missingId, missingId, { confirm: true })).rejects.toThrow("Could not restore deck: offline");
    await expect(service.restoreVersion(ownerId, missingId, missingId, { confirm: true })).rejects.toMatchObject({ status: 404 });
  });
});
