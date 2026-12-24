// Inkwell's own bestiary for the genres that have no book of monsters behind them. All Inkwell's own numbers and
// words, no outside source. fight.js reads it for Cairn and White Box fights in a Western campaign; Fantasy keeps
// the Cairn Bestiary and White Box (bestiary.js).
//
// grades: how dangerous one is. Rabble, Tough, Pro, Elite are fight.js's PRESETS for HP, Armour, STR, Hit Dice and
//   AC; these add the DEX and WIL each grade fights with under Cairn (WIL is their nerve when morale is checked).
// people: [name, chances of each grade [rabble, tough, pro, elite], weapon, how they fight]. People are not all the
//   same: each one met rolls their grade from these chances (one bandit is a scared kid, the next a killer). The
//   weapon is from arms.js, so its damage is the same as anyone else's with it. Names are matched as whole words,
//   longest first, so "drunk cowhand" comes before "cowhand" and "outlaw boss" before "outlaw".
// beasts: name -> { grade, cairn: [HP, Armour, STR, DEX, WIL, damage, ...notes], wb: [Hit Dice, AC, damage, ...notes],
//   note }. A beast is what it is: its grade never changes. Several damage dice under Cairn: roll all, keep the highest.
(() => {
  const VENOM = { cairn: 'Venom: on critical damage the poison takes hold, and they die within the hour without an antidote.', wb: 'Venom: anyone bitten makes a save or takes d6 more damage.' };
  window.FOES = {
    western: {
      grades: { rabble: { dex: 10, wil: 7 }, tough: { dex: 11, wil: 9 }, pro: { dex: 13, wil: 11 }, elite: { dex: 14, wil: 13 } },
      people: [
        // the road and the range
        ['Bandit', [5, 4, 2, 1], 'Revolver', 'Shoots from cover and runs when the odds turn.'],
        ['Outlaw', [2, 5, 4, 1], 'Revolver', 'Wanted somewhere. Fights hard, because a rope waits if they lose.'],
        ['Outlaw boss', [0, 0, 4, 8], 'Twin revolvers', 'Keeps the gang in line. If the boss falls, the rest lose their nerve.'],
        ['Rustler', [4, 5, 2, 0], 'Revolver', 'A cattle thief, not a killer. Would rather ride off with the herd than shoot it out.'],
        ['Horse thief', [4, 5, 2, 0], 'Revolver', 'Quick in the saddle. Goes for the horses first.'],
        ['Drunk cowhand', [9, 3, 0, 0], 'Bottle, broken', 'Loud and slow. Sobers up fast once blood is spilt.'],
        ['Cowhand', [6, 5, 1, 0], 'Revolver', 'Can ride and rope. Shoots straight enough at a steer.'],
        ['Bounty hunter', [0, 3, 6, 3], 'Winchester', 'Patient. Wants you alive if the poster says so, and dead if it doesn\'t.'],
        ['Gunslinger', [0, 2, 6, 4], 'Revolver', 'Fast on the draw. Picks the most dangerous one of you first.'],
        ['Hired gun', [0, 3, 6, 3], 'Winchester', 'Paid to fight, not to die. Leaves if the pay stops making sense.'],
        ['Drifter', [4, 5, 2, 1], 'Revolver', 'Nobody knows where they came from. Might be nothing, might be trouble.'],
        ['Posse rider', [2, 6, 3, 1], 'Winchester', 'Rides with the law for the day. Brave in a crowd.'],
        ['Cavalry trooper', [1, 6, 4, 1], 'Cavalry carbine', 'Drilled to fight in a line, and holds it.'],
        ['Trapper', [2, 6, 3, 1], 'Long rifle', 'Knows the woods. Shoots from far off and moves after every shot.'],
        ['Hermit with a shotgun', [0, 4, 6, 2], 'Scattergun', 'Has lived alone too long, and will not be moved on.'],
        ['Hermit', [6, 4, 2, 0], 'Long rifle', 'Wants to be left alone. Fights only when cornered.'],
        ['Riverboat gambler', [5, 4, 2, 1], 'Derringer', 'Talks first. Keeps a little gun up a sleeve.'],
        ['Gambler', [5, 4, 2, 1], 'Derringer', 'Talks first. Keeps a little gun up a sleeve.'],
        // the mines
        ['Claim-jumper boss', [0, 1, 6, 3], 'Winchester', 'Holds the claim with guns, not paper. Fights for every foot of it.'],
        ['Claim jumper', [3, 6, 2, 0], 'Revolver', 'Took a claim that wasn\'t theirs, and knows it.'],
        ['Mad prospector', [2, 6, 3, 1], 'Scattergun', 'Sure you are after the gold. Shouts at things nobody else can see.'],
        ['Prospector', [8, 3, 1, 0], 'Hammer', 'Weak from the work and the sun. Begs before they fight.'],
        ['Dynamiter', [0, 2, 6, 4], 'Revolver', 'Carries dynamite. If it goes off near them, everyone close takes a blow.'],
        ['Desperate foreman', [0, 3, 6, 3], 'Coach gun', 'Will lose everything if the mine closes, and fights like it.'],
        ['Foreman', [2, 6, 3, 1], 'Revolver', 'Used to giving orders. Expects the miners to back them.'],
        ['Miner', [7, 4, 1, 0], 'Hammer', 'Strong arms, no wish to die. Backs off if hurt.'],
        // the town (the Trade table's people, fought as themselves)
        ['Marshal', [0, 1, 6, 5], 'Winchester', 'The law for a hundred miles. Calm under fire.'],
        ['Sheriff', [0, 3, 6, 3], 'Revolver', 'Knows every alley in town. Calls on deputies when it turns bad.'],
        ['Deputy', [2, 6, 3, 1], 'Revolver', 'Brave enough with the sheriff close by.'],
        ['Rancher', [3, 6, 2, 1], 'Winchester', 'Defends the land and the herd. Has hands to call on.'],
        ['Barkeep', [6, 4, 1, 0], 'Bottle, whole', 'Keeps the peace in the saloon, mostly by shouting.'],
        ['Blacksmith', [3, 7, 2, 0], 'Hammer', 'Big arms and a heavy hammer. Slow to anger.'],
        ['Rail worker', [6, 5, 1, 0], 'Length of chain', 'Tough from the work. Fights alongside the rest of the gang.'],
        ['Preacher', [8, 3, 1, 0], 'Derringer', 'Prays first. Not as helpless as they look.'],
        ['Doctor', [9, 3, 0, 0], 'Derringer', 'Would rather patch you up than shoot you.']
      ],
      beasts: {
        'Coyote': { grade: 'rabble', cairn: [2, 0, 7, 13, 5, 'd4'], wb: [1, 12, 'd6-1'], note: 'Runs in a pack, bites and backs off. They all run when one of them falls.' },
        'Wolf': { grade: 'tough', cairn: [4, 0, 11, 14, 8, 'd6'], wb: [2, 12, 'd6'], note: 'Hunts in a pack. They circle and go for whoever is left alone.' },
        'Bobcat': { grade: 'rabble', cairn: [3, 0, 8, 15, 7, 'd6'], wb: [1, 13, 'd6-1'], note: 'Small and fast. Fights only when cornered, then all claws.' },
        'Cougar': { grade: 'pro', cairn: [5, 0, 12, 15, 8, 'd6+d6'], wb: [3, 13, 'd6'], note: 'Stalks from rocks or trees and leaps at the back of the neck.' },
        'Black bear': { grade: 'pro', cairn: [6, 0, 14, 12, 6, 'd6+d6'], wb: [4, 12, 'd6'], note: 'Wants your food more than you. Fights hard if there are cubs about.' },
        'Grizzly': { grade: 'elite', cairn: [6, 0, 15, 13, 5, 'd8+d8'], wb: [5, 13, 'd6+1'], note: 'Thick fur and a short temper. Knocks a rider from the saddle in one blow.' },
        'Longhorn bull': { grade: 'pro', cairn: [7, 0, 16, 9, 6, 'd8', 'Charge: running at you, its horns are enhanced (d12).'], wb: [3, 12, 'd6+1', 'Charge: running at you, it does d6+2.'], note: 'Half a ton of temper. Paws the ground before it charges.' },
        'Rattlesnake': { grade: 'tough', cairn: [3, 0, 5, 12, 3, 'd6', VENOM.cairn], wb: [1, 13, 'd6-1', VENOM.wb], note: 'Rattles first. Strikes once, then tries to slip away.' },
        'Water moccasin': { grade: 'tough', cairn: [3, 0, 5, 12, 3, 'd6', VENOM.cairn], wb: [1, 12, 'd6-1', VENOM.wb], note: 'Lies still in the shallows and stands its ground.' },
        'Gila monster': { grade: 'rabble', cairn: [3, 1, 7, 6, 4, 'd4', 'It holds on once it bites. Venom: a STR save or sick and weak for a day.'], wb: [1, 13, 'd6-1', 'Venom: anyone bitten saves or is sick for a day.'], note: 'Slow, and only bites if handled. Hard to shake off.' },
        'Javelina': { grade: 'rabble', cairn: [3, 0, 9, 11, 5, 'd6'], wb: [1, 12, 'd6-1'], note: 'Comes in a herd, sharp tusks and poor eyes. Charges at noise.' },
        'Bat': { grade: 'rabble', cairn: [1, 0, 3, 15, 4, 'd4', 'Flies, and is hard to hit in the dark.'], wb: [0, 13, 'd6-2', 'Flies, and is hard to hit in the dark.'], note: 'Comes in a cloud when the lamp swings.' },
        'Rats': { grade: 'rabble', cairn: [3, 0, 4, 12, 3, 'd4', 'A swarm: weapons are impaired (d4) against it, but fire is enhanced.'], wb: [1, 11, 'd6-1', 'A swarm: fire does double.'], note: 'A swarm out of the old timbers, after food.' }
      }
    }
  };
})();
