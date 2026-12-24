// What kind of creature each one is. It decides what you can try when you meet it, besides fighting, running and
// sneaking away (which everyone can):
//   people   Talk, Bargain or Bluff. Bandits, travellers, guards: anyone you can reason with.
//   beast    Calm it or Drive it off. Animals, however big.
//   brute    Scare them or Bribe them with food or coin. Goblins, ogres, trolls: they won't parley.
//   monster  No talking at all. The dead, oozes, constructs, horrors.
// This is Inkwell's own sorting, not the books'. Move a name to another list to change it. Names are matched
// without "a", "the", counts or plurals, and the longest that fits wins, so "black dog" comes before "dog".
// A creature in none of the lists is a beast if Inkwell has it as one, a monster if it's in a bestiary, and
// otherwise people.
window.KINDS = {
  people: [
    // the encounter tables, every genre
    'bandit', 'traveller', 'other traveller', 'guard', 'soldier', 'pilgrim', 'centaur', 'dryad', 'elf', 'dwarf', 'villager', 'merchant', 'thug',
    'priest', 'knight', 'fisherfolk', 'smuggler', 'cultist', 'madman with an axe', 'grave robber', 'lost traveller', 'witch', 'woodcutter',
    'bog hermit', 'hermit', 'shepherd', 'fisherman', 'boatman', 'boatman who asks for a coin', 'raider', 'scavenger', 'slaver', 'mutant',
    'lone wanderer', 'wanderer', 'trader', 'pirate', 'mercenary', 'bounty hunter', 'patrol officer', 'mutineer', 'cyborg assassin', 'colonist',
    'prospector', 'miner', 'fisher', 'lone killer', 'killer', 'hunter', 'outlaw', 'rustler', 'drunk cowhand', 'cowhand', 'trapper',
    'riverboat gambler', 'gambler', 'claim jumper', 'claim-jumper', 'mad prospector', 'outlaw boss', 'hermit with a shotgun', 'claim-jumper boss',
    'dynamiter', 'desperate foreman', 'foreman', 'survivor', 'lone survivor',
    // Cairn Bestiary
    'acolyte', 'aranea', 'berserker', 'boggart', 'cloud giant', 'couatl', 'deep one', 'djinn', 'foxwoman', 'frost elf', 'gnome', 'halfling',
    'hooded men', 'naga', 'night hag', 'pixie', 'satyr', 'sea hag', 'sphinx', 'storm giant', 'titan', 'treant', 'triton',
    'black dragon', 'blue dragon', 'green dragon', 'red dragon', 'white dragon',
    // White Box
    'djinni', 'efreeti', 'elf dark', 'giant cloud', 'giant storm', 'giant firbolg', 'human bandit', 'human berserker', 'human sergeant-at-arms',
    'human soldier', 'nymph', 'sidhe', 'dragon black', 'dragon blue', 'dragon gold', 'dragon green', 'dragon red', 'dragon white'
  ],
  beast: [
    'wolf', 'bear', 'giant spider', 'giant rat', 'giant crab', 'giant crocodile', 'griffon', 'wyvern', 'roc', 'rat', 'hound', 'feral dog',
    'rad-rat', 'mutant hog', 'two-headed bear', 'rad-scorpion', 'mutant gator', 'rock lizard', 'spineback', 'horned grazer', 'jungle stalker',
    'ice burrower', 'sea serpent', 'wild dog', 'wild dog pack', 'snake', 'mountain lion', 'alligator', 'grizzly', 'cougar', 'coyote',
    'rattlesnake', 'longhorn bull', 'black bear', 'gila monster', 'javelina', 'bobcat', 'water moccasin', 'bat', 'lost animal', 'guard dog',
    'dog', 'boar',
    // Cairn Bestiary
    'blink dog', 'camel', 'cave locust', 'dire wolf', 'driver ant', 'elephant', 'false dragon', 'fire beetle', 'gastropod warrior',
    'giant aquatic spider', 'giant centipede', 'giant draco', 'giant mantis', 'giant phase spider', 'giant scorpion', 'gorilla',
    'great white shark', 'grizzly bear', 'hunting dog', 'killer bees', 'lion', 'night cat', 'owlbear', 'panther', 'phoenix', 'pseudodragon',
    'rust monster', 'sabre-toothed cat', 'tiger', 'tyrannosaurus', 'unicorn', 'vampire bat', 'viper', 'warp panther', 'white ape',
    // White Box
    'beetle giant fire', 'centipede giant', 'fairie dragon', 'hippogriff', 'pegasus', 'rat giant', 'slug giant', 'spider giant', 'stirge', 'worg'
  ],
  brute: [
    'goblin', 'hobgoblin', 'gnoll', 'bugbear', 'ogre', 'troll', 'kobold', 'lizardman', 'harpy', 'minotaur', 'orc', 'cannibal',
    // Cairn Bestiary
    'cyclops', 'ettin', 'fire giant', 'frost giant', 'red cap', 'reptilian', 'root goblin', 'wood troll',
    // White Box
    'giant fire', 'giant frost', 'giant hill', 'giant stone', 'ogre mage'
  ],
  monster: [
    'skeleton', 'zombie', 'ghoul', 'wight', 'mummy', 'shadow', 'vampire', 'lich', 'gargoyle', 'gelatinous cube', 'black pudding', 'hydra',
    'basilisk', 'manticore', 'medusa', 'chimera', 'werewolf', 'thing in the cellar', 'thing in the lake', 'something with too many legs',
    'black dog', 'drowned dead', 'crawler', 'hive drone', 'void beast', 'security droid', 'beast no one can name',
    // Cairn Bestiary
    'air elemental', 'banshee', 'blood elk', 'bone construct', 'bronze construct', 'burrowing horror', 'catoblepas', 'cobblehounds',
    'cockatrice', 'creeping vines', 'crypt guardian', 'devil swine', 'draugr', 'earth elemental', 'estrie', 'eye of terror', 'fire elemental',
    'flesh construct', 'gelatinous ooze', 'ghost', 'golem', 'green slime', 'hellhound', 'ifrit', 'invisible stalker', 'iron construct', 'kraken',
    'lamia', 'mimic', 'mind lasher', 'nightmare', 'purple worm', 'root witch', 'shambling mound', 'water elemental',
    // White Box
    'death knight', 'demon balor', 'demon imp', 'demon succubus', 'demon lemure', 'doppelganger', 'elemental air', 'elemental earth',
    'elemental fire', 'elemental water', 'golem flesh', 'golem glass', 'golem iron', 'golem stone', 'golem wood', 'gorgon', 'grey ooze',
    'hell hound', 'lycanthrope werebear', 'lycanthrope wererat', 'lycanthrope werewolf', 'nightsteed', 'ochre jelly', 'salamander', 'spectre',
    'wraith'
  ]
};

// "3 goblins", "A madman with an axe", "Lycanthrope, Werewolf" -> the kind. explicit: only a name in the lists counts.
window.creatureKind = (name, explicit = false) => {
  const words = s => String(s).toLowerCase().replace(/\bd\d+\s*\(\d+\)/g, ' ').replace(/[^a-z0-9' -]+/g, ' ').trim().split(/\s+/)
    .filter((w, i) => !(i === 0 && /^(a|an|the|some|\d+|d\d+)$/.test(w)));
  // a word as it might be written in the plural
  const forms = w => [w, w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ies$/, 'y'), w.replace(/ves$/, 'f'), w.replace(/ves$/, 'fe'), w.replace(/men$/, 'man')];
  const have = words(name).map(forms);
  let best = null;
  for (const [kind, list] of Object.entries(window.KINDS)) for (const k of list) {
    const kw = words(k);
    if (best && kw.length < best.n) continue;
    for (let i = 0; i + kw.length <= have.length; i++) {
      if (kw.every((w, j) => have[i + j].includes(w)) && (!best || kw.length > best.n)) { best = { kind, n: kw.length }; break; }
    }
  }
  if (best || explicit) return best ? best.kind : '';
  const forms2 = (() => { const w = words(name).join(' '); return [w, w.replace(/s$/, '')]; })();
  const f = window.Brawl && Brawl.findFoe(forms2);
  return f && f.beast ? 'beast' : f && f.monster ? 'monster' : 'people';
};
