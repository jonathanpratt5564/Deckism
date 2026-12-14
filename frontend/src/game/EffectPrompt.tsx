import { useState } from "react";
import type { EffectChoice, EffectResolution } from "../../../shared/src/effectTypes";
import { cardsById } from "../../../shared/src/cards/index";
import { cardImageUrl } from "../lib/api";
import "./EffectPrompt.css";

function ChoiceCard({ cardId, number }: { cardId?: string; number: number }) {
    const card = cardId ? cardsById[cardId] : undefined;
    const [broken, setBroken] = useState(false);
    return (
        <span className="effect-card-content">
            {card?.imageUrl && !broken && (
                <img
                    src={cardImageUrl(card.id)}
                    alt={card.name}
                    onError={() => setBroken(true)}
                />
            )}
            <span>
                <strong>{card?.name ?? cardId ?? "Card"}</strong>
                <small>
                    {cardId} - Card {number}
                </small>
            </span>
        </span>
    );
}

// Look effects display all inspected cards, while only legal candidates can be selected.
export function EffectPrompt({
    prompt,
    onSubmit,
    selectedIds,
    onSelectionChange,
    directChoiceIds = [],
    heading = "Ability choice",
    confirmLabel = "Confirm selection",
    skipLabel = "Skip",
    urgent = false,
}: {
    prompt: Pick<
        EffectResolution,
        | "status"
        | "message"
        | "choices"
        | "choiceCards"
        | "selectionRules"
        | "revealedCards"
        | "targetInstanceIds"
        | "minimumTargets"
        | "maximumTargets"
        | "optional"
        | "arrange"
        | "topOnly"
        | "bottomOnly"
    >;
    onSubmit: (choice: EffectChoice) => void;
    selectedIds?: string[];
    onSelectionChange?: (ids: string[]) => void;
    directChoiceIds?: readonly string[];
    heading?: string;
    confirmLabel?: string;
    skipLabel?: string;
    urgent?: boolean;
}) {
    const [localSelected, setLocalSelected] = useState<string[]>([]);
    const [ordered, setOrdered] = useState<string[]>(prompt.targetInstanceIds ?? []);
    const [top, setTop] = useState<string[]>([]);
    const selected = selectedIds ?? localSelected;
    const min = prompt.minimumTargets ?? 1,
        max = prompt.maximumTargets ?? 1;
    const toggle = (id: string) => {
        if (max === 1 && !prompt.arrange) {
            if (prompt.status === "requiresTarget") {
                onSubmit({ targetInstanceIds: [id] });
                return;
            }
            if (prompt.minimumTargets !== undefined) {
                onSubmit({ options: [id] });
                return;
            }
        }
        const next = selected.includes(id)
            ? selected.filter((value) => value !== id)
            : max === 1
              ? [id]
              : selected.length < max
                ? [...selected, id]
                : selected;
        (onSelectionChange ?? setLocalSelected)(next);
    };
    const cardId = (id: string) =>
        prompt.choiceCards?.find((card) => card.instanceId === id)?.cardId;
    const rules = prompt.selectionRules;
    const chosen = selected.map(id => cardsById[cardId(id) ?? ""]);
    function selectionWarning() {
        if (!rules || !selected.length) return;
        const { groups, sameBp, distinctNames, equalCharactersAndEvents, allOrNone } = rules;
        if (groups && selected.length === groups.length && groups.some(group => !group.some(id => selected.includes(id))))
            return "Choose one character from each line.";
        if (sameBp && new Set(selected.map(id => sameBp[id])).size > 1)
            return "Choose characters with the same BP.";
        if (distinctNames && new Set(chosen.map(card => card?.name)).size < chosen.length)
            return "Choose cards with different names.";
        if (equalCharactersAndEvents && chosen.filter(card => card?.type === "Event").length * 2 !== chosen.length)
            return "Choose equal numbers of characters and events.";
        if (allOrNone && selected.length !== max)
            return `Choose exactly ${max} cards or skip.`;
    }
    const warning = selectionWarning();
    const title = (id: string) => {
        const definition = cardId(id);
        return definition ? `${cardsById[definition]?.name ?? definition} (${definition})` : id;
    };
    const shownCards = (
        prompt.choiceCards ??
        (prompt.targetInstanceIds ?? []).map((instanceId) => ({ instanceId, cardId: undefined }))
    ).filter((card) => !directChoiceIds.includes(card.instanceId));
    return (
        <section className={"panel prompt" + (urgent ? " urgent" : "")} aria-label="Ability choice">
            <div className="panel-title">{heading}</div>
            <p className="prompt-msg">{prompt.message}</p>
            {!!prompt.revealedCards?.length && (
                <div className="effect-card-list" aria-label="Revealed cards">
                    {prompt.revealedCards.map((card, index) => (
                        <div className="effect-card-row" key={card.instanceId}>
                            <ChoiceCard cardId={card.cardId} number={index + 1} />
                        </div>
                    ))}
                </div>
            )}
            {prompt.arrange ? (
                <>
                    <p>
                        {prompt.topOnly ? "Order the cards to put back on top, first card drawn first." : prompt.bottomOnly
                            ? "All of these cards go to the bottom. The first listed will be drawn before the other cards in this group."
                            : "Check Top of deck for cards to keep on top. Within each group, the first listed card is drawn first."}
                    </p>
                    <div className="effect-card-list">
                        {ordered.map((id, i) => (
                            <div className="effect-card-row" key={id}>
                                <ChoiceCard cardId={cardId(id)} number={i + 1} />
                                <div className="effect-card-controls">
                                    {!prompt.bottomOnly && !prompt.topOnly && (
                                        <label>
                                            <input
                                                type="checkbox"
                                                checked={top.includes(id)}
                                                onChange={() =>
                                                    setTop((ids) =>
                                                        ids.includes(id)
                                                            ? ids.filter((value) => value !== id)
                                                            : [...ids, id],
                                                    )
                                                }
                                            />{" "}
                                            Top of deck
                                        </label>
                                    )}
                                    <button
                                        className="mbtn"
                                        aria-label={`Move ${title(id)}, card ${i + 1}, up`}
                                        disabled={i === 0}
                                        onClick={() =>
                                            setOrdered((ids) => {
                                                const next = [...ids];
                                                [next[i - 1], next[i]] = [next[i], next[i - 1]];
                                                return next;
                                            })
                                        }
                                    >
                                        Up
                                    </button>
                                    <button
                                        className="mbtn"
                                        aria-label={`Move ${title(id)}, card ${i + 1}, down`}
                                        disabled={i === ordered.length - 1}
                                        onClick={() =>
                                            setOrdered((ids) => {
                                                const next = [...ids];
                                                [next[i], next[i + 1]] = [next[i + 1], next[i]];
                                                return next;
                                            })
                                        }
                                    >
                                        Down
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                    <button
                        className="mbtn primary"
                        onClick={() =>
                            onSubmit({
                                topInstanceIds: prompt.topOnly ? ordered : ordered.filter((id) => top.includes(id)),
                                bottomInstanceIds: prompt.topOnly ? [] : ordered.filter((id) => !top.includes(id)),
                            })
                        }
                    >
                        Confirm order
                    </button>
                </>
            ) : prompt.status === "requiresTarget" ? (
                <>
                    {shownCards.length > 0 && <div className="effect-card-list">
                        {shownCards.map((card, i) => {
                            const eligible =
                                prompt.targetInstanceIds?.includes(card.instanceId) ?? false;
                            return (
                                <button
                                    key={card.instanceId}
                                    className="effect-card-row effect-card-choice"
                                    disabled={!eligible || max === 0}
                                    aria-label={`Select ${title(card.instanceId)}, card ${i + 1}`}
                                    aria-pressed={selected.includes(card.instanceId)}
                                    onClick={() => toggle(card.instanceId)}
                                >
                                    {card.cardId ? (
                                        <ChoiceCard cardId={card.cardId} number={i + 1} />
                                    ) : (
                                        <span>{card.instanceId}</span>
                                    )}
                                    <small>
                                        {!eligible
                                            ? "Not eligible"
                                            : selected.includes(card.instanceId)
                                              ? "Selected"
                                              : "Choose card"}
                                    </small>
                                </button>
                            );
                        })}
                    </div>}
                    {max > 1 && (
                        <p>
                            Selected {selected.length}; choose {min} to {max}.
                        </p>
                    )}
                    {warning && <p role="status">{warning}</p>}
                    {(max === 0 || max > 1 || (prompt.optional && max > 0)) && (
                        <div className="prompt-actions">
                            {(max === 0 || max > 1) && (
                                <button
                                    className="mbtn primary"
                                    disabled={
                                        !!warning ||
                                        selected.length < min ||
                                        selected.length > max ||
                                        (!!prompt.optional && max > 0 && selected.length === 0)
                                    }
                                    onClick={() => onSubmit({ targetInstanceIds: selected })}
                                >
                                    {max === 0 ? "Continue" : confirmLabel}
                                </button>
                            )}
                            {prompt.optional && max > 0 && (
                                <button
                                    className="mbtn"
                                    onClick={() => onSubmit({ targetInstanceIds: [] })}
                                >
                                    {skipLabel}
                                </button>
                            )}
                        </div>
                    )}
                </>
                    
            ) : prompt.minimumTargets !== undefined ? (
                <>
                    {prompt.choices?.map((choice) => (
                        <button
                            key={choice.id}
                            className="mbtn"
                            aria-pressed={selected.includes(choice.id)}
                            onClick={() => toggle(choice.id)}
                        >
                            {selected.includes(choice.id)
                                ? `${selected.indexOf(choice.id) + 1}. `
                                : ""}
                            {choice.label}
                        </button>
                    ))}
                    {(max > 1 || min !== 1) && (
                        <button
                            className="mbtn primary"
                            disabled={selected.length < min || selected.length > max}
                            onClick={() => onSubmit({ options: selected })}
                        >
                            Resolve selected abilities
                        </button>
                    )}
                </>
            ) : (
                prompt.choices?.map((choice) => (
                    <button
                        key={choice.id}
                        className="mbtn"
                        onClick={() => onSubmit({ option: choice.id })}
                    >
                        {choice.label}
                    </button>
                ))
            )}
        </section>
    );
}
