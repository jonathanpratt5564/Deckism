# Ability runtime

Cards store executable data in `Card.abilities`. `abilityShortcuts.ts` builds that data; it does not change game state. There is no effect-ID registry.

```ts
abilities: [
    onPlay([drawCards(2), discardFromHand(1)]),
    build(mainAbility([costs.restSelf], [selfEnergyGen]), oncePerTurn),
]
```

`engine/src/effectResolver.ts` interprets values, conditions, filters, steps, card actions, and continuous modifiers. It uses the same low-level movement and state functions as the rest of the engine. An ability without `timing` is continuous. A raid card's abilities are usable when played normally unless an ability explicitly sets `requiresRaid`.

Wrap abilities printed inside a raid box with `raidAbilities([...])`. This sets `requiresRaid` for each ability, including continuous BP and keywords. Abilities outside the box remain ungated. All six current raid card definitions use this wrapper; JJK-3-015's Impact is a gated continuous keyword rather than an unconditional printed modifier.

Normal raids and raid life triggers share `raidOnto`: stack the card, switch it active, offer “Move to the front line?” when raiding from the energy line with an open front slot, then resolve on-play abilities. The internal `onPlay` step delays entry checks until the move choice finishes. No move prompt appears when the raid target is already on the front line or the front line is full. Raid-only when-sidelined abilities are queued before the departing card loses its raid state.

## Resolving abilities

Use `processGameAction` for player actions. It supports playing characters, events and fields, raids, activating main abilities, declaring attacks, and responding to choices. Fields enter the energy line; events stay in the event pile until their on-play abilities finish.

Call `queueTriggeredAbilities` when an engine event occurs, then `resolveAbilityQueue`. Use `moveWithEffects` for effect-driven movement so sideline history, raid stacks, temporary effects, and when-sidelined abilities stay consistent. Plain `move` remains a primitive for setup and line movement.

An execution stores the source instance ID, ability index, remaining steps, selections, saved selections and progress through multi-stage look effects. `GameState.effects` contains only cloneable data, including the pending prompt. No callback, closure, or client-supplied execution position is needed to resume.

A `resolveEffect` action answers only the current prompt. The server validates its chooser and candidates. The action processor accepts opponent responses even while the active player's turn continues. Other actions and phase changes wait for the pending choice. Main-phase cleanup resumes the phase transition after its final choice.

The match service applies actions to a structured clone and commits only successful results. Code calling the mutating engine directly should follow the same convention when it needs rollback on failure.

## Choices and private information

Selections use `targetInstanceIds`. Optional choices use `option`; modes use ordered, distinct `options`. Deck arrangement uses `topInstanceIds` and `bottomInstanceIds`, each ordered with the first card nearest the top. A look-and-pick ability places the remaining cards on the bottom. A pure rearrangement may split cards between top and bottom.

The designated chooser alone receives `pendingEffect`, its private candidates, and any looked-at card identities. Both players receive `waitingForEffect`. `EffectPrompt` renders the shared choice contract in online and practice matches. Practice uses the same engine with real 50-card decks and a repeatable mid-game position. Both players are controlled manually so events, main abilities, raids, attacks, and defender/life-trigger decisions can be tested locally. Reset practice restores the position and a known, mixed top-five group containing one Finger.

## Modifiers, turns and combat

Effective stats and keywords are recomputed from card definitions, stat modifiers, temporary grants and continuous abilities. Definitions are never mutated to grant a keyword. Refreshing does not stack the same continuous bonus. Turn grants expire at end of turn; `untilNextTurn` grants expire at the granting controller's next start. Start-of-turn processing resets usage and history.

Attacking abilities finish before the defender chooses a blocker. Damage resolves life triggers one at a time. Shared triggers come from `shared/src/triggers.ts`; explicit `trigger` abilities on the card override that shared default. Raid stacks retain the identities of their underlying cards. A freeze consumes exactly one activation attempt.

## Extending and checking the runtime

When adding an ability data variant, update its interpreter switch and add a behavior test. New card combinations of existing variants require no resolver handler. Use the `saved` target reference to reuse a selection by its `saveAs` key.

Run from the repository root:

```text
npm test
npm run test:socket
npx tsc --noEmit
npm run test:effects-ui
```

The engine suite covers resumable choices, invalid responses, costs, opponent choices, continuous and timed modifiers, modes, deck ordering, triggers, raids, combat, phase cleanup and registered card definitions. The server tests cover private projections, failed-action rollback and duplicate requests.

Look-and-pick prompts include all inspected card identities in `choiceCards`, but only eligible picks in `targetInstanceIds`. The UI displays ineligible cards disabled. A search with no matches still shows the inspected cards and a Continue action before bottom ordering. Card names, IDs and per-instance positions distinguish duplicate copies; images are optional fallbacks. Board picks and prompt picks share one selection state in practice.

`Card.playCondition` rejects an illegal play before spending AP. A mode can also have a condition; unavailable payment modes are omitted and rejected if a client submits their IDs. Sukuna's Finger uses both to require an actual life or active-Yuji payment.

## Shared match interactions

Practice, casual, ranked and private games render `frontend/src/game/MatchBoard.tsx`. Selecting a hand card highlights legal empty slots; selecting an energy-line character in move phase highlights front-line destinations. Raid and effect targets are highlighted on the board, and board picks use the same selection state as the ability prompt. Hover inspection, event plays, main abilities, attacks and the action log are shared as well.

The engine's `getLegalGameActions` supplies play destinations, raid targets, moves, abilities and attacks using effective stats and play conditions. Practice calls it locally. Online matches receive only their own `legalActions` in the server projection. The client sends an action with the current match version and waits for the server response before moving cards. Highlighting is a convenience; the action processor still validates every command. Online-only connection, setup and rematch controls stay in the screen wrapper.
