// npm test -- tests/server/accounts/friendService.test.mjs
// - Persists sent, accepted, denied, cancelled, and removed friend relationships for both users.

import { expect, it } from "vitest";
import { createFriendService } from "../../../server/services/friendService.js";

function database() {
  const tables = {
    profiles: [
      { id: "alice", username: "Alice", avatar_id: null, is_public: true },
      { id: "bob", username: "Bob", avatar_id: null, is_public: true },
    ],
    friend_requests: [],
  };
  function query(table, operation = "read", updateValues = null) {
    const filters = [];
    const values = updateValues;
    let or = null;
    const rows = () => (tables[table] ?? []).filter((row) => filters.every(([key, value]) => Array.isArray(value) ? value.includes(row[key]) : row[key] === value));
    const matchesOr = (row) => !or || [...or.matchAll(/requester_id\.eq\.([^,\)]+),recipient_id\.eq\.([^,\)]+),status\.eq\.([^\)]+)/g)]
      .some(([, requester, recipient, status]) => row.requester_id === requester && row.recipient_id === recipient && row.status === status);
    const resolve = () => {
      const matching = rows().filter(matchesOr);
      if (operation === "update") matching.forEach((row) => Object.assign(row, values));
      if (operation === "delete") {
        tables[table] = tables[table].filter((row) => !matching.includes(row));
      }
      return operation === "delete" ? matching : matching;
    };
    const chain = {
      select: () => chain,
      eq: (key, value) => { filters.push([key, value]); return chain; },
      in: (key, value) => { filters.push([key, value]); return chain; },
      order: () => chain,
      or: (value) => { or = value; return chain; },
      maybeSingle: async () => ({ data: resolve()[0] ?? null, error: null }),
      then: (done) => Promise.resolve({ data: resolve(), error: null }).then(done),
    };
    return chain;
  }
  return {
    tables,
    from(table) {
      return {
        select: () => query(table),
        insert: async (row) => { tables[table].push({ ...row, status: "pending" }); return { error: null }; },
        update: (values) => query(table, "update", values),
        delete: () => query(table, "delete"),
      };
    },
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  };
}

it("persists friend-request lifecycle changes for both users", async () => {
  const db = database();
  const service = createFriendService(db);
  await service.sendRequest("alice", "bob");
  await expect(service.getSocial("alice")).resolves.toMatchObject({ outgoing: [{ id: "bob" }] });
  await expect(service.getSocial("bob")).resolves.toMatchObject({ incoming: [{ id: "alice" }] });

  await service.acceptRequest("bob", "alice");
  await expect(service.getSocial("alice")).resolves.toMatchObject({ friends: [{ id: "bob" }], outgoing: [] });
  await expect(service.getSocial("bob")).resolves.toMatchObject({ friends: [{ id: "alice" }], incoming: [] });

  await service.removeFriend("alice", "bob");
  await expect(service.getSocial("alice")).resolves.toMatchObject({ friends: [] });

  await service.sendRequest("alice", "bob");
  await service.dismissRequest("bob", "alice");
  await expect(service.getSocial("bob")).resolves.toMatchObject({ incoming: [] });
  await service.sendRequest("alice", "bob");
  await service.dismissRequest("alice", "bob");
  await expect(service.getSocial("alice")).resolves.toMatchObject({ outgoing: [] });
});
