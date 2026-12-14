import { it, expect } from "vitest";
import { cardsById } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import type { MatchAction } from "../../../shared/src/match";
import type { EffectChoice, PlayerId } from "../../../shared/src/effectTypes";
import { processGameAction } from "../../../engine/src/actionProcessor";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { resolveCardEffects, refreshContinuousEffects, runtime } from "../../../engine/src/effectResolver";
import { card, game, put } from "./abilityFixture";

function printed(id: string) {
    const def = cardsById[id];
    if (!def) throw new Error(id);
    return card(id, def.abilities, def);
}
type Game = ReturnType<typeof game>;
function act(g: Game, action: MatchAction, id = g.activePlayer) {
    const result = processGameAction(g, id, action);
    if (result.ok === false) throw new Error(result.error);
}
function reply(g: Game, choice: EffectChoice, id: PlayerId = "player1") {
    expect(runtime(g).pending?.choiceController).toBe(id);
    act(g, { type: "resolveEffect", choice }, id);
}
function pick(g: Game, target: CardInstance, id: PlayerId = "player1") {
    reply(g, { targetInstanceIds: [target.instanceId] }, id);
}
function fill(pile: CardInstance[], prefix: string) {
    while(pile.length < 4) put(pile, card(prefix+pile.length));
}
function enter(g: Game, source: CardInstance) {
    put(g.player1.frontLine,source);
    refreshContinuousEffects(g);
    resolveCardEffects(g,"player1",source,"onPlay");
}

it.each(["yes","no"])("Sakamoto's move lock expires before Nezuko's attack-phase exchange (%s)", option=>{
    const g=game(), p=g.player2, event=printed("SMD-1-080"), nez=printed("KMY-2-002"), step=printed("KMY-1-016");
    put(g.player1.event,event);
    resolveCardEffects(g,"player1",event,"onPlay");
    put(p.frontLine,step);
    put(p.energyLine,nez);
    g.activePlayer="player2";
    g.turn++;
    g.gamePhase="moveSecondPlayer";
    expect(getLegalGameActions(g,"player2").moves).toEqual([step.instanceId]);
    expect(processGameAction(g,"player2",{type:"moveToFront",instanceId:nez.instanceId}).ok).toBe(false);
    act(g,{type:"advancePhase"});
    act(g,{type:"advancePhase"});
    expect(g.gamePhase).toBe("attackSecondPlayer");
    pick(g,step,"player2");
    reply(g,{option},"player2");
    expect(p.frontLine[0]).toBe(option==="yes"?nez:step);
    expect(runtime(g).pending).toBeFalsy();
});

it.each(["KMY-1-007","KMY-1-092"])("Nezuko swaps %s with Kobeni, preserving a Raid stack and triggering Tanjiro only once", id=>{
    const g=game(), p=g.player1, nez=printed("KMY-1-011"), tan=printed(id), kobeni=printed("CSM-1-046"), watcher=printed("KMY-2-001");
    const base = printed("KMY-1-006");
    tan.stackedInstances=[base]; tan.cardStack=[base.card];tan.raided=true;tan.active=false;
    put(p.frontLine,nez,tan,watcher);fill(p.frontLine,"f");
    put(p.energyLine,kobeni,printed("CSM-1-067"),printed("OPM-1-056"),printed("RNK-1-111"));
    g.gamePhase="attackFirstPlayer";
    refreshContinuousEffects(g);
    resolveCardEffects(g,"player1",nez,"whenAttacking");
    reply(g,{option:"yes"});
    pick(g,tan);
    expect(runtime(g).pending?.targetInstanceIds).toEqual([kobeni.instanceId]);
    const copy=structuredClone(g);
    expect(processGameAction(copy,"player1",{type:"resolveEffect",choice:{targetInstanceIds:["CSM-1-067"]}}).ok).toBe(false);
    pick(g,kobeni);
    expect(p.frontLine[1]).toBe(kobeni);
    expect(p.energyLine[0]).toBe(tan);
    expect(tan.active).toBe(false);
    expect(tan.stackedInstances?.[0]).toBe(base);
    expect(tan.location).toBe(p.energyLine);
    expect(kobeni.location).toBe(p.frontLine);
    pick(g,nez);
    expect(kobeni.effectiveKeywords?.cannotBeBlockedBy4000).toBe(true);
    expect(nez.bp).toBe(nez.card.baseBp!+1500);
    expect(runtime(g).pending).toBeFalsy();
});

it.each(["BLC-1-081","OPM-1-056"])("Nezuko cannot swap an immovable %s even when both lines have room",id=>{
    const g=game(), p=g.player1, nez=printed("KMY-2-002"), unit=printed(id);
    put(p.frontLine,unit);put(p.energyLine,nez);
    act(g,{type:"advancePhase"});
    expect(runtime(g).pending).toBeFalsy();
    expect(p.energyLine[0]).toBe(nez);
    expect(p.frontLine[0]).toBe(unit);
});

it.each([19,20])("Muzan checks the sideline threshold on a swap at %i cards",n=>{
    const g=game(), p=g.player1, nez=printed("KMY-1-011"), tan=printed("KMY-1-007"), muzan=printed("KMY-1-035");
    put(p.frontLine,nez,tan);put(p.energyLine,muzan);
    for(let i=0;i<n;i++)put(p.sideline,card("s"+i));
    refreshContinuousEffects(g);
    resolveCardEffects(g,"player1",nez,"whenAttacking");
    if(n===20) {reply(g,{option:"yes"});pick(g,tan);pick(g,muzan);}
    expect(p.frontLine.includes(muzan)).toBe(n===20);
    expect(runtime(g).pending).toBeFalsy();
});

it.each(["moveToFront","moveToEnergy"] as const)("full-line Step from either direction: %s",type=>{
    const g=game(), p=g.player1, step=printed("KMY-1-016"), other=printed("CSM-1-046");
    g.gamePhase="moveFirstPlayer";
    put(p.frontLine,step); fill(p.frontLine,"f");
    put(p.energyLine,other); fill(p.energyLine,"e");
    act(g,{type,instanceId:type==="moveToFront"?other.instanceId:step.instanceId});
    reply(g,{option:"swap"});
    pick(g,type==="moveToFront"?step:other);
    expect(p.energyLine[0]).toBe(step);
    expect(p.frontLine[0]).toBe(other);
    expect(other.effectiveKeywords?.cannotBeBlockedBy4000).toBeFalsy();
    expect(getLegalGameActions(g,"player1").moves).not.toContain(step.instanceId);
    expect(p.removal).toHaveLength(0);
});

it("a full front line can cancel or clear a slot, without moving a card twice",()=>{
    const g=game(), p=g.player1, other=printed("KMY-1-016");
    g.gamePhase="moveFirstPlayer";
    fill(p.frontLine,"f");put(p.energyLine,other);
    const move={type:"moveToFront",instanceId:other.instanceId} as const;
    act(g,move);reply(g,{option:"cancel"});
    expect(p.energyLine[0]).toBe(other);
    act(g,move);reply(g,{option:"remove"});pick(g,p.frontLine[1]);
    expect(p.removal[0].instanceId).toBe("f1");
    expect(p.frontLine).toHaveLength(4);
    expect(getLegalGameActions(g,"player1").moves).not.toContain(other.instanceId);
});

it("Muzan and a capacity-reducing Titan cannot force an overfull exchange",()=>{
    const g=game(), p=g.player1, nez=printed("KMY-1-011"), tan=printed("KMY-1-007");
    put(p.frontLine,nez,tan);fill(p.frontLine,"f");
    put(p.energyLine,printed("AOT-1-057"),printed("KMY-1-035"));
    refreshContinuousEffects(g);
    resolveCardEffects(g,"player1",nez,"whenAttacking");
    expect(runtime(g).pending).toBeFalsy();
    expect(p.frontLine[1]).toBe(tan);
});

it("Hunter x Hunter moves both full lines without removing cards",()=>{
    const g=game(), p=g.player1, source=printed("HTR-1-030");
    fill(p.frontLine,"f");fill(p.energyLine,"e");
    put(p.event,source);put(p.deck,card("draw"));
    resolveCardEffects(g,"player1",source,"onPlay");
    reply(g,{targetInstanceIds:runtime(g).pending!.targetInstanceIds});
    expect(p.frontLine.every(c=>c.instanceId.startsWith("e"))).toBe(true);
    expect(p.energyLine.every(c=>c.instanceId.startsWith("f"))).toBe(true);
    expect(p.hand).toHaveLength(1);
    expect(p.removal).toHaveLength(0);
});

it("HTR-2-025 hands the second decision to the opponent and rejects the wrong player",()=>{
    const g=game(), p=g.player2, front=printed("KMY-1-007"), back=printed("KMY-1-009");
    put(p.frontLine,front);put(p.energyLine,back);
    enter(g,printed("HTR-2-025"));pick(g,front);
    const invalid=processGameAction(structuredClone(g),"player1",{type:"resolveEffect",choice:{targetInstanceIds:[back.instanceId]}});
    expect(invalid.ok).toBe(false);
    pick(g,back,"player2");
    expect(p.frontLine[0]).toBe(back);
    expect(p.energyLine[0]).toBe(front);
});

it("a Yu Yu Hakusho character resists an opponent's swap but can still move normally",()=>{
    const g=game(), p=g.player2, front=printed("KMY-1-007"), back=printed("YYH-1-027");
    put(p.frontLine,front);put(p.energyLine,back);
    enter(g,printed("HTR-2-025"));pick(g,front);
    expect(runtime(g).pending).toBeFalsy();
    expect(p.energyLine).toContain(back);
    g.activePlayer="player2";g.gamePhase="moveSecondPlayer";
    expect(getLegalGameActions(g,"player2").moves).toContain(back.instanceId);
});

it("Kaiju No. 8 swaps both characters instead of moving one into a full line",()=>{
    const g=game(), p=g.player1, source=printed("KJ8-1-059"), front=printed("KMY-1-007");
    put(p.frontLine,front);
    put(p.energyLine,source,card("generator",[],{baseEnergyGeneration:6}));fill(p.energyLine,"e");
    act(g,{type:"activateAbility",instanceId:source.instanceId,abilityIndex:1});pick(g,front);
    expect(p.frontLine[0]).toBe(source);
    expect(p.energyLine[0]).toBe(front);
    expect(p.removal).toHaveLength(0);
});

it.each([0,1])("checks deck exhaustion only on the required draw with %i cards left",n=>{
    const g=game();
    g.gamePhase="endFirstPlayer";
    if(n)put(g.player2.deck,card("last"));
    act(g,{type:"advancePhase"});
    expect(String(g.gamePhase)==="gameOver").toBe(!n);
    expect(g.winner).toBe(n?undefined:"player1");
    expect(g.player2.hand).toHaveLength(n);
});

it.each(["frontLine","energyLine"] as const)("Yuno clears a full %s after paying exactly once",line=>{
    const g=game(), p=g.player1, source=printed("BCV-1-058"), revealed=printed("BCV-1-035"), cost=card("cost");
    put(p.frontLine,source);fill(p.frontLine,"f");fill(p.energyLine,"e");put(p.hand,cost);put(p.deck,revealed);
    resolveCardEffects(g,"player1",source,"whenAttacking");
    reply(g,{option:"yes"});pick(g,cost);
    reply(g,{option:line});
    const cleared=p[line][2];
    pick(g,cleared);
    expect(p.removal).toEqual([cleared]);
    expect(p.sideline).toEqual([cost]);
    expect(p[line]).toHaveLength(4);
    expect(p[line]).toContain(revealed);
    expect(revealed.active).toBe(false);
});

it.each(["yes","no"])("RNK-1-076 separates payment from accepting a swap (%s)",option=>{
    const g=game(), p=g.player1, source=printed("RNK-1-076"), eligible=printed("KMY-1-007"), attacked=card("attacker"), cost=card("cost");
    put(p.frontLine,eligible,attacked);
    attacked.attacksThisTurn=1;
    put(p.energyLine,source);put(p.hand,cost);
    g.gamePhase="attackFirstPlayer";
    resolveCardEffects(g,"player1",source,"allyAttackEnd");
    reply(g,{option:"yes"});pick(g,cost);
    expect(runtime(g).pending?.targetInstanceIds).toEqual([eligible.instanceId]);
    pick(g,eligible);reply(g,{option});
    expect(p.sideline).toContain(cost);
    expect(p.frontLine.includes(source)).toBe(option==="yes");
});
it("RNK-1-076 skips an unaffordable payment",()=>{
    const g=game(), source=printed("RNK-1-076");
    put(g.player1.energyLine,source);put(g.player1.frontLine,card("eligible"));
    resolveCardEffects(g,"player1",source,"allyAttackEnd");
    expect(runtime(g).pending).toBeFalsy();
});

it.each([false,true])("Yura can pay to move outside movement phase with full front=%s",full=>{
    const g=game(), p=g.player1, yura=printed("KGR-1-030"), cost=card("cost"), ap=card("ap",[],{type:"AP"});
    put(p.energyLine,yura);put(p.hand,cost);put(p.ap,ap);ap.active=false;
    if(full)fill(p.frontLine,"f");
    g.gamePhase="moveFirstPlayer";
    expect(getLegalGameActions(g,"player1").moves).not.toContain(yura.instanceId);
    act(g,{type:"advancePhase"});
    runtime(g).paidCharacters=[{turn:g.turn,side:"player1",id:"other"}];
    act(g,{type:"activateAbility",instanceId:yura.instanceId,abilityIndex:0});
    pick(g,cost);pick(g,ap);
    if(full) pick(g,p.frontLine[0]);
    expect(p.frontLine).toContain(yura);
    expect(yura.effectiveKeywords?.impact).toBe(1);
    expect(p.removal).toHaveLength(Number(full));
});

it("OPM-1-017 returns to energy at attack end and will not spend a discard against a reduced front limit",()=>{
    const g=game(),p=g.player1, unit=printed("OPM-1-017");
    put(p.frontLine,unit,printed("AOT-1-057"),card("other"));put(p.hand,card("cost"));
    g.gamePhase="attackFirstPlayer";
    act(g,{type:"advancePhase"});
    expect(p.energyLine).toContain(unit);
    put(p.frontLine,card("last"));
    g.gamePhase="mainFirstPlayer";
    expect(getLegalGameActions(g,"player1").abilities.some(a=>a.instanceId===unit.instanceId)).toBe(false);
});

it("Asuna rests both targets but does not offer an illegal swap or apply its movement lock",()=>{
    const g=game(), p=g.player2, source=printed("SAO-1-022"), front=printed("BLC-1-081"),back=printed("KMY-1-007");
    source.raided=true;
    put(p.frontLine,front);put(p.energyLine,back);
    enter(g,source);pick(g,front);pick(g,back);
    expect(front.active || back.active).toBe(false);
    expect(runtime(g).pending).toBeFalsy();
    expect(back.effectiveKeywords?.cannotMove).toBeFalsy();
});

it("Kaiju No. 8 forces the defender to clear a full energy line, then locks the moved character",()=>{
    const g=game(), p=g.player2, front=printed("KMY-1-016");
    put(p.frontLine,front);fill(p.energyLine,"e");
    enter(g,printed("KJ8-1-055"));
    reply(g,{option: "1"}); // Resolve entering active before choosing the opposing character.
    pick(g,front);
    pick(g,p.energyLine[1],"player2");
    expect(p.energyLine).toContain(front);
    expect(front.effectiveKeywords?.cannotMove).toBe(true);
    expect(p.removal).toHaveLength(1);
    g.activePlayer="player2";g.gamePhase="moveSecondPlayer";g.turn++;
    expect(getLegalGameActions(g,"player2").moves).not.toContain(front.instanceId);
});
