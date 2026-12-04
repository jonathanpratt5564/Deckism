// npm --prefix frontend test -- tests/frontend/screens/Settings.test.tsx
// - Saves an email change through the account API.
// - Requires matching passwords, then updates and clears both password fields.
// - Deletes only after the user types the confirmation word.
// - Saves the email verification setting for password-based accounts.
// - Prevents enabling email verification while signed in with Google.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock, getUserMock, updateUserMock, signOutMock, navigateMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  getUserMock: vi.fn(),
  updateUserMock: vi.fn(),
  signOutMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("../../../frontend/src/lib/api", () => ({ apiFetch: apiFetchMock }));
vi.mock("../../../frontend/src/lib/supabase", () => ({
  supabase: { auth: { getUser: getUserMock, updateUser: updateUserMock, signOut: signOutMock } },
}));
vi.mock("../../../frontend/src/components/GameSettingsPanel", () => ({ default: () => null }));
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => navigateMock };
});

import Settings from "../../../frontend/src/screens/Settings";

function response(body: unknown = {}) {
  return { json: async () => body };
}

function renderSettings() {
  return render(<MemoryRouter><Settings /></MemoryRouter>);
}

describe("account settings", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    apiFetchMock.mockImplementation(async (path: string) =>
      path === "/settings/preferences" ? response({ twoFactorEmail: false }) : response({ email: "new@example.test" }),
    );
    getUserMock.mockReset().mockResolvedValue({
      data: { user: { email: "player@example.test", app_metadata: { provider: "email" }, identities: [] } },
      error: null,
    });
    updateUserMock.mockReset().mockResolvedValue({ error: null });
    signOutMock.mockReset().mockResolvedValue({ error: null });
    navigateMock.mockReset();
  });

  it("saves an email change through the account API", async () => {
    const user = userEvent.setup();
    renderSettings();
    await screen.findByText("Current email: player@example.test");
    await user.type(screen.getByLabelText("NEW EMAIL"), "new@example.test");
    await user.click(screen.getByRole("button", { name: "UPDATE EMAIL" }));

    expect(await screen.findByText("Email address updated.")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/account/email", expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ email: "new@example.test" }),
    }));
  });

  it("requires matching passwords, then updates and clears both password fields", async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.type(screen.getByLabelText("NEW PASSWORD"), "password-one");
    await user.type(screen.getByLabelText("CONFIRM NEW PASSWORD"), "password-two");
    await user.click(screen.getByRole("button", { name: "UPDATE PASSWORD" }));
    expect(await screen.findByText("The passwords do not match.")).toBeInTheDocument();
    expect(updateUserMock).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("CONFIRM NEW PASSWORD"));
    await user.type(screen.getByLabelText("CONFIRM NEW PASSWORD"), "password-one");
    await user.click(screen.getByRole("button", { name: "UPDATE PASSWORD" }));
    expect(await screen.findByText("Password updated.")).toBeInTheDocument();
    expect(updateUserMock).toHaveBeenCalledWith({ password: "password-one" });
    expect(screen.getByLabelText("NEW PASSWORD")).toHaveValue("");
    expect(screen.getByLabelText("CONFIRM NEW PASSWORD")).toHaveValue("");
  });

  it("deletes only after the user types the confirmation word", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockImplementation(async (path: string) =>
      path === "/settings/preferences" ? response({ twoFactorEmail: false }) : { status: 204 },
    );
    renderSettings();
    await user.click(screen.getByRole("button", { name: "DELETE ACCOUNT" }));
    const confirm = screen.getByLabelText("TYPE CONFIRM TO CONTINUE");
    expect(screen.getByRole("button", { name: "CONFIRM DELETE" })).toBeDisabled();
    await user.type(confirm, "confirm");
    await user.click(screen.getByRole("button", { name: "CONFIRM DELETE" }));

    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/account", { method: "DELETE" }));
    expect(signOutMock).toHaveBeenCalledWith({ scope: "local" });
    expect(navigateMock).toHaveBeenCalledWith("/", { replace: true });
  });

  it("saves the email verification setting for password-based accounts", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "/settings/preferences" && options?.method === "PATCH") return response({ twoFactorEmail: true });
      if (path === "/settings/preferences") return response({ twoFactorEmail: false });
      return response({ email: "player@example.test" });
    });
    renderSettings();
    const toggle = await screen.findByLabelText("EMAIL SIGN-IN VERIFICATION");
    await user.click(toggle);

    expect(await screen.findByText("Email sign-in verification enabled.")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/settings/preferences", expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ twoFactorEmail: true }),
    }));
  });

  it("prevents enabling email verification while signed in with Google", async () => {
    getUserMock.mockResolvedValue({
      data: { user: { email: "google@example.test", app_metadata: { provider: "google" }, identities: [] } },
      error: null,
    });
    renderSettings();
    const user = userEvent.setup();
    const toggle = await screen.findByLabelText("EMAIL SIGN-IN VERIFICATION");
    await waitFor(() => expect(toggle).toBeDisabled());
    expect(screen.getByText("Email verification is unavailable for Google sign-in accounts.")).toBeInTheDocument();
    await user.click(toggle);
    expect(apiFetchMock).not.toHaveBeenCalledWith("/settings/preferences", expect.objectContaining({ method: "PATCH" }));
  });
});
