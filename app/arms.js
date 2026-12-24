// Inkwell's weapons, beasts and saved parties: what every fight, sheet and shop shares, whichever rules a campaign
// plays by. All Inkwell's own. The Cairn and White Box fights (fight.js) and the shop read their damage dice from
// here; an add-on fight module can keep its own numbers for the same names.
// It loads after index.html's own script and uses its helpers (ls, rnd, words, genre, S, logCampaign, logOneShot).
(() => {
  // Hand-to-hand weapons: [name, Cairn damage, White Box damage]. Everyday things first, then each genre's own, then
  // the natural weapons beasts fight with.
  const EVERYDAY = [['Fist', 'd4', 'd6-1'], ['Keys in a fist', 'd4', 'd6-1'], ['Knuckle dusters', 'd4', 'd6-1'], ['Brick', 'd6', 'd6-1'],
    ['Bottle, broken', 'd6', 'd6-1'], ['Baton, cosh', 'd6', 'd6-1'], ['Rock in a sock', 'd4', 'd6-1'], ['Bottle, whole', 'd6', 'd6-1'],
    ['Wrench', 'd6', 'd6-1'], ['Chair leg', 'd4', 'd6-1'], ['Hammer', 'd6', 'd6'], ['Length of pipe', 'd6', 'd6'], ['Baseball bat', 'd6', 'd6'],
    ['Length of chain', 'd6', 'd6'], ['2x4, pool cue', 'd6', 'd6'], ['2x4 with nails in', 'd6', 'd6'], ['Chair', 'd4', 'd6-1'],
    ['Trash can', 'd4', 'd6-1'], ['Pocket knife', 'd6', 'd6-1'], ['Knife', 'd8', 'd6-1'], ['Dagger', 'd8', 'd6-1'],
    ['Machete, hatchet', 'd10', 'd6'], ['Sword', 'd10', 'd6']];
  const NATURAL = [['Bite', 'd8', 'd6-1'], ['Claws', 'd8', 'd6-1'], ['Great claws', 'd10', 'd6'], ['Talons', 'd8', 'd6-1'], ['Horns', 'd8', 'd6'],
    ['Tusks', 'd10', 'd6-1'], ['Fangs (venom)', 'd10', 'd6-1'], ['Stinger', 'd10', 'd6-1'], ['Hooves', 'd6', 'd6-1']];
  // Each genre: ranged weapons [name, kind] (light: pistols and bows; heavy: rifles; spread: shotguns), its own
  // hand-to-hand weapons, and four tiers of arms [hand-to-hand, ranged] from rabble to elite, for NPCs.
  const GEAR = {
    modern: { ranged: [['Handgun', 'light'], ['Rifle', 'heavy'], ['Shotgun', 'spread']], melee: [],
      tiers: [['Bottle, broken', ''], ['Baseball bat', 'Handgun'], ['Knife', 'Rifle'], ['Machete, hatchet', 'Rifle']] },
    western: { ranged: [['Revolver', 'light'], ['Twin revolvers', 'light'], ['Navy revolver', 'light'], ['Pepperbox pistol', 'light'], ['Derringer', 'light'], ['Bow', 'light'],
      ['Winchester', 'heavy'], ['Lever-action rifle', 'heavy'], ['Cavalry carbine', 'heavy'], ['Long rifle', 'heavy'], ['Buffalo rifle', 'heavy'],
      ['Scattergun', 'spread'], ['Coach gun', 'spread'], ['Sawed-off shotgun', 'spread']],
      melee: [['Bowie knife', 'd8', 'd6-1'], ['Tomahawk', 'd10', 'd6'], ['Pistol whip', 'd6', 'd6-1'], ['Branding iron', 'd6', 'd6'], ['Spittoon', 'd4', 'd6-1']],
      tiers: [['Bottle, broken', ''], ['Knife', 'Revolver'], ['Bowie knife', 'Winchester'], ['Tomahawk', 'Winchester']] },
    postapoc: { ranged: [['Pipe pistol', 'light'], ['Revolver', 'light'], ['Twin pistols', 'light'], ['Zip gun', 'light'], ['Nail gun', 'light'],
      ['Crossbow', 'heavy'], ['Hunting rifle', 'heavy'], ['Scoped rifle', 'heavy'], ['Harpoon gun', 'heavy'], ['Assault rifle', 'heavy'],
      ['Sawn-off', 'spread'], ['Pump shotgun', 'spread'], ['Double-barrel', 'spread']],
      melee: [['Spiked bat', 'd6', 'd6'], ['Rebar', 'd6', 'd6'], ['Tyre iron', 'd6', 'd6'], ['Chainsaw', 'd10', 'd6-1']],
      tiers: [['Length of pipe', ''], ['Spiked bat', 'Pipe pistol'], ['Machete, hatchet', 'Hunting rifle'], ['Chainsaw', 'Assault rifle']] },
    scifi: { ranged: [['Stunner', 'light'], ['Laser pistol', 'light'], ['Twin blasters', 'light'], ['Blaster', 'light'], ['Needler', 'light'],
      ['Laser rifle', 'heavy'], ['Plasma rifle', 'heavy'], ['Gauss rifle', 'heavy'], ['Sniper laser', 'heavy'], ['Rail gun', 'heavy'],
      ['Scattergun', 'spread'], ['Flechette gun', 'spread'], ['Arc thrower', 'spread']],
      melee: [['Stun baton', 'd6', 'd6-1'], ['Vibro-knife', 'd10', 'd6-1'], ['Power fist', 'd8', 'd6-1'], ['Monoblade', 'd10', 'd6']],
      tiers: [['Wrench', ''], ['Stun baton', 'Stunner'], ['Vibro-knife', 'Laser pistol'], ['Monoblade', 'Laser rifle']] },
    horror: { ranged: [['Pistol', 'light'], ['Revolver', 'light'], ['Twin pistols', 'light'], ['Service revolver', 'light'], ['Derringer', 'light'], ['Flare pistol', 'light'],
      ['Crossbow', 'heavy'], ['Hunting rifle', 'heavy'], ['Lever-action rifle', 'heavy'], ['Elephant gun', 'heavy'],
      ['Shotgun', 'spread'], ['Double-barrel', 'spread'], ['Coach gun', 'spread']],
      melee: [['Fire poker', 'd6', 'd6'], ['Crowbar', 'd6', 'd6'], ['Wood axe', 'd10', 'd6+1'], ['Silver dagger', 'd8', 'd6-1']],
      tiers: [['Fire poker', ''], ['Crowbar', 'Revolver'], ['Wood axe', 'Shotgun'], ['Silver dagger', 'Hunting rifle']] },
    fantasy: { ranged: [['Sling', 'light'], ['Shortbow', 'light'], ['Longbow', 'heavy'], ['Crossbow', 'heavy']],
      melee: [['Quarterstaff', 'd6', 'd6'], ['Spear', 'd8', 'd6'], ['Mace', 'd8', 'd6'], ['Axe', 'd10', 'd6'],
        ['Warhammer', 'd8', 'd6'], ['Longsword', 'd10', 'd6'], ['Greatsword', 'd10', 'd6+1'], ['Shield bash', 'd4', 'd6-1']],
      tiers: [['Quarterstaff', ''], ['Spear', 'Sling'], ['Mace', 'Shortbow'], ['Longsword', 'Longbow']] }
  };
  // Beasts by genre: [name, natural weapon, training 0 to 4, thick hide 0, -2 or -4].
  const BEASTS = {
    modern: [['Guard dog', 'Bite', 1, 0], ['Wolf', 'Bite', 1, 0], ['Bear', 'Great claws', 2, -2], ['Snake', 'Fangs (venom)', 0, 0], ['Wild dog', 'Bite', 1, 0],
      ['Mountain lion', 'Claws', 2, 0], ['Alligator', 'Bite', 2, -4], ['Beast no one can name', 'Great claws', 2, -2]],
    western: [['Coyote', 'Bite', 0, 0], ['Wolf', 'Bite', 1, 0], ['Bobcat', 'Claws', 2, 0], ['Cougar', 'Claws', 2, 0], ['Black bear', 'Great claws', 1, -2],
      ['Grizzly', 'Great claws', 2, -4], ['Rattlesnake', 'Fangs (venom)', 0, 0], ['Longhorn bull', 'Horns', 1, -2],
      ['Gila monster', 'Fangs (venom)', 0, -2], ['Javelina', 'Tusks', 1, 0], ['Water moccasin', 'Fangs (venom)', 0, 0], ['Bat', 'Bite', 0, 0], ['Rats', 'Bite', 0, 0]],
    fantasy: [['Giant rat', 'Bite', 0, 0], ['Wolf', 'Bite', 1, 0], ['Dire wolf', 'Bite', 2, -2], ['Bear', 'Great claws', 2, -2], ['Giant spider', 'Fangs (venom)', 1, -2],
      ['Griffon', 'Talons', 2, -2], ['Wyvern', 'Stinger', 2, -4], ['Troll', 'Great claws', 2, -4],
      ['Giant crab', 'Claws', 1, -4], ['Giant crocodile', 'Bite', 2, -4]],
    horror: [['Rats', 'Bite', 0, 0], ['Hound', 'Bite', 1, 0], ['Wolf', 'Bite', 1, 0], ['Ghoul', 'Claws', 1, 0], ['The thing in the cellar', 'Great claws', 2, -2], ['Werewolf', 'Great claws', 4, -4],
      ['Black dog', 'Bite', 2, 0], ['Drowned dead', 'Claws', 1, 0], ['The thing in the lake', 'Great claws', 2, -2], ['Something with too many legs', 'Claws', 2, -2]],
    scifi: [['Rock lizard', 'Bite', 1, -2], ['Hive drone', 'Claws', 1, -2], ['Spineback', 'Stinger', 2, 0], ['Void beast', 'Great claws', 4, -4],
      ['Horned grazer', 'Horns', 1, -2], ['Jungle stalker', 'Claws', 2, 0], ['Ice burrower', 'Great claws', 2, -4], ['Sea serpent', 'Bite', 2, -4]],
    postapoc: [['Feral dog', 'Bite', 1, 0], ['Rad-rats', 'Bite', 0, 0], ['Crawler', 'Claws', 1, 0], ['Mutant hog', 'Tusks', 1, -2], ['Two-headed bear', 'Great claws', 2, -4],
      ['Rad-scorpion', 'Stinger', 1, -2], ['Mutant gator', 'Bite', 2, -4]]
  };
  const GENRE_WORDS = { western: ['western', 'wild west', 'cowboy', 'frontier'], postapoc: ['post apocalyptic', 'post apocalypse', 'apocalypse', 'wasteland'],
    scifi: ['sci fi', 'science fiction', 'space', 'cyberpunk'], horror: ['horror', 'gothic', 'occult'], fantasy: ['fantasy', 'osr', 'medieval', 'sword and sorcery'] };
  const gearKey = () => { const g = words(genre()); return Object.keys(GENRE_WORDS).find(k => GENRE_WORDS[k].some(w => g.includes(words(w)))) || 'modern'; };
  const MELEE = [...EVERYDAY, ...Object.values(GEAR).flatMap(g => g.melee), ...NATURAL];
  const RANGED = Object.values(GEAR).flatMap(g => g.ranged);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  // a pair ("Twin revolvers") shoots like one, with an edge: Cairn rolls the damage twice and keeps the higher (its
  // own dual weapons rule), White Box +1 to hit (Inkwell's own)
  const dual = name => /^twin /i.test(String(name || ''));
  const rangedKind = name => { const r = RANGED.find(([n]) => n.toLowerCase() === String(name).toLowerCase()); return r ? r[1] : ''; };

  // Reads a Weapons section: "Revolver, Cleaver (reach 3, +3), Elephant gun (heavy)". Each item is matched to the
  // longest known weapon name it contains as whole words (a Bowie knife isn't a bow), so "Colt revolver" is a
  // Revolver. Your own weapons carry their stats in brackets. Names with a comma in them ("Bottle, broken") are kept
  // whole before the list is split.
  const COMMA_NAMES = MELEE.map(w => w[0]).filter(n => n.includes(','));
  function parseWeapons(text) {
    let t = String(text || '');
    for (const n of COMMA_NAMES) t = t.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(', ', ',\\s*'), 'gi'), n.replace(',', '\u0001'));
    return t.split(/,(?![^(]*\))|\n/).map(x => x.replace(/\u0001/g, ',').trim()).filter(Boolean).map(raw => {
      const m = raw.match(/^(.*?)\s*\(([^)]*)\)\s*$/), name = (m ? m[1] : raw).trim(), stats = m ? m[2].toLowerCase() : '';
      const rk = stats.match(/\b(light|heavy|spread)\b/);
      if (rk) return { raw, name, ranged: true, rkind: rk[1], custom: true };
      const reach = stats.match(/reach\s*(\d+)/), leth = stats.match(/(?:^|[\s,])([+−-]\s*\d+)/);
      if (reach || leth) return { raw, name, melee: true, custom: true, reach: reach ? +reach[1] : 1, lethality: leth ? +leth[1].replace('−', '-').replace(/\s/g, '') : 0 };
      const w = words(name), best = names => names.filter(n => w.includes(words(n))).sort((a, b) => b.length - a.length)[0];
      const r = best(RANGED.map(([n]) => n));
      if (r) return { raw, name: r, ranged: true, rkind: rangedKind(r) };
      const mm = best(MELEE.map(x => x[0]));
      if (mm) return { raw, name: mm, melee: true };
      return { raw, name, unknown: true };
    });
  }
  // A weapon's damage under Cairn (d4 unarmed, d6 light, d8 most, d10 big) or White Box (d6, light d6-1, two-handed
  // d6+1). Dice written on the sheet win: "Axe (d8)". Your own hand-to-hand weapon, given as reach and a bonus, is
  // worked out from those: a long reach and a big bonus hit hardest.
  function damage(text, wb) {
    const own = String(text).match(/\bd(4|6|8|10|12)(?:\s*([+-−]\s*\d))?/i);
    if (own) return 'd' + own[1] + (own[2] ? own[2].replace(/[−\s]/g, m => m === '−' ? '-' : '') : '');
    const it = parseWeapons(text)[0] || { name: 'Fist', melee: true };
    if (it.unknown) return 'd6';
    if (it.ranged) {
      const kind = it.rkind || 'light';
      if (dual(it.name) && !wb) return { light: 'd6+d6', heavy: 'd8+d8', spread: 'd10+d10' }[kind] || 'd6+d6';
      if (wb) return { light: 'd6-1', heavy: 'd6', spread: 'd6+1' }[kind] || 'd6';
      return /sling/i.test(it.name) ? 'd4' : { light: 'd6', heavy: 'd8', spread: 'd10' }[kind] || 'd6';
    }
    const known = MELEE.find(x => x[0] === it.name);
    if (known) return known[wb ? 2 : 1];
    const reach = it.reach || 1, leth = it.lethality == null ? -5 : it.lethality;
    if (wb) return leth <= -3 || reach <= 2 ? 'd6-1' : reach >= 5 && leth >= 5 ? 'd6+1' : 'd6';
    return leth <= -3 ? 'd4' : leth <= 1 ? 'd6' : leth <= 3 ? 'd8' : 'd10';
  }

  // Parties: people you often fight alongside, or often fight, saved per campaign (or one-shot) to add in one go.
  const partyKey = () => 'inkwell:parties:' + (logCampaign() || (logOneShot() ? 'one-shot:' + S.current : ''));

  // a group's name for more than one: Pilgrim -> Pilgrims, Wolf -> Wolves, Bandits stays
  const many = n => /s$/i.test(n) ? n : /man$/i.test(n) ? n.replace(/an$/i, 'en') : /[^aeiou]y$/i.test(n) ? n.slice(0, -1) + 'ies' : /(ch|sh|x)$/i.test(n) ? n + 'es' : /(l|r|ie)f$/i.test(n) ? n.slice(0, -1) + 'ves' : n + 's';
  // The fallen in words, for the Search card and the loot screen: "the gargoyle and 2 skeletons". Numbering is dropped
  // (Skeleton 2 is a skeleton), like kinds are counted together, and people with names (named) keep them.
  // list: [{ name, named, n, group }]; one body of a group (name already plural) is "one of the bandits"
  const fallenWords = list => {
    const out = [], seen = {};
    for (const x of list) {
      if (x.named) { out.push({ text: x.name }); continue; }
      const kind = String(x.name).replace(/\s+\d+$/, '').toLowerCase(), n = x.n || 1;
      if (seen[kind]) seen[kind].n += n; else out.push(seen[kind] = { kind, n, group: x.group });
    }
    const words = out.map(o => o.text || (o.n === 1 ? (o.group ? `one of the ${many(o.kind)}` : `the ${o.kind}`) : `${o.n} ${many(o.kind)}`));
    return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
  };

  window.Arms = { GEAR, many, fallenWords, BEASTS, MELEE, RANGED, parseWeapons, damage, dual, rangedKind, genreKey: () => gearKey(),
    parties: () => ls.get(partyKey(), []),
    setParties: list => ls.set(partyKey(), list),
    beasts: () => (BEASTS[gearKey()] || BEASTS.modern).map(b => b[0]),
    beast: name => { const b = Object.values(BEASTS).flat().find(x => x[0] === name); return b && { weapon: b[1], training: b[2], armour: b[3] }; },
    // what the sheet's weapon menu offers: the genre's ranged and hand-to-hand weapons, then everyday ones
    catalog: () => ({ genre: cap(genre()), ranged: GEAR[gearKey()].ranged.map(([n]) => n), melee: GEAR[gearKey()].melee.map(([n]) => n), everyday: EVERYDAY.map(w => w[0]) }),
    // a random NPC is armed at a random level, from a broken bottle to the genre's good guns
    npcWeapons: () => { const [melee, ranged] = GEAR[gearKey()].tiers[rnd(3) - 1]; return [ranged, melee].filter(Boolean).join(', '); },
    starterWeapons: () => { const [melee, ranged] = GEAR[gearKey()].tiers[1]; return [ranged, melee].filter(Boolean).join(', '); },
    // Whether a piece of gear is really a weapon: any weapon Inkwell knows, or a common weapon word, as whole words
    isWeapon: text => {
      const t = ' ' + String(text).toLowerCase().replace(/[^a-z0-9-]+/g, ' ') + ' ';
      const names = [...MELEE.map(w => w[0]), ...RANGED.map(([n]) => n), 'gun', 'shotgun', 'six-shooter', 'pistol', 'rifle', 'bow', 'sword', 'knife', 'dagger', 'axe', 'mace', 'spear', 'sling', 'club', 'blade']
        .filter(n => !/^(shield bash|pistol whip)$/i.test(n));
      return names.some(n => t.includes(' ' + n.toLowerCase().replace(/[^a-z0-9-]+/g, ' ').trim() + ' '));
    },
    // A rolled-up PC: one ranged and one hand-to-hand weapon at random from the genre's lists (moves like a pistol whip aren't gear)
    rollWeapons: () => {
      const g = GEAR[gearKey()], pick = a => a.length ? a[rnd(a.length) - 1] : '', moves = new Set(['Pistol whip', 'Shield bash', 'Spittoon']);
      const melee = [...new Set([...g.melee.map(([n]) => n), ...g.tiers.slice(1).map(([m]) => m)])].filter(n => !moves.has(n));
      return [pick(g.ranged.map(([n]) => n)), pick(melee)].filter(Boolean).join(', ');
    } };
})();
