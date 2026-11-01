import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock, getSessionMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  getSessionMock: vi.fn(),
}));

vi.mock("../lib/api", () => ({ apiFetch: apiFetchMock }));
vi.mock("../lib/supabase", () => ({
  supabase: { auth: { getSession: getSessionMock } },
}));

import Account from "./Account";

const avatars = [
  { id: "avatar-default", name: "Default", image_url: "https://cdn.test/default-avatar.png" },
  { id: "avatar-red", name: "Red", image_url: "https://cdn.test/red-avatar.png" },
];
const banners = [
  { id: "banner-default", name: "Default Banner", image_url: "https://cdn.test/default-banner.png" },
  { id: "banner-gold", name: "Gold Banner", image_url: "https://cdn.test/gold-banner.png" },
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

describe("Account profile customization", () => {
  beforeEach(() => {
    getSessionMock.mockResolvedValue({
      data: { session: { user: { email: "player@deckism.test" } } },
    });
    apiFetchMock.mockReset();
  });

  it("loads the saved profile name, avatar, and banner", async () => {
    apiFetchMock.mockResolvedValue(profileResponse({
      username: "CardMaster",
      description: "Building a new deck.",
      avatarId: "avatar-red",
      bannerId: "banner-gold",
    }));

    renderAccount();

    expect(await screen.findByRole("heading", { name: "CardMaster" })).toBeInTheDocument();
    expect(screen.getByText("Building a new deck.")).toBeInTheDocument();
    expect(screen.getByAltText("Profile avatar")).toHaveAttribute("src", avatars[1].image_url);
    await waitFor(() => expect(screen.getByLabelText("Profile display case")).toHaveStyle({
      backgroundImage: `url(${banners[1].image_url})`,
    }));
  });

  it("lists saved decks as selectable statistic views", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/decks") {
        return Promise.resolve({ json: async () => ({ decks: [
          { id: "deck-1", name: "Sukuna Control", cards: [], apCardIds: [] },
          { id: "deck-2", name: "Yuji Aggro", cards: [], apCardIds: [] },
        ] }) });
      }
      return Promise.resolve(profileResponse({
        username: "CardMaster",
        description: "Building a new deck.",
        avatarId: "avatar-red",
        bannerId: "banner-gold",
      }));
    });

    renderAccount();

    const deckSelect = await screen.findByLabelText("Select deck statistics");
    expect(deckSelect).toHaveValue("overall");
    await userEvent.setup().selectOptions(deckSelect, "deck-2");
    expect(deckSelect).toHaveValue("deck-2");
  });

  it("toggles the temporary profile-visibility preview", async () => {
    apiFetchMock.mockResolvedValue(profileResponse({
      username: "CardMaster",
      description: "Building a new deck.",
      avatarId: "avatar-red",
      bannerId: "banner-gold",
    }));

    renderAccount();

    const visibilityButton = await screen.findByRole("button", { name: "PROFILE: PUBLIC" });
    expect(visibilityButton).toHaveAttribute("aria-pressed", "true");
    await userEvent.setup().click(visibilityButton);
    expect(screen.getByRole("button", { name: "PROFILE: PRIVATE" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Visibility is a temporary preview and is not saved yet.")).toBeInTheDocument();
  });

  it("shows temporary match-history examples and expands them on request", async () => {
    apiFetchMock.mockResolvedValue(profileResponse({
      username: "CardMaster",
      description: "Building a new deck.",
      avatarId: "avatar-red",
      bannerId: "banner-gold",
    }));

    renderAccount();

    expect(await screen.findByText("VS Player One")).toBeInTheDocument();
    expect(screen.queryByText("VS Player Four")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "SHOW MORE" }));
    expect(screen.getByText("VS Player Four")).toBeInTheDocument();
  });

  it("saves profile text while preserving Inventory-selected cosmetics after a reload", async () => {
    const savedProfile = {
      username: "CardMaster",
      description: "Building a new deck.",
      avatarId: "avatar-default",
      bannerId: "banner-default",
    };
    apiFetchMock.mockImplementation(async (_path: string, options?: RequestInit) => {
      if (options?.method === "PATCH") {
        const body = JSON.parse(String(options.body));
        savedProfile.username = body.username;
        savedProfile.description = body.description;
        savedProfile.avatarId = body.avatarId;
        savedProfile.bannerId = body.bannerId;
        return new Response(null, { status: 204 });
      }
      return profileResponse(savedProfile);
    });
    const user = userEvent.setup();
    const firstRender = renderAccount();

    await screen.findByRole("heading", { name: "CardMaster" });
    await user.click(screen.getByRole("button", { name: "EDIT PROFILE" }));
    await user.clear(screen.getByLabelText("DISPLAY NAME"));
    await user.type(screen.getByLabelText("DISPLAY NAME"), "BannerAce");
    await user.clear(screen.getByLabelText("PROFILE DESCRIPTION"));
    await user.type(screen.getByLabelText("PROFILE DESCRIPTION"), "A saved profile.");
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/profile", expect.objectContaining({ method: "PATCH" })));
    expect(apiFetchMock).toHaveBeenLastCalledWith("/profile", expect.objectContaining({
      body: JSON.stringify({
        username: "BannerAce",
        description: "A saved profile.",
        avatarId: "avatar-default",
        bannerId: "banner-default",
      }),
    }));
    await screen.findByRole("button", { name: "EDIT PROFILE" });

    firstRender.unmount();
    renderAccount();

    expect(await screen.findByRole("heading", { name: "BannerAce" })).toBeInTheDocument();
    expect(screen.getByText("A saved profile.")).toBeInTheDocument();
    expect(screen.getByAltText("Profile avatar")).toHaveAttribute("src", avatars[0].image_url);
    await waitFor(() => expect(screen.getByLabelText("Profile display case")).toHaveStyle({
      backgroundImage: `url(${banners[0].image_url})`,
    }));
  });
});
