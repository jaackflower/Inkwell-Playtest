// Inkwell's simpler fights, for a campaign without the fight add-on. They follow the campaign's rules:
// Cairn (saves roll under): a DEX save to act before the enemy, attacks always hit, the weapon's die less armour
// comes off HP, damage past 0 HP comes off STR and then a STR save against critical damage. HP exactly 0: a scar.
// White Box (saves roll over): each side rolls a d6 each round, high goes first; d20 + bonus against AC to hit;
// the weapon's damage off HP; 0 HP is dead.
// The rules are from Cairn 1e by Yochai Gal (CC BY-SA 4.0) and White Box: Fantastic Medieval Adventure Game by
// Charlie Mason, in Inkwell's own words. It loads after arms.js and uses index.html's helpers.
(() => {
  let B = null;
  const fresh = () => ({ hit: false, people: [], round: 0, first: '', lead: '', late: [], skip: [], last: [], next: 1, order: [], turn: 0, done: false, plan: null, manual: false, m1: false, m2: false });
  const key = () => 'inkwell:brawl:' + (logCampaign() || (logOneShot() ? 'one-shot:' + S.current : ''));
  const load = () => { B = Object.assign(fresh(), ls.get(key(), null) || {}); };
  const save = () => ls.set(key(), B);
  const wb = () => rollOver();
  const who = id => B.people.find(p => p.id === +id);
  const sheet = p => p.file && S.chars.find(c => c.file === p.file);
  const num = (c, k) => { const m = charField(c, k).match(/-?\d+/); return m ? +m[0] : null; };
  // a detachment of several reads "Outlaws ×4 (NPC)", as the add-on writes its groups, so the log's readers count them
  const nm = p => `${p.name}${p.det > 1 ? ` ×${p.det}` : ''} (${p.pc ? 'PC' : 'NPC'})`;
  // your own: a PC, or an NPC who came with you (a hireling in the dungeon). Their sheets keep what happens to them.
  const mine = p => !!(p.pc || p.ally);
  // one of yours whose sheet says Dying, Wounded or Dead can't fight, even in a fight already going
  const sit = p => mine(p) && sheet(p) ? unfit(sheet(p)) : '';
  const standing = p => !p.down && !p.dead && !p.out && !sit(p);
  const fit = c => !unfit(c);
  const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);
  const foes = p => B.people.filter(o => o.side !== p.side && standing(o));

  // A linked sheet keeps its HP and STR, so they last after the fight; anyone else keeps them here.
  const field = (p, re) => { const c = sheet(p); return c && c.fields.find(f => re.test(f.k)); };
  function hp(p) {
    const f = field(p, /^hp$/i), m = f && f.v.match(/(-?\d+)(?:\s*\/\s*(\d+))?/);
    return m ? { cur: +m[1], max: m[2] ? +m[2] : +m[1] } : { cur: p.hp, max: p.max };
  }
  function setHP(p, n) {
    const f = field(p, /^hp$/i);
    if (f) { f.v = `${n}/${hp(p).max}`; queueSave(sheet(p), 0); } else p.hp = n;
  }
  // how a PC is, on their sheet's Status line: Dying, Wounded or Dead
  function status(p, v) {
    const c = sheet(p);
    if (!c) return;
    const f = c.fields.find(f => /^status$/i.test(f.k));
    if (f) f.v = v; else c.fields.push({ k: 'Status', v });
    queueSave(c, 0);
  }
  const str = p => { const c = sheet(p); return c && num(c, 'STR') != null ? num(c, 'STR') : p.str; };
  function setSTR(p, n) {
    const f = field(p, /^str$/i);
    // a sheet keeps what's lost like HP, "6/9", so a week's care knows what to give back; a solo PC's always reads now/max
    if (f) { const m = f.v.match(/(\d+)\s*\/\s*(\d+)/), max = m ? +m[2] : num(sheet(p), 'STR'); f.v = max != null && (n < max || solo(p)) ? `${n}/${max}` : String(n); queueSave(sheet(p), 0); } else p.str = n;
  }
  // a PC under the campaign's solo switch: STR shows its max on the blow screen too
  const solo = p => typeof nowMax === 'function' && nowMax(sheet(p));
  const strMax = p => { const f = field(p, /^str$/i); return solo(p) && f ? scoreOf(f.v).max : 0; };

  // Armour from what's carried: Cairn counts 0 to 3 (shield and helmet +1 each), White Box an AC from 10 to 17.
  const worn = c => ['Gear', 'Armour', 'Armor', 'Notes'].map(k => charField(c, k)).join(' ').toLowerCase();
  const LIGHT = /leather|brigandine|gambeson|padded|jerkin|vest|kevlar/;
  function armourOf(t) {
    const n = t.match(/\((\d) armou?r/);
    let a = n ? +n[1] : /plate/.test(t) ? 3 : /chain|mail/.test(t) ? 2 : LIGHT.test(t) ? 1 : 0;
    if (/shield/.test(t)) a++;
    if (/helm/.test(t)) a++;
    return Math.min(3, a);
  }
  const acOf = t => (/plate/.test(t) ? 16 : /chain|mail/.test(t) ? 14 : LIGHT.test(t) ? 12 : 10) + (/shield/.test(t) ? 1 : 0);
  const weaponsOf = c => c ? Arms.parseWeapons(charField(c, 'Weapons')).map(w => w.raw) : [];
  const dieOf = (p, weapon) => p.dice && !weapon ? p.dice : Arms.damage(weapon || 'Fist', wb());

  // NPCs come in four kinds, Inkwell's own numbers for each set of rules.
  const PRESETS = {
    rabble: { label: 'Rabble', cairn: { hp: 2, armour: 0, str: 8, dice: 'd6' }, wb: { hd: 1, ac: 11, dice: 'd6' } },
    tough: { label: 'Tough', cairn: { hp: 4, armour: 1, str: 10, dice: 'd8' }, wb: { hd: 2, ac: 12, dice: 'd6' } },
    pro: { label: 'Pro', cairn: { hp: 6, armour: 1, str: 12, dice: 'd8' }, wb: { hd: 3, ac: 14, dice: 'd6' } },
    elite: { label: 'Elite', cairn: { hp: 9, armour: 2, str: 14, dice: 'd10' }, wb: { hd: 5, ac: 16, dice: 'd6+1' } }
  };
  const hdHP = hd => Math.max(1, Array.from({ length: hd }, () => rnd(6)).reduce((a, b) => a + b, 0));

  // a sheet's Armour line wins (Cairn 0 to 3, D&D an AC); without one, it's worked out from the gear
  // a die's worth, to pick the best weapon to start on: the biggest die (two kept-highest dice a bit more), plus or minus
  const worth = d => { const ds = [...String(d).matchAll(/d(\d+)/g)].map(m => +m[1]), mod = +(String(d).match(/([+-]\d+)$/) || [0, 0])[1]; return (ds.length ? Math.max(...ds) : 0) + (ds.length > 1 ? 1 : 0) + mod * 2; };
  const bestWeapon = c => weaponsOf(c).reduce((best, w) => !best || worth(Arms.damage(w, wb())) > worth(Arms.damage(best, wb())) ? w : best, '');
  // Cairn: someone met (an NPC) with no stats gets STR, DEX and WIL (average, 10 unless given) written on their sheet, so
  // the fight works and the player can see and change them. HP is written by the caller, who knows what to give.
  function giveStats(c, v = {}, both = false) {
    if (wb() || c.kind === 'pc') return;
    const add = ['STR', 'DEX', 'WIL'].filter(k => !c.fields.some(f => f.k.trim().toUpperCase() === k)).map(k => ({ k, v: both ? nowMaxScore(v[k.toLowerCase()] || 10) : String(v[k.toLowerCase()] || 10) }));
    if (!add.length) return;
    const at = c.fields.findIndex(f => !/^about$/i.test(f.k));
    c.fields.splice(at < 0 ? c.fields.length : at, 0, ...add); queueSave(c, 0);
  }
  function addPC(c) {
    // they start on their best weapon (the menu on their row changes it)
    const t = worn(c), weapon = bestWeapon(c), own = num(c, 'Armour');
    B.people.push({ id: B.next++, name: c.name, file: c.file, pc: c.kind === 'pc', ally: c.kind !== 'pc', side: 'us', weapon,
      armour: own != null && own >= 0 && own <= 3 ? own : armourOf(t), ac: own != null && own >= 8 ? own : acOf(t) });
    // someone with no HP on their sheet (most NPCs) gets a hireling's d6 (White Box: 1 Hit Die), written on the sheet so
    // it lasts; with no STR line, Cairn's past-0 damage comes off an everyday 10
    const me = B.people[B.people.length - 1];
    if (num(c, 'HP') == null) { const n = rnd(6), f = c.fields.find(f => /^hp$/i.test(f.k)); if (f) f.v = `${n}/${n}`; else c.fields.push({ k: 'HP', v: `${n}/${n}` }); queueSave(c, 0); }
    // a person met gets STR, DEX and WIL written on their sheet, the same as one set against you
    // (as now/max, the way a PC's are, since someone on your side can be hurt and can take over)
    if (c.kind !== 'pc') giveStats(c, {}, true);
    if (num(c, 'STR') == null) me.str = 10;
  }
  // your side: the PCs (or whoever went in), and the allies who travel with them, if able; never the one met
  const ourSide = foe => {
    const allies = typeof isAlly === 'function' && !(window.Delve && Delve.active()) ? campChars().filter(isAlly) : [];
    return [...new Set([...delvers(), ...allies])].filter(c => fit(c) && c !== foe);
  };
  // e: their entry in Inkwell's own bestiary (foes.js), when the genre has one: its weapon, DEX and WIL, and how it fights
  function addFoe(name, kind, sheetOf, e) {
    const P = PRESETS[kind] || PRESETS.tough, c = sheetOf || S.chars.find(o => o.kind !== 'pc' && !tutOnly(o) && o.name.toLowerCase() === name.toLowerCase());
    const p = { id: B.next++, name: c ? c.name : name, file: c ? c.file : '', side: 'them', kind, grade: P.label };
    // a met person fights with what their sheet carries
    if (c && bestWeapon(c)) p.weapon = bestWeapon(c);
    if (wb()) Object.assign(p, { hd: P.wb.hd, ac: P.wb.ac, dice: P.wb.dice, hp: hdHP(P.wb.hd) });
    else Object.assign(p, { armour: P.cairn.armour, dice: P.cairn.dice, hp: P.cairn.hp, str: P.cairn.str });
    if (e) {
      const g = (west().grades || {})[kind] || {};
      if (!p.weapon && e[2]) p.weapon = e[2];
      if (p.weapon) p.dice = Arms.damage(p.weapon, wb());
      if (!wb()) Object.assign(p, { dex: g.dex, wil: g.wil });
      p.notes = [e[3]].filter(Boolean);
    }
    p.max = p.hp;
    // an NPC with no stats gets them written on their sheet (Cairn): the grade's STR, HP and DEX and WIL, else an average 10
    if (c && c.kind !== 'pc' && !wb()) {
      giveStats(c, { str: p.str, dex: p.dex, wil: p.wil });
      if (num(c, 'HP') == null) { const f = c.fields.find(f => /^hp$/i.test(f.k)); if (f) f.v = `${p.hp}/${p.hp}`; else c.fields.push({ k: 'HP', v: `${p.hp}/${p.hp}` }); queueSave(c, 0); }
    }
    // a named NPC with HP on their sheet uses it
    if (c && c.fields.some(f => /^hp$/i.test(f.k) && /\d/.test(f.v))) { delete p.hp; delete p.max; }
    B.people.push(p);
  }
  // Inkwell's beasts under Cairn and White Box, set beside the books' own animals (Cairn's Wolf, Viper, Grizzly Bear;
  // White Box's Worg and Giant Rat). Cairn: [HP, Armour, STR, DEX, WIL, damage]; White Box: [HD, AC, damage].
  // Venom is its own effect, not a bigger die.
  const VENOM = { cairn: 'Venom: on critical damage the poison takes hold. Dead within the hour without an antidote.', wb: 'Venom: anyone bitten makes a save or takes d6 more damage.' };
  const BEAST_RULES = {
    'Guard dog': [[3, 0, 8, 12, 8, 'd6'], [1, 12, 'd6']], 'Hound': [[3, 0, 8, 12, 8, 'd6'], [1, 12, 'd6']],
    'Feral dog': [[3, 0, 8, 12, 6, 'd6'], [1, 12, 'd6']], 'Coyote': [[3, 0, 8, 13, 6, 'd6'], [1, 12, 'd6-1']],
    'Wolf': [[6, 0, 12, 14, 8, 'd8'], [2, 12, 'd6']], 'Dire wolf': [[8, 0, 14, 12, 8, 'd10'], [4, 13, 'd6']],
    'Bobcat': [[3, 0, 8, 15, 8, 'd6'], [1, 13, 'd6-1']], 'Cougar': [[4, 0, 11, 14, 8, 'd6+d6'], [3, 13, 'd6']],
    'Bear': [[6, 0, 14, 12, 6, 'd6+d6'], [4, 12, 'd6+1']], 'Black bear': [[6, 0, 14, 12, 6, 'd6+d6'], [4, 12, 'd6']],
    'Grizzly': [[6, 0, 15, 13, 5, 'd8+d8'], [5, 13, 'd6+1']], 'Two-headed bear': [[10, 1, 16, 12, 6, 'd8+d8'], [6, 14, 'd6+1']],
    'Longhorn bull': [[5, 0, 15, 10, 6, 'd8', 'Charge: running at you, its horns are enhanced (d12).'], [3, 12, 'd6+1']],
    'Snake': [[3, 0, 5, 12, 3, 'd6', VENOM.cairn], [1, 12, 'd6-1', VENOM.wb]], 'Rattlesnake': [[3, 0, 5, 12, 3, 'd6', VENOM.cairn, 'It rattles before it strikes.'], [1, 12, 'd6-1', VENOM.wb]],
    'Giant rat': [[2, 0, 6, 12, 4, 'd4'], [0, 12, 'd6-1']], 'Rats': [[3, 0, 4, 12, 3, 'd4', 'A swarm: impaired weapons (d4) against it, but fire is enhanced.'], [1, 11, 'd6-1']],
    'Rad-rats': [[3, 0, 4, 12, 3, 'd4', 'Diseased: anyone hurt makes a STR save or sickens.'], [1, 11, 'd6-1']],
    'Giant spider': [[4, 0, 13, 8, 4, 'd8', VENOM.cairn], [2, 13, 'd6', VENOM.wb]], 'Spineback': [[6, 0, 12, 13, 6, 'd8', VENOM.cairn], [3, 13, 'd6', VENOM.wb]],
    'Griffon': [[7, 0, 14, 15, 12, 'd6+d6', 'Flies.'], [7, 16, 'd6+1']], 'Wyvern': [[11, 0, 15, 14, 13, 'd10', VENOM.cairn, 'Flies.'], [7, 16, 'd6+1', VENOM.wb]],
    'Troll': [[14, 1, 14, 12, 4, 'd10', 'Heals unless the wound is burnt.'], [6, 15, 'd6+2', 'Regenerates unless burnt.']],
    'Ghoul': [[6, 0, 14, 8, 3, 'd6+d6'], [2, 13, 'd6', 'Its touch paralyses: save or stand frozen.']],
    'The thing in the cellar': [[10, 1, 15, 10, 12, 'd8+d8'], [5, 14, 'd6+1']],
    'Werewolf': [[8, 0, 15, 14, 6, 'd6+d6', 'Ordinary weapons are impaired against it; silver is enhanced.'], [3, 14, 'd6', 'Only silver or magic hurts it.']],
    'Rock lizard': [[4, 2, 12, 8, 5, 'd6'], [2, 15, 'd6']], 'Hive drone': [[3, 1, 10, 13, 4, 'd6'], [1, 14, 'd6']],
    'Void beast': [[12, 2, 16, 12, 10, 'd10'], [6, 15, 'd6+1']], 'Crawler': [[5, 0, 12, 10, 4, 'd8'], [2, 12, 'd6']],
    'Mutant hog': [[5, 1, 14, 9, 6, 'd8'], [3, 13, 'd6+1']],
    'Wild dog': [[3, 0, 8, 12, 6, 'd6'], [1, 12, 'd6']], 'Mountain lion': [[4, 0, 11, 14, 8, 'd6+d6'], [3, 13, 'd6']],
    'Alligator': [[7, 2, 15, 8, 4, 'd10', 'On critical damage it drags you under the water.'], [3, 14, 'd6+1']],
    'Beast no one can name': [[8, 1, 15, 12, 10, 'd8+d8'], [4, 14, 'd6+1']],
    'Gila monster': [[2, 1, 6, 6, 4, 'd4', 'It holds on once it bites. Venom: a STR save or sick and weak for a day.'], [1, 13, 'd6-1', 'Venom: anyone bitten saves or is sick for a day.']],
    'Javelina': [[3, 0, 9, 11, 5, 'd6'], [1, 12, 'd6-1']], 'Water moccasin': [[3, 0, 5, 12, 3, 'd6', VENOM.cairn], [1, 12, 'd6-1', VENOM.wb]],
    'Giant crab': [[6, 2, 14, 8, 4, 'd8'], [3, 16, 'd6']], 'Giant crocodile': [[12, 2, 17, 8, 4, 'd10', 'On critical damage it drags you under the water.'], [6, 15, 'd6+1']],
    'Black dog': [[6, 0, 12, 14, 12, 'd8', 'Seeing it is an omen: a WIL save or flee.'], [3, 13, 'd6', 'Whoever sees it saves or flees.']],
    'Drowned dead': [[5, 0, 12, 6, 3, 'd6', 'It grabs and drags you into the water.'], [2, 12, 'd6']],
    'The thing in the lake': [[10, 1, 15, 10, 12, 'd8+d8'], [5, 14, 'd6+1']], 'Something with too many legs': [[6, 1, 12, 15, 10, 'd8'], [3, 14, 'd6']],
    'Horned grazer': [[6, 0, 15, 9, 5, 'd8', 'Charge: running at you, its horns are enhanced (d12).'], [3, 12, 'd6+1']],
    'Jungle stalker': [[6, 0, 13, 15, 9, 'd6+d6', 'It hunts from cover: it goes first unless you spot it.'], [4, 14, 'd6']],
    'Ice burrower': [[10, 2, 16, 9, 5, 'd10', 'It bursts up through the ice.'], [5, 15, 'd6+1']], 'Sea serpent': [[12, 1, 16, 12, 6, 'd10'], [6, 14, 'd6+1']],
    'Rad-scorpion': [[6, 2, 13, 10, 4, 'd8', VENOM.cairn], [3, 15, 'd6', VENOM.wb]], 'Mutant gator': [[8, 2, 16, 9, 4, 'd10'], [4, 14, 'd6+1']],
    'Bat': [[1, 0, 4, 15, 4, 'd4', 'Flies, and is hard to hit in the dark.'], [0, 13, 'd6-2']]
  };
  function addBeast(name) {
    const b = Arms.beast(name), own = beastOf(name), r = own ? [own.cairn, own.wb] : BEAST_RULES[name];
    if (!b) return;
    const p = { id: B.next++, name: unique(name), side: 'them', beast: true, weapon: b.weapon };
    if (own) p.grade = PRESETS[own.grade].label;
    if (r && wb()) { const [hd, ac, dice, ...notes] = r[1]; Object.assign(p, { hd, ac, dice, hp: hdHP(hd), notes }); }
    else if (r) { const [hp, armour, str, dex, wil, dice, ...notes] = r[0]; Object.assign(p, { hp, armour, str, dex, wil, dice, notes }); }
    else {
      // a beast without its own numbers: from how well it fights and how thick its hide is
      const t = b.training, hide = -b.armour / 2;
      if (wb()) Object.assign(p, { hd: t + 1, ac: 11 + hide * 2, dice: Arms.damage(b.weapon, true), hp: hdHP(t + 1) });
      else Object.assign(p, { armour: hide, dice: Arms.damage(b.weapon, false), hp: 3 + t * 2, str: 8 + t * 2 });
    }
    if (own && own.note) p.notes = [own.note, ...(p.notes || [])];
    p.max = p.hp;
    B.people.push(p);
  }

  // A Western campaign fights Inkwell's own bestiary (foes.js): people by the kind they are, beasts by name.
  const west = () => window.FOES && Arms.genreKey() === 'western' ? FOES.western : null;
  const plain = t => String(t).toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const beastOf = name => { const w = west(); return w && w.beasts[Object.keys(w.beasts).find(k => plain(k) === plain(name))]; };
  // the longest entry whose name is in the text as whole words: "a drunk cowhand" is a Drunk cowhand, not a Cowhand
  function personOf(text) {
    const w = west(), t = ` ${plain(text)} `;
    return w ? w.people.filter(e => t.includes(` ${plain(e[0])} `) || t.includes(` ${plain(e[0])}s `)).sort((a, b) => b[0].length - a[0].length)[0] || null : null;
  }
  // each person met rolls how dangerous they are from their entry's chances (rnd, so your own dice and QC's seed both work)
  function rollGrade(e) {
    const keys = Object.keys(PRESETS), total = e[1].reduce((a, b) => a + b, 0);
    let n = rnd(total);
    for (let i = 0; i < keys.length; i++) { n -= e[1][i]; if (n <= 0) return keys[i]; }
    return 'tough';
  }
  // what a sheet says they are: their name, Background and About ("Gus Hatch", "Sheriff")
  const sheetWords = c => [c.name, charField(c, 'Background'), charField(c, 'About')].join(' ');

  // A fantasy campaign fights the bestiary's monsters: Cairn's for Cairn, White Box's for White Box (bestiary.js).
  const monsters = () => window.BESTIARY && Arms.genreKey() === 'fantasy' ? BESTIARY[wb() ? 'wb' : 'cairn'] : null;
  const unique = name => { let n = name, i = 2; while (B.people.some(p => p.name === n)) n = `${name} ${i++}`; return n; };
  // White Box Hit Dice as printed: "3", "1+3" (3 more HP), "1-1", "1/2" (a d3), "1d2 HP", "6–8" (the first)
  function wbHD(text) {
    const t = String(text), hpOnly = t.match(/^(\d*)d(\d+) HP/);
    if (hpOnly) return { hd: 0, hp: Math.max(1, rollExpr(`${hpOnly[1] || 1}d${hpOnly[2]}`).total) };
    if (/^1\/2/.test(t)) return { hd: 0, hp: rnd(3) };
    const m = t.match(/^(\d+)(?:\s*([+-])\s*(\d+)(?![–\d]))?/), hd = m ? +m[1] : 1, plus = m && m[2] ? (m[2] === '+' ? 1 : -1) * +m[3] : 0;
    return { hd, hp: Math.max(1, hdHP(hd) + plus) };
  }
  // How dangerous a bestiary monster is, as a grade key, from its own numbers. Cairn: HP plus two for each point of
  // Armour. White Box: Hit Dice.
  function danger(m) {
    if (wb()) { const hd = wbHD(m[2]).hd; return hd <= 1 ? 'rabble' : hd <= 2 ? 'tough' : hd <= 4 ? 'pro' : 'elite'; }
    const v = m[1] + 2 * m[2];
    return v <= 3 ? 'rabble' : v <= 6 ? 'tough' : v <= 10 ? 'pro' : 'elite';
  }
  function addMonster(name) {
    const m = (monsters() || []).find(x => x[0] === name);
    if (!m) return;
    const p = { id: B.next++, name: unique(name), side: 'them', monster: true };
    if (wb()) {
      const [, ac, hd, attacks, special] = m, h = wbHD(hd), dmg = (attacks.match(/\((\d*d6(?:\s*[+-]\s*\d+)?)\)/) || [])[1];
      Object.assign(p, { hd: h.hd, hp: h.hp, ac: +(ac.match(/\[(\d+)\]/) || [0, 10])[1], dice: (dmg || 'd6').replace(/\s/g, ''), weapon: attacks.replace(/\s*\(.*?\)/g, ''),
        notes: [special && !/^none$/i.test(special) ? special : ''].filter(Boolean) });
    } else {
      const [, hp, armour, str, dex, wil, attacks, notes] = m, dmg = attacks.match(/\((d\d+(?:\+d\d+)*)/), arms = attacks.split(/,\s*(?![^()]*\))/).filter(a => !/^\s*detachment\s*$/i.test(a));
      Object.assign(p, { hp, armour, str, dex, wil, dice: dmg ? dmg[1] : 'd6', pierce: /ignores armou?r/i.test(attacks), weapon: (arms[0] || '').replace(/\s*\(.*?\)/g, ''),
        notes: notes.slice(0) });
      // the bestiary's biggest things (dragons, giants, elementals) are a detachment all by themselves
      if (/(^|,\s*)detachment\s*$/i.test(attacks)) p.det = 1;
      // the first attack (the one the dice come from) has the blast quality: a detachment does not impair it
      if (/\([^)]*\bblast\b/i.test(arms[0] || '')) p.blast = 1;
    }
    p.max = p.hp;
    B.people.push(p);
  }

  /* ---------- detachments (Cairn 1e p.14) ---------- */
  // A crowd of like foes fighting together is one detachment: one row, one turn, one set of numbers. Attacks on it by
  // one person are impaired (d4); its attacks on people are enhanced (d12) and blast, a roll for each of your side.
  // Critical damage routs it; 0 STR destroys it. Inkwell's reading, where the book leaves it open: four or more of one
  // kind (a creature's own notes can say two, or never), Cairn only, joined before the fight starts with no asking;
  // the detachment takes the toughest one's HP, armour and stats, as one creature would; routed, never "weakened".
  const DET_AT = 4;
  const isDet = p => !!(p && p.det) && !wb();
  const baseName = n => String(n).replace(/\s+\d+$/, '');
  const detAt = p => { const t = (p.notes || []).join(' '); return /never[^.]*detachment/i.test(t) ? 0 : /\btwo or more\b[^.]*detachment/i.test(t) ? 2 : DET_AT; };
  const groupable = p => p.side === 'them' && !p.file && !p.pc && !p.ally && !p.det && !p.solo;
  // fold like foes into one detachment, or into the one already there; true if anything changed
  function gather() {
    if (wb() || B.round) return false;
    const by = {};
    for (const p of B.people) if (groupable(p)) (by[baseName(p.name)] = by[baseName(p.name)] || []).push(p);
    let changed = false;
    for (const [base, ps] of Object.entries(by)) {
      const old = B.people.find(p => p.det > 1 && p.base === base), at = detAt(ps[0]);
      if (!at || (!old && ps.length < at)) continue;
      const members = [...(old ? old.members : []), ...ps], top = members.reduce((a, b) => (b.max || b.hp || 0) > (a.max || a.hp || 0) ? b : a);
      const d = old || { id: B.next++, side: 'them', base };
      Object.assign(d, { name: Arms.many(base), det: members.length, members, kind: top.kind, grade: top.grade, beast: top.beast, monster: top.monster,
        hp: top.max || top.hp, max: top.max || top.hp, armour: top.armour || 0, str: top.str, dex: top.dex, wil: top.wil, dice: top.dice, weapon: top.weapon, pierce: top.pierce, notes: top.notes });
      if (!old) B.people.splice(B.people.indexOf(ps[0]), 0, d);
      B.people = B.people.filter(p => !ps.includes(p));
      changed = true;
    }
    return changed;
  }
  // said once in the log as the fight starts
  const detNote = p => `(note: ${p.det > 1 ? `${p.det} ${p.name} fight as one detachment` : `the ${p.name} fights as a detachment`}: a d12 on each of you, a d4 on them)`;

  // what an attacker adds to hit in White Box: a monster its Hit Dice, a PC the STR bonus (DEX with a bow or gun)
  function toHit(p) {
    if (p.hd) return p.hd;
    const c = sheet(p), ranged = p.weapon && (Arms.parseWeapons(p.weapon)[0] || {}).ranged, v = c && num(c, ranged ? 'DEX' : 'STR');
    return (v == null ? 0 : statMod(v)) + (Arms.dual(p.weapon) ? 1 : 0);
  }

  // done: the turn's action is over, and the next turn waits on you
  async function show(title, dice, big, outcome, lines, done = true) {
    await throwDice({ title, dice, big, outcome, line: lines[0] });
    B.last = lines;
    if (done) B.done = true;
    save();
    commit(lines.join('\n'));
    render();
  }

  /* ---------- turns ---------- */
  // One person at a time. Cairn: PCs who passed their DEX save, then the enemy, then the late ones.
  
  // White Box: the side that won the d6 goes first, each round.
  const actor = () => who(B.order[B.turn]);
  const sideOrder = first => { const us = B.people.filter(p => p.side === 'us'), them = B.people.filter(p => p.side === 'them');
    return (first === 'them' ? [...them, ...us] : [...us, ...them]).map(p => p.id); };
  function setOrder() {
    if (wb()) B.order = sideOrder(B.first);
    else {  const early = B.people.filter(p => p.side === 'us' && !B.late.includes(p.id)), late = B.people.filter(p => B.late.includes(p.id));
      B.order = [...early, ...B.people.filter(p => p.side === 'them'), ...late].map(p => p.id); }
    B.turn = -1; advance();
  }
  function advance() {
    Object.assign(B, { done: false, plan: null, manual: false });
    do B.turn++; while (B.turn < B.order.length && !standing(actor()));
  }
  async function nextTurn() {
    advance();
    if (B.turn >= B.order.length) return order();
    save(); render();
  }
  const over = () => !B.people.some(p => p.side === 'us' && standing(p)) || !B.people.some(p => p.side === 'them' && standing(p));

  // What an enemy does on its turn, and why. Morale first when it's due; then whoever hurt it last, or anyone in reach.
  // Cairn (1e p.11, 2e p.64): a WIL save for their side at the first loss, and again when half of them are down; a
  // lone foe saves when it is reduced to 0 HP. It never touches your side.
  // White Box: an enemy that's hurt, or whose side is half down, checks its nerve once a round (Inkwell's own).
  function plan(p) {
    const them = B.people.filter(o => o.side === p.side), lost = them.filter(o => !standing(o)).length;
    if (!wb() && them.length === 1 && hp(p).cur <= 0 && !p.m0) return { act: 'morale', why: 'they are down to 0 HP' };
    if (!wb() && them.length > 1 && lost >= 1 && !B.m1) return { act: 'morale', why: 'their side has lost someone' };
    if (!wb() && them.length > 1 && lost * 2 >= them.length && !B.m2) return { act: 'morale', why: 'half their side is down' };
    const hurtNow = hp(p).cur < hp(p).max;
    if (wb() && (hurtNow || lost * 2 >= them.length) && p.nerveRound !== B.round) return { act: 'nerve', why: hurtNow ? 'they are hurt' : 'half their side is down' };
    const targets = foes(p);
    if (!targets.length) return null;
    // a detachment hits everyone it faces at once
    if (isDet(p)) return { act: 'blast', why: targets.length > 1 ? 'a detachment hits everyone at once: a d12 for each' : `${targets[0].name} is the only one left` };
    const back = targets.find(t => t.id === p.lastBy), t = back || targets[Math.min(targets.length, Math.max(1, decide(targets.length))) - 1];
    return { act: 'attack', target: t.id, why: back ? `${t.name} hurt them` : targets.length > 1 ? `${t.name} is the one in reach` : `${t.name} is the only one left` };
  }
  // A WIL save for their side, on the same screen as a blow: the roll against the target, and what it does to them
  async function morale(p, pl) {
    const them = B.people.filter(o => o.side === p.side && standing(o)), c = sheet(p), wil = p.wil != null ? p.wil : c && num(c, 'WIL') != null ? num(c, 'WIL') : 10;
    S.rollFor = `for ${whose(p.name)} morale (a WIL save)`;
    const d = rnd(20), hold = d === 1 || (d !== 20 && d <= wil); // a 1 always holds, a 20 never
    S.rollFor = '';
    const side = B.people.filter(o => o.side === p.side), half = side.filter(o => !standing(o)).length * 2 >= side.length;
    // one check covers both when the first loss is already half of them
    if (pl.why.startsWith('they are')) p.m0 = true; else if (half) B.m2 = B.m1 = true; else B.m1 = true;
    const lines = [`d: ${nm(p)} morale, a WIL save for their side, because ${pl.why} d20=${d} vs WIL ${wil} -> ${hold ? 'They hold' : 'They break'}`];
    if (!hold) { them.forEach(o => { o.out = 'fled'; }); lines.push(`=> ${them.map(o => o.name).join(', ')} ${them.length === 1 ? 'runs' : 'run'} for it`); }
    const dice = [{ s: 20, v: d }], who = them.length === 1 ? p.name : 'Their side';
    // holding firm still leaves them their turn
    land(lines, { kicker: `Cairn, round ${B.round}: morale`, title: `${who} checks morale`, sub: pl.why.replace(/^./, c => c.toUpperCase()), big: !hold, word: hold ? 'They hold' : 'They run',
      parts: [{ k: 'roll', label: 'Morale: WIL save', need: `WIL ${wil} or under`, dice, total: d, out: hold ? 'Hold' : 'Break', miss: !hold,
        then: hold ? 'They hold their nerve and keep fighting.' : `${them.length === 1 ? 'It breaks' : 'They break'} and ${them.length === 1 ? 'runs' : 'run'} for it. Out of the fight.` }] }, !hold);
    if (hold) { B.plan = null; save(); render(); }
  }
  // White Box has a morale table for the Referee's use (Table 20, 2d6): 2 or less surrender, 3 to 5 flee, 6 or more
  // hold. Inkwell calls for it when an enemy is hurt or its side is half down, once a round each.
  async function nerve(p) {
    S.rollFor = `for ${whose(p.name)} morale`;
    const a = rnd(6), b = rnd(6), n = a + b, res = n <= 2 ? 'Gives up' : n <= 5 ? 'Runs for it' : 'Holds';
    S.rollFor = '';
    p.nerveRound = B.round;
    if (n <= 5) p.out = n <= 2 ? 'gave up' : 'fled';
    const dice = [{ s: 6, v: a }, { s: 6, v: b }], line = `d: ${nm(p)} morale 2d6=${n} -> ${res}`;
    land([line], { kicker: `White Box, round ${B.round}: morale`, title: `${p.name} checks morale`, big: n <= 5, word: n <= 5 ? (n <= 2 ? 'They give up' : 'They run') : 'They hold',
      parts: [{ k: 'roll', label: 'Morale', need: '6 or more to hold', dice, total: n, out: n <= 2 ? 'Surrenders' : n <= 5 ? 'Flees' : 'Holds', miss: n <= 5,
        then: n <= 2 ? `${p.name} throws down their weapon. Out of the fight.` : n <= 5 ? `${p.name} breaks and flees. Out of the fight.` : `${p.name} keeps fighting.` }] }, n <= 5);
    if (n > 5) { B.plan = null; save(); render(); }
  }
  // Running for it: a DEX save by the campaign's rules (10 for anyone without a sheet). Away, they're out of the fight.
  async function flee(p) {
    const c = sheet(p), label = `${nm(p)} DEX save to run for it`;
    S.rollFor = `for ${whose(p.name)} DEX save to run for it`;
    const r = c && c.fields.some(f => /^dex$/i.test(f.k)) ? statRoll(c, 'DEX', label) : computeRoll({ label, expr: 'd20', target: wb() ? `DC ${TARGET}` : 'DEX 10', under: !wb() });
    S.rollFor = '';
    const away = r.outcome === 'Success';
    if (away) p.out = 'fled';
    await show(`${p.name} runs`, r.dice.map(d => ({ ...d, pc: !!p.pc })), away ? 'Gets away' : 'Stuck', r.outcome, [r.line, away ? `=> ${nm(p)} gets away` : `=> ${nm(p)} can't get away`]);
  }
  function doPlan(p, pl) {
    if (pl.act === 'morale') return morale(p, pl);
    if (pl.act === 'nerve') return nerve(p);
    if (pl.act === 'blast') return blast(p);
    return attack(p, who(pl.target), '');
  }

  // Who goes first. Cairn: each PC makes a DEX save, and anyone who fails acts after the enemy.
  // White Box: a d6 for each side, high goes first, rolled again on a tie.
  async function order() {
    B.round = (B.round || 0) + 1;
    B.done = false;
    // White Box binding wounds: what each of yours had at the start, so the end can say what the fight cost them
    if (B.round === 1) B.hp0 = Object.fromEntries(B.people.filter(p => mine(p) && sheet(p)).map(p => [p.name, hp(p).cur]));
    const lines = [`(note: round ${B.round})`, ...(B.round === 1 ? B.people.filter(isDet).map(detNote) : [])], dice = [];
    // met on the road: a failed run, sneak or bluff gives them the first strike; catching them unawares gives you it
    if (B.round === 1 && B.lead) {
      const lead = B.lead;
      B.lead = ''; B.first = lead;
      B.late = lead === 'them' ? B.people.filter(p => p.side === 'us').map(p => p.id) : [];
      lines.push(lead === 'them' ? '=> They caught you: they go first' : '=> You strike first');
      setOrder();
      return show('Who goes first', [], null, lead === 'them' ? 'They first' : 'You first', lines, false);
    }
    if (wb()) {
      let us, them;
      do { S.rollFor = 'for your side'; us = rnd(6); S.rollFor = 'for their side'; them = rnd(6); S.rollFor = ''; dice.push({ s: 6, v: us, pc: true }, { s: 6, v: them }); } while (us === them);
      B.first = us > them ? 'us' : 'them';
      lines.push(`d: Who goes first: your side d6=${us}, theirs d6=${them} -> ${B.first === 'us' ? 'You go first' : 'They go first'}`);
      setOrder();
      return show('Who goes first', dice, Math.max(us, them), B.first === 'us' ? 'You first' : 'They first', lines, false);
    }
    if (B.round > 1) { setOrder(); B.last = lines; save(); commit(lines[0]); return render(); }
    B.late = [];
    for (const p of B.people.filter(p => mine(p) && standing(p))) {
      const c = sheet(p);
      if (!c) continue;
      const why = 'to act first';
      S.rollFor = `for ${whose(p.name)} DEX save ${why}`;
      const r = statRoll(c, 'DEX', `${nm(p)} DEX save ${why}`);
      S.rollFor = '';
      dice.push(...r.dice.map(d => ({ ...d, pc: true })));
      lines.push(r.line);
      if (r.outcome !== 'Success') (B.late).push(p.id);
    }
    B.first = 'us';
    const names = ids => andList(ids.map(id => who(id).name));
    lines.push(B.late.length ? `=> ${names(B.late)} act${B.late.length === 1 ? 's' : ''} after the enemy` : '=> Your side acts first');
    setOrder();
    return show('Who goes first', dice, null, B.late.length ? 'Some late' : 'You first', lines, false);
  }

  // How a blow reads on the full screen (showStrike in index.html): "Tobin attacks the Gargoyle, with their Greatsword".
  const call = p => p.pc || p.file ? p.name : `the ${p.name}`;
  const Call = p => call(p).replace(/^./, c => c.toUpperCase());
  const whose = n => /s$/.test(n) ? `${n}'` : `${n}'s`;
  const its = p => (p.beast || p.monster) && !(p.det > 1) ? 'its' : 'their';
  // a hit that armour soaks up completely says what turned it: stone skin, scales, a shell, hide or armour
  function turned(t) {
    const n = `${t.name} ${(t.notes || []).join(' ')}`.toLowerCase();
    const what = /stone|gargoyle|golem|statue/.test(n) ? 'stone skin' : /scale|dragon|lizard|reptil|croc|gator|wyvern|serpent|snake|basilisk/.test(n) ? 'scales'
      : /shell|crab|beetle|scorpion|carapace|crawler/.test(n) ? 'shell' : /skeleton|bone/.test(n) ? 'bones'
      : (t.beast || t.monster) && !/\b(human|bandit|soldier|knight|guard|orc|goblin|kobold|hobgoblin|gnoll|elf|dwarf|acolyte|cultist|man|men)\b/.test(n) ? 'hide' : 'armour';
    return `${whose(Call(t))} ${what} turns the blow`;
  }
  // the blow is written and the fight redrawn first, so the party strip behind the screen is already changed
  function land(lines, blow, done = true) {
    B.last = lines; B.done = done;
    save();
    commit(lines.join('\n'));
    render();
    if (typeof renderParty === 'function') renderParty();
    if (window.showStrike) showStrike(blow);
  }

  async function attack(a, t, how) {
    const lines = [], dice = [], parts = [], with_ = a.weapon ? ` with ${a.weapon.replace(/\s*\(.*\)$/, '')}` : '';
    const pc = d => ({ ...d, pc: !!a.pc });
    let dmg = 0, landed = true, die;
    if (wb()) {
      const bonus = toHit(a), ac = t.ac || 10;
      S.rollFor = `to hit (AC ${ac})`;
      const d = rnd(20), total = d + bonus, hit = total >= ac;
      dice.push(pc({ s: 20, v: d }));
      lines.push(`d: ${nm(a)} attacks ${nm(t)}${with_} d20=${d}${bonus ? ` ${signed(bonus)}` : ''} = ${total} vs AC ${ac} -> ${hit ? 'Hit' : 'Miss'}`);
      parts.push({ k: 'roll', label: 'Attack roll', need: `AC ${ac} or more`, dice: [pc({ s: 20, v: d })],
        mods: bonus ? [`${signed(bonus)} ${a.hd ? 'Hit Dice' : 'bonus'}`] : [], total, out: hit ? 'Hit' : 'Miss', miss: !hit });
      landed = hit;
      if (hit) {
        die = a.monster || a.beast ? a.dice : dieOf(a, a.weapon);
        S.rollFor = 'for damage';
        const r = rollExpr(die);
        dmg = Math.max(1, r.total);
        dice.push(...diceOf(r).map(pc));
        lines.push(`d: Damage ${r.text} -> ${dmg}`);
        parts.push({ k: 'dmg', label: 'Damage', dice: diceOf(r).map(pc), mods: [...modsOf(die), ...(r.total < 1 ? ['never less than 1'] : [])], total: dmg });
      }
    } else {
      // enhanced (d12) when picked by hand, or when the foe is marked an easy target; impaired (d4) when picked by hand
      // a detachment: one person's attack on it is impaired (d4), its attack on one person enhanced (d12), whatever was picked
      const vsDet = isDet(t) && !isDet(a), byDet = isDet(a) && !isDet(t);
      const edge = !how && t.edge && !vsDet, enh = how === 'strong' || edge;
      // impaired: every damage die becomes a d4, the higher kept (twin daggers: two d4s); a blast is not impaired
      const base = a.monster || a.beast ? a.dice : dieOf(a, a.weapon), blastVs = vsDet && (!!a.blast || /\bblast\b/i.test(a.weapon || '')), impaired = vsDet && !blastVs;
      const ndice = (String(base).match(/d\d+/g) || []).length || 1;
      die = impaired ? Array(ndice).fill('d4').join('+') : byDet ? 'd12' : how === 'weak' ? 'd4' : enh ? 'd12' : base;
      const armour = a.pierce ? 0 : t.armour || 0;
      S.rollFor = 'for damage';
      const r = /^d\d+(\+d\d+)+$/.test(die) ? keepHighest(die) : rollExpr(die);
      dmg = Math.max(0, r.total - armour);
      const rolled = dmg;
      // several attackers on one foe in a round: all roll, the highest counts (1e printed p.13, 2e p.64), foes only: every hit on a PC counts in full. Each blow lands in turn,
      // so a later attacker only adds what it rolled over the best so far this round.
      const seen = t.taken && t.taken.round === B.round ? t.taken : { round: B.round, by: [], top: 0 }, shared = t.side === 'them' && seen.by.length && !seen.by.includes(a.id);
      if (shared) dmg = Math.max(0, rolled - seen.top);
      t.taken = { round: B.round, by: [...seen.by, a.id], top: Math.max(seen.top, rolled) };
      const ds = (r.dice || diceOf(r)).map(pc);
      dice.push(...ds);
      const why = impaired ? ' (impaired: a detachment)' : blastVs ? ' (blast: not impaired)' : byDet ? ' (enhanced: a detachment)' : how === 'weak' ? ' (from weakness)' : how === 'strong' ? ' (from a strong position)' : edge ? ' (enhanced: easy target)' : '';
      const keep = shared ? ` (highest counts: ${rolled} rolled, ${seen.top} already taken)` : '';
      lines.push(`d: ${nm(a)} hits ${nm(t)}${with_}${why} ${r.text}${armour ? ` −${armour} armour` : ''} -> ${dmg} damage${keep}`);
      // every attack hits in Cairn: said once, on the fight's first hit, or when the die isn't the weapon's
      if (impaired) parts.push({ k: 'note', text: ndice > 1 ? `One against a detachment: a d4 for each die, the higher kept. Every attack hits in Cairn.` : `One against a detachment: a d4, whatever the weapon. Every attack hits in Cairn.` });
      else if (blastVs) parts.push({ k: 'note', text: `A blast is not impaired by a detachment: it rolls its own die. Every attack hits in Cairn.` });
      else if (byDet) parts.push({ k: 'note', text: `A detachment against one: a d12, whatever the weapon.` });
      else if (why) parts.push({ k: 'note', text: `${why.replace(/^ \(|\)$/g, '').replace(/^./, c => c.toUpperCase())}: a ${die}, whatever the weapon. Every attack hits in Cairn.` });
      else if (!B.hit) parts.push({ k: 'note', text: 'Every attack hits in Cairn: straight to the damage.' });
      if (shared) parts.push({ k: 'note', text: `Others hit ${t.name} this round: only the highest damage counts. ${seen.top} was already taken, so this adds ${dmg}.` });
      parts.push({ k: 'dmg', label: 'Damage', dice: ds, mods: [...(r.dice ? [] : modsOf(die)), ...(armour ? [`−${armour} armour`] : a.pierce && t.armour ? ['ignores armour'] : [])], total: dmg,
        loud: !rolled && armour ? turned(t) : '' });
    }
    S.rollFor = '';
    if (dmg) { const h = harm(t, dmg, dice); lines.push(...h.out); parts.push(h.part); t.lastBy = a.id; }
    // the whole screen, even on Quick: the fight's first hit, a critical, and a PC falling
    const first = landed && !B.hit, fell = parts.find(p => p.k === 'harm' && p.state);
    if (landed) B.hit = true;
    const weapon = a.weapon ? a.weapon.replace(/\s*\(.*\)$/, '') : a.pc ? 'bare hands' : '';
    land(lines, { kicker: `${wb() ? 'White Box' : 'Cairn'}, round ${B.round}: ${a.side === 'us' ? 'your side strikes' : 'they strike'}`,
      title: `${a.name} attacks ${call(t)}`, sub: weapon ? `with ${its(a)} ${weapon}${die ? `, ${die.replace(/^1d/, 'd')}` : ''}` : '',
      parts, big: first || !!(fell && (fell.crit || t.pc)) });
  }

  // A detachment's turn: enhanced and blast, so a d12 for each of your side still standing, less each one's armour,
  // rolled one by one (your own dice ask for each), all on one screen.
  async function blast(a) {
    const lines = [], dice = [], parts = [], targets = foes(a), weapon = a.weapon ? a.weapon.replace(/\s*\(.*\)$/, '') : '';
    parts.push({ k: 'note', text: targets.length > 1 ? 'A detachment hits everyone at once: a d12 for each, less armour.' : 'A detachment against one: a d12, whatever the weapon.' });
    for (const t of targets) {
      const armour = a.pierce ? 0 : t.armour || 0;
      S.rollFor = `for damage to ${t.name}`;
      const r = rollExpr('d12'), dmg = Math.max(0, r.total - armour), ds = diceOf(r);
      dice.push(...ds);
      lines.push(`d: ${nm(a)} hits ${nm(t)}${weapon ? ` with ${weapon}` : ''} (enhanced, blast: a detachment) ${r.text}${armour ? ` −${armour} armour` : ''} -> ${dmg} damage`);
      parts.push({ k: 'dmg', label: 'Damage', dice: ds, mods: armour ? [`−${armour} armour`] : a.pierce && t.armour ? ['ignores armour'] : [], total: dmg, loud: !dmg ? turned(t) : '' });
      if (dmg) { const h = harm(t, dmg, dice); lines.push(...h.out); parts.push(h.part); }
    }
    S.rollFor = '';
    const first = !B.hit, fell = parts.some(p => p.k === 'harm' && p.state && (p.crit || p.pc));
    B.hit = true;
    land(lines, { kicker: `Cairn, round ${B.round}: they strike`, title: `${Call(a)} ${a.det > 1 ? 'attack' : 'attacks'} ${targets.length > 1 ? 'your whole side' : call(targets[0])}`,
      sub: `${weapon ? `with ${its(a)} ${weapon}, ` : ''}d12${targets.length > 1 ? ' each' : ''}`, parts, big: first || fell });
  }

  // what a damage die adds or takes off, for the screen: d6+1 -> "+1", d6-1 -> "−1"
  const modsOf = die => { const m = String(die).match(/([+-])(\d+)$/); return m && !/d\d+$/.test(die) ? [`${m[1] === '-' ? '−' : '+'}${m[2]}`] : []; };
  // Cairn rolls several damage dice at once and keeps the highest
  function keepHighest(expr) {
    const rolls = expr.split('+').map(d => ({ s: +d.slice(1), v: rnd(+d.slice(1)) })), top = Math.max(...rolls.map(d => d.v));
    return { total: top, text: `${expr}[${rolls.map(d => d.v).join(',')}] keep ${top}`, dice: rolls.map((d, i) => ({ ...d, drop: i !== rolls.findIndex(x => x.v === top) })) };
  }
  // Damage lands. Cairn: past 0 HP it comes off STR, then a STR save or critical damage (your side dying without help, anyone else dead).
  // White Box: at 0 HP they're dead. Returns the log lines, and the same for the blow's screen.
  function harm(t, dmg, dice) {
    const h = hp(t), left = h.cur - dmg, out = [];
    const part = { k: 'harm', name: t.name, pc: !!mine(t), ally: !t.pc && t.side === 'us', track:'HP', from: h.cur, to: Math.max(0, left), max: h.max, lines: [], state: '', stateText: '' };
    const res = { out, part };
    if (wb()) {
      setHP(t, Math.max(0, left));
      if (left > 0) { out.push(`=> ${nm(t)}: ${left}/${h.max} HP left`); return res; }
      t.dead = true;
      if (mine(t)) status(t, 'Dead');
      out.push(`=> ${nm(t)} is dead`);
      Object.assign(part, { state: 'Dead', stateText: mine(t) ? `0 HP. In White Box, that is the end of ${t.name}.` : '0 HP: dead.' });
      return res;
    }
    if (left > 0) { setHP(t, left); out.push(`=> ${nm(t)}: ${left}/${h.max} HP left`); return res; }
    setHP(t, 0);
    if (left === 0) {
      out.push(`=> ${nm(t)} is at 0 HP${mine(t) ? ': a scar. Write how it marks them' : ''}`);
      if (mine(t)) Object.assign(part, { state: 'Scar', stateText: 'Exactly 0 HP. Write how it marks them. The next hit comes off STR.' });
      else part.lines.push('Exactly 0 HP: the next hit comes off STR.');
      return res;
    }
    const was = str(t) || 0, now = Math.max(0, was + left), most = strMax(t);
    setSTR(t, now);
    out.push(`=> ${nm(t)}: 0 HP, and ${-left} off STR (${now} left)`);
    part.str = { from: was, to: now, max: most, why: h.cur > 0 ? `${-left} past 0 HP comes off STR` : 'already on 0 HP: it comes off STR' };
    if (now <= 0) {
      t.dead = true; if (mine(t)) status(t, 'Dead');
      // a detachment of several is wiped out: one line with the count, so the log's readers count each of them
      out.push(t.det > 1 ? `=> ${t.name} ×${t.det} (NPC): destroyed, ${t.det} dead` : `=> ${nm(t)} is dead`);
      Object.assign(part, { state: 'Dead', stateText: isDet(t) ? 'No STR left: the detachment is destroyed.' : 'No STR left: that is death in Cairn.' });
      return res;
    }
    S.rollFor = `for ${whose(t.name)} STR save`;
    const c = sheet(t), r = c && mine(t) ? statRoll(c, 'STR', `${nm(t)} STR save`) : computeRoll({ label: `${nm(t)} STR save`, expr: 'd20', target: `STR ${now}`, under: true });
    S.rollFor = '';
    dice.push(...r.dice.map(d => ({ ...d, pc: !!mine(t) })));
    out.push(r.line);
    const ok = r.outcome === 'Success', vs = (r.line.match(/ vs (.+?) ->/) || [])[1] || `STR ${now}`;
    const kept = r.dice.length > 1;
    part.save = { k: 'roll', label: 'STR save', need: `${vs} or under`, dice: r.dice.map(d => ({ ...d, pc: !!mine(t) })), mods: [], total: r.big,
      out: ok ? 'Holds on' : 'Fails', miss: !ok };
    if (!ok && isDet(t)) {
      // a detachment that takes critical damage is routed: it breaks and runs (out of the fight, nothing to search)
      t.out = 'fled';
      out.push(`=> ${nm(t)} ${t.det > 1 ? 'take' : 'takes'} critical damage and ${t.det > 1 ? 'are' : 'is'} routed: ${t.det > 1 ? 'they break' : 'it breaks'} and run${t.det > 1 ? '' : 's'}`);
      Object.assign(part, { crit: true, state: 'Critical damage: routed', stateText: 'A detachment that takes critical damage breaks and runs. Out of the fight.' });
    } else if (!ok) {
      // A failed save: your side crawls and dies within the hour unless tended; NPCs and monsters are simply dead (Cairn 2e, p.64)
      if (mine(t)) { t.down = true; status(t, 'Dying: critical damage. Dies within the hour unless tended'); } else t.dead = true;
      out.push(mine(t) ? `=> ${nm(t)} takes critical damage: they can only crawl, and die within the hour unless someone helps them`
        : `=> ${nm(t)} takes critical damage and is dead`);
      Object.assign(part, { crit: true, state: mine(t) ? 'Critical damage: dying' : 'Dead',
        stateText: mine(t) ? 'Can only crawl, and dies within the hour unless someone tends them.' : 'Failed the critical damage save: dead.' });
    }
    return res;
  }
  const hurt = (t, dmg, dice) => harm(t, dmg, dice).out;

  /* ---------- the screen ---------- */
  // Before the fight: your side first, then theirs. Once it starts, the turn order, both sides mixed.
  const ordered = () => [...B.people].sort((a, b) => (a.side === 'us' ? 0 : 1) - (b.side === 'us' ? 0 : 1));
  const opt = (v, label, on) => `<option value="${attr(v)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
  // One marker for each person: how they are, or else who they are. The longer reason sits in its tooltip.
  function mark(p) {
    const why = sit(p);
    if (p.dead) return { mark: '† Dead', warn: true };
    if (p.down) return mine(p) ? { mark: 'Dying', warn: true, tip: 'Critical damage: dies within the hour unless tended' } : { mark: 'Out', warn: true, tip: 'Critical damage: out of the fight' };
    if (p.out) return { mark: p.out === 'fled' ? 'Ran' : 'Gave up' };
    if (why) return { mark: why, warn: true, tip: `${why}: can't fight` };
    // Cairn: on 0 HP and still up, the next hit comes off STR
    if (!wb() && hp(p).cur === 0) return { mark: '0 HP', warn: true, tip: 'The next hit comes off STR' };
    if (B.round && B.late.includes(p.id)) return { mark: 'Acts late', tip: 'Failed the DEX save: acts after the enemy' };
    
    if (isDet(p)) return { mark: p.det > 1 ? `Detachment of ${p.det}` : 'Detachment', tip: 'Fights as one: attacks on it roll d4; it hits each of your side with a d12' };
    return { mark: p.pc ? 'PC' : p.side === 'us' ? 'Ally' : 'Foe', tip: p.side === 'us' ? 'On your side' : 'Against you' };
  }
  // HP and armour with −/+, and the weapon (a menu for anyone with a sheet)
  function numbers(p) {
    const h = hp(p), c = sheet(p), def = wb() ? 'AC' : 'Armour', n = attr(p.name);
    const weapons = p.pc || c ? [...new Set([...weaponsOf(c), p.weapon].filter(Boolean))] : [];
    const arms = weapons.length || p.pc || p.ally ? `<select data-weapon="${p.id}" aria-label="${n}'s weapon">${[...weapons, ''].map(w => opt(w, w ? `${w.replace(/\s*\(.*\)$/, '')} (${Arms.damage(w, wb())})` : `Unarmed (${Arms.damage('Fist', wb())})`, w === (p.weapon || ''))).join('')}</select>`
      : `<span>${esc(isDet(p) ? `${p.weapon ? `${p.weapon} ` : ''}d12, blast` : p.weapon ? `${p.weapon} ${p.dice}` : p.dice)}${p.pierce ? ', ignores armour' : ''}</span>`;
    // anyone on the party strip under the fight changes HP and armour there, so here they are only read
    // Cairn: STR beside HP, for anyone with one (a foe's is its own; it drops when damage goes past 0 HP)
    const sv = wb() ? null : str(p), strBit = sv == null ? '' : `<span class="cnum"><span>STR</span><b>${sv}</b></span>`;
    // Cairn: an easy target (tripped, helpless, caught out) takes enhanced attacks, a d12
    const easy = wb() || isDet(p) ? '' : `<button data-edge="${p.id}" aria-pressed="${!!p.edge}" title="Tripped or helpless: attacks on ${n} roll d12">${p.edge ? 'Easy target: d12' : 'Easy target'}</button>`;
    const ro = c && window.onStrip && onStrip(c), hpText = h.cur == null ? '?' : `${h.cur}/${h.max}`, defText = wb() ? p.ac || 10 : p.armour || 0;
    if (ro) return `<span class="cnum"><span>HP</span><b>${hpText}</b></span>${strBit}<span class="cnum"><span>${def}</span><b>${defText}</b></span>${wb() && p.hd ? `<span>HD ${p.hd}</span>` : ''}${easy}${arms}`;
    return `<span class="cnum"><span>HP</span><button data-hp="${p.id}|-1" aria-label="Less HP for ${n}">−</button><b>${hpText}</b><button data-hp="${p.id}|1" aria-label="More HP for ${n}">+</button></span>${strBit}
      <span class="cnum"><span>${def}</span><button data-def="${p.id}|-1" aria-label="Less ${def} for ${n}">−</button><b>${defText}</b><button data-def="${p.id}|1" aria-label="More ${def} for ${n}">+</button></span>
      ${wb() && p.hd ? `<span>HD ${p.hd}</span>` : ''}${easy}${arms}`;
  }
  const about = p => p.notes && p.notes.length ? `<details class="cnotes"><summary>About ${esc(p.name.replace(/ \d+$/, ''))}</summary>${p.notes.map(n => `<p>${esc(n)}</p>`).join('')}</details>` : '';
  function list() {
    const live = B.round && !over(), people = B.round ? [...B.order.map(who).filter(Boolean), ...ordered().filter(p => !B.order.includes(p.id))] : ordered();
    const rows = people.map((p, i) => turnRow({ n: B.round && B.order.includes(p.id) ? i + 1 : '', name: p.name, us: p.side === 'us', ...mark(p),
      now: live && i === B.turn, done: live && i < B.turn, gone: !standing(p), body: numbers(p), more: about(p),
      tail: B.round ? '' : `${p.det > 1 && p.members ? `<button class="x" data-split="${p.id}" title="Fight them one by one">Split up</button>` : ''}<button class="x" data-drop="${p.id}" aria-label="Take ${attr(p.name)} out">×</button>` }));
    const note = !B.round ? '' : wb() ? 'The side that wins the d6 goes first' : B.late.length ? 'Acts late: failed the DEX save' : 'Passed the DEX save: before the enemy';
    return `<div class="cwho"><div class="ccap"><span>${B.round ? 'Turn order' : 'Who is in it'}</span><small>${note}</small></div>
      <ol class="corder">${rows.join('') || '<li class="hint">No one yet.</li>'}</ol></div>`;
  }

  // How it ends, for the log: who won, who ran, who got away
  function ending() {
    const us = B.people.filter(p => p.side === 'us'), them = B.people.filter(p => p.side === 'them');
    return them.every(p => !standing(p)) ? (them.some(p => p.out === 'fled') && them.every(p => p.out || p.dead || p.down) && !them.some(p => p.dead || p.down) ? 'they ran' : 'your side won')
      : us.every(p => !standing(p)) ? (us.every(p => p.out === 'fled') ? 'you got away' : 'your side lost') : 'it ends';
  }
  const back = () => window.fightReturn ? fightReturn().view : window.Delve && Delve.active() ? 'dungeon' : 'log';
  // the fallen who can be searched once it's over: dead, or gave up, and only while someone of yours still stands
  const lootable = () => B.people.some(p => p.side === 'us' && standing(p)) ? B.people.filter(p => p.side === 'them' && (p.dead || p.down || p.out === 'gave up')) : [];
  const fallenWords = () => Arms.fallenWords(lootable().map(p => p.det > 1 ? { name: p.base, named: false, n: p.det } : { name: p.name, named: !!(p.pc || p.file) }));
  // White Box: "(note: hurt in the fight: Ada 3, Nell 2)" after the fight's end, so a bandage can bind what it cost (index.html bindable)
  const hurtNote = () => { if (!wb() || !B.hp0) return ''; const l = B.people.filter(p => mine(p) && sheet(p) && B.hp0[p.name] != null && !p.dead && !isDead(sheet(p)) && hp(p).cur < B.hp0[p.name]).map(p => `${p.name} ${B.hp0[p.name] - hp(p).cur}`); return l.length ? `\n(note: hurt in the fight: ${l.join(', ')})` : ''; };
  function banner() {
    const end = ending(), text = { 'your side won': 'Your side won: nobody against you is still standing.', 'they ran': 'They ran.', 'you got away': 'You got away.', 'your side lost': 'Your whole side is down.' }[end];
    const loot = lootable().length;
    return `<div class="cbanner"><b>One side is left</b><span>${esc(text || '')}</span>
      <span>Next: ${loot ? 'Search them, or ' : ''}End the fight. It goes into the log and you go back to the ${back()}${end === 'your side lost' ? ', where the panel helps with the fallen' : hurtNote() ? ', where a bandage can bind wounds: d6 of the HP this fight cost' : ''}.</span></div>
      ${loot ? `<div class="ckinds cafter"><button data-pick data-bact="search" class="cmain" data-enter><b>Search</b><small>${esc(fallenWords().replace(/^./, c => c.toUpperCase()))}</small></button></div>` : ''}`;
  }
  // Searching ends the fight (the note goes in the log), then each body is searched and the shared loot screen
  // (openLoot in index.html) says what was found and who takes it. After it, you're back where the fight began.
  function search() {
    const list = lootable(), end = ending(), dice = [], finds = [], empty = [];
    if (!list.length) return;
    // a detachment is searched body by body, each member as they came into the fight
    for (const p of list.flatMap(p => p.det > 1 && p.members ? p.members.map(m => ({ ...m, name: p.base })) : [p])) {
      const f = lootBody({ name: p.name, from: call(p), beast: !!p.beast, weapons: p.weapon && Arms.isWeapon(p.weapon) && !p.beast ? [p.weapon] : [] }, dice);
      if (!f.length) empty.push(call(p));
      finds.push(...f);
    }
    const who = fallenWords(), crew = B.people.filter(p => p.side === 'us').map(sheet).filter(Boolean), to = back();
    commit(`(note: the fight is over: ${end})${hurtNote()}`);
    B = fresh(); save();
    // in a dungeon room where they lived, what they kept there is found with them (rolled in the open, once)
    const kept = window.Delve && Delve.hoard ? Delve.hoard() : null;
    if (kept) finds.push(...kept.finds);
    openLoot({ kicker: 'After the fight', title: `On ${who}`, head: `Searching ${who}`, finds, dice, empty, crew, done: () => paintNext() });
    showView(to);
  }

  // Whose turn it is and what they can do: you choose for your side; the enemy chooses for itself, and you can overrule it
  function turnPanel() {
    const a = actor(), last = cls => B.last.length ? `<pre class="clast${cls}">${esc(B.last.slice(-3).join('\n'))}</pre>` : '';
    if (over()) return banner() + last('');
    if (B.done || !a) {
      let i = B.turn + 1;
      while (i < B.order.length && !standing(who(B.order[i]))) i++;
      const next = i < B.order.length ? who(B.order[i]) : null;
      return `<h2>${a && B.done ? `${esc(a.name)}: done` : 'The round is over'}</h2>${last(' big')}
        <div class="cnav"><button class="cmain" id="bNext" data-enter>${next ? `Next: ${esc(next.name)}` : 'Next round'}</button></div>`;
    }
    if (a.side === 'them' && !B.manual) {
      if (!B.plan) { B.plan = plan(a); save(); }
      const pl = B.plan, t = pl && pl.target && who(pl.target);
      if (!pl) return `<h2>${esc(a.name)} has nobody left to fight</h2><div class="cnav"><button class="cmain" id="bNext" data-enter>Next turn</button></div>${last('')}`;
      const what = pl.act === 'blast' ? `${Call(a)} ${a.det > 1 ? 'attack' : 'attacks'} ${foes(a).length > 1 ? 'your whole side' : foes(a)[0].name}` : pl.act === 'attack' ? `${a.name} attacks ${t.name}` : pl.act === 'morale' ? `${a.name}'s side checks its morale` : `${a.name} is shaken: does it keep fighting?`;
      return `<h2>${esc(a.name)}'s turn</h2><div class="cplan"><b>${esc(what)}</b><span>Because ${esc(pl.why)}.</span></div>
        <div class="cnav"><button data-bact="manual">Choose something else</button><span class="gap"></span><button class="cmain" id="bDo" data-enter>Roll</button></div>${last('')}`;
    }
    const targets = foes(a), h = t => hp(t);
    return `<h2>${esc(a.name)}'s turn. What do they do?</h2>
      ${wb() ? '' : `<div class="cfield cinline"><span>Fighting</span><select id="bHow" aria-label="Position" title="From weakness rolls d4; from a strong position, d12">${opt('', 'Normally')}${opt('weak', 'From weakness: d4')}${opt('strong', 'From a strong position: d12')}</select></div>`}
      <div class="ckinds">${targets.map(t => `<button data-pick data-hit="${t.id}"><b>Attack ${esc(t.name)}</b><small>HP ${h(t).cur == null ? '?' : `${h(t).cur}/${h(t).max}`}${wb() ? ` · AC ${t.ac || 10}` : `${str(t) != null ? ` · STR ${str(t)}` : ''}${t.armour ? ` · armour ${t.armour}` : ''}`}${!wb() && h(t).cur === 0 ? ' · the next hit comes off STR' : ''}${isDet(t) && !isDet(a) ? ' · a detachment: a d4' : ''}</small></button>`).join('')}
        ${typeof noRun === 'function' && noRun() ? '' : '<button data-pick data-bact="flee"><b>Run for it</b><small>a DEX save to get away</small></button>'}
        <button data-pick data-bact="skip"><b>Something else</b><small>write it in the log, and on</small></button></div>
      ${a.side === 'them' ? '<div class="cnav"><button data-bact="auto" data-esc>Back to what they chose</button></div>' : ''}${last('')}`;
  }

  // Getting ready: who else is on your side, who you're fighting, then Start
  function setup() {
    const missing = delvers().filter(c => !B.people.some(p => p.file === c.file)), others = campChars().filter(c => c.kind !== 'pc' && !delvers().includes(c) && !B.people.some(p => p.file === c.file)), beasts = Arms.beasts();
    const ready = B.people.some(p => p.side === 'them') && B.people.some(p => p.side === 'us');
    return `<h2>Who are you fighting?</h2>
      <div class="cadd"><input id="bName" placeholder="A name" autocomplete="off" aria-label="Enemy's name">
        <select id="bKind" aria-label="What kind" title="How tough they are">${Object.entries(PRESETS).map(([k, P]) => opt(k, P.label, k === 'tough')).join('')}</select>
        <button id="bAdd">+ Enemy</button></div>
      ${monsters() ? `<div class="cadd"><select id="bMonster" aria-label="Add a monster">${opt('', `+ A monster from the ${wb() ? 'White Box' : 'Cairn'} bestiary…`)}${monsters().map(m => opt(m[0], m[0])).join('')}</select></div>`
        : beasts.length ? `<div class="cadd"><select id="bBeast" aria-label="Add a beast">${opt('', '+ A beast…')}${beasts.map(n => opt(n, n)).join('')}</select></div>` : ''}
      ${others.length ? `<div class="cfield"><span>People you know</span><div class="cpick">${others.map(c => unfit(c) ? `<button disabled title="${attr(unfit(c))}: can't fight">${unfit(c) === 'Dead' ? '† ' : ''}${esc(c.name)} <small>${esc(unfit(c))}</small></button>` : (side => `<div class="cperson"><b>${esc(c.name)}</b>${side}</div>`)((typeof isAlly === 'function' && isAlly(c) ? [1, 0] : [0, 1]).map(w => w ? `<button data-addpc="${attr(c.file)}" title="On your side" aria-label="${attr(c.name)} with me">With me</button>` : `<button data-addnpc="${attr(c.file)}" title="Against you" aria-label="${attr(c.name)} against me">Against me</button>`).join(''))).join('')}</div></div>` : ''}
      ${missing.length ? `<div class="cfield"><span>Also on your side</span><div class="cpick">${missing.map(c => unfit(c) ? `<button disabled title="${attr(unfit(c))}: can't fight">${unfit(c) === 'Dead' ? '† ' : ''}${esc(c.name)} <small>${esc(unfit(c))}</small></button>` : `<button data-addpc="${attr(c.file)}">+ ${esc(c.name)}</button>`).join('')}</div></div>` : ''}
      <div class="cnav"><button class="cmain" id="bStart"${ready ? ' data-enter' : ' disabled title="Add someone on each side first"'}>Start the fight</button></div>
      ${B.people.some(isDet) ? `<p class="hint cdet">${esc(B.people.some(p => p.det > 1) ? 'Four or more alike fight as one detachment: a d12 on each of you, a d4 on them.' : 'It fights as a detachment: a d12 on each of you, a d4 on it.')}</p>` : ''}
      <p class="hint">${ready ? 'Starting rolls who goes first.' : 'Add someone to fight, then start.'}</p>`;
  }

  function render() {
    const el = $('#fight');
    if (!el || el.hidden) return;
    load();
    if (!B.round && !B.people.length) { ourSide(null).forEach(addPC); save(); }
    // before it starts, anyone Dying, Wounded or Dead stays out of it
    if (!B.round && B.people.some(sit)) { B.people = B.people.filter(p => !sit(p)); save(); }
    // like foes, four or more, join into one detachment before it starts (Cairn)
    if (gather()) save();
    const rules = wb() ? 'White Box' : 'Cairn';
    const how = wb() ? ['Each round both sides roll a d6. High goes first.', 'To hit: d20 + bonus, at or over AC. Monsters add their HD.', 'A hit does the weapon\'s damage. At 0 HP they\'re dead.']
      : ['Each PC makes a DEX save to act before the enemy.', 'Attacks always hit: roll the weapon\'s die and take off armour.', 'The rest comes off HP. Past 0, it comes off STR, then a STR save.',
        ...(B.people.some(isDet) ? ['A detachment fights as one: a d12 on each of you, a d4 on it. Critical damage routs it; 0 STR destroys it.'] : [])];
    el.innerHTML = `<div class="cstep">
      <div class="cround"><h2>${B.round ? `Round ${B.round}` : 'Fight'}</h2><small class="ckind">${rules} rules</small>${wb() && B.round ? `<span class="csub">${B.first === 'us' ? 'your side goes first' : 'they go first'}</span>` : ''}
        <span class="gap"></span>${rulesButton()}${B.round ? `<button id="bEnd"${over() ? (lootable().length ? ' data-esc' : ' class="cmain" data-enter') : ''}>End the fight</button>` : ''}</div>
      ${rulesFold(how, addon() ? `For fuller rules, turn on ${esc(addon())} in the campaign settings.` : '')}${missingNote() ? `<p class="hint cmissing">${esc(missingNote(true))}</p>` : ''}
      <div class="cplay"><div class="cturn">${B.round ? turnPanel() : setup()}</div>${list()}</div>
      <p class="credit">Rules: <b>${wb() ? 'White Box: Fantastic Medieval Adventure Game' : 'Cairn'}</b> by ${wb() ? 'Charlie Mason' : 'Yochai Gal'}, in Inkwell's own words.${monsters() ? wb()
        ? ' Monsters from White Box, Open Game Content under the OGL 1.0a (see Credits on the Ref tab).' : ' Monsters from the Cairn Bestiary by Yochai Gal, CC BY-SA 4.0.' : ''}</p></div>`;
    const name = $('#bName');
    if (name) name.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#bAdd').click(); } };
    if (window.fightKeys) fightKeys();
    if (window.paintSheets) paintSheets();
  }

  document.addEventListener('click', async e => {
    const el = $('#fight'), b = e.target.closest('button');
    if (!b || !el || !el.contains(b) || addonOn()) return;
    const d = b.dataset;
    // your own dice (a campaign setting): every roll in the fight, either side's, asks for the dice
    const own = (title, fn) => fightRolls(title, fn, () => load());
    if (d.addnpc) { const c = S.chars.find(c => c.file === d.addnpc); if (c && fit(c)) addFoe(c.name, kindOf(c.name), c); }
    else if (d.addpc) { const c = S.chars.find(c => c.file === d.addpc); if (c && fit(c)) addPC(c); }
    else if (b.id === 'bAdd') { const n = $('#bName').value.trim(); if (!n) return $('#bName').focus(); addFoe(n, $('#bKind').value); }
    else if (d.edge) { const p = who(d.edge); if (p) p.edge = !p.edge; }
    else if (d.drop) B.people = B.people.filter(p => p.id !== +d.drop);
    // a detachment split up before the start: its members back as they came, never joined again
    else if (d.split) { const p = who(d.split); if (p && p.members && !B.round) B.people.splice(B.people.indexOf(p), 1, ...p.members.map(m => ({ ...m, solo: true }))); }
    else if (d.hp) { const [id, n] = d.hp.split('|'), p = who(id), h = hp(p); setHP(p, Math.max(0, Math.min(h.max, h.cur + +n))); }
    else if (d.def) { const [id, n] = d.def.split('|'), p = who(id); if (wb()) p.ac = Math.max(8, (p.ac || 10) + +n); else p.armour = Math.max(0, Math.min(3, (p.armour || 0) + +n)); }
    else if (b.id === 'bStart') return own('Who goes first', () => order());
    else if (b.id === 'bNext') return own(B.turn >= B.order.length - 1 ? 'A new round' : 'Next turn', () => nextTurn());
    else if (b.id === 'bDo') { const a = actor(), pl = B.plan, t = pl && pl.target && who(pl.target); if (a && pl) return own(t ? `${a.name} attacks ${t.name}` : pl.act === 'blast' ? `${a.name} attack your side` : `${a.name}: ${pl.act}`, () => doPlan(actor(), B.plan)); }
    else if (d.hit) { const a = actor(), t = who(d.hit), how = ($('#bHow') || {}).value || ''; if (a && t) return own(`${a.name} attacks ${t.name}`, () => attack(actor(), who(d.hit), how)); }
    else if (d.bact === 'manual') B.manual = true;
    else if (d.bact === 'auto') B.manual = false;
    else if (d.bact === 'flee') { const a = actor(); if (a) return own(`${a.name} runs for it`, () => flee(actor())); }
    else if (d.bact === 'skip') return own('Next turn', () => nextTurn());
    else if (d.bact === 'search') return search();
    else if (b.id === 'bEnd') {
      const end = ending(), fell = end === 'your side lost';
      // your whole side down: say so, and the panel under the log takes it from there
      commit(`(note: the fight is over: ${end})${fell ? '\n(note: your whole side is down: nobody is left standing)' : hurtNote()}`);
      // then back to where you were playing, where the panel says what's next
      B = fresh(); save(); paintNext();
      return showView(back());
    } else return;
    save(); render();
  });
  document.addEventListener('change', e => {
    const s = e.target.closest('[data-weapon]');
    if (!s || addonOn()) return;
    const p = who(s.dataset.weapon);
    if (p) { p.weapon = s.value; save(); }
  });
  document.addEventListener('change', e => {
    if (!/^b(Beast|Monster)$/.test(e.target.id) || !e.target.value) return;
    if (e.target.id === 'bMonster') addMonster(e.target.value); else addBeast(e.target.value);
    save(); render();
  });

  // Someone met on the road: the bestiary's monster by that name (or a near one), the genre's beast, or people
  // as tough as their name sounds.
  const ALIASES = { wb: { wolf: 'Worg', bandit: 'Human, Bandit', bear: 'Lycanthrope, Werebear', soldier: 'Human, Soldier', spider: 'Spider, Giant', rat: 'Rat, Giant' },
    cairn: { bear: 'Black Bear', grizzly: 'Grizzly Bear', spider: 'Giant Aquatic Spider', cultist: 'Acolyte', lizardman: 'Reptilian', 'gelatinous cube': 'Gelatinous Ooze' } };
  function findFoe(forms) {
    const low = forms.map(f => f.toLowerCase()), list = monsters() || [], alias = ALIASES[wb() ? 'wb' : 'cairn'];
    const m = list.find(x => low.includes(x[0].toLowerCase())) || low.map(f => alias[f] && list.find(x => x[0] === alias[f])).find(Boolean)
      || list.find(x => low.some(f => new RegExp(`\\b${f}\\b`, 'i').test(x[0])));
    if (m) return { monster: m[0] };
    const b = Arms.beasts().find(n => low.includes(n.toLowerCase()));
    return b ? { beast: b } : null;
  }
  const kindOf = name => /hunter|gunslinger|knight|veteran|marshal|killer|assassin|slaver|mercenar|boss|foreman|dynamiter/i.test(name) ? 'pro'
    : /drunk|cowhand|peasant|villager|rioter|scavenger|wanderer|pilgrim|merchant|priest|prospector|hermit|gambler|fisher|shepherd|woodcutter|traveller|boatman|colonist|trader|miner/i.test(name) ? 'rabble' : 'tough';
  // grades: the grade keys rolled when they were met, one for each, so the fight starts as the encounter card said
  function addMet(forms, n, sheetOf, grades = []) {
    if (sheetOf) { const e = personOf(sheetWords(sheetOf)); return e ? addFoe(sheetOf.name, rollGrade(e), sheetOf, e) : addFoe(sheetOf.name, kindOf(sheetOf.name), sheetOf); }
    const f = findFoe(forms), name = forms[forms.length - 1].replace(/^./, c => c.toUpperCase()), e = !f && personOf(forms[forms.length - 1]);
    for (let i = 0; i < n; i++) {
      if (f && f.monster) addMonster(f.monster);
      else if (f && f.beast) addBeast(f.beast);
      else if (e) addFoe(unique(name), PRESETS[grades[i]] ? grades[i] : rollGrade(e), null, e);
      else addFoe(unique(name), PRESETS[grades[i]] ? grades[i] : kindOf(name));
    }
  }
  // How dangerous someone met is, before any fight: { key, label } (Rabble, Tough, Pro, Elite). A Western person
  // rolls it fresh from their entry's chances, a Western beast has its own; anyone else is graded by their name.
  function grade(who) {
    const name = String(who).replace(/^(d?\d+|an?|the) /i, '').trim(), f = monsters() && findFoe([name, name.replace(/ves$/, 'f').replace(/([^s])s$/, '$1')]), mon = f && f.monster && monsters().find(x => x[0] === f.monster);
    if (mon) return { key: danger(mon), label: PRESETS[danger(mon)].label, fixed: true };
    const b = west() && Arms.beasts().find(x => plain(x) === plain(name) || plain(x) === plain(name.replace(/ves$/, 'f').replace(/([^s])s$/, '$1'))), own = b && beastOf(b);
    if (own) return { key: own.grade, label: PRESETS[own.grade].label, fixed: true };
    const e = personOf(name), key = e ? rollGrade(e) : kindOf(name);
    return { key, label: PRESETS[key].label, fixed: !e };
  }

  // Who is still on you in a fight that has started and is not over (none while it is only being set up, or once one side is
  // gone). Read from the saved fight each time, so a closed fight or a reload never leaves anything stuck. Time waits for it.
  function openFoes() {
    const keep = B;
    try { B = Object.assign(fresh(), ls.get(key(), null) || {}); return B.round > 0 && !over() ? B.people.filter(p => p.side === 'them' && standing(p)).map(p => p.name) : []; } finally { B = keep; }
  }
  window.Brawl = { open: openFoes, grade, entry: name => beastOf(name) || personOf(name), presets: PRESETS, armourFor: gear => wb() ? acOf(gear.toLowerCase()) : armourOf(gear.toLowerCase()), render, addMonster: n => { load(); addMonster(n); save(); render(); }, monsters, findFoe,
    add(forms, n = 1, lead = '', sheetOf = null, grades = []) { load(); if (B.round && B.people.every(p => p.side !== 'them' || !standing(p))) B = fresh(); if (!B.people.some(p => p.side === 'us')) ourSide(sheetOf).forEach(addPC); addMet([].concat(forms), n, sheetOf, grades); gather(); if (lead && !B.round) B.lead = lead; save(); }, people: () => (B ? B.people : []), toHit, hurt: (p, n) => hurt(p, n, []),
    // damage outside a fight (a trap, a door that fights back) by the same rules, straight onto the sheet
    hurtSheet: (c, n, dice = []) => hurt({ file: c.file, pc: true, name: c.name, hp: num(c, 'HP') || 0, max: num(c, 'HP') || 0, str: num(c, 'STR') || 0 }, n, dice), clear() { load(); B = fresh(); save(); } };
})();
