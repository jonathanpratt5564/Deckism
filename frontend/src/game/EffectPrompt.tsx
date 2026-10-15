import { useState } from "react";
import type { EffectChoice, EffectResolution } from "../../../shared/src/effectTypes";
import { cardsById } from "../../../shared/src/cards/index";

// The server supplies legal candidates; it validates every submitted choice again.
export function EffectPrompt({
    prompt,
    onSubmit,
}: {
    prompt: Pick<
        EffectResolution,
        | "status"
        | "message"
        | "choices"
        | "choiceCards"
        | "targetInstanceIds"
        | "minimumTargets"
        | "maximumTargets"
        | "optional"
        | "arrange"
        | "bottomOnly"
    >;
    onSubmit: (choice: EffectChoice) => void;
}) {
    const [selected, setSelected] = useState<string[]>([]);
    const [ordered, setOrdered] = useState<string[]>(prompt.targetInstanceIds ?? []);
    const [top, setTop] = useState<string[]>([]);
    const toggle = (id: string) =>
        setSelected((ids) =>
            ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id],
        );
    const label = (id: string) => {
        const cardId = prompt.choiceCards?.find((card) => card.instanceId === id)?.cardId;
        return cardId ? (cardsById[cardId]?.name ?? cardId) : id;
    };
    const min = prompt.minimumTargets ?? 1,
        max = prompt.maximumTargets ?? 1;
    return (
        <section className="panel prompt" aria-label="Ability choice">
            <div className="panel-title">Ability choice</div>
            <p>{prompt.message}</p>
            {prompt.arrange ? (
                <>
                    <p>Use Up and Down to order cards. The first listed card is nearest the top.</p>
                    {ordered.map((id, i) => (
                        <div key={id}>
                            <span>{label(id)}</span>
                            {!prompt.bottomOnly && (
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
                    ))}
                    <button
                        className="mbtn primary"
                        onClick={() =>
                            onSubmit({
                                topInstanceIds: ordered.filter((id) => top.includes(id)),
                                bottomInstanceIds: ordered.filter((id) => !top.includes(id)),
                            })
                        }
                    >
                        Confirm order
                    </button>
                </>
            ) : prompt.status === "requiresTarget" ? (
                <>
                    {(prompt.targetInstanceIds ?? []).map((id) => (
                        <button
                            key={id}
                            className="mbtn"
                            aria-pressed={selected.includes(id)}
                            onClick={() => toggle(id)}
                        >
                            {selected.includes(id) ? "Selected: " : ""}
                            {label(id)}
                        </button>
                    ))}
                    <p>
                        Selected {selected.length}; choose {min}�{max}.
                    </p>
                    <button
                        className="mbtn primary"
                        disabled={selected.length < min || selected.length > max}
                        onClick={() => onSubmit({ targetInstanceIds: selected })}
                    >
                        Confirm
                    </button>
                    {prompt.optional && (
                        <button
                            className="mbtn"
                            onClick={() => onSubmit({ targetInstanceIds: [] })}
                        >
                            Skip
                        </button>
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
                    <button
                        className="mbtn primary"
                        disabled={selected.length < min || selected.length > max}
                        onClick={() => onSubmit({ options: selected })}
                    >
                        Resolve selected abilities
                    </button>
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
