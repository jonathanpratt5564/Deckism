// npm --prefix frontend test -- tests/frontend/screens/Account.test.tsx
// - Loads the saved profile name, avatar, and banner.
// - Opens Cosmetics from Profile and equips an owned banner from the Banners tab.
// - Returns from editing to the saved profile through the Profile button.
// - Lists saved decks as selectable statistic views.
// - Toggles the temporary profile-visibility preview.
// - Shows saved match history and expands it on request.
// - Saves profile text while preserving Inventory-selected cosmetics after a reload.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock, getSessionMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  getSessionMock: vi.fn(),
}));

vi.mock("../../../frontend/src/lib/api", () => ({ apiFetch: apiFetchMock, cardImageUrl: (id: string) => `/card-images/${id}` }));
vi.mock("../../../frontend/src/lib/supabase", () => ({
  supabase: { auth: { getSession: getSessionMock } },
}));

import Account from "../../../frontend/src/screens/Account";
import Inventory from "../../../frontend/src/screens/Inventory";

const avatars = [
  {
    id: "avatar-default",
    name: "Default",
    image_url: "https://cdn.test/default-avatar.png",
  },
  {
    id: "avatar-red",
    name: "Red",
    image_url: "https://cdn.test/red-avatar.png",
  },
];
const banners = [
  {
    id: "banner-default",
    name: "Default Banner",
    image_url: "https://cdn.test/default-banner.png",
  },
  {
    id: "banner-gold",
    name: "Gold Banner",
    image_url: "https://cdn.test/gold-banner.png",
  },
];

function profileResponse(profile: {
  username: string;
  description: string;
  avatarId: string;
  bannerId: string;
}) {
  return {
    json: async () => ({
      username: profile.username,
      description: profile.description,
      avatar: avatars.find((avatar) => avatar.id === profile.avatarId) ?? null,
      avatar_id: profile.avatarId,
      banner: banners.find((banner) => banner.id === profile.bannerId) ?? null,
      banner_id: profile.bannerId,
      availableAvatars: avatars,
      availableBanners: banners,
    }),
  };
}

function renderAccount() {
  return render(
    <MemoryRouter>
      <Account />
    </MemoryRouter>,
  );
}

const historyMatch = (
  id: string,
  opponent: string,
  result: "win" | "loss",
  playedAt: string,
) => ({
  id,
  result,
  matchType: "casual",
  reason: "life",
  playedAt,
  opponent: { id: `${id}-opponent`, username: opponent, avatarUrl: "" },
  yourDeck: null,
  ranked: null,
});

describe("Account profile customization", () => {
  beforeEach(() => {
    getSessionMock.mockResolvedValue({
      data: { session: { user: { email: "player@deckism.test" } } },
    });
    apiFetchMock.mockReset();
  });

  it("opens Cosmetics from Profile and equips an owned banner", async () => {
    const banner = { id: "banner-gold", name: "Gold Banner", type: "banner", rarity: "rare", imageUrl: banners[1].image_url };
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === "/cosmetics") {
        return { json: async () => ({ items: [banner], equipped: { avatar: null, banner: null, board: null, card_back: null } }) };
      }
      if (path === "/cosmetics/equip") return { ok: true };
      return profileResponse({ username: "CardMaster", description: "", avatarId: "avatar-default", bannerId: "banner-default" });
    });
    render(
      <MemoryRouter initialEntries={["/account"]}>
        <Routes>
          <Route path="/account" element={<Account />} />
          <Route path="/inventory" element={<Inventory />} />
        </Routes>
      </MemoryRouter>,
    );
    const user = userEvent.setup();
    const cosmetics = await screen.findByRole("button", { name: "COSMETICS" });
    expect(screen.queryByRole("button", { name: "BANNERS" })).not.toBeInTheDocument();
    await user.click(cosmetics);
    await user.click(screen.getByRole("tab", { name: /banners/i }));
    expect(screen.getByRole("tab", { name: /banners/i })).toHaveAttribute("aria-selected", "true");
    await user.click(await screen.findByRole("button", { name: "Equip Gold Banner" }));
    expect(await screen.findByRole("button", { name: "Unequip Gold Banner" })).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/cosmetics/equip", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ type: "banner", cosmeticId: banner.id }),
    }));
  });

  it("loads the saved profile name, avatar, and banner", async () => {
    apiFetchMock.mockResolvedValue(
      profileResponse({
        username: "CardMaster",
        description: "Building a new deck.",
        avatarId: "avatar-red",
        bannerId: "banner-gold",
      }),
    );

    renderAccount();

    expect(
      await screen.findByRole("heading", { name: "CardMaster" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Building a new deck.")).toBeInTheDocument();
    expect(screen.getByAltText("Profile avatar")).toHaveAttribute(
      "src",
      avatars[1].image_url,
    );
    expect(
      screen.queryByLabelText("Profile display case"),
    ).not.toBeInTheDocument();
  });

  it("returns to the saved profile without an avatar picker in edit mode", async () => {
    apiFetchMock.mockResolvedValue(
      profileResponse({
        username: "CardMaster",
        description: "Building a new deck.",
        avatarId: "avatar-default",
        bannerId: "banner-default",
      }),
    );
    const user = userEvent.setup();

    renderAccount();

    await user.click(
      await screen.findByRole("button", { name: "EDIT PROFILE" }),
    );
    expect(screen.queryByRole("group", { name: "Choose an avatar" })).not.toBeInTheDocument();
    const nameInput = screen.getByLabelText("DISPLAY NAME");
    await user.clear(nameInput);
    await user.type(nameInput, "UnsavedName");
    await user.click(screen.getByRole("button", { name: "PROFILE" }));

    expect(screen.getByRole("heading", { name: "CardMaster" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "HOME" })).toBeInTheDocument();
    expect(screen.queryByLabelText("DISPLAY NAME")).not.toBeInTheDocument();
    expect(screen.getByAltText("Profile avatar")).toHaveAttribute(
      "src",
      avatars[0].image_url,
    );
  });

  it("lists saved decks as selectable statistic views", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/decks") {
        return Promise.resolve({
          json: async () => ({
            decks: [
              {
                id: "deck-1",
                name: "Sukuna Control",
                cards: [],
                apCardIds: [],
              },
              { id: "deck-2", name: "Yuji Aggro", cards: [], apCardIds: [] },
            ],
          }),
        });
      }
      if (path === "/profile/statistics") {
        return Promise.resolve({
          json: async () => ({
            matchesPlayed: 6,
            wins: 4,
            losses: 2,
            winRate: 67,
            mostUsedDeckId: "deck-1",
          }),
        });
      }
      if (path === "/profile/statistics?deckId=deck-2") {
        return Promise.resolve({
          json: async () => ({
            matchesPlayed: 3,
            wins: 3,
            losses: 0,
            winRate: 100,
          }),
        });
      }
      return Promise.resolve(
        profileResponse({
          username: "CardMaster",
          description: "Building a new deck.",
          avatarId: "avatar-red",
          bannerId: "banner-gold",
        }),
      );
    });

    renderAccount();

    const deckSelect = await screen.findByLabelText("Select deck statistics");
    expect(deckSelect).toHaveValue("overall");
    expect(
      screen.getByRole("heading", { name: "STATISTICS" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("67%")).toBeInTheDocument());
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getAllByText("Sukuna Control")).toHaveLength(2);
    await userEvent.setup().selectOptions(deckSelect, "deck-2");
    expect(deckSelect).toHaveValue("deck-2");
    expect(
      screen.getByRole("heading", { name: "DECK STATISTICS" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("100%")).toBeInTheDocument());
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/profile/statistics?deckId=deck-2",
      expect.anything(),
    );
  });

  it("toggles the temporary profile-visibility preview", async () => {
    apiFetchMock.mockResolvedValue(
      profileResponse({
        username: "CardMaster",
        description: "Building a new deck.",
        avatarId: "avatar-red",
        bannerId: "banner-gold",
      }),
    );

    renderAccount();

    const visibilityButton = await screen.findByRole("button", {
      name: "PROFILE: PUBLIC",
    });
    expect(visibilityButton).toHaveAttribute("aria-pressed", "true");
    await userEvent.setup().click(visibilityButton);
    expect(
      screen.getByRole("button", { name: "PROFILE: PRIVATE" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByText("Your profile is hidden from other players."),
    ).toBeInTheDocument();
  });

  it("shows saved match history and expands it on request", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/profile/match-history?limit=100") {
        return Promise.resolve({
          json: async () => ({
            matches: [
              historyMatch("match-1", "Player One", "win", "2026-11-01"),
              historyMatch("match-2", "Player Two", "loss", "2026-10-31"),
              historyMatch("match-3", "Player Three", "win", "2026-10-30"),
              historyMatch("match-4", "Player Four", "win", "2026-10-29"),
            ],
          }),
        });
      }
      if (path === "/profile/statistics") {
        return Promise.resolve({
          json: async () => ({
            matchesPlayed: 4,
            wins: 3,
            losses: 1,
            winRate: 75,
          }),
        });
      }
      return Promise.resolve(
        profileResponse({
          username: "CardMaster",
          description: "Building a new deck.",
          avatarId: "avatar-red",
          bannerId: "banner-gold",
        }),
      );
    });

    renderAccount();

    expect(await screen.findByText("VS Player One")).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(screen.queryByText("VS Player Four")).not.toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "SHOW MORE" }));
    expect(screen.getByText("VS Player Four")).toBeInTheDocument();
  });

  it("saves profile text while preserving Inventory-selected cosmetics after a reload", async () => {
    const savedProfile = {
      username: "CardMaster",
      description: "Building a new deck.",
      avatarId: "avatar-default",
      bannerId: "banner-default",
    };
    apiFetchMock.mockImplementation(
      async (_path: string, options?: RequestInit) => {
        if (options?.method === "PATCH") {
          const body = JSON.parse(String(options.body));
          savedProfile.username = body.username;
          savedProfile.description = body.description;
          savedProfile.avatarId = body.avatarId;
          savedProfile.bannerId = body.bannerId;
          return new Response(null, { status: 204 });
        }
        return profileResponse(savedProfile);
      },
    );
    const user = userEvent.setup();
    const firstRender = renderAccount();

    await screen.findByRole("heading", { name: "CardMaster" });
    await user.click(screen.getByRole("button", { name: "EDIT PROFILE" }));
    await user.clear(screen.getByLabelText("DISPLAY NAME"));
    await user.type(screen.getByLabelText("DISPLAY NAME"), "BannerAce");
    await user.clear(screen.getByLabelText("PROFILE DESCRIPTION"));
    await user.type(
      screen.getByLabelText("PROFILE DESCRIPTION"),
      "A saved profile.",
    );
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith(
        "/profile",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    expect(apiFetchMock).toHaveBeenLastCalledWith(
      "/profile",
      expect.objectContaining({
        body: JSON.stringify({
          username: "BannerAce",
          description: "A saved profile.",
          avatarId: "avatar-default",
          bannerId: "banner-default",
          favoriteCardId: null,
          favoriteDeckId: null,
          showcaseCardIds: [],
          isPublic: true,
        }),
      }),
    );
    await screen.findByRole("button", { name: "EDIT PROFILE" });

    firstRender.unmount();
    renderAccount();

    expect(
      await screen.findByRole("heading", { name: "BannerAce" }),
    ).toBeInTheDocument();
    expect(screen.getByText("A saved profile.")).toBeInTheDocument();
    expect(screen.getByAltText("Profile avatar")).toHaveAttribute(
      "src",
      avatars[0].image_url,
    );
    expect(
      screen.queryByLabelText("Profile display case"),
    ).not.toBeInTheDocument();
  });

  it("shows a card preview popup when hovering favorite card and showcase deck card options", async () => {
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === "/decks") {
        return {
          json: async () => ({
            decks: [{ id: "deck-1", name: "My Sukuna", cards: [{ cardId: "JJK-1-036", quantity: 4 }], apCardIds: [] }],
          }),
        };
      }
      if (path.startsWith("/profile/statistics")) {
        return { json: async () => ({ matchesPlayed: 0, wins: 0, losses: 0, winRate: 0 }) };
      }
      if (path.startsWith("/profile/match-history")) {
        return { json: async () => ({ matches: [] }) };
      }
      return profileResponse({
        username: "CardMaster",
        description: "Building a new deck.",
        avatarId: "avatar-default",
        bannerId: "banner-default",
      });
    });
    const user = userEvent.setup();
    renderAccount();
    await screen.findByRole("heading", { name: "CardMaster" });
    await user.click(screen.getByRole("button", { name: "EDIT PROFILE" }));

    // Open favorite card picker and hover a searched card option
    await user.click(screen.getByRole("button", { name: /FAVORITE CARD/i }));
    await user.type(screen.getByLabelText("Search favorite card"), "JJK-1-038");
    const yujiOption = screen.getByRole("button", { name: /Yuji Itadori.*JJK-1-038/ });
    await user.hover(yujiOption);
    expect(screen.getByRole("tooltip", { name: "Yuji Itadori preview" })).toBeInTheDocument();

    // Select favorite card
    await user.click(yujiOption);
    expect(screen.queryByRole("tooltip", { name: "Yuji Itadori preview" })).not.toBeInTheDocument();

    // Pick a favorite deck and hover a showcase card checkbox option
    await user.selectOptions(screen.getByLabelText("FAVORITE DECK"), "deck-1");
    const showcaseLabel = screen.getByLabelText("Kiyotaka Ijichi").closest("label")!;
    await user.hover(showcaseLabel);
    expect(screen.getByRole("tooltip", { name: "Kiyotaka Ijichi preview" })).toBeInTheDocument();
  });
});
