# Ability runtime

Cards store executable data in `Card.abilities`. `abilityShortcuts.ts` builds that data; it does not change game state. There is no effect-ID registry.

```ts
abilities: [
    onPlay([drawCards(2), discardFromHand(1)]),
    build(mainAbility([costs.restSelf], [selfEnergyGen]), oncePerTurn),
]
```

`engine/src/effectResolver.ts` interprets values, conditions, filters, steps, card actions, and continuous modifiers. It uses the same low-level movement and state functions as the rest of the engine. An ability without `timing` is continuous. A raid card's abilities are usable when played normally unless an ability explicitly sets `requiresRaid`.

## Resolving abilities

Use `processGameAction` for player actions. It supports playing characters, events and fields, raids, activating main abilities, declaring attacks, and responding to choices. Fields enter the energy line; events stay in the event pile until their on-play abilities finish.

Call `queueTriggeredAbilities` when an engine event occurs, then `resolveAbilityQueue`. Use `moveWithEffects` for effect-driven movement so sideline history, raid stacks, temporary effects, and when-sidelined abilities stay consistent. Plain `move` remains a primitive for setup and line movement.

An execution stores the source instance ID, ability index, remaining steps, selections, saved selections and progress through multi-stage look effects. `GameState.effects` contains only cloneable data, including the pending prompt. No callback, closure, or client-supplied execution position is needed to resume.

A `resolveEffect` action answers only the current prompt. The server validates its chooser and candidates. The action processor accepts opponent responses even while the active player's turn continues. Other actions and phase changes wait for the pending choice. Main-phase cleanup resumes the phase transition after its final choice.

The match service applies actions to a structured clone and commits only successful results. Code calling the mutating engine directly should follow the same convention when it needs rollback on failure.

## Choices and private information

Selections use `targetInstanceIds`. Optional choices use `option`; modes use ordered, distinct `options`. Deck arrangement uses `topInstanceIds` and `bottomInstanceIds`, each ordered with the first card nearest the top. A look-and-pick ability places the remaining cards on the bottom. A pure rearrangement may split cards between top and bottom.

The designated chooser alone receives `pendingEffect`, its private candidates, and any looked-at card identities. Both players receive `waitingForEffect`. `EffectPrompt` renders the shared choice contract in online and practice matches. Practice uses the same engine, with deterministic filler cards for the placeholder opponent hand and deck.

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
frontend/node_modules/.bin/vitest.cmd run --config frontend/vite.config.ts frontend/src/game/EffectPrompt.test.tsx
```

The engine suite covers resumable choices, invalid responses, costs, opponent choices, continuous and timed modifiers, modes, deck ordering, triggers, raids, combat, phase cleanup and registered card definitions. The server tests cover private projections, failed-action rollback and duplicate requests.
