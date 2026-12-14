import { it, expect, vi } from "vitest";
import { cards, cardsById, getCardSeries, isCardPlayable } from "../../../shared/src/cards/index";
import type { Card, CardInstance } from "../../../shared/src/card";
import type { MatchAction } from "../../../shared/src/match";
import type { EffectChoice } from "../../../shared/src/effectTypes";
import { createGame, startGame } from "../../../engine/src/game";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { getLegalGameActions } from "../../../engine/src/legalActions";

import { frontLineCapacity } from "../../../engine/src/boardRules";

// Set CROSS_SERIES=1 for every unordered pair, including movement, Snipe and last-choice branches.
const cross = process.env.CROSS_SERIES === "1";
let sequence = 0;
function instance(definition: Card): CardInstance {
    return {
        instanceId: `${definition.id}-${sequence++}`,
        card: structuredClone(definition),
        active: true,
        faceUp: true,
        frozen: false,
        raided: false,
        bp: definition.baseBp ?? 0,
        apCost: definition.baseAp ?? 0,
        energyRequired: definition.baseEnergyRequired ?? 0,
        energyGeneration: definition.baseEnergyGeneration ?? 0,
        statModifiers: [],
        location: [],
    };
}

const playable = cards.filter((c) => c.type !== "AP");
const series = [...new Set(playable.map(getCardSeries))].sort();
it("has one playable definition per non-AP ID", () => {
    expect(playable.filter((c) => !isCardPlayable(c)).map((c) => c.id)).toEqual([]);
    expect(new Set(playable.map((c) => c.id)).size).toBe(playable.length);
});

// Use real definitions and deterministic shuffling so failed matches can be replayed.
function deck(ip: string, offset: number) {
    const pool = playable.filter((c) => getCardSeries(c) === ip);
    return [
        ...Array.from({ length: 50 }, (_, i) => instance(pool[(offset + i) % pool.length])),
        ...Array.from({ length: 3 }, () => instance(cardsById["JJK-1-AP01"])),
    ];
}
for (const [index, ip] of series.entries()) {
    const count = playable.filter((c) => getCardSeries(c) === ip).length;
    const cases = cross
        ? series.slice(index + 1).map((opponent, j) => ({
            opponent, offset: (j * 31 + index * 7) % count, otherOffset: index * 23 + j * 17,
            policy: "cross", initialSeed: 91751 + index * series.length + j,
        }))
        : Array.from({ length: Math.ceil(count / 50) }, (_, batch) => batch * 50).flatMap(offset =>
            ["minimum", "maximum"].map(policy => ({
                offset, policy, opponent: series[(index + (policy === "maximum" ? 7 : 1)) % series.length],
                otherOffset: policy === "maximum" ? 100 : 50,
                initialSeed: (policy === "maximum" ? 3127 : 101) + index + offset,
            })));
    for (const {opponent, offset, otherOffset, policy, initialSeed} of cases)
        it(
            `plays ${ip} starting at ${offset} against ${opponent} with ${policy} targets`,
            () => {
                const take = policy !== "minimum";
                let seed = initialSeed;
                const random = vi
                    .spyOn(Math, "random")
                    .mockImplementation(() => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
                try {
                    const game = startGame(
                        createGame(
                            deck(ip, offset),
                            deck(opponent, otherOffset),
                        ),
                    );
                    let attacks = 0;
                    const recent: string[] = [];
                    const activated = new Set<string>();
                    for (let n = 0; n < 1200 && game.gamePhase !== "gameOver"; n++) {
                        const prompt = game.effects?.pending;
                        const id = prompt?.choiceController ?? game.activePlayer;
                        const player = game[id];
                        const legal = getLegalGameActions(game, id);
                        const play = cross ? legal.plays.at(-1) : legal.plays[0],
                            attack = cross ? legal.attacks.at(-1) : legal.attacks[0];
                        const mover = cross && legal.moves.find(id =>
                            player.energyLine.some(c => c.instanceId === id)
                                ? player.energyLine.length > 2 || !player.frontLine.length
                                : player.energyLine.length < 2 && player.frontLine.length > 1);
                        const ability = legal.abilities.find(
                            (a) => !activated.has(game.turn + "-" + a.instanceId + "-" + a.abilityIndex),
                        );
                        let action: MatchAction = { type: "advancePhase" };
                        if (prompt) {
                            const choice: EffectChoice = {};
                            const ids = prompt.targetInstanceIds ?? [];
                            if (prompt.arrange)
                                choice[prompt.topOnly ? "topInstanceIds" : "bottomInstanceIds"] = ids;
                            else if (prompt.status === "requiresTarget")
                                choice.targetInstanceIds = prompt.selectionRules?.groups
                                    ? prompt.selectionRules.groups.map((group) => group[0])
                                    : ids.slice(
                                          0,
                                          (take && !prompt.selectionRules
                                              ? prompt.maximumTargets
                                              : prompt.minimumTargets) ?? 1,
                                      );
                            else if (prompt.minimumTargets !== undefined)
                                choice.options = prompt.choices!.slice(0, prompt.minimumTargets).map((c) => c.id);
                            else {
                                const options = prompt.choices!;
                                choice.option =
                                    (options.some(o => o.id === "cancel") ? options[0].id : undefined) ??
                                    options.find((o) => o.id === (take ? "yes" : "no"))?.id ??
                                    options[take ? options.length - 1 : 0].id;
                            }
                            action = { type: "resolveEffect", choice };
                        } else if (game.gamePhase === "decideFirstPlayer")
                            action = { type: "chooseFirstPlayer", wantsFirst: !take };
                        else if (game.gamePhase.startsWith("mulligan"))
                            action = {
                                type: "mulligan",
                                wantsMulligan: player.hand.every((c) => c.energyRequired! > 0),
                            };
                        else if (mover) action = {
                            type: player.energyLine.some(c => c.instanceId === mover) ? "moveToFront" : "moveToEnergy",
                            instanceId: mover,
                        };
                        else if (ability) {
                            activated.add(game.turn + "-" + ability.instanceId + "-" + ability.abilityIndex);
                            action = {
                                type: "activateAbility",
                                instanceId: ability.instanceId,
                                abilityIndex: ability.abilityIndex,
                            };
                        } else if (play) {
                            const line =
                                player.energyLine.length < 3 && play.lines.includes("energyLine")
                                    ? "energyLine"
                                    : play.lines[0];
                            action = {
                                type: "playCard",
                                instanceId: play.instanceId,
                                line,
                                raidTargetId: play.raidTargetIds[0],
                            };
                        } else if (attack) {
                            attacks++;
                            action = { type: "attack", instanceId: attack.instanceId, targetInstanceId: cross ? attack.snipeTargetIds.at(-1) : undefined };
                        } else if (legal.apDraw && player.hand.length < 4) action = { type: "apDraw" };
                        recent.push(
                            [
                                game.turn,
                                game.effects?.queue[0]?.sourceInstanceId,
                                prompt?.message,
                                JSON.stringify(action),
                            ].join(" "),
                        );
                        if (recent.length > 6) recent.shift();
                        const result = processGameAction(game, id, action);
                        if (cross && !game.effects?.pending) {
                            const seen = new Set<string>();
                            for (const side of [game.player1, game.player2]) {
                                if (side.frontLine.length > frontLineCapacity(side) || side.energyLine.length > 4)
                                    throw new Error("Line overflow\n" + recent.join("\n"));
                                for (const pile of [side.frontLine,side.energyLine,side.hand,side.deck,side.life,side.ap,side.event,side.sideline,side.removal])
                                    for (const c of pile) {
                                        if (c.location !== pile || seen.has(c.instanceId))
                                            throw new Error("Invalid zone: " + c.instanceId + "\n" + recent.join("\n"));
                                        seen.add(c.instanceId);
                                    }
                            }
                        }
                        if (result.ok === false)
                            throw new Error(
                                `${recent.join("\n")}\nTurn ${game.turn} ${game.gamePhase} ${JSON.stringify(action)} ${prompt?.message ?? ""} ${result.error}`,
                            );
                    }
                    expect(game.gamePhase, recent.join("\n")).toBe("gameOver");
                    expect(attacks).toBeGreaterThan(0);
                } finally {
                    random.mockRestore();
                }
            },
            30000,
        );
}
