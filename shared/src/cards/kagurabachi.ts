import type { Ability, CardFilter, Condition, Cost, KeywordName, Step, TargetRef } from "../abilityTypes.js";
import { Modifier, type Card } from "../card.js";
import * as A from "../abilityShortcuts.js";
import { SHARED_TRIGGERS } from "../triggers.js";

const { onPlay:P, whenAttacking:attack, whenSidelined:lost, SELF:S, SELECTED:T, act, activateSelf:ready,
    drawCards:draw, drawThenDiscard:cycle, discardFromHand:discard, ownField:own, ownFront, oppFront:opp,
    selfOnFrontLine:front, selfIsActive:active, ifThen:when, ifDid:did, may, mode, chooseOne:choose, and, or,
    sideline, bounce, rest, selfKeyword, selfBp, countCond } = A;
const ch = "Chihiro Rokuhira", io = "Iori Samura", ha = "Hakuri Sazanami", to = "Togo Shiba",
    ky = "Kyora Sazanami", hi = "Hiyuki Kagari", iai = "Iai White Purity Style";
const kami: CardFilter = { traits: ["Kamunabi"] };
const team: CardFilter = { anyOf: [{ names: [ch, io] }, { traits: [iai] }] };
const count = (filter: CardFilter, n=1, line: "area" | "frontLine" = "area") =>
    countCond({ side: "self", zones: [line], filter }, ">=", n);
const has = (...names: string[]) => count({ names });
const four = count(kami,4), support = has(ch,to);
const masumi = or(has(ch), count({ traits:["Masumi"] }));
const paid: Condition = { condition:"paidCharacterAP" };
const low: Condition = { condition:"life", side:"opponent", op:"<=", n:3 };
const high: Condition = { condition:"life", side:"opponent", op:">=", n:4 };
const energy: Condition = { condition:"selfIn", zone:"energyLine" };
const main = (steps: Step[], condition?: Condition, costs: Cost[] = [], namedOnce=false): Ability =>
    A.mainAbility(costs,steps,{ condition, oncePerTurn:true, namedOnce });
const tap: Cost = { cost:"restSelf" }, pay: Cost = { cost:"payAP" }, drop: Cost = { cost:"discard" };
const battery = main([A.selfEnergyGen,A.selfSidelineAtEndOfMain],undefined,[tap]);
const generator: Ability = { condition:active, mods:[{ mod:"energyGen", n:1 }] };
const boost = (condition: Condition,n=1000): Ability => ({turn:"self",condition,mods:[selfBp(n)]});
const bp = (n:number, target: TargetRef=T): Step => act(target,{action:"bp",n,duration:"turn"});
const key = (k: KeywordName,target: TargetRef=S,duration:"turn"|"battle"|"untilNextTurn"="turn"): Step =>
    act(target,{action:"keyword",k,v:k==="damage"?2:k==="impact"?1:true,duration});
const grant = (ability:Ability,target:TargetRef=S): Step => ({do:"grantAbility",ability,target});
const end = grant({timing:"attackPhaseEnd",turn:"self",steps:[A.sidelineSelf]});
const power = choose(mode("Impact 1",[key("impact")]),mode("Damage 2",[key("damage")]));
const ap: Step = {do:"apActivate",n:1,choose:true,min:1};
const final = P([{do:"apActivate",n:2,choose:true,min:0}]);
const attach: Step = {do:"attachTopFaceDown"};
const shift: Step = {do:"moveLine",side:"opponent",line:"energyLine"};
const peek: Step = {do:"look",n:1,rest:"arrange"};
const pick = (n:number, to:"hand"|"sideline"|"under"|"keepTop", filter?:CardFilter, rest:"top"|"arrange"="top", max=1,min=0): Step =>
    ({do:"look",n,pick:{to,filter,max,min},rest});
const search = (n:number,filter:CardFilter) => P([pick(n,"hand",filter,"arrange"),did([discard()])]);
const cheap:CardFilter = {types:["Character"],other:true,energy:{max:1}};
const returnOne = P([when(count(cheap),[own(cheap,1),bounce],[A.bounceSelf])]);
const weaken = [opp({bp:{min:1500}}),bp(-1000)];
const kill = (condition:Condition,base:number,min=1):Step[] => [opp({bp:{max:{if:condition,then:5000,else:base}}},min),sideline];
const top:Step = {do:"fromHand",min:1,max:1,to:"deckTop"};
const bottom:Step = {do:"fromHand",min:1,max:1,to:"deckBottom"};
const mill = (blocking=false):Step => may("Sideline the top card?",[],[{do:"millForIai",blocking}]);
const onBlock = (steps:Step[]):Ability => ({timing:"whenBlocking",steps});
const discardFor = (...steps:Step[]) => may("Discard a card?",[discard()],steps);
const noSmall: Ability = {mods:[selfKeyword("cannotBeBlockedBy2000")]};
const script:Record<number,Ability[]> = {
    1:[P([pick(5,"under",undefined,"arrange",3,3)]),main([{do:"revealUnder"}],front,[pay])],
    2:[battery],
    3:[P([peek])],
    4:[P([pick(3,"sideline")])],
    5:[P([ready],{condition:energy}),A.mainAbility([tap],[choose(mode("Look at the top card",[peek]),
        mode("Discard to boost another character",[discard(),did([own({other:true}),bp(1000)])]))],{condition:masumi})],
    6:[{timing:"enemyAttacking",condition:front,steps:[may("Check the top card?",[],[{do:"look",n:1,rest:"top"}])]},
        P([pick(3,"hand")]),onBlock([mill(true)])],
    7:[returnOne],
    9:[P(weaken)],
    10:[P(weaken),main([choose(mode("Draw",[draw()]),mode("Search on the front line",[when(front,[
        pick(3,"hand",{names:["Genichi Sojo","Cloud Gouger Mei"]},"arrange"),did([],[draw()])])]))],undefined,[pay])],
    11:[P([draw(),...weaken]),main([{do:"fromHand",min:0,max:3,to:"sideline",saveAs:"spent"},
        opp({belowBase:true},0,{count:{side:"self",zones:[],saved:"spent"},times:1,plus:1}),bp(-2000)],front,[pay])],
    13:[P([draw(),choose(mode("Put one on top",[top]),mode("Put one on bottom",[bottom]))])],
    14:[P([own({names:[ch]}),bp(1000),key("impact",T)])],
    15:[noSmall,P([draw(2),top]),attack([mill()])],
    17:[noSmall,P(cycle())],
    18:[boost(has(ch,"Seichi Samura")),lost([draw(),when({condition:"not",cond:{condition:"activeTurn"}},[discard()])])],
    19:[generator],
    20:[{timing:"milledByOwner",steps:[may("Take Seichi into hand?",[],[A.bounceSelf])]},
        main([key("cannotBeBlockedBy4000")],undefined,[drop,drop])],
    21:[{turn:"opponent",condition:front,mods:[{mod:"keyword",target:A.allOwnArea({names:[io]}),k:"untargetable",v:true}]},
        main([own({},1),did([sideline,{do:"replaySelected"}])],front,[],true)],
    22:[P([own({anyOf:[{names:[ky]},{traits:["Tou"]}]}),bp(2000)],{condition:paid})],
    23:[P([discardFor(opp(),shift)],{condition:paid,oncePerTurn:true,namedOnce:true})],
    24:[search(4,{anyOf:[{names:[ky,"Rakuzaichi"]},{traits:["Tou"]}]})],
    25:[main([end,bp(2000,S),key("impact")],paid)],
    26:[attack([choose(mode("Put the top card underneath",[attach]),mode("Sideline all face-down cards",[
        may("Sideline all for +1000 BP each?",[],[{do:"cashUnder"}])]))])],
    27:[main([ap],paid,[tap,{cost:"sidelineSelf"}],true)],
    28:[attack([draw()],{condition:paid})],
    29:[P([may("Pay 1 AP?",[{do:"payAP"}],[ready,opp(),rest,when({condition:"paidCharacterAP",other:true},[act(T,{action:"stayStuck"})])])])],
    30:[main([ap,act(S,{action:"toFrontLine"}),key("impact")],and(energy,active,paid),[drop],true)],
    31:[P([own(team),did([{do:"moveOrSwap"}])])],
    32:[P([own(team),key("cannotBeChosenByCharacter",T,"untilNextTurn")])],
    33:[search(3,{...team,types:["Character"]})],
    34:[A.mainAbility([tap],[choose(mode("Store the top card",[attach]),mode("Discard to reveal all",[
        discard(),did([{do:"auctionUnder"}])]))])],
    35:[P([own({},1),grant({timing:"attackPhaseEnd",turn:"self",steps:[A.sidelineSelf]},T),bp(3000),key("impact",T),key("damage",T)])],
    36:[{zone:"hand",condition:has("Hiruhiko"),mods:[{mod:"costReduction",n:2}]},P(kill(paid,4000,0))],
    37:[final],38:[final],
    39:[P(kill(and(has(ch),or(has(io),count({traits:[iai]}))),2000))],
    40:[P([opp({bp:{min:1500}},1),bp(-1000),when(has("Genichi Sojo"),[opp({bp:{max:4000}}),sideline])])],
    41:[P(kill(has(ky,"Rakuzaichi"),4000))],
    42:[lost([may("Place Char on top of your deck?",[],[act(S,{action:"toDeckTop"})])])],
    43:[{timing:"allyDiscard",condition:active,oncePerTurn:true,namedOnce:true,steps:[may("Rest Char to recover a discarded card?",[act(S,{action:"rest"})],[{do:"recoverDiscard"}])]}],
    45:[{condition:count({names:[ch,to]},1,"frontLine"),mods:[selfBp(1000)]}],
    46:[P([pick(3,"under")],{condition:support})],
    47:[P([choose(mode("Store two cards",[attach,attach]),mode("Move an opposing character",[opp(),shift]))]),
        main([{do:"releaseStack",min:1,max:1,rest:"keep",prompt:"Take one face-down card into hand"}],and(front,{condition:"hasFaceDown"}))],
    49:[{turn:"self",mods:[{mod:"keyword",target:A.allOwnArea({types:["Character"],other:true}),k:"step",v:true}]}],
    50:[{timing:"attackPhaseStart",zone:"hand",oncePerTurn:true,namedOnce:true,
        condition:and(count({names:[ch]},1,"frontLine"),count({names:[ha]},1,"frontLine"),{condition:"redEnergyFour"}),
        steps:[may("Play Togo active?",[],[act(S,{action:"playRested",active:true,line:"frontLine"}),when(front,[own({other:true},1),{do:"topOrBottom"}])])]}],
    51:[returnOne],
    52:[P([pick(4,"keepTop",undefined,"arrange")])],
    53:[battery],
    54:[{timing:"redChihiroDiscard",steps:[draw()]}],
    55:[P(cycle())],56:[P(cycle())],
    57:[main([bp(1000,S),A.selfEnergyGen],undefined,[drop])],
    58:[attack([{do:"spendUnder"},did([bp(2000,S)])]),onBlock([may("Discard two to gain 2000 BP?",[discard(2)],[
        act(S,{action:"bp",n:2000,duration:"battle"}),key("storeOnWin",S,"battle")])])],
    59:[P([draw()]),main([bp(1000,A.allCards("self",["frontLine"],{names:[ch,ha,to]}))],front,[drop]),main([key("impact")],undefined,[drop])],
    60:[P([discardFor(grant(attack([opp({bp:{max:4000}}),sideline],{oncePerTurn:true})))]),main([key("doubleAttack")],undefined,[drop,drop,drop])],
    61:[generator],
    62:[P([draw(),{do:"playFromHand",line:"field",chooseLine:true,filter:{...kami,types:["Character"],energy:{max:{availableEnergy:true}},ap:{min:1,max:1}},
        min:0,max:1,saveAs:"joined"},did([discardFor(act({ref:"saved",key:"joined"},{action:"activate"}),bp(1000,{ref:"saved",key:"joined"}))])])],
    63:[P([pick(2,"sideline",kami)])],
    64:[boost(four)],
    65:[boost(low,500),P([may("Take a life card to deal one damage?",[{do:"lifeToHand",n:1}],[{do:"damage",n:1,side:"opponent"}])],{condition:and(high,four,{condition:"life",side:"self",op:">=",n:1})})],
    66:[{timing:"whenAttacksAndWins",turn:"self",condition:four,oncePerTurn:true,steps:[when(high,[draw()],[ready])]}],
    67:[P([power],{condition:four}),attack([when(high,[grant({timing:"whenAttacksAndWins",oncePerTurn:true,steps:[draw()]})],[when(four,[power])])])],
    68:[P([own({names:[hi]}),bp(1000),when(low,[grant({timing:"whenUnblocked",steps:[draw()]},T)])])],
    69:[main([{do:"select",side:"opponent",zones:["frontLine"],min:1,max:1,filter:{types:["Character"],bp:{max:3000}},prompt:"Choose the blocker",saveAs:"blocker"},
        ownFront({names:[hi]},1),{do:"pairBlocker"}],{condition:"playedThisTurn"})],
    70:[P([opp({bp:{max:2500}}),rest],{condition:four})],
    71:[main([bp(1000,S)],four,[drop])],
    72:[attack(cycle(),{condition:and(four,{condition:"sourceBp",op:">=",n:4000})})],
    73:[main([own({...kami,other:true},1),bp(1000)],and(front,active))],
    74:[{turn:"opponent",condition:four,mods:[selfBp(1000),selfKeyword("nullifyImpact")]}],
    75:[search(3,kami)],
    76:[A.mainAbility([tap],[own(kami,1),bp(1000)])],
    77:[final],
    78:[P([opp({},1),shift])],
    79:[P([...kill(has(hi),2000),when(four,[peek])])],
    80:[P([draw(),own({names:[ch]}),bp(2000),grant(attack([key("impact",S,"battle")],{condition:{condition:"firstAttack"}}),T)])],
    81:[final],82:[P(kill(has(ch),3000))],
};

const plusBP:Record<number,number>={6:4000,14:3000,18:3000,22:2000,25:3000,26:2000,45:2000,
    57:3000,58:3000,59:4000,64:2000,65:3500,71:2000,74:1500};

export function applyKagurabachi(card:Card):Card {
    const match = /^KGR-1-(\d{3})$/.exec(card.id);
    if (!match) return card;
    const n = Number(match[1]);
    if (n<1 || n>82) return card;
    if (plusBP[n]) card.baseBp = plusBP[n];
    if ((n>=16 && n<=21) || n===39) card.traits=[iai];
    if (n>=22 && n<=25) card.traits=["Tou"];
    if (n>=26 && n<=30) card.traits=["Hishaku"];
    if (n>=31 && n<=33) card.traits=["Masumi"];
    if (n>=61 && n<=76) card.traits=n>=70 && n<=75 ? ["Kamunabi","Anti-Cloud Gouger Special Forces"] : ["Kamunabi"];
    if ([40,41,82].includes(n)) card.traits=["Enchanted Blade",n===40?"Cloud Gouger":n===41?"Magatsumi":"Enten"];
    const text=card.abilityText ?? "";
    const raid=text.match(/^\[Raid\] <([^>]+)>/m);
    if (raid) {
        card.raid=true;
        card.raidTarget=raid[1];
        if (n===6) card.raidCondition=masumi;
        if (n===47) card.raidCondition=support;
    }
    if (n===30) { card.cannotPlayToFrontLine=true; card.canOnlyMoveToFrontLineByAbility=true; card.frontMovement="anyAbility"; }
    if (/^\[Step\]/m.test(text)) card.booleanModifiers.add(Modifier.Step);
    if (/^\[Nullify Impact\]/m.test(text)) card.booleanModifiers.add(Modifier.NullifyImpact);
    const abilities=[...(script[n]??[])];
    if (/^Play this (site|character) set to active/.test(text)) abilities.unshift({mods:[A.playsActive]});
    if (card.trigger==="color") abilities.push(A.onTrigger(card.color==="Red"?[opp({bp:{max:2500}},1),sideline]:
        [{do:"playFromSideline",line:"frontLine",min:1,max:1,active:true,filter:{types:["Character"],colors:["Purple"],ap:{min:1,max:1},energy:{max:2}}}]));
    else if (card.trigger && SHARED_TRIGGERS[card.trigger]) abilities.push(SHARED_TRIGGERS[card.trigger]!);
    card.abilities=abilities;
    card.implemented=true;
    return card;
}
