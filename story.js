// CYBER M'AID — Story Script, Tea Menu, In-Stage Codec Transmissions & Codex Dossiers
// Tone: Black Lagoon / VA-11 Hall-A deadpan Victorian maid + MGS "The Maid Who Sold The World" intrigue
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});

  const PORTRAITS = {
    maid_calm:       'assets/vn/portrait_maid_calm.png?v=3',
    maid_combat:     'assets/vn/portrait_maid_combat.png?v=3',
    maid_smug:       'assets/vn/portrait_maid_smug.png?v=3',
    maid_damaged:    'assets/vn/portrait_maid_damaged.png?v=3',
    kestrel:         'assets/vn/portrait_kestrel.png?v=3',
    valiant:         'assets/vn/portrait_valiant.png?v=3',
    valiant_cracked: 'assets/vn/portrait_valiant_cracked.png?v=3',
  };

  const BGS = {
    title_keyart:     'assets/vn/title_keyart.jpg?v=3',
    safehouse:        'assets/vn/bg_safehouse.jpg?v=3',
    cg_drop_pod:      'assets/vn/cg_drop_pod.jpg?v=3',
    cg_ending_dawn:   'assets/vn/cg_ending_dawn.jpg?v=3',
    streets_sunset:   'assets/bg_streets_sunset.jpeg?v=3',
    streets_midnight: 'assets/bg_streets_midnight.jpeg?v=3',
    ship_hangar:      'assets/bg_ship_hangar.jpeg?v=3',
    ship_reactor:     'assets/bg_ship_reactor.jpeg?v=3',
    ship_bridge:      'assets/bg_ship_bridge.jpeg?v=3',
  };

  const TEAS = [
    {
      id: 'earl_grey',
      name: 'Neon Earl Grey',
      buff: '+20 Max HP (Next Mission)',
      notes: 'Bergamot, rain-filtered rooftop water, and quiet defiance.',
      maidQuote: 'An extra layer of composure—and twenty extra points of structural integrity, {OPERATOR}.',
    },
    {
      id: 'matcha',
      name: 'Matcha Overclock',
      buff: '-20% Cannon Heat (Next Mission)',
      notes: 'Stone-ground emerald heat-sink blend for trigger-happy sorties.',
      maidQuote: 'Bitter, efficient, and guaranteed to keep the barrel from ruining the drapes.',
    },
    {
      id: 'chamomile',
      name: 'Chamomile Coolant',
      buff: '+15% Charge Speed & +1 Tea Flask',
      notes: 'Soothing floral steam paired with a spare pocket vacuum thermos.',
      maidQuote: 'I packed a second cup. Orbital bombardments make such terrible conversation.',
    },
  ];

  const GALLERY_ITEMS = [
    { id: 'title_keyart',   title: 'Midnight Watch — Sector 09',      src: BGS.title_keyart,   hint: 'Default Unlock' },
    { id: 'bg_safehouse',   title: 'Parlor 09 — Tea & Calibration',   src: BGS.safehouse,      hint: 'Default Unlock' },
    { id: 'cg_drop_pod',    title: 'Room Service at Terminal Velocity', src: BGS.cg_drop_pod,  hint: 'Clear Stage 01' },
    { id: 'cg_ending_dawn', title: 'Dawn After the Midnight Bill',    src: BGS.cg_ending_dawn, hint: 'Finish the Campaign' },
  ];

  const CODEX = [
    {
      id: 'maid',
      title: "M'aid — Unit Designation Classified",
      tag: 'PROTAGONIST',
      text: "The last Victorian-chassis domestic operative still walking Sector 09's skyline. Known in Lower-Street rumors as 'The Maid Who Sold The World' after handing the AETHER grid cipher to AEGIS three years ago. Drinks Earl Grey during artillery strikes and insists on billing property damage as 'deep cleaning.'",
    },
    {
      id: 'operator',
      title: '{OPERATOR} — Parlor 09 Handler',
      tag: 'DISPATCH',
      text: "M'aid's sole trusted dispatch voice on the encrypted pink-headset frequency. Runs Parlor 09's rooftop kettle, diagnostic console, and extraction telemetry. Never asks why a tea parlor needs a 40-kilowatt magenta plasma railgun bolted under the counter.",
    },
    {
      id: 'kestrel',
      title: 'Kestrel — Lower Streets Courier',
      tag: 'ALLY / BROKER',
      text: "A sharp-tongued rooftop runner and signal thief who grew up under AEGIS blackouts after the AETHER handover. Despises M'aid's polite deadpan routine—mostly because it's impossible to tell when she's joking or actually calculating ballistic trajectories.",
    },
    {
      id: 'valiant',
      title: 'Commander Valiant — Dreadnought Pilot',
      tag: 'AEGIS',
      text: "Commanding officer of the orbital dreadnought Valiant and pilot of its heavy obsidian exosuit. Three years ago, he struck the infamous treaty with M'aid. Keeps his armor scorch-marked and his visor sealed, speaking to her like an old creditor expecting an overdue invoice.",
    },
    {
      id: 'aether',
      title: 'Project AETHER & Sector 09',
      tag: 'WORLD',
      text: "An orbital solar-microwave grid feeding neon power to both the gleaming Skyline Decks and the rain-soaked Lower Streets below. Whoever holds the AETHER Master Cipher decides which half of the city keeps the lights on—and which half gets glassed from orbit.",
    },
    {
      id: 'cannon',
      title: 'M-99 "Rose-Quartz" Plasma Cannon',
      tag: 'ARMAMENT',
      text: "Modified anti-bulkhead rail-cannon finished in matte slate to match M'aid's apron. Fires rapid bolts, charged spiral pulses, and cover-piercing Overdrive beams. Overheats if fired recklessly—though M'aid claims the hissing steam works wonders for frothing milk.",
    },
    {
      id: 'log_1',
      title: 'Encrypted Log #01 — "The Invoice"',
      tag: 'DATA LOG',
      text: "Recovered from a Skyline relay box. Timestamp: 3 years prior. A single-line message sent from M'aid's headset to Valiant's private terminal: 'I will surrender the cipher at 00:00. In exchange, hold your orbital battery. Do not unpack the luggage.' Attached file size: 42 MB, labeled TROJAN_POLITE_NOTICE.bin.",
    },
    {
      id: 'log_2',
      title: 'Encrypted Log #02 — "Midnight Rent"',
      tag: 'DATA LOG',
      text: "Recovered above the Lower Streets overpass. An intercepted AEGIS internal memo complaining that grid blackouts were deliberately rerouted around civilian shelters and ramen arcades for 36 straight months. Signed by an anonymous deck officer: 'Stop touching my power table. — V.'",
    },
    {
      id: 'log_3',
      title: 'Encrypted Log #03 — "Last Kettle"',
      tag: 'DATA LOG',
      text: "Recovered from the Valiant Reactor Bridge. A draft resignation order prepared by Commander Valiant three hours before tonight's raid, leaving the reactor override code set to 'EARL_GREY_NO_SUGAR' and an unsigned note: 'If she actually shows up with that cannon, give her a decent fight. She hates boring shifts.'",
    },
  ];

  // Live non-blocking radio lines during gameplay
  const CODECS = {
    s1_start: [
      { portrait: 'maid_calm', speaker: "M'AID", text: "Skyline Deck is unusually noisy tonight, {OPERATOR}. Mind keeping the kettle warm?" },
      { portrait: 'kestrel', speaker: 'KESTREL', text: "Try not to fall off the roofs, maid. AEGIS sent Valkyrie-04 to cut your uplink!" },
    ],
    s1_checkpoint: [
      { portrait: 'maid_smug', speaker: "M'AID", text: "Mid-roof relay tagged. Sunset hits nicely against incoming plasma fire, doesn't it?" },
    ],
    s1_log: [
      { portrait: 'maid_smug', speaker: "M'AID", text: "Oh, my old receipt. I wondered where I left that." },
    ],
    s1_miniboss: [
      { portrait: 'kestrel', speaker: 'KESTREL', text: "Heads up! Elite interceptor Valkyrie-04 just locked the Drop Pod!" },
      { portrait: 'maid_combat', speaker: "M'AID", text: "How rude. Blocking the elevator during evening service. Aim upward and tidy it up." },
    ],
    s1_miniboss_down: [
      { portrait: 'maid_calm', speaker: "M'AID", text: "Scrap cleared. Drop Pod unlocked. Please note I barely singed the hem." },
    ],
    s2_start: [
      { portrait: 'kestrel', speaker: 'KESTREL', text: "Welcome to the Lower Streets. Watch the steam vents—they launch harder than you think." },
      { portrait: 'maid_calm', speaker: "M'AID", text: "How delightfully pedestrian. Tell the locals not to stand under my muzzle flash." },
    ],
    s2_checkpoint: [
      { portrait: 'maid_calm', speaker: "M'AID", text: "Checkpoint logged. Try not to shoot the vending machines unless you want a tea refill." },
    ],
    s2_midnight: [
      { portrait: 'kestrel', speaker: 'KESTREL', text: "Midnight already... the Trojan countdown is live. Move fast!" },
    ],
    s2_log: [
      { portrait: 'kestrel', speaker: 'KESTREL', text: "Wait—you kept power on in the shelters this whole time? Hold on, I'm reading this again..." },
    ],
    s2_miniboss: [
      { portrait: 'kestrel', speaker: 'KESTREL', text: "Big problem at the Orbital Lift—Enforcer Bastion-IX is dropping mortars!" },
      { portrait: 'maid_combat', speaker: "M'AID", text: "Heavy armor on a delicate street corner. Dash through the blasts and crack its seams." },
    ],
    s2_miniboss_down: [
      { portrait: 'maid_smug', speaker: "M'AID", text: "Lift cleared. Dusting the pavement really isn't my specialty, but one makes do." },
    ],
    s3_start: [
      { portrait: 'maid_calm', speaker: "M'AID", text: "Hangar deck secured. Ship interior smells of hydraulic oil and poor management." },
    ],
    s3_corridor: [
      { portrait: 'valiant', speaker: 'VALIANT', text: "Deck Seven cameras see you, M'aid. Your tea gets cold at the top of the lift." },
    ],
    s3_checkpoint: [
      { portrait: 'maid_combat', speaker: "M'AID", text: "Reactor bulkhead ahead. Plasma cells are live—shoot them when armor gathers close." },
    ],
    s3_log: [
      { portrait: 'maid_damaged', speaker: "M'AID", text: "'Give her a decent fight'... You really never did learn to retire gracefully, Valiant." },
    ],
    s3_bridge_wave: [
      { portrait: 'valiant', speaker: 'VALIANT', text: "Bridge sealed. Clear the Vanguard, and let's settle a three-year invoice." },
    ],
    s3_boss_start: [
      { portrait: 'valiant', speaker: 'VALIANT', text: "Dreadnought Valiant online! Show me the beam that cracks my shield!" },
      { portrait: 'maid_combat', speaker: "M'AID", text: "Charged beam ready, {OPERATOR}. Time to break the hex barrier." },
    ],
    s3_boss_p2: [
      { portrait: 'valiant_cracked', speaker: 'VALIANT', text: "Heh... cracked my visor. Good. Launching shoulder pods—dance through this, maid!" },
      { portrait: 'maid_damaged', speaker: "M'AID", text: "Micro-missiles incoming! Shoot them down or Cyber-Dash right through the arc!" },
    ],
  };

  // Full Visual Novel Scenes
  const SCENES = {
    prologue: [
      { bg: 'safehouse', music: 'vn_cozy', left: 'maid_calm', right: 'none' },
      { speaker: "M'AID", text: "Good evening, {OPERATOR}. The water is precisely 94 degrees, the biscuits are dry, and AEGIS radar sweeps are six minutes late." },
      { speaker: "M'AID", left: 'maid_smug', text: "Personally, I prefer punctual threats. Late gunfire ruins the bergamot aroma." },
      { sfx: 'lock', flash: 'cyan', right: 'kestrel', speaker: 'KESTREL', text: "Patching into your ridiculous pink headset, maid. Tell your boss to set down the teacup." },
      { speaker: "M'AID", left: 'maid_calm', text: "An uninvited caller on Parlor 09's private line. Shall I hang up, {OPERATOR}, or let the street urchin catch their breath?" },
      { speaker: 'KESTREL', text: "Laugh it up, 'Maid Who Sold The World.' Three years ago you handed the AETHER cipher straight to Commander Valiant." },
      { speaker: 'KESTREL', text: "Half the Lower Streets still spit when they hear your codename. And guess what just woke up at 23:40?" },
      { speaker: "M'AID", left: 'maid_smug', text: "Ah. My three-year polite notice finally finished unpacking inside their mainframe. Right on schedule." },
      { speaker: 'KESTREL', text: "Wait—you rigged the cipher?! AEGIS gunships just scrambled across the Skyline rooftops to rip out the relay uplink before midnight!" },
      {
        speaker: "M'AID",
        left: 'maid_calm',
        text: "How should I reply to our impatient courier, {OPERATOR}?",
        choices: [
          {
            label: '"Tell Kestrel we only sold the world on a layaway plan."',
            trustDelta: 2,
            flag: 'prologue_layaway',
            nextLines: [
              { speaker: "M'AID", left: 'maid_smug', text: "Consider it a layaway arrangement, Kestrel. Three years of interest, payable tonight in plasma." },
              { speaker: 'KESTREL', text: "...Unbelievable. Fine. You crazy teapot-swinging ghost, I'll guide your drop route." },
            ],
          },
          {
            label: '"Remind Kestrel that housekeeping bills include late fees."',
            trustDelta: 0,
            flag: 'prologue_invoice',
            nextLines: [
              { speaker: "M'AID", left: 'maid_calm', text: "A maiden's work carries steep late fees. AEGIS ignored my invoice for thirty-six months." },
              { speaker: 'KESTREL', text: "You're seriously treating a coup like overdue rent. ...Just don't die on my turf." },
            ],
          },
          {
            label: '"Ask if she wants milk and sugar after the gunships burn."',
            trustDelta: 1,
            flag: 'prologue_tea',
            nextLines: [
              { speaker: "M'AID", left: 'maid_smug', text: "Drop by Parlor 09 once the skylights stop exploding. Milk, sugar, or both?" },
              { speaker: 'KESTREL', text: "Hmph. Save me something strong. Preferably with zero cyanide." },
            ],
          },
        ],
      },
      { speaker: "M'AID", left: 'maid_combat', music: 'vn_tense', sfx: 'dash', text: "Excuse me, {OPERATOR}. I'll switch from porcelain to the M-99 Rose-Quartz. Do hold my saucer." },
      { speaker: "M'AID", text: "Deploying to Sector 09 Rooftops. Target: reach the Drop Pod before AEGIS cuts our clock." },
    ],

    ch1_outro: [
      { cg: 'cg_drop_pod', unlockCG: 'cg_drop_pod', music: 'vn_tense', left: 'none', right: 'none' },
      { speaker: 'SYSTEM', text: "ALERT // ALTITUDE 4,200m // EXTERNAL FLAK TEMPERATURE CRITICAL." },
      { speaker: "M'AID", text: "Oh dear. Reentry rattled the spoon off the saucer. Honestly, AEGIS drop pods have atrocious suspension." },
      { speaker: 'SYSTEM', text: "INCOMING ENCRYPTED HAIL — ORIGIN: ORBITAL DREADNOUGHT VALIANT." },
      { speaker: 'VALIANT', right: 'valiant', left: 'none', text: "I wondered if you'd ever step off that rooftop, M'aid. You flattened Valkyrie-04 in record time." },
      { speaker: "M'AID", left: 'maid_smug', text: "It was blocking the transit hatch, Commander. Good hospitality demands a brisk sweep." },
      { speaker: 'VALIANT', text: "Three years since you sold me AETHER on a rain-soaked dock. Half the city cursed you for it. Why collect tonight?" },
      {
        speaker: "M'AID",
        left: 'maid_calm',
        text: "Commander Valiant is fishing for a motive while we burn through the cloud layer, {OPERATOR}.",
        choices: [
          {
            label: '"Tell him the lease on Sector 09 expired tonight."',
            trustDelta: 1,
            flag: 'ch1_lease',
            nextLines: [
              { speaker: "M'AID", left: 'maid_smug', text: "Your lease expired at midnight, Valiant. Security deposit forfeited due to excessive power armor." },
              { speaker: 'VALIANT', text: "Still dry as old parchment. My street garrisons won't be half as polite." },
            ],
          },
          {
            label: '"Remind him what he promised not to shoot."',
            trustDelta: 2,
            flag: 'ch1_promise',
            nextLines: [
              { speaker: "M'AID", left: 'maid_calm', text: "You kept the orbital cannons off the Lower Streets for three years. Now the rest of the bill falls due." },
              { speaker: 'VALIANT', text: "...Then bring that absurd cannon upstairs. Let's see if you still mean it." },
            ],
          },
          {
            label: '"Stay silent and sip the tea on an open mic."',
            trustDelta: -1,
            flag: 'ch1_silent',
            nextLines: [
              { speaker: "M'AID", left: 'maid_smug', text: "(Politely sips Earl Grey directly beside the pink headset microphone.)" },
              { speaker: 'VALIANT', text: "...Infuriating woman. Enjoy the Lower Streets. Transmission terminated." },
            ],
          },
        ],
      },
      { speaker: 'SYSTEM', right: 'none', left: 'none', sfx: 'explosion', shake: true, text: "IMPACT IMMINENT — TOUCHDOWN IN DOWNTOWN ARCADE." },
    ],

    ch2_intro: [
      { bg: 'streets_sunset', music: 'vn_cozy', left: 'maid_calm', right: 'kestrel' },
      { speaker: 'KESTREL', text: "You actually landed a flaming metal coffin without spilling a drop. I'm disgusted and mildly impressed." },
      { speaker: "M'AID", left: 'maid_smug', text: "The trick is flexing the wrist with the shock absorbers. Good evening in person, Kestrel." },
      { speaker: 'KESTREL', text: "Save the smile. The crowds down here remember the night the sky turned orange and AEGIS rolled in with your access codes." },
      { speaker: 'KESTREL', text: "Before I feed you the Orbital Lift override, tell me straight: did you really leave us down here to rot?" },
      {
        speaker: "M'AID",
        left: 'maid_calm',
        text: "She's staring straight through my glasses, {OPERATOR}. What should I give her?",
        choices: [
          {
            label: '"Admit the cost honestly: it bought three years of breathing room."',
            trustDelta: 2,
            flag: 'ch2_honest',
            nextLines: [
              { speaker: "M'AID", left: 'maid_damaged', text: "I traded our name so AEGIS wouldn't glass this district to ash in sixty seconds. A dirty bargain. Still mine to own." },
              { speaker: 'KESTREL', text: "...You're a terrible liar, maid. Probably because you didn't even try to sound noble." },
            ],
          },
          {
            label: '"Keep the cold professional mask: results speak louder."',
            trustDelta: -1,
            flag: 'ch2_cold',
            nextLines: [
              { speaker: "M'AID", left: 'maid_calm', text: "Whether you forgive me or shoot me afterward makes no difference to the Orbital Lift's lock." },
              { speaker: 'KESTREL', text: "Ice cold. Alright, mercenary. Prove your aim clears the underpass." },
            ],
          },
          {
            label: '"Hand her a wrapped biscuit from the drop pod."',
            trustDelta: 1,
            flag: 'ch2_biscuit',
            nextLines: [
              { speaker: "M'AID", left: 'maid_smug', text: "Shortbread. Survived orbital reentry. Far sturdier than my reputation." },
              { speaker: 'KESTREL', text: "...Ugh, it's still warm. Damn you. Let's get moving." },
            ],
          },
        ],
      },
      { speaker: "M'AID", left: 'maid_combat', music: 'vn_tense', text: "Underpass ahead. Steam vents online, heavy armor deployed. Mind my dust, {OPERATOR}." },
    ],

    ch2_outro: [
      { bg: 'streets_midnight', music: 'vn_tense', left: 'maid_damaged', right: 'kestrel' },
      { speaker: 'KESTREL', text: "Bastion-IX is slag... and my deck just finished parsing the Trojan manifest your cipher dropped at midnight." },
      { speaker: 'KESTREL', text: "Power reroutes. Shelter overrides. Three years of fake patrol reports scrubbing civilians off AEGIS targeting lists..." },
      { speaker: 'KESTREL', text: "You didn't sell the world. You pawned it with a rigged receipt—so you could take it back once nobody was watching the door." },
      { speaker: "M'AID", left: 'maid_calm', text: "A polite maid never advertises how she hides the silverware, Kestrel. It only encourages thieves." },
      { speaker: 'KESTREL', text: "Wait... you even kept a line open to Parlor 09 so you'd never forget where home was. Here—Orbital Lift override code. Live." },
      {
        speaker: "M'AID",
        left: 'maid_smug',
        text: "Kestrel is waiting for a promise before the lift doors seal.",
        choices: [
          {
            label: '"Promise to return the grid keys to the Lower Streets."',
            trustDelta: 2,
            flag: 'ch2_return',
            nextLines: [
              { speaker: "M'AID", left: 'maid_calm', text: "When dawn hits, the AETHER keys come straight to you and the shelters. No more kings in the clouds." },
              { speaker: 'KESTREL', text: "Hah. Don't keep us waiting, 'Maid Who Bought Back The World.'" },
            ],
          },
          {
            label: '"Tell her to brace for a dark night if things go wrong."',
            trustDelta: -1,
            flag: 'ch2_dark',
            nextLines: [
              { speaker: "M'AID", left: 'maid_damaged', text: "If I can't wrestle the cipher free intact, I'll burn the core so nobody holds Sector 09 hostage again." },
              { speaker: 'KESTREL', text: "Hey—that's ruthless even for you! ...Just come back alive, alright?" },
            ],
          },
        ],
      },
      { speaker: "M'AID", left: 'maid_combat', sfx: 'dash', text: "Ascending to Dreadnought Valiant. Hangar airlock approaching, {OPERATOR}. Prepare the victory playlist." },
    ],

    ch3_intro: [
      { bg: 'ship_hangar', music: 'vn_tense', left: 'maid_calm', right: 'none' },
      { speaker: 'SHIP PA', text: "WARNING. UNAUTHORIZED PERSONNEL IN HANGAR BAY ONE. EXTREME LETHALITY ADVISORY." },
      { speaker: "M'AID", left: 'maid_smug', text: "Oh, they wrote 'extreme lethality' just for me. I'm almost touched." },
      { speaker: "M'AID", text: "Let's borrow the ship intercom for one moment, {OPERATOR}." },
      { speaker: "M'AID", left: 'maid_combat', sfx: 'lock', text: "Attention, crew of Dreadnought Valiant. Orbital Housekeeping has arrived for a deep clean. Please step away from your explosives." },
    ],

    ch3_reactor_reveal: [
      { bg: 'ship_reactor', music: 'vn_tense', left: 'maid_damaged', right: 'valiant_cracked' },
      { speaker: 'SYSTEM', sfx: 'lock', flash: 'cyan', text: "COMMAND BRIDGE BULKHEAD — ENCRYPTED HOLO-CHANNEL ESTABLISHED." },
      { speaker: 'VALIANT', text: "You blew through the Hangar, the Corridor, and the Reactor plasma deck without even taking off your glasses." },
      { speaker: "M'AID", left: 'maid_calm', text: "You cracked your visor before we even met on the Bridge, Commander? Standards aboard this ship have slipped." },
      { speaker: 'VALIANT', text: "Shrapnel from your little 'Trojan polite notice.' You're really forcing my hand tonight, aren't you?" },
      { speaker: 'VALIANT', text: "Tell the voice on your headset the whole truth. Three years ago, High Command ordered me to glass Sector 09—every street, every arcade." },
      { speaker: 'VALIANT', text: "I couldn't disobey without being replaced by a butcher. So I made a devil's contract with a maid carrying an oversized plasma cannon." },
      { speaker: "M'AID", left: 'maid_damaged', text: "You swallowed the city under martial law to keep them breathing. And I painted myself a traitor so they'd keep fighting instead of kneeling." },
      { speaker: 'VALIANT', text: "My orders are still locked to the Bridge core. One of us walks out carrying the AETHER master key. Choose what you do with it, M'aid." },
      {
        speaker: "M'AID",
        left: 'maid_combat',
        text: "Final instruction before the Bridge doors open, {OPERATOR}. What are we taking back from him?",
        choices: [
          {
            label: '"Return AETHER to Sector 09 — free of charge."',
            trustDelta: 2,
            flag: 'final_free',
            nextLines: [
              { speaker: "M'AID", left: 'maid_calm', text: "We hand the light back to the people below. Free of charge, with zero masters left on the throne." },
              { speaker: 'VALIANT', text: "Then prove your resolve holds against steel. Come—the Bridge is waiting." },
            ],
          },
          {
            label: '"Purge the AETHER core — nobody owns this world again."',
            trustDelta: -2,
            flag: 'final_burn',
            nextLines: [
              { speaker: "M'AID", left: 'maid_combat', text: "I'm burning the cipher out of existence. If nobody holds the lever, nobody can ever sell the city again." },
              { speaker: 'VALIANT', text: "Cold, drastic... and just like you. Let's settle this under the stars." },
            ],
          },
        ],
      },
    ],

    epilogue_true: [
      { cg: 'cg_ending_dawn', unlockCG: 'cg_ending_dawn', music: 'victory', left: 'none', right: 'none' },
      { speaker: 'SYSTEM', text: "ENDING A // THE MAID WHO BOUGHT BACK THE WORLD" },
      { speaker: "M'AID", text: "Dawn broke six minutes early over Sector 09, {OPERATOR}. Even the sky appreciates a finished shift." },
      { speaker: "M'AID", text: "Valiant's last command unlocked the AETHER relays to Kestrel's network before the Dreadnought went cold. The Lower Streets kept every single light on." },
      { speaker: 'KESTREL', right: 'kestrel', text: "Not bad, maid! Turns out the entire arcade wants to buy you a drink—or ban you from touching their vending machines." },
      { speaker: "M'AID", left: 'maid_smug', text: "I accept both honors graciously. Parlor 09 opens at noon, though the M-99 stays on the wall until the smoke clears." },
      { speaker: 'KESTREL', text: "Heh. See ya around, 'Maid Who Bought Back The World.' Oh, and your handler's kettle is whistling." },
      { speaker: "M'AID", right: 'none', left: 'maid_calm', text: "Another contract complete, {OPERATOR}. Care for a fresh cup of Earl Grey before the afternoon rush?" },
    ],

    epilogue_phantom: [
      { cg: 'cg_ending_dawn', unlockCG: 'cg_ending_dawn', music: 'vn_cozy', left: 'none', right: 'none' },
      { speaker: 'SYSTEM', text: "ENDING B // SERVICE NEVER ENDS" },
      { speaker: "M'AID", text: "The AETHER master cipher is ash, drifting quietly above the clouds. No orbital empire. No lever to pull. Just a city learning to breathe in the dark." },
      { speaker: "M'AID", text: "Backup solar grids flickered alive across the rooftops at dawn. Kestrel says the Lower Streets argue whether I was a savior, a ghost, or a very rude urban legend." },
      { speaker: "M'AID", left: 'maid_smug', text: "I prefer 'freelance specialist.' Legends rarely get tipped properly." },
      { speaker: "M'AID", left: 'maid_calm', text: "The cannon is cooling on the balcony rail, {OPERATOR}. Shall we sweep the tea leaves and wait for the next ring on the pink headset?" },
    ],
  };

  CM.STORY = {
    PORTRAITS,
    BGS,
    TEAS,
    GALLERY_ITEMS,
    CODEX,
    CODECS,
    SCENES,
  };
})(window);
