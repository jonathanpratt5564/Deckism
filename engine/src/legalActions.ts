// Both practice and online projections use current engine stats to expose legal interactions.
import type { GameState } from "../../shared/src/gameTypes";
import type { LegalGameActions } from "../../shared/src/match";
import type { PlayerId } from "../../shared/src/effectTypes";
import {
  totalEnergy, availableAbilities, playPrice, canActivateAbility, canRaidTarget,
  canDeclareSnipe, evaluateCondition,
  refreshContinuousEffects,
} from "./effectResolver";
import { canMoveInPhase, frontLineCapacity } from "./boardRules";

export function getLegalGameActions(
  game: GameState,
  playerId: PlayerId,
): LegalGameActions {
  const legal: LegalGameActions = {
    plays: [],
    moves: [],
    abilities: [],
    attacks: [],
  };
  refreshContinuousEffects(game);
  if (
    game.activePlayer !== playerId ||
    game.effects?.pending ||
    game.gamePhase === "gameOver"
  )
    return legal;
  const player = game[playerId],
    phaseOwner = playerId === game.firstPlayer ? "FirstPlayer" : "SecondPlayer";
  legal.apDraw =
    game.gamePhase === `draw${phaseOwner}` &&
    !!game.apDrawAvailable &&
    (player.ap.some((card) => card.faceUp && card.active) ||
      player.frontLine.some(card => card.card.providesFreeExtraDraw)) &&
    player.deck.length > 0;
  if (game.gamePhase === `move${phaseOwner}`) {
    legal.moves = [...player.energyLine, ...player.frontLine]
      .filter(card => canMoveInPhase(game, playerId, card))
      .map(card => card.instanceId);
  }
  if (game.gamePhase === `main${phaseOwner}`) {
    const activeAp = player.ap.filter(
      (card) => card.faceUp && card.active,
    ).length;
    const energy = totalEnergy(player);
    for (const source of player.hand) {
      if (
        source.card.type === "AP" ||
        game.effects?.handLock?.[playerId] === game.turn ||
        (source.card.playCondition &&
          !evaluateCondition(source.card.playCondition, {
            game,
            source,
            controllerId: playerId,
          }))
      )
        continue;
      const lines: ("frontLine" | "energyLine")[] = [];
      if (
        source.card.type === "Character" &&
        !source.card.cannotPlayToFrontLine &&
        !(
          source.card.minSidelineForFrontLine !== undefined &&
          !source.baseAbilitiesLostUntil &&
          player.sideline.length < source.card.minSidelineForFrontLine
        ) &&
        frontLineCapacity(player, source) > 0
      )
        lines.push("frontLine");
      if (
        (source.card.type === "Character" || source.card.type === "Field") &&
        !source.card.cannotPlayToEnergyLine
      )
        lines.push("energyLine");
      const raidTargetIds =
        source.card.type === "Character" && source.card.raid
          ? [...player.frontLine, ...player.energyLine]
              .filter(
                (target) =>
                  canRaidTarget(game, playerId, source, target),
              )
              .map((card) => card.instanceId)
          : [];
      const event = source.card.type === "Event";
      const regular = playPrice(game, playerId, source, false);
      const affordableRaidTargetIds = raidTargetIds.filter(instanceId => {
        const target = [...player.frontLine, ...player.energyLine].find(
          card => card.instanceId === instanceId,
        );
        if (!target) return false;
        const raid = playPrice(game, playerId, source, true, target);
        return raid.ap <= activeAp && raid.energy <= energy;
      });
      const normal = !source.card.raidOnly && regular.ap <= activeAp && regular.energy <= energy;
      if (!normal) lines.length = 0;
      if (lines.length || affordableRaidTargetIds.length || (event && normal))
        legal.plays.push({
          instanceId: source.instanceId,
          lines,
          raidTargetIds: affordableRaidTargetIds,
          event,
        });
    }
    for (const source of [...player.frontLine, ...player.energyLine, ...player.sideline, ...player.hand])
      availableAbilities(source, game.turn).forEach((ability, abilityIndex) => {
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
    for (const source of [...player.frontLine, ...player.energyLine, ...player.sideline, ...player.hand])
      availableAbilities(source, game.turn).forEach((ability, abilityIndex) => {
        if (
          ability.timing === "attackPhase" &&
          (!ability.playLine || (ability.playLine === "frontLine" ? player.frontLine.length < 4 : player.energyLine.length < 4)) &&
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
            ...(ability.playLine && { playLine: ability.playLine }),
          });
      });
    for (const source of [...player.frontLine, ...player.energyLine])
      if (
        source.card.type === "Character" &&
        source.active &&
        !source.cannotAttack &&
        (player.frontLine.includes(source) || source.effectiveKeywords?.attackFromEnergy)
      )
        legal.attacks.push({
          instanceId: source.instanceId,
          snipeTargetIds: canDeclareSnipe(game, source)
            ? player.opponent.frontLine
                .filter((card) => card.card.type === "Character" && !card.effectiveKeywords?.untargetable &&
                    (!source.effectiveKeywords?.snipeBelow4000 || card.bp < 4000) &&
                    (!source.effectiveKeywords?.snipeBelow2500 || card.bp < 2500))
                .map((card) => card.instanceId)
            : [],
        });
  }
  return legal;
}
