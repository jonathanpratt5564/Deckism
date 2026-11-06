CREATE INDEX IF NOT EXISTS profiles_ranked_leaderboard_idx
  ON public.profiles (ranked_points DESC, hidden_mmr DESC, id ASC);
