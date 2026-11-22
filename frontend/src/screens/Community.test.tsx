import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));
vi.mock("../lib/api", () => ({ apiFetch: apiFetchMock }));

import Community from "./Community";

const players = {
  search: { id: "search-player", username: "Search Player", isPrivate: false, online: true, avatar: null },
  outgoing: { id: "outgoing-player", username: "Outgoing Player", isPrivate: false, online: false, avatar: null },
  incoming: { id: "incoming-player", username: "Incoming Player", isPrivate: false, online: true, avatar: null },
  friend: { id: "friend-player", username: "Friend Player", isPrivate: false, online: false, avatar: null },
};

function response(data: unknown = {}) {
  return Promise.resolve({ json: async () => data });
}

function renderCommunity() {
  return render(<MemoryRouter><Community /></MemoryRouter>);
}

describe("Community friends", () => {
  beforeEach(() => apiFetchMock.mockReset());

  it("loads saved friends and accepts an incoming request", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/friends") return response({ friends: [players.friend], outgoing: [], incoming: [players.incoming] });
      if (path === `/friends/requests/${players.incoming.id}/accept`) return response();
      return response();
    });
    const user = userEvent.setup();
    renderCommunity();

    expect(await screen.findByText("Friend Player")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "VIEW FRIEND REQUESTS" }));
    await user.click(screen.getByRole("button", { name: "Accept friend request from Incoming Player" }));

    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith(
      `/friends/requests/${players.incoming.id}/accept`,
      { method: "POST" },
    ));
    expect(screen.queryByText("Incoming Player")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "BACK TO FRIENDS" }));
    expect(screen.getByText("Incoming Player")).toBeInTheDocument();
  });

  it("sends and cancels a persisted friend request", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/friends") return response({ friends: [], outgoing: [], incoming: [] });
      if (typeof path === "string" && path.startsWith("/users/search")) return response({ players: [players.search] });
      return response();
    });
    const user = userEvent.setup();
    renderCommunity();
    await user.type(screen.getByLabelText("SEARCH"), "se");
    await screen.findByText("Search Player");
    await user.click(screen.getByRole("button", { name: "Send friend request to Search Player" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/friends/requests", expect.objectContaining({
      method: "POST", body: JSON.stringify({ userId: players.search.id }),
    })));
    await user.click(screen.getByRole("button", { name: "Cancel friend request to Search Player" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith(
      `/friends/requests/${players.search.id}`,
      { method: "DELETE" },
    ));
  });

  it("denies requests and removes saved friends only after confirmation", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/friends") return response({ friends: [players.friend], outgoing: [players.outgoing], incoming: [players.incoming] });
      return response();
    });
    const user = userEvent.setup();
    renderCommunity();
    await screen.findByText("Friend Player");
    await user.click(screen.getByRole("button", { name: "VIEW FRIEND REQUESTS" }));
    await user.click(screen.getByRole("button", { name: "Deny friend request from Incoming Player" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith(`/friends/requests/${players.incoming.id}`, { method: "DELETE" }));
    await user.click(screen.getByRole("button", { name: "BACK TO FRIENDS" }));
    await user.click(screen.getByRole("button", { name: "Remove Friend Player as a friend" }));
    expect(apiFetchMock).not.toHaveBeenCalledWith(`/friends/${players.friend.id}`, expect.anything());
    await user.click(screen.getByRole("button", { name: "Remove friend" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith(`/friends/${players.friend.id}`, { method: "DELETE" }));
    expect(screen.queryByText("Friend Player")).not.toBeInTheDocument();
  });
});
