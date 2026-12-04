// npm test -- tests/server/decks/deckRoutes.test.mjs
// - Requires authentication for listing, creating, renaming, updating settings, saving, duplicating, and
//   deleting decks.
// - Saves settings for the authenticated owner and returns the persisted deck.
// - Allows the browser preflight and authenticated PUT used to save a deck.
// - Does not allow preflights from other origins.
// - Returns the saved list and capacity without caching.
// - Routes create, rename, and duplicate requests to the authenticated owner's operations and returns the
//   expected status and payload.
// - Passes confirmation and returns 204 only after successful deletion.
// - Preserves expected HTTP 400, 404, and 409 responses.
// - Hides internal database error details.

import express from "express";
import { once } from "node:events";
import { beforeAll, afterAll, beforeEach, describe, it, expect, vi } from "vitest";
import { createDeckRouter } from "../../../server/services/deckRoutes.js";
import { createClientCors } from "../../../server/services/clientCors.js";

describe("authenticated deck HTTP API", () => {
  let server, base;
  const service = Object.fromEntries(["listDecks", "getDeck", "updateDeckContents", "updateDeckSettings", "createDeck", "renameDeck", "duplicateDeck", "deleteDeck"].map((key) => [key, vi.fn()]));
  beforeAll(async () => {
    const app = express();
    app.use(createClientCors("https://deckism.example"));
    app.use(express.json());
    app.use("/decks", createDeckRouter(service, (req, res, next) => {
      if (req.headers.authorization !== "Bearer valid") return res.sendStatus(401);
      req.user = { id: "authenticated-owner" };
      next();
    }));
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${server.address().port}/decks`;
  });
  beforeEach(() => vi.resetAllMocks());
  afterAll(async () => { await new Promise((resolve) => server.close(resolve)); });
  const request = (path = "", method = "GET", body) => fetch(base + path, {
    method, headers: { Authorization: "Bearer valid", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  it.each([["", "GET"], ["", "POST"], ["/id", "PATCH"], ["/id/settings", "PATCH"], ["/id", "PUT"], ["/id/duplicate", "POST"], ["/id", "DELETE"]])(
    "requires authentication for %s %s", async (path, method) => {
      expect((await fetch(base + path, { method })).status).toBe(401);
      for (const operation of Object.values(service)) expect(operation).not.toHaveBeenCalled();
    },
  );

  it("saves settings for the authenticated owner and returns the persisted deck", async () => {
    const settings = { isArchived: false };
    service.updateDeckSettings.mockResolvedValue({ id: "id", isFavorite: true, ...settings });
    const response = await request("/id/settings", "PATCH", settings);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deck: { id: "id", isFavorite: true, ...settings } });
    expect(service.updateDeckSettings).toHaveBeenCalledWith("authenticated-owner", "id", settings);
  });

  it("allows the browser preflight and authenticated PUT used to save a deck", async () => {
    const origin = "https://deckism.example";
    const preflight = await fetch(base + "/id", {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(origin);
    expect(preflight.headers.get("access-control-allow-methods").split(/,\s*/)).toContain("PUT");
    expect(preflight.headers.get("access-control-allow-headers")).toBe("Authorization, Content-Type");
    for (const operation of Object.values(service)) expect(operation).not.toHaveBeenCalled();

    const contents = { cards: [{ cardId: "JJK-1-036", quantity: 2 }], apCardIds: ["JJK-1-AP01"] };
    service.updateDeckContents.mockResolvedValue({ id: "id", ...contents });
    const saved = await fetch(base + "/id", {
      method: "PUT",
      headers: { Origin: origin, Authorization: "Bearer valid", "Content-Type": "application/json" },
      body: JSON.stringify(contents),
    });
    expect(saved.status).toBe(200);
    expect(saved.headers.get("access-control-allow-origin")).toBe(origin);
    expect(await saved.json()).toEqual({ deck: { id: "id", ...contents } });
    expect(service.updateDeckContents).toHaveBeenCalledWith("authenticated-owner", "id", contents);
  });

  it("does not allow preflights from other origins", async () => {
    const response = await fetch(base + "/id", {
      method: "OPTIONS",
      headers: { Origin: "https://other.example", "Access-Control-Request-Method": "PUT" },
    });
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(response.headers.get("access-control-allow-methods")).toBeNull();
  });

  it("returns the saved list and capacity without caching", async () => {
    service.listDecks.mockResolvedValue([{ id: "saved", slot: 1 }]);
    const response = await request();
    expect(await response.json()).toEqual({ decks: [{ id: "saved", slot: 1 }], maxDecks: 10 });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(service.listDecks).toHaveBeenCalledWith("authenticated-owner");
  });

  it.each([
    ["", "POST", "createDeck", [{ name: "New" }]],
    ["/id", "PATCH", "renameDeck", ["id", { name: "New" }]],
    ["/id/duplicate", "POST", "duplicateDeck", ["id", { name: "New" }]],
  ])("routes %s %s to its operation", async (path, method, operation, args) => {
    service[operation].mockResolvedValue({ id: "result" });
    const response = await request(path, method, { name: "New" });
    expect(response.status).toBe(method === "POST" ? 201 : 200);
    expect(await response.json()).toEqual({ deck: { id: "result" } });
    expect(service[operation]).toHaveBeenCalledWith("authenticated-owner", ...args);
  });

  it("passes confirmation and returns 204 only after successful deletion", async () => {
    service.deleteDeck.mockResolvedValue(undefined);
    const response = await request("/id", "DELETE", { confirm: true });
    expect(response.status).toBe(204);
    expect(service.deleteDeck).toHaveBeenCalledWith("authenticated-owner", "id", { confirm: true });
    expect(await response.text()).toBe("");
  });

  it.each([400, 404, 409])("preserves expected error status %i", async (status) => {
    service.duplicateDeck.mockRejectedValue(Object.assign(new Error("Expected failure"), { status }));
    const response = await request("/id/duplicate", "POST");
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: "Expected failure" });
  });

  it("hides internal database error details", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      service.listDecks.mockRejectedValue(new Error("private database details"));
      const response = await request();
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "Could not load decks." });
    } finally { spy.mockRestore(); }
  });
});
