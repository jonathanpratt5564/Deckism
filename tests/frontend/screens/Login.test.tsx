// npm --prefix frontend test -- tests/frontend/screens/Login.test.tsx
// - Rejects an invalid email without attempting password sign-in.
// - Checks account settings after the password succeeds.
// - Sends a Supabase email link only after a correct password when 2FA is enabled.
// - Keeps Google login on the provider flow without sending a second email link.
// - Does not send a verification link after an incorrect password.
// - Lets a locked-out user request a password reset.
// - Allows another verification request after an expired link error.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signInMock, signInAsGuestMock, signInWithGoogleMock, otpMock, signOutMock, resetMock, apiFetchMock } = vi.hoisted(() => ({
  signInMock: vi.fn(),
  signInAsGuestMock: vi.fn(),
  signInWithGoogleMock: vi.fn(),
  otpMock: vi.fn(),
  signOutMock: vi.fn(),
  resetMock: vi.fn(),
  apiFetchMock: vi.fn(),
}));

vi.mock("../../../frontend/src/lib/auth", () => ({
  signIn: signInMock,
  signInAsGuest: signInAsGuestMock,
  signInWithGoogle: signInWithGoogleMock,
}));
vi.mock("../../../frontend/src/lib/api", () => ({ apiFetch: apiFetchMock }));
vi.mock("../../../frontend/src/lib/supabase", () => ({
  supabase: { auth: { signInWithOtp: otpMock, signOut: signOutMock, resetPasswordForEmail: resetMock } },
}));

import Login from "../../../frontend/src/screens/Login";

function jsonResponse(body: unknown) {
  return { json: async () => body };
}

function renderLogin() {
  return render(<MemoryRouter><Login /></MemoryRouter>);
}

describe("Login", () => {
  beforeEach(() => {
    sessionStorage.clear();
    signInMock.mockReset().mockResolvedValue({
      data: { user: { email: "player@example.test" }, session: { access_token: "token" } },
      error: null,
    });
    signInAsGuestMock.mockReset().mockResolvedValue({ error: null });
    signInWithGoogleMock.mockReset().mockResolvedValue({ error: null });
    otpMock.mockReset().mockResolvedValue({ error: null });
    signOutMock.mockReset().mockResolvedValue({ error: null });
    resetMock.mockReset().mockResolvedValue({ error: null });
    apiFetchMock.mockReset().mockResolvedValue(jsonResponse({ twoFactorEmail: false }));
    window.history.replaceState({}, "", "/");
  });

  it("rejects an invalid email without attempting password sign-in", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByPlaceholderText("Email"), "not-an-email");
    await user.type(screen.getByPlaceholderText("Password"), "password");
    await user.click(screen.getByRole("button", { name: "Sign In" }));
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("checks account settings after the password succeeds", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByPlaceholderText("Email"), "player@example.test");
    await user.type(screen.getByPlaceholderText("Password"), "correct-password");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Signed in successfully")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/settings/preferences");
    expect(otpMock).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("deckism-password-check-in-progress")).toBeNull();
  });

  it("sends a Supabase email link only after a correct password when 2FA is enabled", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockResolvedValue(jsonResponse({ twoFactorEmail: true }));
    renderLogin();
    await user.type(screen.getByPlaceholderText("Email"), "player@example.test");
    await user.type(screen.getByPlaceholderText("Password"), "correct-password");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Password accepted. Check your email for a sign-in link to finish logging in.")).toBeInTheDocument();
    expect(signOutMock).toHaveBeenCalledWith({ scope: "local" });
    expect(otpMock).toHaveBeenCalledWith({
      email: "player@example.test",
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
    });
    expect(sessionStorage.getItem("deckism-password-check-in-progress")).toBeNull();
  });

  it("keeps Google login on the provider flow without sending a second email link", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(signInWithGoogleMock).toHaveBeenCalledTimes(1);
    expect(otpMock).not.toHaveBeenCalled();
  });

  it("does not send a verification link after an incorrect password", async () => {
    const user = userEvent.setup();
    signInMock.mockResolvedValue({ data: { user: null, session: null }, error: new Error("Invalid login credentials") });
    apiFetchMock.mockResolvedValue(jsonResponse({ twoFactorEmail: true }));
    renderLogin();
    await user.type(screen.getByPlaceholderText("Email"), "player@example.test");
    await user.type(screen.getByPlaceholderText("Password"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Incorrect email or password")).toBeInTheDocument();
    expect(apiFetchMock).not.toHaveBeenCalled();
    expect(otpMock).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("deckism-password-check-in-progress")).toBeNull();
  });

  it("lets a locked-out user request a password reset", async () => {
    const user = userEvent.setup();
    signInMock.mockResolvedValue({ data: { user: null, session: null }, error: new Error("Invalid credentials") });
    renderLogin();
    const email = screen.getByPlaceholderText("Email");
    const password = screen.getByPlaceholderText("Password");
    await user.type(email, "player@example.test");
    await user.type(password, "wrong-password");
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await user.click(screen.getByRole("button", { name: attempt === 4 ? "Sign In" : "Sign In" }));
    }
    expect(screen.getByText("Too many failed attempts, try again in 30 seconds.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Forgot password?" }));
    expect(await screen.findByText("If an account exists for that email, a password reset link is on its way.")).toBeInTheDocument();
    expect(resetMock).toHaveBeenCalledWith("player@example.test", {
      redirectTo: `${window.location.origin}/reset-password`,
    });
  });

  it("allows another verification request after an expired link error", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockResolvedValue(jsonResponse({ twoFactorEmail: true }));
    window.history.replaceState({}, "", "/#error_description=Email+link+expired");
    renderLogin();
    expect(await screen.findByText("Email link expired")).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText("Email"), "player@example.test");
    await user.type(screen.getByPlaceholderText("Password"), "correct-password");
    await user.click(screen.getByRole("button", { name: "Sign In" }));
    expect(await screen.findByText("Password accepted. Check your email for a sign-in link to finish logging in.")).toBeInTheDocument();
    expect(otpMock).toHaveBeenCalledTimes(1);
  });
});
