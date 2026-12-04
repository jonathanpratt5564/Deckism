// npm test -- tests/server/accounts/accountService.test.mjs
// - Validates and saves a trimmed email as confirmed.
// - Removes match history before deleting the auth user.
// - Does not delete the auth user if match history cleanup fails.

import { describe, expect, it, vi } from "vitest";
import { createAccountService } from "../../../server/services/accountService.js";

describe("account service", () => {
  it("validates and saves a trimmed email as confirmed", async () => {
    const updateUserById = vi.fn(async () => ({
      data: { user: { email: "new@example.test" } },
      error: null,
    }));
    const service = createAccountService({ auth: { admin: { updateUserById } } });

    await expect(service.updateEmail("user-1", "  new@example.test  ")).resolves.toEqual({
      email: "new@example.test",
    });
    expect(updateUserById).toHaveBeenCalledWith("user-1", {
      email: "new@example.test",
      email_confirm: true,
    });
    await expect(service.updateEmail("user-1", "invalid")).rejects.toMatchObject({
      status: 400,
    });
    expect(updateUserById).toHaveBeenCalledTimes(1);
  });

  it("removes match history before deleting the auth user", async () => {
    const order = [];
    const query = {
      delete: vi.fn(() => query),
      or: vi.fn(async (filter) => {
        order.push("match-history");
        expect(filter).toBe("winner_id.eq.user-1,loser_id.eq.user-1");
        return { error: null };
      }),
    };
    const deleteUser = vi.fn(async () => {
      order.push("auth-user");
      return { error: null };
    });
    const leaveAccount = vi.fn(() => order.push("lobby"));
    const service = createAccountService(
      { from: vi.fn(() => query), auth: { admin: { deleteUser } } },
      { leaveAccount },
    );

    await expect(service.deleteAccount("user-1")).resolves.toBeUndefined();
    expect(leaveAccount).toHaveBeenCalledWith("user-1");
    expect(deleteUser).toHaveBeenCalledWith("user-1");
    expect(order).toEqual(["lobby", "match-history", "auth-user"]);
  });

  it("does not delete the auth user if match history cleanup fails", async () => {
    const deleteUser = vi.fn();
    const query = {
      delete: () => query,
      or: async () => ({ error: new Error("database unavailable") }),
    };
    const service = createAccountService({
      from: () => query,
      auth: { admin: { deleteUser } },
    });

    await expect(service.deleteAccount("user-1")).rejects.toThrow("database unavailable");
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
