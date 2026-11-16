import { useCallback, useReducer } from "react";
import type { DeckEntry } from "../../../shared/src/deck";

type Contents = { cards: DeckEntry[]; apCardIds: string[]; isDraft: boolean };
type State = { past: Contents[]; present: Contents; future: Contents[] };
type Action = { type: "edit" | "reset"; contents: Contents } | { type: "undo" | "redo" };
const empty: Contents = { cards: [], apCardIds: [], isDraft: true };

function reduce(state: State, action: Action): State {
  if (action.type === "reset") return { past: [], present: action.contents, future: [] };
  if (action.type === "edit") {
    if (JSON.stringify(state.present) === JSON.stringify(action.contents)) return state;
    return { past: [...state.past, state.present], present: action.contents, future: [] };
  }
  if (action.type === "undo" && state.past.length) {
    return { past: state.past.slice(0, -1), present: state.past[state.past.length - 1],
      future: [state.present, ...state.future] };
  }
  if (action.type === "redo" && state.future.length) {
    return { past: [...state.past, state.present], present: state.future[0], future: state.future.slice(1) };
  }
  return state;
}

export function useDeckHistory() {
  const [state, dispatch] = useReducer(reduce, { past: [], present: empty, future: [] });
  const reset = useCallback((contents: Contents) => dispatch({ type: "reset", contents }), []);
  return { ...state.present, canUndo: state.past.length > 0, canRedo: state.future.length > 0,
    edit: (contents: Contents) => dispatch({ type: "edit", contents }),
    reset,
    undo: () => dispatch({ type: "undo" }), redo: () => dispatch({ type: "redo" }) };
}
