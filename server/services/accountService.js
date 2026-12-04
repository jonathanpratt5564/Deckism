function httpError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function createAccountService(admin, { leaveAccount = () => {} } = {}) {
  async function updateEmail(userId, rawEmail) {
    const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw httpError("Enter a valid email address.", 400);
    }

    const { data, error } = await admin.auth.admin.updateUserById(userId, {
      email,
      email_confirm: true,
    });
    if (error) throw error;
    return { email: data.user.email };
  }

  async function deleteAccount(userId) {
    leaveAccount(userId);

    // Match rows contain two users and therefore cannot cascade from profiles.
    const { error: matchError } = await admin
      .from("match_results")
      .delete()
      .or(`winner_id.eq.${userId},loser_id.eq.${userId}`);
    if (matchError) throw matchError;

    // Deleting auth.users cascades through profiles and the profile-owned data.
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw error;
  }

  return { updateEmail, deleteAccount };
}
