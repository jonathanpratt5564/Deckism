// npm --prefix frontend test -- tests/frontend/screens/ResetPassword.test.tsx
// - Requires matching passwords before updating the account.
// - Updates the password using a valid recovery session.
// - Does not allow a reset when the recovery link has expired.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionMock, updateUserMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  updateUserMock: vi.fn(),
}));

vi.mock("../../../frontend/src/lib/supabase", () => ({
  supabase: { auth: { getSession: getSessionMock, updateUser: updateUserMock } },
}));

import ResetPassword from "../../../frontend/src/screens/ResetPassword";

function renderResetPassword() {
  return render(<MemoryRouter><ResetPassword /></MemoryRouter>);
}

describe("password recovery", () => {
  beforeEach(() => {
    getSessionMock.mockReset().mockResolvedValue({ data: { session: { user: { id: "user-1" } } } });
    updateUserMock.mockReset().mockResolvedValue({ error: null });
  });

  it("requires matching passwords before updating the account", async () => {
    const user = userEvent.setup();
    renderResetPassword();
    await user.type(await screen.findByLabelText("New password"), "new-password");
    await user.type(screen.getByLabelText("Confirm new password"), "different-password");
    await user.click(screen.getByRole("button", { name: "Change password" }));

    expect(screen.getByText("The passwords do not match.")).toBeInTheDocument();
    expect(updateUserMock).not.toHaveBeenCalled();
  });

  it("updates the password using a valid recovery session", async () => {
    const user = userEvent.setup();
    renderResetPassword();
    await user.type(await screen.findByLabelText("New password"), "new-password");
    await user.type(screen.getByLabelText("Confirm new password"), "new-password");
    await user.click(screen.getByRole("button", { name: "Change password" }));

    expect(await screen.findByText("Password changed successfully.")).toBeInTheDocument();
    expect(updateUserMock).toHaveBeenCalledWith({ password: "new-password" });
  });

  it("does not allow a reset when the recovery link has expired", async () => {
    getSessionMock.mockResolvedValue({ data: { session: null } });
    renderResetPassword();
    expect(await screen.findByText("This reset link is invalid or expired. Request a new one from the sign-in page.")).toBeInTheDocument();
    expect(updateUserMock).not.toHaveBeenCalled();
  });
});
