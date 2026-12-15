import { describe, expect, it } from "vitest";
import { cards, cardsById, isCardPlayable } from "../../../shared/src/cards/index";
import type { CardInstance } from "../../../shared/src/card";
import { activateAbility, canRaidTarget, getArmedEffects, moveWithEffects, refreshContinuousEffects, 
    resolveCardEffects, resumeAbilityResolution, runtime } from "../../../engine/src/effectResolver";
import { getLegalGameActions } from "../../../engine/src/legalActions";
import { card, game, put } from "./abilityFixture";

const k = (n:number) => {
    const def=cardsById["KGR-1-"+String(n).padStart(3,"0")];
    return card(def.id,def.abilities,def);
};
type G=ReturnType<typeof game>;
function run(g:G,c:CardInstance) {
    refreshContinuousEffects(g);
    resolveCardEffects(g,"player1",c,"onPlay");
}
function choose(g:G,option:string) {
    resumeAbilityResolution(g,"player1",{option});
}
function pick(g:G,...cards:CardInstance[]) {
    resumeAbilityResolution(g,"player1",{targetInstanceIds:cards.map(c=>c.instanceId)});
}
function store(host:CardInstance,...hidden:CardInstance[]) {
    for(const c of hidden) c.faceUp=false;
    host.stackedInstances=hidden;
    host.cardStack=hidden.map(c=>c.card);
}
function main(g:G,c:CardInstance,index=0) {
    refreshContinuousEffects(g);
    activateAbility(g,"player1",c,index);
}

describe("Kagurabachi",()=>{
    it("registers both colors, BP, triggers and variants",()=>{
        const set=cards.filter(c=>c.id.startsWith("KGR-"));
        expect(set).toHaveLength(95);
        expect(set.filter(c=>c.type==="AP")).toHaveLength(13);
        for(const c of set) {
            expect(isCardPlayable(c),c.id).toBe(true);
            if(c.type==="Character") expect(c.baseBp,c.id).toBeGreaterThan(0);
            if(c.trigger) expect(c.abilities?.some(a=>a.timing==="trigger"),c.id).toBe(true);
            if(c.abilityText && !c.booleanModifiers.size) expect(c.abilities?.some(a=>a.timing!=="trigger"),c.id).toBe(true);
        }
    });

    it.each([0,1,2,3])("stores only available cards from a deck of %i",n=>{
        const g=game(),host=k(47);
        put(g.player1.frontLine,host);
        for(let i=0;i<n;i++)put(g.player1.deck,card("d"+i));
        run(g,host);
        choose(g,"0");
        expect(host.stackedInstances?.length??0).toBe(Math.min(2,n));
        expect(g.player1.deck.length).toBe(Math.max(0,n-2));
        expect(getLegalGameActions(g,"player1").abilities.length).toBe(n?1:0);
    });

    it("lets Hakuri choose a duplicate by identity without taking the Raid base",()=>{
        const g=game(),host=k(47),base=k(46),one=k(55),two=k(55);
        two.instanceId="second";
        put(g.player1.frontLine,host);
        store(host,base,one,two);
        base.faceUp=true;
        host.raided=true;
        main(g,host,1);
        expect(runtime(g).pending?.targetInstanceIds).toEqual([one.instanceId,two.instanceId]);
        expect(()=>pick(g,base)).toThrow();
        pick(g,two);
        expect(g.player1.hand[0]).toBe(two);
        expect(host.stackedInstances).toEqual([base,one]);
        expect(host.cardStack).toHaveLength(2);
        expect(getLegalGameActions(g,"player1").abilities).toHaveLength(0);
        moveWithEffects(host,g.player1.hand,"top",{game:g,controllerId:"player1",source:host});
        expect(g.player1.sideline).toEqual([base,one]);
        expect(one.faceUp).toBe(true);
    });

    it.each([[6,3,31],[47,46,7]])("gates Raid on support for %i", (n,b,s)=>{
        const g=game(),host=k(n),base=k(b);
        put(g.player1.hand,host);
        put(g.player1.frontLine,base);
        expect(canRaidTarget(g,"player1",host,base)).toBe(false);
        put(g.player1.energyLine,k(s));
        expect(canRaidTarget(g,"player1",host,base)).toBe(true);
    });

    it("places three of five under Kyora, leaving the others on bottom in chosen order",()=>{
        const g=game(),host=k(1);
        put(g.player1.frontLine,host);
        const deck=[2,3,4,5,6].map(k);
        put(g.player1.deck,...deck);
        run(g,host);
        expect(runtime(g).pending?.minimumTargets).toBe(3);
        pick(g,deck[0],deck[2],deck[4]);
        resumeAbilityResolution(g,"player1",{topInstanceIds:[],bottomInstanceIds:[deck[1].instanceId,deck[3].instanceId]});
        expect(host.stackedInstances?.map(c=>c.instanceId)).toEqual([deck[0],deck[2],deck[4]].map(c=>c.instanceId));
        expect(host.stackedInstances?.every(c=>!c.faceUp)).toBe(true);
        expect(g.player1.deck).toHaveLength(2);
    });

    it.each(["hand","frontLine","energyLine"] as const)("takes Tou from Rakuzaichi to %s",line=>{
        const g=game(),host=k(1),site=k(34),tou=k(25),other=k(3);
        put(g.player1.frontLine,host);
        put(g.player1.energyLine,site);
        put(g.player1.ap,card("ap",[],{type:"AP"}));
        host.active=false;
        store(site,tou);
        store(host,other);
        main(g,host,1);
        expect(runtime(g).pending?.choiceCards).toHaveLength(2);
        pick(g,tou);
        choose(g,line);
        expect(g.player1[line]).toContain(tou);
        expect(host.active).toBe(line==="hand");
        expect(tou.active).toBe(line!=="hand");
        expect(site.stackedInstances).toBeUndefined();
        expect(host.stackedInstances).toEqual([other]);
        expect(g.player1.ap[0].active).toBe(false);
    });

    it.each(["yes","no"])("allows the opponent to respond to Rakuzaichi with %s",option=>{
        const g=game(),site=k(34),hidden=k(22),cost=k(3),a=k(4),b=k(5);
        put(g.player1.energyLine,site);
        put(g.player1.hand,cost);
        put(g.player2.hand,a,b);
        store(site,hidden);
        main(g,site,1);
        choose(g,"1");
        pick(g,cost);
        expect(runtime(g).pending?.choiceController).toBe("player2");
        expect(runtime(g).pending?.revealedCards?.[0].cardId).toBe(hidden.card.id);
        resumeAbilityResolution(g,"player2",{option});
        if(option==="yes")resumeAbilityResolution(g,"player2",{targetInstanceIds:[a.instanceId,b.instanceId]});
        expect(g.player1[option==="yes"?"sideline":"hand"]).toContain(hidden);
        expect(g.player2.hand.length).toBe(option==="yes"?0:2);
        expect(site.stackedInstances).toBeUndefined();
    });

    it.each([0,1,2,3])("converts %i hidden cards to Kuguri's exact bonus",n=>{
        const g=game(),host=k(26);
        put(g.player1.frontLine,host);
        store(host,...Array.from({length:n},(_,i)=>card("under"+i)));
        refreshContinuousEffects(g);
        resolveCardEffects(g,"player1",host,"whenAttacking");
        choose(g,"1");
        choose(g,"yes");
        expect(host.bp).toBe(2000+1000*n);
        expect(host.effectiveKeywords?.damage??1).toBe(n>=2?2:1);
        expect(g.player1.sideline).toHaveLength(n);
    });

    it("spends exactly one hidden card for Chihiro",()=>{
        const g=game(),host=k(58),first=k(4),second=k(5);
        put(g.player1.frontLine,host);
        store(host,first,second);
        refreshContinuousEffects(g);
        resolveCardEffects(g,"player1",host,"whenAttacking");
        pick(g,second);
        expect(host.bp).toBe(5000);
        expect(g.player1.sideline[0]).toBe(second);
        expect(host.stackedInstances).toEqual([first]);
    });

    it("only unlocks paid abilities after another character pays AP",()=>{
        const g=game(),host=k(25),other=k(10);
        put(g.player1.frontLine,host,other);
        put(g.player1.ap,card("ap",[],{type:"AP"}));
        put(g.player1.deck,k(4));
        expect(()=>main(g,host)).toThrow();
        main(g,other,1);
        choose(g,"0");
        main(g,host);
        expect(host.bp).toBe(5000);
        expect(host.effectiveKeywords?.impact).toBe(1);
    });

    it.each([2,3,4])("checks Kamunabi count at %i",n=>{
        const g=game(),host=k(64);
        put(g.player1.frontLine,host);
        put(g.player1.energyLine,...[70,71,76].slice(0,n-1).map(k));
        refreshContinuousEffects(g);
        expect(host.bp).toBe(n>=4?3000:2000);
        g.activePlayer="player2";
        refreshContinuousEffects(g);
        expect(host.bp).toBe(2000);
    });

    it("plays Togo Shiba from hand active during attack phase and returns another character to deck",()=>{
        const g=game(),togo=k(50),chihiro=k(58),hakuri=k(47),e1=k(45),e2=k(46),e3=k(55),e4=k(56);
        e1.energyGeneration=1; e2.energyGeneration=1; e3.energyGeneration=1; e4.energyGeneration=1;
        g.gamePhase="attackFirstPlayer";
        put(g.player1.hand,togo);
        put(g.player1.frontLine,chihiro,hakuri);
        put(g.player1.energyLine,e1,e2,e3,e4);
        refreshContinuousEffects(g);
        const legal=getLegalGameActions(g,"player1");
        expect(legal.abilities).toContainEqual(expect.objectContaining({instanceId:togo.instanceId,playLine:"frontLine"}));
        activateAbility(g,"player1",togo,0);
        expect(g.player1.frontLine).toContain(togo);
        expect(togo.active).toBe(true);
        pick(g,chihiro);
        choose(g,"top");
        expect(g.player1.frontLine).not.toContain(chihiro);
        expect(g.player1.deck[0]).toBe(chihiro);
    });

    it("handles Chihiro KGR-1-058 blocking combat with discard 2 -> +2000 BP and storeOnWin", () => {
        const g = game();
        const chihiro = k(58);
        const attacker = card("att", [], { type: "Character", baseBp: 4000 });
        const h1 = k(45), h2 = k(46), topDeck = k(49);
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, chihiro);
        put(g.player2.hand, h1, h2);
        put(g.player2.deck, k(4), topDeck);
        put(g.player1.life, k(5));
        refreshContinuousEffects(g);

        const r1 = resolveCardEffects(g, "player1", attacker, "whenAttacking");
        expect(r1).toBeDefined();
        // Simulate full attack -> block -> may("yes") -> discard 2 -> battle
        const effects = runtime(g);
        effects.combat = { controllerId: "player1", defenderId: "player2", attackerId: attacker.instanceId, stage: "block" };
        effects.pending = {
            sourceInstanceId: attacker.instanceId,
            abilityIndex: -2,
            status: "requiresTarget",
            message: "Block?",
            targetInstanceIds: [chihiro.instanceId],
            choiceController: "player2",
        };
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [chihiro.instanceId] });
        expect(runtime(g).pending?.message).toBe("Discard two to gain 2000 BP?");
        resumeAbilityResolution(g, "player2", { option: "yes" });
        expect(runtime(g).pending?.status).toBe("requiresTarget");
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [h1.instanceId, h2.instanceId] });

        expect(runtime(g).pending).toBeUndefined();
        expect(g.player2.sideline).toEqual(expect.arrayContaining([h1, h2]));
        expect(g.player1.frontLine).toContain(attacker);
        expect(g.player2.frontLine).toContain(chihiro);
        expect(chihiro.stackedInstances).toEqual([topDeck]);
        expect(chihiro.bp).toBe(3000);
    });

    it("does not gain BP or storeOnWin when Chihiro KGR-1-058 declines discard 2", () => {
        const g = game();
        const chihiro = k(58);
        const attacker = card("att", [], { type: "Character", baseBp: 4000 });
        const h1 = k(45), h2 = k(46), topDeck = k(49);
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, chihiro);
        put(g.player2.hand, h1, h2);
        put(g.player2.deck, k(4), topDeck);
        refreshContinuousEffects(g);

        const effects = runtime(g);
        effects.combat = { controllerId: "player1", defenderId: "player2", attackerId: attacker.instanceId, stage: "block" };
        effects.pending = {
            sourceInstanceId: attacker.instanceId,
            abilityIndex: -2,
            status: "requiresTarget",
            message: "Block?",
            targetInstanceIds: [chihiro.instanceId],
            choiceController: "player2",
        };
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [chihiro.instanceId] });
        resumeAbilityResolution(g, "player2", { option: "no" });

        expect(runtime(g).pending).toBeUndefined();
        expect(g.player2.sideline).toContain(chihiro);
        expect(chihiro.stackedInstances ?? []).toHaveLength(0);
    });

    it("does not storeOnWin when Chihiro KGR-1-058 discards 2 but still loses or ties the battle", () => {
        const g = game();
        const chihiro = k(58);
        const attacker = card("att", [], { type: "Character", baseBp: 5000 });
        const h1 = k(45), h2 = k(46), topDeck = k(49);
        put(g.player1.frontLine, attacker);
        put(g.player2.frontLine, chihiro);
        put(g.player2.hand, h1, h2);
        put(g.player2.deck, k(4), topDeck);
        refreshContinuousEffects(g);

        const effects = runtime(g);
        effects.combat = { controllerId: "player1", defenderId: "player2", attackerId: attacker.instanceId, stage: "block" };
        effects.pending = {
            sourceInstanceId: attacker.instanceId,
            abilityIndex: -2,
            status: "requiresTarget",
            message: "Block?",
            targetInstanceIds: [chihiro.instanceId],
            choiceController: "player2",
        };
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [chihiro.instanceId] });
        resumeAbilityResolution(g, "player2", { option: "yes" });
        resumeAbilityResolution(g, "player2", { targetInstanceIds: [h1.instanceId, h2.instanceId] });

        expect(runtime(g).pending).toBeUndefined();
        expect(g.player2.sideline).toContain(chihiro);
        expect(chihiro.stackedInstances ?? []).toHaveLength(0);
        expect(g.player2.deck).toContain(topDeck);
    });

    it("mills an Iai event with Chihiro (KGR-1-015) and casts it for free after discarding 2", () => {
        const g = game(), chihiro = k(15), iaiEvent = k(39), d1 = k(4), d2 = k(5), opp = card("opp", [], { type: "Character", baseBp: 1500 });
        put(g.player1.frontLine, chihiro);
        put(g.player2.frontLine, opp);
        put(g.player1.hand, d1, d2);
        put(g.player1.deck, iaiEvent);
        resolveCardEffects(g, "player1", chihiro, "whenAttacking");
        choose(g, "yes");
        choose(g, "yes");
        pick(g, d1, d2);
        pick(g, opp);
        expect(g.player1.sideline).toEqual(expect.arrayContaining([d1, d2, iaiEvent]));
        expect(g.player2.sideline).toContain(opp);
    });

    it("reveals a Tou card under Kyora (KGR-1-001) and plays it active onto frontLine", () => {
        const g = game(), kyora = k(1), tou = k(22);
        put(g.player1.frontLine, kyora);
        put(g.player1.ap, card("ap", [], { type: "AP" }));
        store(kyora, tou);
        main(g, kyora, 1);
        pick(g, tou);
        choose(g, "frontLine");
        expect(g.player1.frontLine).toContain(tou);
        expect(tou.active).toBe(true);
    });

    it("tracks Chihiro Raid (KGR-1-060) armed red-glow state from discard payment through sideline resolution", () => {
        const g = game();
        const chihiro = k(60);
        const discard = k(45);
        const enemy = card("enemy", [], { type: "Character", baseBp: 4000 });
        put(g.player1.frontLine, chihiro);
        put(g.player1.hand, discard);
        put(g.player2.frontLine, enemy);
        refreshContinuousEffects(g);

        expect(getArmedEffects(g, "player1", chihiro)).toEqual([]);

        run(g, chihiro);
        choose(g, "yes");
        pick(g, discard);

        expect(g.player1.sideline).toContain(discard);
        expect(getArmedEffects(g, "player1", chihiro)).toContain(
            "Granted: When Attacking ready (Once Per Turn)",
        );

        resolveCardEffects(g, "player1", chihiro, "whenAttacking");
        expect(runtime(g).pending?.status).toBe("requiresTarget");
        expect(getArmedEffects(g, "player1", chihiro)).toContain("Effect resolving");

        pick(g, enemy);
        expect(g.player2.sideline).toContain(enemy);
        expect(runtime(g).pending).toBeUndefined();
        expect(getArmedEffects(g, "player1", chihiro)).toEqual([]);
    });
});
