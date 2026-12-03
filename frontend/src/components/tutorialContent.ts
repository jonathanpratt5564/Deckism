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
    { id: "topbar", label: "Top bar", text: "Shows the match type, whose turn it is, how many cards have been sidelined and discarded, and the How to play button." },
    { id: "phasebar", label: "Phase bar", text: "Lights up the current phase (Draw, Move, Main, Attack, End) and shows the turn number." },
    { id: "player-info", label: "Player info", text: "Each player's name, hand and deck size, Life pips, Energy, AP and Sideline button. Your opponent's is at the top and yours is at the bottom." },
    { id: "front-line", label: "Front Line", text: "Up to 4 characters that can attack and block. Your Front Line sits next to the Combat Area." },
    { id: "energy-line", label: "Energy Line", text: "Up to 4 cards that generate Energy. Characters here can be moved to the Front Line in the Movement Phase." },
    { id: "combat", label: "Combat Area", text: "The space between both boards where attacks happen." },
    { id: "hand", label: "Your hand", text: "The cards you can play. Click one to select it, then click a glowing slot to play it." },
    { id: "actions", label: "Match actions", text: "Buttons for everything you can do right now: event cards, Raids, abilities, attacks and Snipes. Effect prompts also appear here." },
    { id: "inspect", label: "Card Inspect and Log", text: "Hover a card to read its full text. The log lists every move made in the match." },
    { id: "controls", label: "Turn controls", text: "AP Draw, End Phase / End turn and Concede." },
  ];
  
  export interface ControlHelp {
    action: string;
    how: string;
  }
  
  export const CONTROLS: ControlHelp[] = [
    { action: "Select a card", how: "Click a card in your hand. Click it again to deselect it." },
    { action: "Play a character or field", how: "With a card selected, click a glowing slot in your Front Line or Energy Line." },
    { action: "Play an event", how: "Select the event, then press its Play button in Match actions." },
    { action: "Raid", how: "Select a Raid card, then click the glowing character to raid onto, or use the Raid onto button." },
    { action: "Move to the Front Line", how: "In the Movement Phase, click a character in your Energy Line, then click a glowing Front Line slot." },
    { action: "Use an ability", how: "Click the character, then choose the ability, or press the ability's button in Match actions." },
    { action: "Attack", how: "In the Attack Phase, press Attack with <character>. Snipe buttons appear when a character can choose its target." },
    { action: "Block", how: "When you're attacked, choose a blocker and press Block, or press Take the hit." },
    { action: "Answer an effect", how: "Pick the highlighted targets or an option in the prompt, then confirm." },
    { action: "AP Draw", how: "Right after your Draw Phase, rest 1 AP to draw 1 more card (once per turn)." },
    { action: "End Phase / End turn", how: "Moves to the next phase. In the End Phase the button ends your turn." },
    { action: "Concede", how: "Ends the match as a loss. It always asks you to confirm." },
    { action: "Inspect and Sideline", how: "Hover any card to read it. Press Sideline on a player's info to see their sidelined cards." },
  ];
  
  export interface PhaseHelp {
    name: string;
    text: string;
  }
  
  // The order a match is played in.
  export const MATCH_SETUP: PhaseHelp[] = [
    { name: "Choose who goes first", text: "One player decides whether to go first or second." },
    { name: "Mulligan", text: "Each player may shuffle their opening hand back once and draw a new one." },
    { name: "Set Life", text: "Each player places 7 cards from the top of their deck as Life." },
  ];
  
  export const TURN_PHASES: PhaseHelp[] = [
    { name: "Draw Phase", text: "Draw a card. You may then AP Draw (rest 1 AP to draw 1 more) or skip it." },
    { name: "Movement Phase", text: "Move characters from your Energy Line to your Front Line. Skipped when you have nothing to move." },
    { name: "Main Phase", text: "Play characters, fields and events, Raid, and use abilities by paying Energy and AP." },
    { name: "Attack Phase", text: "Attack with active Front Line characters. Your opponent can block or take the hit. Skipped when you have no attackers." },
    { name: "End Phase", text: "Your cards stand back up and you discard down to 8 cards. Ending the turn passes play to your opponent." },
  ];
  
  export const WIN_CONDITION =
    "A player loses when they take damage with no Life cards left. Each unblocked hit removes Life, and Life cards can trigger effects as they're revealed.";
  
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
    { term: "Life", definition: "Your 7 starting cards. Losing a hit with no Life left loses the game." },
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
  