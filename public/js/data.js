// CROWNS & CONTINENTS: all game data. Change numbers here to rebalance the game.
// n: [English, Serbian] name. d: [English, Serbian] description.
// Costs: f food, w wood, g gold, s stone. Times are in game seconds.

export const AGES = [null,
  ['Village', 'Selo'], ['County', 'Grad'], ['Kingdom', 'Kraljevina'], ['Empire', 'Carevina']];

export const COLORS = ['#2f6fd6', '#d13a2c', '#e3b418', '#8d45b8'];

// ---------------------------------------------------------------- kingdoms
// fx: list of effects, same format as technologies (see TECHS)
export const CIVS = {
  eng: { n: ['England', 'Engleska'], uu: 'longbow', lead: 'Edward', st: 'euro',
    d: ['Farms and bows. Archers shoot 1 tile further from the Kingdom Age, farms cost 35% less.', 'Njive i lukovi. Strelci gađaju 1 polje dalje od doba Kraljevine, njive su 35% jeftinije.'],
    fx: [['arc', 'range', 'add', 1, 3], ['farm', 'cost', 'mul', .65]] },
  nor: { n: ['Norse', 'Nordijci'], uu: 'berserk', lead: 'Astrid', st: 'north',
    d: ['Tough raiders. Infantry has 15% more health, siege engines cost 20% less, lumberjacks work 5% faster.', 'Žilavi ratnici. Pešadija ima 15% više zdravlja, opsadne sprave su 20% jeftinije, drvoseče rade 5% brže.'],
    fx: [['inf', 'hp', 'mul', 1.15], ['siege', 'cost', 'mul', .8], ['eco', 'wood', 'mul', 1.05]] },
  srb: { n: ['Serbia', 'Srbija'], uu: 'gusar', lead: 'Milica', st: 'ortho',
    d: ['Silver mines and heavy horse. Gold miners work 15% faster, cavalry has 12% more health, castles cost 15% less.', 'Rudnici i teška konjica. Rudari zlata rade 15% brže, konjica ima 12% više zdravlja, zamkovi su 15% jeftiniji.'],
    fx: [['eco', 'gold', 'mul', 1.15], ['cav', 'hp', 'mul', 1.12], ['castle', 'cost', 'mul', .85]] },
  byz: { n: ['Byzantium', 'Vizantija'], uu: 'katafrakt', lead: 'Theodora', st: 'ortho',
    d: ['Walls that do not fall. Buildings have 20% more health, spearmen and skirmishers cost 25% less, healers heal twice as fast.', 'Zidine koje ne padaju. Zgrade imaju 20% više zdravlja, kopljanici i čarkaši su 25% jeftiniji, iscelitelji leče duplo brže.'],
    fx: [['bld', 'hp', 'mul', 1.2], ['spear', 'cost', 'mul', .75], ['skirm', 'cost', 'mul', .75], ['monk', 'heal', 'mul', 2]] },
  osm: { n: ['Ottomans', 'Osmanlije'], uu: 'janjicar', lead: 'Orhan', st: 'islam',
    d: ['Numbers and siege. Foot soldiers train 25% faster, siege engines have 25% more health, lumberjacks work 10% faster.', 'Brojnost i opsada. Pešadija se obučava 25% brže, opsadne sprave imaju 25% više zdravlja, drvoseče rade 10% brže.'],
    fx: [['foot', 'time', 'mul', .75], ['siege', 'hp', 'mul', 1.25], ['eco', 'wood', 'mul', 1.1]] },
  mli: { n: ['Mali', 'Mali'], uu: 'sofa', lead: 'Kassi', st: 'sahel',
    d: ['Gold and clay. Buildings cost 12% less, gold miners work 10% faster, foot soldiers train 15% faster, infantry has +1 armour against arrows.', 'Zlato i glina. Zgrade su 12% jeftinije, rudari zlata rade 10% brže, pešadija se obučava 15% brže i ima +1 oklop protiv strela.'],
    fx: [['bld', 'cost', 'mul', .88], ['eco', 'gold', 'mul', 1.1], ['inf', 'pa', 'add', 1], ['foot', 'time', 'mul', .85]] },
  ind: { n: ['India', 'Indija'], uu: 'slon', lead: 'Razia', st: 'india',
    d: ['Many hands and elephants. Villagers cost 10% less, farmers work 10% faster.', 'Mnogo ruku i slonovi. Seljaci su 10% jeftiniji, ratari rade 10% brže.'],
    fx: [['vil', 'cost', 'mul', .9], ['eco', 'farmr', 'mul', 1.1]] },
  mon: { n: ['Mongols', 'Mongoli'], uu: 'konjstrelac', lead: 'Khutulun', st: 'nomad',
    d: ['Born in the saddle. Stable units cost 15% less, hunters work 30% faster, scouts see further.', 'Rođeni u sedlu. Konjica je 15% jeftinija, lovci rade 30% brže, izviđači vide dalje.'],
    fx: [['stable', 'cost', 'mul', .85], ['eco', 'hunt', 'mul', 1.3], ['scout', 'los', 'add', 3]] },
  jpn: { n: ['Japan', 'Japan'], uu: 'samuraj', lead: 'Tomoe', st: 'east',
    d: ['Discipline. Infantry attacks 15% faster, mills, lumber camps and mining camps cost half.', 'Disciplina. Pešadija napada 15% brže, mlinovi, drvare i rudarski logori koštaju upola.'],
    fx: [['inf', 'rof', 'mul', .87], ['mill', 'cost', 'mul', .5], ['lumber', 'cost', 'mul', .5], ['mining', 'cost', 'mul', .5]] },
  azt: { n: ['Aztecs', 'Asteci'], uu: 'jaguar', lead: 'Xochitl', st: 'meso',
    d: ['No horses: fast eagle warriors take their place. Villagers carry 3 more, foot soldiers train 12% faster.', 'Bez konja: zamenjuju ih brzi orlovi ratnici. Seljaci nose 3 više, pešadija se obučava 12% brže.'],
    fx: [['eco', 'cap', 'add', 3], ['foot', 'time', 'mul', .88]],
    names: { scout: ['Eagle runner', 'Orao trkač'], knight: ['Eagle knight', 'Orao vitez'], stable: ['Eagle house', 'Kuća orlova'] }, skin: { scout: 'eagle', knight: 'eagle2' } },
};
// name of a unit or building for one civilization
export const nameOf = (civ, t) => CIVS[civ]?.names?.[t] || (UNITS[t] || BLDS[t]).n;

// ---------------------------------------------------------------- units
// atk attack, rng true = pierce damage, ma/pa melee and pierce armour, rof seconds between hits
// cls: classes used by bonus damage and by technologies. bonus: extra damage against a class.
export const UNITS = {
  vil:   { n: ['Villager', 'Seljak'], d: ['Gathers, builds and repairs.', 'Sakuplja, gradi i popravlja.'],
    hp: 25, atk: 3, ma: 0, pa: 0, range: 0, rof: 2, sp: .8, los: 5, r: .2, cost: { f: 50 }, time: 25, at: 'tc', age: 1, cls: ['vil'], bonus: { bld: 2 }, key: 'q' },
  scout: { n: ['Scout', 'Izviđač'], d: ['Fast rider. Explores, hunts villagers and healers.', 'Brz konjanik. Izviđa, lovi seljake i iscelitelje.'],
    hp: 45, atk: 4, ma: 0, pa: 2, range: 0, rof: 2, sp: 1.35, los: 7, r: .3, cost: { f: 80 }, time: 30, at: 'stable', age: 2, cls: ['cav', 'mil', 'stable'], bonus: { monk: 6 }, key: 'q' },
  knight:{ n: ['Knight', 'Vitez'], d: ['Armoured cavalry. Strong against archers, weak to spears.', 'Oklopna konjica. Jaka protiv strelaca, slaba na koplja.'],
    hp: 100, atk: 10, ma: 2, pa: 2, range: 0, rof: 1.8, sp: 1.3, los: 5, r: .32, cost: { f: 60, g: 75 }, time: 30, at: 'stable', age: 3, cls: ['cav', 'mil', 'stable'], bonus: {}, key: 'w' },
  sword: { n: ['Swordsman', 'Mačevalac'], d: ['Solid infantry. Good against spearmen, skirmishers and buildings.', 'Čvrsta pešadija. Dobra protiv kopljanika, čarkaša i zgrada.'],
    hp: 42, atk: 5, ma: 0, pa: 1, range: 0, rof: 2, sp: .92, los: 5, r: .22, cost: { f: 55, g: 20 }, time: 21, at: 'barracks', age: 1, cls: ['inf', 'foot', 'mil'], bonus: { bld: 2, spear: 2 }, key: 'q' },
  spear: { n: ['Spearman', 'Kopljanik'], d: ['Cheap. Huge bonus against cavalry.', 'Jeftin. Ogroman bonus protiv konjice.'],
    hp: 45, atk: 3, ma: 0, pa: 0, range: 0, rof: 3, sp: 1, los: 5, r: .22, cost: { f: 35, w: 25 }, time: 22, at: 'barracks', age: 2, cls: ['inf', 'foot', 'mil', 'spear'], bonus: { cav: 15 }, key: 'w' },
  archer:{ n: ['Archer', 'Strelac'], d: ['Shoots from range. Strong in groups, weak to skirmishers and horses.', 'Gađa iz daljine. Jak u grupi, slab na čarkaše i konjicu.'],
    hp: 30, atk: 4, rng: 1, ma: 0, pa: 0, range: 4, rof: 2, sp: .96, los: 6, r: .22, cost: { w: 25, g: 45 }, time: 33, at: 'range', age: 2, cls: ['arc', 'foot', 'mil'], bonus: { spear: 3 }, key: 'q', proj: 'arrow' },
  skirm: { n: ['Skirmisher', 'Čarkaš'], d: ['Throws javelins. Made to kill archers. No gold needed.', 'Baca koplja. Stvoren protiv strelaca. Ne traži zlato.'],
    hp: 30, atk: 2, rng: 1, ma: 0, pa: 3, range: 4, min: 1, rof: 3, sp: .96, los: 6, r: .22, cost: { f: 25, w: 35 }, time: 24, at: 'range', age: 2, cls: ['skirm', 'arc', 'foot', 'mil'], bonus: { arc: 4, spear: 3 }, key: 'w', proj: 'jav' },
  monk:  { n: ['Healer', 'Iscelitelj'], d: ['Heals, wins enemies over to your side, carries relics to a temple.', 'Leči, pridobija neprijatelje na tvoju stranu, nosi relikvije u hram.'],
    hp: 30, atk: 0, ma: 0, pa: 0, range: 8, rof: 1, sp: .7, los: 10, r: .22, heal: 2.5, cost: { g: 100 }, time: 45, at: 'monastery', age: 3, cls: ['monk'], bonus: {}, key: 'q' },
  ram:   { n: ['Battering ram', 'Ovan'], d: ['Breaks buildings. Arrows barely scratch it, swords do.', 'Ruši zgrade. Strele mu ne mogu ništa, mačevi mogu.'],
    hp: 180, atk: 3, ma: -3, pa: 170, range: 0, rof: 5, sp: .5, los: 4, r: .42, cost: { w: 160, g: 75 }, time: 36, at: 'siege', age: 3, cls: ['siege', 'mil'], bonus: { bld: 130, siege: 30 }, pop: 2, key: 'q' },
  mang:  { n: ['Mangonel', 'Katapult'], d: ['Throws stones that hit everyone in an area, your own men too.', 'Baca kamenje koje pogađa sve u krugu, i tvoje ljude.'],
    hp: 50, atk: 38, ma: 0, pa: 6, range: 7, min: 2.5, rof: 6, sp: .6, los: 9, r: .42, cost: { w: 160, g: 135 }, time: 46, at: 'siege', age: 3, cls: ['siege', 'mil'], bonus: { bld: 30, siege: 12 }, splash: 1.1, pop: 2, key: 'w', proj: 'rock' },
  treb:  { n: ['Trebuchet', 'Trebušet'], d: ['Outranges every castle. Needs 4 seconds to set up before firing.', 'Gađa dalje od svakog zamka. Treba mu 4 sekunde da se postavi.'],
    hp: 150, atk: 180, ma: 1, pa: 8, range: 15, min: 4, rof: 10, sp: .7, los: 16, r: .45, cost: { w: 200, g: 200 }, time: 50, at: 'castle', age: 4, cls: ['siege', 'mil'], bonus: { bld: 220 }, splash: .6, setup: 4, acc: .5, pop: 2, key: 'w', proj: 'rock' },
  gusar: { n: ['Gusar', 'Gusar'], d: ['Serbian light lancer. The fastest unit, deadly to archers and siege.', 'Srpski laki kopljanik na konju. Najbrži, koban po strelce i opsadu.'],
    hp: 80, atk: 9, ma: 0, pa: 3, range: 0, rof: 1.7, sp: 1.5, los: 7, r: .3, cost: { f: 70, g: 45 }, time: 18, at: 'castle', age: 3, cls: ['cav', 'mil', 'uniq'], bonus: { arc: 5, siege: 12, monk: 8 }, key: 'q' },
  katafrakt: { n: ['Cataphract', 'Katafrakt'], d: ['Armoured rider of Byzantium. Tramples infantry and resists spears.', 'Vizantijski oklopnik. Gazi pešadiju i otporan je na koplja.'],
    hp: 110, atk: 9, ma: 2, pa: 1, range: 0, rof: 1.8, sp: 1.28, los: 5, r: .32, cost: { f: 70, g: 75 }, time: 20, at: 'castle', age: 3, cls: ['cav', 'mil', 'uniq'], res: { cav: 12 }, bonus: { inf: 9 }, key: 'q' },
  konjstrelac: { n: ['Horse archer', 'Konjanik strelac'], d: ['Steppe rider with a bow. Hit, ride away, hit again.', 'Stepski konjanik s lukom. Udari, odjaši, udari opet.'],
    hp: 60, atk: 7, rng: 1, ma: 0, pa: 1, range: 4, rof: 2, sp: 1.36, los: 7, r: .3, cost: { w: 45, g: 65 }, time: 26, at: 'castle', age: 3, cls: ['cav', 'arc', 'mil', 'uniq'], bonus: { spear: 2 }, key: 'q', proj: 'arrow' },
  janjicar: { n: ['Janissary', 'Janjičar'], d: ['Ottoman musketeer. Heavy damage per shot from long range.', 'Osmanski strelac s puškom. Velika šteta iz daljine.'],
    hp: 42, atk: 16, rng: 1, ma: 1, pa: 0, range: 7, rof: 3.4, sp: .96, los: 8, r: .22, cost: { f: 60, g: 55 }, time: 20, at: 'castle', age: 3, cls: ['foot', 'mil', 'uniq'], bonus: { ram: 8 }, key: 'q', proj: 'shot' },
  longbow: { n: ['Longbowman', 'Dugi luk'], d: ['English archer with the longest reach of any bow.', 'Engleski strelac sa najvećim dometom od svih lukova.'],
    hp: 38, atk: 6, rng: 1, ma: 0, pa: 1, range: 6, rof: 2, sp: .96, los: 8, r: .22, cost: { w: 35, g: 45 }, time: 18, at: 'castle', age: 3, cls: ['arc', 'foot', 'mil', 'uniq'], bonus: { spear: 3 }, key: 'q', proj: 'arrow' },
  berserk: { n: ['Berserker', 'Berserker'], d: ['Norse warrior whose wounds close by themselves.', 'Nordijski ratnik kome rane same zarastaju.'],
    hp: 62, atk: 11, ma: 1, pa: 1, range: 0, rof: 2, sp: 1.08, los: 5, r: .23, cost: { f: 65, g: 30 }, time: 15, at: 'castle', age: 3, cls: ['inf', 'foot', 'mil', 'uniq'], bonus: { bld: 3, spear: 2 }, regen: .7, key: 'q' },
  sofa: { n: ['Sofa guard', 'Sofa gardista'], d: ['Malian guard. Fast, with strong protection from arrows.', 'Malijski gardista. Brz i dobro zaštićen od strela.'],
    hp: 65, atk: 10, ma: 0, pa: 5, range: 0, rof: 2, sp: 1.12, los: 6, r: .22, cost: { f: 55, g: 30 }, time: 14, at: 'castle', age: 3, cls: ['inf', 'foot', 'mil', 'uniq'], bonus: { arc: 6, bld: 2 }, key: 'q' },
  slon: { n: ['War elephant', 'Ratni slon'], d: ['Indian giant. Slow, enormous health, crushes buildings. Keep it away from spears.', 'Indijski džin. Spor, ogromno zdravlje, gazi zgrade. Čuvaj ga od kopalja.'],
    hp: 290, atk: 14, ma: 1, pa: 3, range: 0, rof: 2, sp: .84, los: 5, r: .46, cost: { f: 130, g: 75 }, time: 30, at: 'castle', age: 3, cls: ['cav', 'mil', 'uniq'], bonus: { bld: 16 }, pop: 2, key: 'q' },
  samuraj: { n: ['Samurai', 'Samuraj'], d: ['Japanese swordsman. Strikes fast and beats other unique units.', 'Japanski mačevalac. Udara brzo i pobeđuje druge posebne jedinice.'],
    hp: 72, atk: 9, ma: 1, pa: 1, range: 0, rof: 1.6, sp: 1.02, los: 5, r: .22, cost: { f: 55, g: 35 }, time: 14, at: 'castle', age: 3, cls: ['inf', 'foot', 'mil', 'uniq'], bonus: { uniq: 9, bld: 2 }, key: 'q' },
  jaguar: { n: ['Jaguar warrior', 'Jaguar ratnik'], d: ['Aztec infantry made to defeat other infantry.', 'Astečka pešadija stvorena da pobedi drugu pešadiju.'],
    hp: 68, atk: 11, ma: 2, pa: 1, range: 0, rof: 2, sp: 1.02, los: 5, r: .22, cost: { f: 60, g: 30 }, time: 14, at: 'castle', age: 3, cls: ['inf', 'foot', 'mil', 'uniq'], bonus: { inf: 9, bld: 2 }, key: 'q' },
  // story characters (never trained)
  mira: { n: ['Mira', 'Mira'], d: ['Mapmaker. Heals by herself. If she falls, the mission is lost.', 'Crta mape. Sama se oporavlja. Ako padne, misija je izgubljena.'],
    hp: 190, atk: 12, ma: 2, pa: 3, range: 0, rof: 1.6, sp: 1.15, los: 8, r: .22, cost: {}, time: 0, at: '-', age: 1, cls: ['foot', 'mil', 'hero'], bonus: { bld: 2 }, regen: 1.2, key: 'q' },
  hollow: { n: ['The Hollow King', 'Šuplji kralj'], d: ['Cassian Thorne, last of the Roadkeepers but one.', 'Kasijan Torn, pretposlednji Čuvar puta.'],
    hp: 620, atk: 20, ma: 4, pa: 5, range: 0, rof: 1.9, sp: 1, los: 8, r: .28, cost: {}, time: 0, at: '-', age: 1, cls: ['foot', 'mil', 'hero'], bonus: {}, regen: 1, key: 'q' },
  // animals (never trained)
  sheep: { n: ['Sheep', 'Ovca'], d: ['Food. Bring it to your town center.', 'Hrana. Dovedi je do centra grada.'], hp: 7, atk: 0, ma: 0, pa: 0, range: 0, rof: 2, sp: .7, los: 2, r: .2, cost: {}, time: 0, cls: ['anim'], bonus: {}, food: 100 },
  deer:  { n: ['Deer', 'Jelen'], d: ['Food for hunters.', 'Hrana za lovce.'], hp: 5, atk: 0, ma: 0, pa: 0, range: 0, rof: 2, sp: 1, los: 2, r: .22, cost: {}, time: 0, cls: ['anim'], bonus: {}, food: 140 },
  boar:  { n: ['Wild boar', 'Divlja svinja'], d: ['A lot of food. It fights back, so hunt with several villagers.', 'Mnogo hrane. Uzvraća udarac, zato lovi sa više seljaka.'], hp: 75, atk: 7, ma: 0, pa: 0, range: 0, rof: 2, sp: .96, los: 3, r: .28, cost: {}, time: 0, cls: ['anim'], bonus: {}, food: 340 },
};

// ---------------------------------------------------------------- buildings
export const BLDS = {
  tc:     { n: ['Town center', 'Centar grada'], d: ['Trains villagers, advances ages, takes every resource.', 'Obučava seljake, menja doba, prima sve resurse.'], s: 4, hp: 2400, ma: 3, pa: 5, cost: { w: 275, s: 100 }, time: 150, age: 3, pop: 5, drop: 'fwgs', los: 8, gar: 15, atk: 5, arrows: 1, range: 6, maxA: 10, key: 'z', pg: 1 },
  house:  { n: ['House', 'Kuća'], d: ['Room for 5 more people.', 'Mesto za još 5 ljudi.'], s: 2, hp: 750, ma: 0, pa: 7, cost: { w: 25 }, time: 25, age: 1, pop: 5, los: 2, key: 'q', pg: 0 },
  mill:   { n: ['Mill', 'Mlin'], d: ['Drop-off for food. Build it next to berries or farms.', 'Mesto za hranu. Gradi ga pored bobica ili njiva.'], s: 2, hp: 800, ma: 0, pa: 7, cost: { w: 100 }, time: 35, age: 1, drop: 'f', los: 5, key: 'w', pg: 0 },
  lumber: { n: ['Lumber camp', 'Drvara'], d: ['Drop-off for wood. Build it at the forest edge.', 'Mesto za drvo. Gradi je na ivici šume.'], s: 2, hp: 800, ma: 0, pa: 7, cost: { w: 100 }, time: 35, age: 1, drop: 'w', los: 5, key: 'e', pg: 0 },
  mining: { n: ['Mining camp', 'Rudarski logor'], d: ['Drop-off for gold and stone.', 'Mesto za zlato i kamen.'], s: 2, hp: 800, ma: 0, pa: 7, cost: { w: 100 }, time: 35, age: 1, drop: 'gs', los: 5, key: 'r', pg: 0 },
  farm:   { n: ['Farm', 'Njiva'], d: ['Endless food for one villager. Replants itself for wood.', 'Stalna hrana za jednog seljaka. Sama se zasejava za drvo.'], s: 3, hp: 480, ma: 0, pa: 0, cost: { w: 60 }, time: 15, age: 1, req: 'mill', food: 175, los: 1, key: 'a', pg: 0 },
  barracks:{ n: ['Barracks', 'Kasarna'], d: ['Trains infantry.', 'Obučava pešadiju.'], s: 3, hp: 1200, ma: 0, pa: 7, cost: { w: 175 }, time: 50, age: 1, los: 5, key: 'q', pg: 1 },
  range:  { n: ['Archery range', 'Strelište'], d: ['Trains archers and skirmishers.', 'Obučava strelce i čarkaše.'], s: 3, hp: 1300, ma: 0, pa: 8, cost: { w: 175 }, time: 50, age: 2, req: 'barracks', los: 5, key: 'w', pg: 1 },
  stable: { n: ['Stable', 'Štala'], d: ['Trains cavalry.', 'Obučava konjicu.'], s: 3, hp: 1300, ma: 0, pa: 8, cost: { w: 175 }, time: 50, age: 2, req: 'barracks', los: 5, key: 'e', pg: 1 },
  smith:  { n: ['Blacksmith', 'Kovačnica'], d: ['Better weapons and armour for the whole army.', 'Bolje oružje i oklop za celu vojsku.'], s: 3, hp: 1500, ma: 0, pa: 8, cost: { w: 150 }, time: 40, age: 2, los: 5, key: 's', pg: 0 },
  market: { n: ['Market', 'Pijaca'], d: ['Buy and sell resources. Prices move with every deal.', 'Kupuj i prodaj resurse. Cena se menja sa svakom trgovinom.'], s: 3, hp: 1500, ma: 0, pa: 8, cost: { w: 175 }, time: 50, age: 2, req: 'mill', los: 5, key: 'd', pg: 0 },
  tower:  { n: ['Watchtower', 'Kula'], d: ['Shoots at enemies. Garrison villagers for more arrows.', 'Gađa neprijatelje. Uvedi seljake za više strela.'], s: 1, hp: 1020, ma: 1, pa: 8, cost: { w: 25, s: 125 }, time: 80, age: 2, los: 10, gar: 5, atk: 5, arrows: 1, range: 8, maxA: 5, key: 'a', pg: 1 },
  pal:    { n: ['Palisade', 'Palisada'], d: ['Cheap wooden wall. Drag to draw a line.', 'Jeftin drveni zid. Prevuci da nacrtaš liniju.'], s: 1, hp: 150, ma: 2, pa: 5, cost: { w: 3 }, time: 5, age: 1, los: 1, wall: 1, key: 's', pg: 1 },
  wall:   { n: ['Stone wall', 'Kameni zid'], d: ['Strong wall. Drag to draw a line.', 'Jak zid. Prevuci da nacrtaš liniju.'], s: 1, hp: 1100, ma: 8, pa: 10, cost: { s: 5 }, time: 9, age: 2, los: 1, wall: 1, key: 'd', pg: 1 },
  gate:   { n: ['Gate', 'Kapija'], d: ['Opens for you and your allies. Place it on a wall.', 'Otvara se tebi i saveznicima. Stavi je na zid.'], s: 1, hp: 1500, ma: 6, pa: 8, cost: { w: 20, s: 20 }, time: 20, age: 2, los: 3, wall: 1, key: 'f', pg: 1 },
  monastery:{ n: ['Temple', 'Hram'], d: ['Trains healers. Each relic inside earns gold.', 'Obučava iscelitelje. Svaka relikvija donosi zlato.'], s: 3, hp: 1700, ma: 0, pa: 8, cost: { w: 175 }, time: 40, age: 3, los: 5, key: 'f', pg: 0 },
  siege:  { n: ['Siege workshop', 'Opsadna radionica'], d: ['Builds rams and mangonels.', 'Pravi ovnove i katapulte.'], s: 3, hp: 1500, ma: 0, pa: 8, cost: { w: 200 }, time: 40, age: 3, req: 'smith', los: 5, key: 'r', pg: 1 },
  castle: { n: ['Castle', 'Zamak'], d: ['Fortress with many arrows. Trains your unique unit and trebuchets.', 'Tvrđava sa mnogo strela. Obučava posebnu jedinicu i trebušete.'], s: 4, hp: 4800, ma: 8, pa: 11, cost: { s: 650 }, time: 180, age: 3, pop: 20, los: 11, gar: 20, atk: 11, arrows: 4, range: 8, maxA: 16, key: 'x', pg: 1 },
  wonder: { n: ['Wonder', 'Svetsko čudo'], d: ['The pride of your people. Keep it standing for 8 minutes and you win.', 'Ponos tvog naroda. Ako opstane 8 minuta, pobeđuješ.'], s: 5, hp: 4800, ma: 3, pa: 10, cost: { w: 1000, g: 1000, s: 1000 }, time: 900, age: 4, los: 8, key: 'z', pg: 0 },
};

// ---------------------------------------------------------------- technologies
// fx: [who, what, 'add'|'mul', amount, (from age)]. who = unit type, unit class, 'bld', building type or 'eco'
const A = (n, d, at, age, cost, time, fx, x) => ({ n, d, at, age, cost, time, fx, ...x });
export const TECHS = {
  age2: A(['County Age', 'Doba Grada'], ['New buildings, archers, cavalry and towers.', 'Nove zgrade, strelci, konjica i kule.'], 'tc', 1, { f: 500 }, 130, [], { up: 2, key: 'z' }),
  age3: A(['Kingdom Age', 'Doba Kraljevine'], ['Knights, castles, healers and siege.', 'Vitezovi, zamkovi, iscelitelji i opsadne sprave.'], 'tc', 2, { f: 800, g: 200 }, 160, [], { up: 3, key: 'z' }),
  age4: A(['Empire Age', 'Doba Carevine'], ['Final upgrades, trebuchets and the Wonder.', 'Poslednja unapređenja, trebušeti i Svetsko čudo.'], 'tc', 3, { f: 1000, g: 800 }, 190, [], { up: 4, key: 'z' }),
  loom: A(['Loom', 'Razboj'], ['Villagers +15 health, +1 armour.', 'Seljaci +15 zdravlja, +1 oklop.'], 'tc', 1, { g: 50 }, 25, [['vil', 'hp', 'add', 15], ['vil', 'ma', 'add', 1], ['vil', 'pa', 'add', 1]], { key: 'w' }),
  cart: A(['Wheelbarrow', 'Tačke'], ['Villagers walk 10% faster and carry 3 more.', 'Seljaci hodaju 10% brže i nose 3 više.'], 'tc', 2, { f: 175, w: 50 }, 75, [['vil', 'sp', 'mul', 1.1], ['eco', 'cap', 'add', 3]], { key: 'e' }),
  cart2: A(['Ox cart', 'Volovska kola'], ['Villagers walk 10% faster and carry 7 more.', 'Seljaci hodaju 10% brže i nose 7 više.'], 'tc', 3, { f: 300, w: 200 }, 55, [['vil', 'sp', 'mul', 1.1], ['eco', 'cap', 'add', 7]], { pre: 'cart', key: 'e' }),
  wood1: A(['Double axe', 'Dvosekla sekira'], ['Wood +20%.', 'Drvo +20%.'], 'lumber', 2, { f: 100, w: 50 }, 25, [['eco', 'wood', 'mul', 1.2]], { key: 'q' }),
  wood2: A(['Bow saw', 'Testera'], ['Wood +20%.', 'Drvo +20%.'], 'lumber', 3, { f: 150, w: 100 }, 50, [['eco', 'wood', 'mul', 1.2]], { pre: 'wood1', key: 'q' }),
  wood3: A(['Water saw', 'Vodena pilana'], ['Wood +10%.', 'Drvo +10%.'], 'lumber', 4, { f: 300, w: 200 }, 80, [['eco', 'wood', 'mul', 1.1]], { pre: 'wood2', key: 'q' }),
  farm1: A(['Horse collar', 'Ham'], ['Farms hold 75 more food.', 'Njive daju 75 više hrane.'], 'mill', 2, { f: 75, w: 75 }, 20, [['eco', 'farm', 'add', 75]], { key: 'q' }),
  farm2: A(['Heavy plough', 'Teški plug'], ['Farms hold 125 more food, farmers +5%.', 'Njive daju 125 više hrane, ratari +5%.'], 'mill', 3, { f: 125, w: 125 }, 40, [['eco', 'farm', 'add', 125], ['eco', 'farmr', 'mul', 1.05]], { pre: 'farm1', key: 'q' }),
  farm3: A(['Crop rotation', 'Plodored'], ['Farms hold 175 more food.', 'Njive daju 175 više hrane.'], 'mill', 4, { f: 250, w: 250 }, 70, [['eco', 'farm', 'add', 175]], { pre: 'farm2', key: 'q' }),
  gold1: A(['Gold shafts', 'Zlatna okna'], ['Gold +15%.', 'Zlato +15%.'], 'mining', 2, { f: 100, w: 75 }, 30, [['eco', 'gold', 'mul', 1.15]], { key: 'q' }),
  gold2: A(['Deep shafts', 'Duboka okna'], ['Gold +15%.', 'Zlato +15%.'], 'mining', 3, { f: 200, w: 150 }, 70, [['eco', 'gold', 'mul', 1.15]], { pre: 'gold1', key: 'q' }),
  stone1: A(['Quarry', 'Kamenolom'], ['Stone +20%.', 'Kamen +20%.'], 'mining', 2, { f: 100, w: 75 }, 30, [['eco', 'stone', 'mul', 1.2]], { key: 'w' }),
  // blacksmith
  atk1: A(['Forging', 'Kovanje'], ['Infantry and cavalry +1 attack.', 'Pešadija i konjica +1 napad.'], 'smith', 2, { f: 150 }, 50, [['inf', 'atk', 'add', 1], ['cavm', 'atk', 'add', 1]], { key: 'q' }),
  atk2: A(['Iron casting', 'Livenje gvožđa'], ['Infantry and cavalry +1 attack.', 'Pešadija i konjica +1 napad.'], 'smith', 3, { f: 220, g: 120 }, 75, [['inf', 'atk', 'add', 1], ['cavm', 'atk', 'add', 1]], { pre: 'atk1', key: 'q' }),
  atk3: A(['Damask steel', 'Damast čelik'], ['Infantry and cavalry +2 attack.', 'Pešadija i konjica +2 napad.'], 'smith', 4, { f: 275, g: 225 }, 100, [['inf', 'atk', 'add', 2], ['cavm', 'atk', 'add', 2]], { pre: 'atk2', key: 'q' }),
  bow1: A(['Fletching', 'Perje na strelama'], ['Archers, towers and castles +1 attack and range.', 'Strelci, kule i zamkovi +1 napad i domet.'], 'smith', 2, { f: 100, g: 50 }, 30, [['arc', 'atk', 'add', 1], ['arc', 'range', 'add', 1], ['bld', 'atk', 'add', 1], ['bld', 'range', 'add', 1]], { key: 'w' }),
  bow2: A(['Bodkin arrows', 'Probojne strele'], ['Archers, towers and castles +1 attack and range.', 'Strelci, kule i zamkovi +1 napad i domet.'], 'smith', 3, { f: 200, g: 100 }, 35, [['arc', 'atk', 'add', 1], ['arc', 'range', 'add', 1], ['bld', 'atk', 'add', 1], ['bld', 'range', 'add', 1]], { pre: 'bow1', key: 'w' }),
  bow3: A(['Bracers', 'Štitnici'], ['Archers, towers and castles +1 attack and range.', 'Strelci, kule i zamkovi +1 napad i domet.'], 'smith', 4, { f: 300, g: 200 }, 40, [['arc', 'atk', 'add', 1], ['arc', 'range', 'add', 1], ['bld', 'atk', 'add', 1], ['bld', 'range', 'add', 1]], { pre: 'bow2', key: 'w' }),
  mail1: A(['Scale armour', 'Ljuspasti oklop'], ['Infantry and cavalry +1 / +1 armour.', 'Pešadija i konjica +1 / +1 oklop.'], 'smith', 2, { f: 130 }, 40, [['inf', 'ma', 'add', 1], ['inf', 'pa', 'add', 1], ['cav', 'ma', 'add', 1], ['cav', 'pa', 'add', 1]], { key: 'e' }),
  mail2: A(['Chain mail', 'Verižnjača'], ['Infantry and cavalry +1 / +1 armour.', 'Pešadija i konjica +1 / +1 oklop.'], 'smith', 3, { f: 230, g: 120 }, 55, [['inf', 'ma', 'add', 1], ['inf', 'pa', 'add', 1], ['cav', 'ma', 'add', 1], ['cav', 'pa', 'add', 1]], { pre: 'mail1', key: 'e' }),
  mail3: A(['Plate armour', 'Pločasti oklop'], ['Infantry and cavalry +1 / +2 armour.', 'Pešadija i konjica +1 / +2 oklop.'], 'smith', 4, { f: 340, g: 200 }, 70, [['inf', 'ma', 'add', 1], ['inf', 'pa', 'add', 2], ['cav', 'ma', 'add', 1], ['cav', 'pa', 'add', 2]], { pre: 'mail2', key: 'e' }),
  pad1: A(['Padded coat', 'Postavljeni kaput'], ['Archers +1 / +1 armour.', 'Strelci +1 / +1 oklop.'], 'smith', 2, { f: 100 }, 40, [['arc', 'ma', 'add', 1], ['arc', 'pa', 'add', 1]], { key: 'r' }),
  pad2: A(['Leather armour', 'Kožni oklop'], ['Archers +1 / +1 armour.', 'Strelci +1 / +1 oklop.'], 'smith', 3, { f: 150, g: 150 }, 55, [['arc', 'ma', 'add', 1], ['arc', 'pa', 'add', 1]], { pre: 'pad1', key: 'r' }),
  // unit upgrades (to = new name)
  sword2: A(['Man-at-arms', 'Oklopnik'], ['Swordsman upgrade: +8 health, +1 attack.', 'Unapređenje mačevaoca: +8 zdravlja, +1 napad.'], 'barracks', 2, { f: 100, g: 40 }, 40, [['sword', 'hp', 'add', 8], ['sword', 'atk', 'add', 1]], { to: 'sword', key: 'a' }),
  sword3: A(['Longsword', 'Dugi mač'], ['+12 health, +3 attack, +1 armour.', '+12 zdravlja, +3 napad, +1 oklop.'], 'barracks', 3, { f: 200, g: 65 }, 45, [['sword', 'hp', 'add', 12], ['sword', 'atk', 'add', 3], ['sword', 'ma', 'add', 1]], { pre: 'sword2', to: 'sword', key: 'a' }),
  sword4: A(['Champion', 'Zatočnik'], ['+15 health, +4 attack.', '+15 zdravlja, +4 napad.'], 'barracks', 4, { f: 650, g: 300 }, 90, [['sword', 'hp', 'add', 15], ['sword', 'atk', 'add', 4]], { pre: 'sword3', to: 'sword', key: 'a' }),
  spear2: A(['Pikeman', 'Dugokopljanik'], ['+10 health, +1 attack, +7 against cavalry.', '+10 zdravlja, +1 napad, +7 protiv konjice.'], 'barracks', 3, { f: 215, g: 90 }, 45, [['spear', 'hp', 'add', 10], ['spear', 'atk', 'add', 1], ['spear', 'b_cav', 'add', 7]], { to: 'spear', key: 's' }),
  squire: A(['Marching drill', 'Usiljeni marš'], ['Infantry moves 10% faster.', 'Pešadija ide 10% brže.'], 'barracks', 3, { f: 100 }, 40, [['inf', 'sp', 'mul', 1.1]], { key: 'd' }),
  archer2: A(['Crossbowman', 'Samostrelac'], ['+5 health, +1 attack and range.', '+5 zdravlja, +1 napad i domet.'], 'range', 3, { f: 125, g: 75 }, 35, [['archer', 'hp', 'add', 5], ['archer', 'atk', 'add', 1], ['archer', 'range', 'add', 1]], { to: 'archer', key: 'a' }),
  archer3: A(['Arbalester', 'Teški samostrelac'], ['+5 health, +1 attack.', '+5 zdravlja, +1 napad.'], 'range', 4, { f: 350, g: 300 }, 50, [['archer', 'hp', 'add', 5], ['archer', 'atk', 'add', 1]], { pre: 'archer2', to: 'archer', key: 'a' }),
  skirm2: A(['Elite skirmisher', 'Elitni čarkaš'], ['+5 health, +1 attack and range.', '+5 zdravlja, +1 napad i domet.'], 'range', 3, { w: 200, g: 100 }, 50, [['skirm', 'hp', 'add', 5], ['skirm', 'atk', 'add', 1], ['skirm', 'range', 'add', 1]], { to: 'skirm', key: 's' }),
  blood: A(['Bloodlines', 'Ergela'], ['Cavalry +20 health.', 'Konjica +20 zdravlja.'], 'stable', 2, { f: 150, g: 100 }, 50, [['cav', 'hp', 'add', 20]], { key: 'a' }),
  husb: A(['Husbandry', 'Potkivanje'], ['Cavalry moves 10% faster.', 'Konjica ide 10% brže.'], 'stable', 3, { f: 150 }, 40, [['cav', 'sp', 'mul', 1.1]], { key: 's' }),
  scout2: A(['Light cavalry', 'Laka konjica'], ['Scout upgrade: +15 health, +3 attack.', 'Unapređenje izviđača: +15 zdravlja, +3 napad.'], 'stable', 3, { f: 150, g: 50 }, 45, [['scout', 'hp', 'add', 15], ['scout', 'atk', 'add', 3]], { to: 'scout', key: 'd' }),
  knight2: A(['Heavy knight', 'Teški vitez'], ['Knight upgrade: +20 health, +2 attack.', 'Unapređenje viteza: +20 zdravlja, +2 napad.'], 'stable', 4, { f: 300, g: 300 }, 90, [['knight', 'hp', 'add', 20], ['knight', 'atk', 'add', 2]], { to: 'knight', key: 'f' }),
  elite: A(['Royal guard', 'Carska garda'], ['Unique unit: +20% health, +3 attack.', 'Posebna jedinica: +20% zdravlja, +3 napad.'], 'castle', 4, { f: 800, g: 600 }, 75, [['uniq', 'hp', 'mul', 1.2], ['uniq', 'atk', 'add', 3]], { key: 'a' }),
  mason: A(['Masonry', 'Zidarstvo'], ['Buildings +15% health, +1 armour.', 'Zgrade +15% zdravlja, +1 oklop.'], 'castle', 3, { f: 150, w: 175 }, 50, [['bld', 'hp', 'mul', 1.15], ['bld', 'ma', 'add', 1], ['bld', 'pa', 'add', 1]], { key: 's' }),
  faith: A(['Devotion', 'Posvećenost'], ['Healers convince faster and have +15 health.', 'Iscelitelji brže pridobijaju i imaju +15 zdravlja.'], 'monastery', 3, { g: 175 }, 50, [['monk', 'hp', 'add', 15], ['monk', 'conv', 'mul', 1.4]], { key: 'a' }),
};

// gather rates per second, by source
export const RATE = { sheep: .38, hunt: .46, berry: .36, farm: .38, wood: .43, gold: .41, stone: .39 };
export const CAP = 10;
export const RES = ['f', 'w', 'g', 's'];
export const RNAME = { f: ['Food', 'Hrana'], w: ['Wood', 'Drvo'], g: ['Gold', 'Zlato'], s: ['Stone', 'Kamen'] };
// buildings that count toward the next age (two different ones needed; a castle counts alone for the last age)
export const AGEREQ = { 2: ['mill', 'lumber', 'mining', 'barracks'], 3: ['range', 'stable', 'smith', 'market'], 4: ['siege', 'monastery', 'castle'] };

export const MAPS = {
  hills:  { n: ['Green hills', 'Zelena brda'], d: ['Rolling hills, scattered groves, open fights.', 'Blaga brda, gajevi i otvorena borba.'] },
  forest: { n: ['Deep forest', 'Duboka šuma'], d: ['Thick forest with a few passes. Easy to wall, slow to attack.', 'Gusta šuma sa par prolaza. Lako se brani, sporo napada.'] },
  lake:   { n: ['Great lake', 'Veliko jezero'], d: ['A great lake in the middle. Armies go around it.', 'Veliko jezero u sredini. Vojske idu okolo.'] },
  steppe: { n: ['Steppe', 'Stepa'], d: ['Flat golden plain with little wood. Cavalry country.', 'Ravna zlatna ravnica sa malo šume. Zemlja konjice.'] },
  desert: { n: ['Desert oasis', 'Pustinjska oaza'], d: ['Sand dunes, palm groves and small pools.', 'Peščane dine, palmini gajevi i mala jezera.'] },
  winter: { n: ['Northern winter', 'Severna zima'], d: ['Snowy hills and pine woods.', 'Snežna brda i borove šume.'] },
};
export const SPEEDS = [1, 1.5, 2];
export const WONDER_T = 480;

export function techFor(p, at) { return Object.keys(TECHS).filter(k => TECHS[k].at === at); }
