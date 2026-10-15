// Both practice and online projections use current engine stats to expose legal interactions.
import type { GameState } from "../../shared/src/gameTypes";
import type { LegalGameActions } from "../../shared/src/match";
import type { PlayerId } from "../../shared/src/effectTypes";
import { canActivateAbility, evaluateCondition, refreshContinuousEffects } from "./effectResolver";

export function getLegalGameActions(game: GameState, playerId: PlayerId): LegalGameActions {
    const legal: LegalGameActions = { plays: [], moves: [], abilities: [], attacks: [] };
    refreshContinuousEffects(game);
    if (game.activePlayer !== playerId || game.effects?.pending || game.gamePhase === "gameOver")
        return legal;
    const player = game[playerId],
        phaseOwner = playerId === game.firstPlayer ? "FirstPlayer" : "SecondPlayer";
    if (game.gamePhase === `move${phaseOwner}` && player.frontLine.length < 4)
        legal.moves = player.energyLine
            .filter((card) => card.card.type === "Character")
            .map((card) => card.instanceId);
    if (game.gamePhase === `main${phaseOwner}`) {
        const activeAp = player.ap.filter((card) => card.faceUp && card.active).length;
        const energy = player.energyLine.reduce((total, card) => total + card.energyGeneration, 0);
        for (const source of player.hand) {
            if (
                source.card.type === "AP" ||
                source.apCost > activeAp ||
                source.energyRequired > energy ||
                (source.card.playCondition &&
                    !evaluateCondition(source.card.playCondition, {
                        game,
                        source,
                        controllerId: playerId,
                    }))
            )
                continue;
            const lines: ("frontLine" | "energyLine")[] = [];
            if (source.card.type === "Character" && player.frontLine.length < 4)
                lines.push("frontLine");
            if (
                (source.card.type === "Character" || source.card.type === "Field") &&
                player.energyLine.length < 4
            )
                lines.push("energyLine");
            const raidTargetIds =
                source.card.type === "Character" && source.card.raid
                    ? [...player.frontLine, ...player.energyLine]
                          .filter(
                              (target) =>
                                  target.card.type === "Character" &&
                                  target.card.name === source.card.raidTarget,
                          )
                          .map((card) => card.instanceId)
                    : [];
            const event = source.card.type === "Event";
            if (lines.length || raidTargetIds.length || event)
                legal.plays.push({ instanceId: source.instanceId, lines, raidTargetIds, event });
        }
        for (const source of [...player.frontLine, ...player.energyLine])
            (source.card.abilities ?? []).forEach((ability, abilityIndex) => {
                if (
                    ability.timing === "main" &&
                    canActivateAbility(source, abilityIndex, {
                        game,
                        source,
                        controllerId: playerId,
                    })
                )
                    legal.abilities.push({
                        instanceId: source.instanceId,
                        abilityIndex,
                        label: `Activate ${source.card.name} (ability ${abilityIndex + 1})`,
                    });
            });
    }
    if (game.gamePhase === `attack${phaseOwner}`) {
        for (const source of player.frontLine)
            if (source.card.type === "Character" && source.active && !source.cannotAttack)
                legal.attacks.push({
                    instanceId: source.instanceId,
                    snipeTargetIds: source.effectiveKeywords?.snipe
                        ? player.opponent.frontLine
                              .filter((card) => card.card.type === "Character")
                              .map((card) => card.instanceId)
                        : [],
                });
    }
    return legal;
}
