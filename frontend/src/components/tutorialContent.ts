// Everything the tutorial says, kept apart from the layout so it's easy to edit.

export const TUTORIAL_SECTIONS = [
    { id: "board", title: "Board layout" },
    { id: "controls", title: "Controls" },
    { id: "flow", title: "Match flow" },
    { id: "glossary", title: "Glossary" },
  ] as const;
  
  export const OFFICIAL_RULES_URL = "https://www.unionarena-tcg.com/en/rules/";
  
  export interface BoardArea {
    id: string;
    label: string;
    text: string;
  }
  
  // Numbered in the same order as the markers on the board diagram.
  export const BOARD_AREAS: BoardArea[] = [
    { id: "topbar", label: "Top bar", text: "Match type, active turn, sidelined/removed counts, and How to play." },
    { id: "phasebar", label: "Phase bar", text: "Current phase (Draw, Move, Main, Attack, End) and turn number." },
    { id: "player-info", label: "Player info", text: "Name, hand/deck size, Life, Energy, AP, and Sideline for each player." },
    { id: "front-line", label: "Front Line", text: "Up to 4 characters that attack and block." },
    { id: "energy-line", label: "Energy Line", text: "Up to 4 cards generating Energy. Move characters up in Movement Phase." },
    { id: "hand", label: "Your hand", text: "Click a card to select it, then click a glowing slot to play it." },
    { id: "actions", label: "Match actions", text: "Buttons for legal events, Raids, abilities, attacks, Snipes, and effect prompts." },
    { id: "inspect", label: "Card Inspect and Log", text: "Hover any card to read it, or check the Match Log." },
    { id: "controls", label: "Turn controls", text: "AP Draw, End Phase / End turn, and Concede." },
  ];
  
  export interface ControlHelp {
    action: string;
    how: string;
  }
  
  export const CONTROLS: ControlHelp[] = [
    { action: "Select a card", how: "Click a card in hand (click again to deselect)." },
    { action: "Play a character or field", how: "Select a card, then click a glowing Front or Energy Line slot." },
    { action: "Play an event", how: "Select the event, then press Play in Match actions." },
    { action: "Raid", how: "Select a Raid card, then click a glowing target character (or use Raid onto)." },
    { action: "Move to the Front Line", how: "In Movement Phase, click an Energy Line character, then a glowing Front Line slot." },
    { action: "Use an ability", how: "Click the character or press its button in Match actions." },
    { action: "Attack", how: "In Attack Phase, press Attack (or Snipe to pick an opposing target)." },
    { action: "Block", how: "When attacked, pick a blocker and press Block, or press Take the hit." },
    { action: "Answer an effect", how: "Pick highlighted targets or an option, then confirm." },
    { action: "AP Draw", how: "After Draw Phase, rest 1 AP to draw 1 card (once per turn)." },
    { action: "End Phase / End turn", how: "Advances to the next phase, or ends your turn in End Phase." },
    { action: "Concede", how: "Ends the match as a loss." },
    { action: "Inspect and Sideline", how: "Hover any card to read it; press Sideline on player info to view sidelined cards." },
  ];
  
  export interface PhaseHelp {
    name: string;
    text: string;
  }
  
  // The order a match is played in.
  export const MATCH_SETUP: PhaseHelp[] = [
    { name: "Choose who goes first", text: "One player chooses first or second." },
    { name: "Mulligan", text: "Each player may shuffle their opening hand back once for a new one." },
    { name: "Set Life", text: "Place the top 7 cards of your deck as Life." },
  ];
  
  export const TURN_PHASES: PhaseHelp[] = [
    { name: "Draw Phase", text: "Draw 1 card, then optionally AP Draw (rest 1 AP for 1 more)." },
    { name: "Movement Phase", text: "Move characters from Energy Line to Front Line (auto-skipped if none)." },
    { name: "Main Phase", text: "Play characters, fields, and events, Raid, and use abilities." },
    { name: "Attack Phase", text: "Attack with active Front Line characters; opponent blocks or takes the hit." },
    { name: "End Phase", text: "Cards stand active, discard down to 8, and pass the turn." },
  ];
  
  export const WIN_CONDITION =
    "The game ends when someone reaches 0 Life, or when a card has an automatic win condition that is fulfilled. Unblocked damage reveals Life cards, which can trigger effects.";
  
  export interface GlossaryTerm {
    term: string;
    definition: string;
  }
  
  export const GLOSSARY: GlossaryTerm[] = [
    { term: "Active", definition: "A card standing upright. Active characters can attack or block." },
    { term: "AP (Action Points)", definition: "Cards beside your board that pay for playing cards and some abilities. They stand back up at the end of your turn." },
    { term: "AP Draw", definition: "Rest 1 AP right after your Draw Phase to draw 1 more card, once per turn." },
    { term: "Block", definition: "Using an active Front Line character to stop an attack instead of losing Life." },
    { term: "BP (Battle Points)", definition: "A character's strength in battle. The higher BP wins." },
    { term: "Character", definition: "A card that goes on your Front Line or Energy Line, attacks and blocks." },
    { term: "Color trigger", definition: "A trigger that returns an opponent's Front Line character with 3500 or less BP to their hand." },
    { term: "Damage", definition: "How many Life cards an unblocked attack removes, usually 1." },
    { term: "Draw trigger", definition: "A trigger that draws you 1 card." },
    { term: "Energy", definition: "Produced by cards on your Energy Line. Cards need enough Energy of the right colour to be played." },
    { term: "Energy Line", definition: "The row of up to 4 cards that generate Energy." },
    { term: "Event", definition: "A one-time card that takes effect and then leaves play." },
    { term: "Field", definition: "A card that stays in play on your lines and gives an ongoing effect." },
    { term: "Final trigger", definition: "A trigger that adds the top card of your deck to your Life if you have no Life left." },
    { term: "Front Line", definition: "The row of up to 4 characters that attack and block." },
    { term: "Get trigger", definition: "A trigger that puts the revealed Life card into your hand." },
    { term: "Impact", definition: "A keyword. When this character beats a blocker in battle, the opponent still loses that many Life cards." },
    { term: "Life", definition: "Your 7 starting cards. Reaching 0 Life loses the game." },
    { term: "Mulligan", definition: "Shuffling your opening hand back to draw a new one, once, at the start." },
    { term: "Raid", definition: "Playing a character on top of the character its card names, taking that character's place on your board." },
    { term: "Rest", definition: "Turning a card sideways after it's used. Rested characters can't attack or block." },
    { term: "Sideline", definition: "Where cards go when they're removed from play but not banished." },
    { term: "Snipe", definition: "A keyword that lets an attacker choose which opposing character it battles." },
    { term: "Special trigger", definition: "A trigger that sends one of your opponent's Front Line characters to the Sideline." },
    { term: "Trigger", definition: "An effect on a Life card that happens when that card is revealed by damage." },
  ];
  
  // Case-insensitive search across terms and definitions.
  export function searchGlossary(query: string, terms: GlossaryTerm[] = GLOSSARY) {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return terms;
    return terms.filter(({ term, definition }) => {
      const text = `${term} ${definition}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }
  