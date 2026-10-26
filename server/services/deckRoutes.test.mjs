import express from "express";
import { once } from "node:events";
import { beforeAll, afterAll, beforeEach, describe, it, expect, vi } from "vitest";
import { createDeckRouter } from "./deckRoutes.js";

describe("authenticated deck HTTP API", () => {
  let server, base;
  const service = Object.fromEntries(["listDecks", "createDeck", "renameDeck", "duplicateDeck", "deleteDeck"].map((key) => [key, vi.fn()]));
  beforeAll(async () => {
    const app = express();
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

  it.each([["", "GET"], ["", "POST"], ["/id", "PATCH"], ["/id/duplicate", "POST"], ["/id", "DELETE"]])(
    "requires authentication for %s %s", async (path, method) => {
      expect((await fetch(base + path, { method })).status).toBe(401);
      for (const operation of Object.values(service)) expect(operation).not.toHaveBeenCalled();
    },
  );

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
