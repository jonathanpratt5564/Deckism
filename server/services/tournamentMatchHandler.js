// Advance the bracket only after a tournament match has a completed result.
export function handleTournamentMatchChange(change, lobbyService, matchService) {
  const match = change?.match;
  const result = match?.result;
  if (
    match?.matchType !== "tournament" ||
    !match.tournamentCode ||
    match.status !== "completed" ||
    !result?.winnerId
  ) {
    return null;
  }

  const advancement = lobbyService.recordTournamentMatch(
    match.tournamentCode,
    match.id,
    result.winnerId,
    result.loserId,
  );
  for (const pairing of advancement?.pairings ?? []) {
    matchService.createMatchForPlayers(pairing, "tournament", advancement.code);
  }
  return advancement;
}
