// npm --prefix frontend test -- tests/frontend/screens/Registration.test.tsx
// - Rejects empty form fields.
// - Rejects invalid email addresses.
// - Rejects invalid usernames and mismatched passwords.
// - Creates an account with the username metadata.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signUpMock, signInWithGoogleMock } = vi.hoisted(() => ({
  signUpMock: vi.fn(),
  signInWithGoogleMock: vi.fn(),
}));

vi.mock("../../../frontend/src/lib/auth", () => ({ signUp: signUpMock, signInWithGoogle: signInWithGoogleMock }));

import Registration from "../../../frontend/src/screens/Registration";

function renderRegistration() {
  return render(<MemoryRouter><Registration /></MemoryRouter>);
}

describe("Registration", () => {
  beforeEach(() => {
    signUpMock.mockReset().mockResolvedValue({ error: null });
    signInWithGoogleMock.mockReset().mockResolvedValue({ error: null });
  });

  it("rejects empty form fields", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByText("Please fill out all fields")).toBeInTheDocument();
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("rejects invalid email addresses", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await user.type(screen.getByLabelText("Email"), "bad-email");
    await user.type(screen.getByLabelText("Username"), "player_one");
    await user.type(screen.getByLabelText("Password"), "password1");
    await user.type(screen.getByLabelText("Confirm Password"), "password1");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("rejects invalid usernames and mismatched passwords", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await user.type(screen.getByLabelText("Email"), "user@example.test");
    await user.type(screen.getByLabelText("Username"), "ab");
    await user.type(screen.getByLabelText("Password"), "password1");
    await user.type(screen.getByLabelText("Confirm Password"), "password2");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByText("Username must be 3-15 letters, numbers, or underscores")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Username"));
    await user.type(screen.getByLabelText("Username"), "player_one");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByText("Passwords don't match")).toBeInTheDocument();
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("creates an account with the username metadata", async () => {
    const user = userEvent.setup();
    renderRegistration();
    await user.type(screen.getByLabelText("Email"), "newuser@example.test");
    await user.type(screen.getByLabelText("Username"), "New_Player");
    await user.type(screen.getByLabelText("Password"), "password1");
    await user.type(screen.getByLabelText("Confirm Password"), "password1");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Account created! ... navigating to main menu")).toBeInTheDocument();
    expect(signUpMock).toHaveBeenCalledWith("newuser@example.test", "password1", "New_Player");
  });
});
