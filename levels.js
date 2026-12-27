// Stage definitions & builder for all 3 distinct zones (V2 Visual & Layout Overhaul):
// Stage 1: Neon Rooftops | Stage 2: Lower Streets | Stage 3: Orbital Ship Interior + Boss Bridge
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});

  function createStage(stageIndex) {
    if (stageIndex === 0) return buildRooftopStage();
    if (stageIndex === 1) return buildStreetStage();
    return buildShipStage();
  }

  // ===========================================================================
  // STAGE 1: NEON ROOFTOPS (bg_city Morning -> Sunset + seamless tiles_rooftop)
  // ===========================================================================
  function buildRooftopStage() {
    const H = 540;
    const W = 3840;
    const groundY = 446;

    const solids = [
      { x: 0,    y: groundY, w: 672, h: 120, tile: 'roof_deck' },
      { x: 864,  y: 414,     w: 528, h: 150, tile: 'roof_deck' },
      { x: 1584, y: 376,     w: 480, h: 190, tile: 'roof_deck' },
      { x: 2256, y: 430,     w: 576, h: 130, tile: 'roof_deck' },
      { x: 3024, y: 398,     w: 816, h: 165, tile: 'roof_deck' },
    ];

    // Supported jump-through steel catwalks (groundY tells renderer where vertical struts anchor!)
    const oneWays = [
      { x: 240,  y: 334, w: 220, h: 14, style: 'catwalk', supportBottomY: groundY },
      { x: 960,  y: 294, w: 240, h: 14, style: 'catwalk', supportBottomY: 414 },
      { x: 1660, y: 256, w: 260, h: 14, style: 'catwalk', supportBottomY: 376 },
      { x: 2350, y: 310, w: 280, h: 14, style: 'catwalk', supportBottomY: 430 },
      { x: 3180, y: 282, w: 220, h: 14, style: 'catwalk', supportBottomY: 398 },
    ];

    const movingPlatforms = [
      new CM.MovingPlatform({ x: 716,  y: 424, w: 108, rangeX: 34, rangeY: 16, speed: 1.5, setName: 'rooftop', sliceName: 'hover_plat' }),
      new CM.MovingPlatform({ x: 1432, y: 382, w: 108, rangeX: 28, rangeY: 34, speed: 1.7, phase: 1.2, setName: 'rooftop', sliceName: 'hover_plat2' }),
      new CM.MovingPlatform({ x: 2106, y: 394, w: 108, rangeX: 36, rangeY: 22, speed: 1.8, phase: 2.3, setName: 'rooftop', sliceName: 'hover_plat' }),
      new CM.MovingPlatform({ x: 2876, y: 404, w: 108, rangeX: 36, rangeY: 20, speed: 1.9, phase: 0.7, setName: 'rooftop', sliceName: 'hover_plat2' }),
    ];

    const ladders = [
      { x: 254,  y: 334, w: 34, h: 112, setName: 'rooftop', sliceName: 'ladder' },
      { x: 1152, y: 294, w: 34, h: 120, setName: 'rooftop', sliceName: 'ladder' },
      { x: 2582, y: 310, w: 34, h: 120, setName: 'rooftop', sliceName: 'ladder' },
    ];

    const covers = [
      { x: 495,  y: groundY - 36, w: 46, h: 36, setName: 'rooftop', sliceName: 'barricade' },
      { x: 1090, y: 414 - 36,     w: 46, h: 36, setName: 'rooftop', sliceName: 'barricade' },
      { x: 1810, y: 376 - 36,     w: 46, h: 36, setName: 'rooftop', sliceName: 'barricade' },
      { x: 2510, y: 430 - 36,     w: 46, h: 36, setName: 'rooftop', sliceName: 'barricade' },
      { x: 3260, y: 398 - 36,     w: 46, h: 36, setName: 'rooftop', sliceName: 'barricade' },
    ];

    const destructibles = [
      new CM.Destructible({ x: 385,  y: 334,     w: 42, h: 42, setName: 'rooftop', sliceName: 'crate_wood', drop: 'coolant' }),
      new CM.Destructible({ x: 910,  y: 414,     w: 44, h: 44, setName: 'rooftop', sliceName: 'crate_metal', drop: 'hp' }),
      new CM.Destructible({ x: 1715, y: 256,     w: 38, h: 48, setName: 'rooftop', sliceName: 'barrel', explosive: true, drop: 'hp' }),
      new CM.Destructible({ x: 1960, y: 376,     w: 44, h: 44, setName: 'rooftop', sliceName: 'crate_wood', drop: 'coolant' }),
      new CM.Destructible({ x: 2430, y: 310,     w: 44, h: 44, setName: 'rooftop', sliceName: 'crate_metal', drop: 'hp' }),
      new CM.Destructible({ x: 2710, y: 430,     w: 38, h: 48, setName: 'rooftop', sliceName: 'barrel', explosive: true, drop: 'hp' }),
      new CM.Destructible({ x: 3120, y: 398,     w: 44, h: 44, setName: 'rooftop', sliceName: 'crate_wood', drop: 'coolant' }),
    ];

    // Spaced cleanly away from combat silhouettes
    const decor = [
      { set: 'rooftop', slice: 'antenna_l',  x: 34,   y: groundY - 116, w: 92,  h: 116 },
      { set: 'rooftop', slice: 'ac_big',     x: 130,  y: groundY - 72,  w: 102, h: 72 },
      { set: 'rooftop', slice: 'dish_prop',  x: 882,  y: 414 - 52,      w: 52,  h: 52 },
      { set: 'rooftop', slice: 'neon_frame', x: 1275, y: 414 - 110,     w: 94,  h: 110 },
      { set: 'rooftop', slice: 'solar_prop', x: 1600, y: 376 - 52,      w: 56,  h: 52 },
      { set: 'rooftop', slice: 'ac_small',   x: 1895, y: 376 - 50,      w: 92,  h: 50 },
      { set: 'rooftop', slice: 'chimney',    x: 2278, y: 430 - 104,     w: 54,  h: 104 },
      { set: 'rooftop', slice: 'tower',      x: 2762, y: 430 - 122,     w: 50,  h: 122 },
      { set: 'rooftop', slice: 'antenna_m',  x: 3045, y: 398 - 112,     w: 50,  h: 112 },
      { set: 'rooftop', slice: 'neon_frame', x: 3575, y: 398 - 114,     w: 98,  h: 114 },
    ];

    const spawns = [
      { type: 'drone', x: 560,  y: 225, patrolDist: 110 },
      { type: 'light', x: 605,  y: groundY, patrolDist: 65 },
      { type: 'drone', x: 1020, y: 200, patrolDist: 130 },
      { type: 'light', x: 1235, y: 414, patrolDist: 95 },
      { type: 'drone', x: 1470, y: 205, patrolDist: 100 },
      { type: 'light', x: 1735, y: 376, patrolDist: 80 },
      { type: 'light', x: 1845, y: 256, patrolDist: 65 },
      { type: 'drone', x: 2140, y: 215, patrolDist: 120 },
      { type: 'light', x: 2445, y: 430, patrolDist: 95 },
      { type: 'drone', x: 2590, y: 185, patrolDist: 120 },
      { type: 'light', x: 2700, y: 430, patrolDist: 85 },
      { type: 'drone', x: 3250, y: 200, patrolDist: 120 },
      { type: 'light', x: 3375, y: 398, patrolDist: 85 },
    ];

    const checkpoints = [
      new CM.Checkpoint({ x: 1880, y: 376, codecId: 's1_checkpoint' }),
    ];

    const dataLogs = [
      new CM.DataLog({ x: 1785, y: 224, stageIndex: 0, codexId: 'log_1', codecId: 's1_log' }),
    ];

    return {
      index: 0,
      name: 'STAGE 01 — NEON ROOFTOPS',
      subZones: [
        { x: 0,    label: 'SKYLINE DECK // MORNING' },
        { x: 1920, label: 'SOLAR SPIRES // SUNSET' },
      ],
      width: W,
      height: H,
      bounds: { minX: 0, maxX: W },
      spawn: { x: 96, y: groundY },
      goal: { x: 3710, y: 398, w: 64, h: 110, label: 'DROP POD', locked: true },
      bg: { mode: 'band_crossfade', name: 'city', startBand: 0, endBand: 2, transitionX: 1850 },
      tileSet: 'rooftop',
      solids,
      oneWays,
      movingPlatforms,
      ladders,
      covers,
      jumpPads: [],
      destructibles,
      decor,
      spawns,
      checkpoints,
      dataLogs,
      codecEvents: [],
      vnTrigger: null,
      miniBossArena: {
        type: 'valkyrie',
        triggerX: 3240,
        minX: 3020,
        maxX: 3840,
        spawnX: 3600,
        spawnY: 195,
        codecStart: 's1_miniboss',
        codecClear: 's1_miniboss_down',
        active: false,
        cleared: false,
        boss: null,
      },
      bossArena: null,
    };
  }

  // ===========================================================================
  // STAGE 2: LOWER STREETS (Full-Res Sunset -> Midnight + Flat Side-View V2 Tiles!)
  // ===========================================================================
  function buildStreetStage() {
    const H = 540;
    const W = 4080;
    const roadY = 456;

    const solids = [
      { x: 0,    y: roadY, w: 1260, h: 110, tile: 'street_road' },
      { x: 1420, y: roadY, w: 1140, h: 110, tile: 'street_road' },
      { x: 2720, y: roadY, w: 1360, h: 110, tile: 'street_road' },
    ];

    // Supported flat steel-girder overpass platforms (with I-beam columns reaching roadY!)
    const oneWays = [
      { x: 380,  y: 332, w: 280, h: 16, style: 'overpass', supportBottomY: roadY },
      { x: 880,  y: 300, w: 300, h: 16, style: 'overpass', supportBottomY: roadY },
      { x: 1580, y: 320, w: 300, h: 16, style: 'overpass', supportBottomY: roadY },
      { x: 2080, y: 292, w: 300, h: 16, style: 'overpass', supportBottomY: roadY },
      { x: 2880, y: 324, w: 300, h: 16, style: 'overpass', supportBottomY: roadY },
      { x: 3390, y: 302, w: 280, h: 16, style: 'overpass', supportBottomY: roadY },
    ];

    // Anti-grav hover skiffs bridging road utility chasms
    const movingPlatforms = [
      new CM.MovingPlatform({ x: 1288, y: 422, w: 104, rangeX: 16, rangeY: 20, speed: 1.7, setName: 'rooftop', sliceName: 'hover_plat' }),
      new CM.MovingPlatform({ x: 2588, y: 416, w: 104, rangeX: 18, rangeY: 22, speed: 1.9, phase: 1.5, setName: 'rooftop', sliceName: 'hover_plat2' }),
    ];

    // Crisp metal fire-escape ladders mounting up to steel overpasses
    const ladders = [
      { x: 394,  y: 332, w: 32, h: 124, setName: 'streets', sliceName: 'ladder' },
      { x: 1834, y: 320, w: 32, h: 136, setName: 'streets', sliceName: 'ladder' },
      { x: 2896, y: 324, w: 32, h: 132, setName: 'streets', sliceName: 'ladder' },
    ];

    // Flush recessed subway steam grates embedded right into the street slab!
    const jumpPads = [
      { x: 760,  y: roadY - 6, w: 84, h: 12, power: 800, style: 'vent', color: '#dff5ff', pulse: 0 },
      { x: 1965, y: roadY - 6, w: 84, h: 12, power: 825, style: 'vent', color: '#dff5ff', pulse: 0 },
      { x: 3260, y: roadY - 6, w: 84, h: 12, power: 805, style: 'vent', color: '#dff5ff', pulse: 0 },
    ];

    // Spaced-out grounded street tactical cover (Jersey barriers, hazard sawhorses, steel dumpsters)
    const covers = [
      { x: 270,  y: roadY - 38, w: 72, h: 38, setName: 'streets', sliceName: 'concrete_bar' },
      { x: 660,  y: roadY - 48, w: 68, h: 48, setName: 'streets', sliceName: 'dumpster' },
      { x: 1040, y: roadY - 40, w: 56, h: 40, setName: 'streets', sliceName: 'hazard_bar' },
      { x: 1510, y: roadY - 38, w: 72, h: 38, setName: 'streets', sliceName: 'concrete_bar' },
      { x: 2150, y: roadY - 48, w: 68, h: 48, setName: 'streets', sliceName: 'dumpster' },
      { x: 2810, y: roadY - 40, w: 56, h: 40, setName: 'streets', sliceName: 'hazard_bar' },
      { x: 3440, y: roadY - 48, w: 68, h: 48, setName: 'streets', sliceName: 'dumpster' },
    ];

    // Vending machines grounded ON THE SIDEWALK + cargo crates on overpasses!
    const destructibles = [
      new CM.Destructible({ x: 170,  y: roadY, w: 46, h: 64, setName: 'streets', sliceName: 'vend_red', drop: 'hp' }),
      new CM.Destructible({ x: 495,  y: 332,   w: 62, h: 46, setName: 'streets', sliceName: 'boxes', drop: 'coolant' }),
      new CM.Destructible({ x: 1120, y: roadY, w: 46, h: 64, setName: 'streets', sliceName: 'vend_blue', drop: 'coolant' }),
      new CM.Destructible({ x: 1695, y: 320,   w: 62, h: 46, setName: 'streets', sliceName: 'boxes', drop: 'hp' }),
      new CM.Destructible({ x: 2090, y: roadY, w: 46, h: 64, setName: 'streets', sliceName: 'vend_red', drop: 'hp' }),
      new CM.Destructible({ x: 2995, y: 324,   w: 62, h: 46, setName: 'streets', sliceName: 'boxes', drop: 'coolant' }),
      new CM.Destructible({ x: 3560, y: roadY, w: 46, h: 64, setName: 'streets', sliceName: 'vend_blue', drop: 'hp' }),
    ];

    // Clean street-level props (NO miniature pasted storefronts fighting the high-res background!)
    const decor = [
      { set: 'streets', slice: 'lamp_amber', x: 64,   y: roadY - 134, w: 56,  h: 134 },
      { set: 'streets', slice: 'guardrail',  x: 420,  y: roadY - 56,  w: 140, h: 56 },
      { set: 'streets', slice: 'traffic_lt', x: 855,  y: roadY - 138, w: 72,  h: 138 },
      { set: 'streets', slice: 'lamp_amber', x: 1190, y: roadY - 134, w: 56,  h: 134 },
      { set: 'streets', slice: 'lamp_cyan',  x: 1445, y: roadY - 134, w: 56,  h: 134 },
      { set: 'streets', slice: 'holo_sign',  x: 1895, y: roadY - 126, w: 62,  h: 126 },
      { set: 'streets', slice: 'guardrail',  x: 2245, y: roadY - 56,  w: 140, h: 56 },
      { set: 'streets', slice: 'lamp_cyan',  x: 2475, y: roadY - 134, w: 56,  h: 134 },
      { set: 'streets', slice: 'lamp_cyan',  x: 2745, y: roadY - 134, w: 56,  h: 134 },
      { set: 'streets', slice: 'traffic_lt', x: 3345, y: roadY - 138, w: 72,  h: 138 },
      { set: 'streets', slice: 'holo_sign',  x: 3785, y: roadY - 126, w: 62,  h: 126 },
    ];

    // Cleanly positioned enemies (no awkward clipping over barriers)
    const spawns = [
      { type: 'light', x: 545,  y: roadY, patrolDist: 85 },
      { type: 'drone', x: 710,  y: 200,   patrolDist: 115 },
      { type: 'light', x: 965,  y: roadY, patrolDist: 80 },
      { type: 'heavy', x: 1185, y: roadY, patrolDist: 75 },
      { type: 'light', x: 1650, y: roadY, patrolDist: 95 },
      { type: 'light', x: 1735, y: 320,   patrolDist: 75 },
      { type: 'drone', x: 1935, y: 185,   patrolDist: 120 },
      { type: 'heavy', x: 2320, y: roadY, patrolDist: 90 },
      { type: 'drone', x: 2470, y: 220,   patrolDist: 120 },
      { type: 'light', x: 2980, y: roadY, patrolDist: 95 },
      { type: 'light', x: 3045, y: 324,   patrolDist: 80 },
      { type: 'heavy', x: 3330, y: roadY, patrolDist: 80 },
      { type: 'drone', x: 3580, y: 190,   patrolDist: 130 },
      { type: 'light', x: 3845, y: roadY, patrolDist: 75 },
    ];

    const checkpoints = [
      new CM.Checkpoint({ x: 2010, y: roadY, codecId: 's2_checkpoint' }),
    ];

    const dataLogs = [
      new CM.DataLog({ x: 2225, y: 258, stageIndex: 1, codexId: 'log_2', codecId: 's2_log' }),
    ];

    return {
      index: 1,
      name: 'STAGE 02 — LOWER STREETS',
      subZones: [
        { x: 0,    label: 'DOWNTOWN ARCADE // SUNSET' },
        { x: 2040, label: 'NEON UNDERPASS // MIDNIGHT' },
      ],
      width: W,
      height: H,
      bounds: { minX: 0, maxX: W },
      spawn: { x: 86, y: roadY },
      goal: { x: 3945, y: roadY, w: 68, h: 116, label: 'ORBITAL LIFT', locked: true },
      bg: {
        mode: 'dual_fullres',
        first: 'streets_sunset',
        second: 'streets_midnight',
        transitionX: 2040,
      },
      tileSet: 'streets',
      solids,
      oneWays,
      movingPlatforms,
      ladders,
      covers,
      jumpPads,
      destructibles,
      decor,
      spawns,
      checkpoints,
      dataLogs,
      codecEvents: [
        { x: 2150, codecId: 's2_midnight', triggered: false },
      ],
      vnTrigger: null,
      miniBossArena: {
        type: 'bastion',
        triggerX: 3360,
        minX: 3160,
        maxX: 4080,
        spawnX: 3780,
        spawnY: roadY,
        codecStart: 's2_miniboss',
        codecClear: 's2_miniboss_down',
        active: false,
        cleared: false,
        boss: null,
      },
      bossArena: null,
    };
  }

  // ===========================================================================
  // STAGE 3: ORBITAL SHIP INTERIOR (Structurally Grounded + Full-Res Reactor & Bridge!)
  // ===========================================================================
  function buildShipStage() {
    const H = 540;
    const W = 4560;
    const deckY = 462;

    const solids = [
      // Hangar Bay & Main Corridor continuous armored steel decks
      { x: 0,    y: deckY, w: 2380, h: 90, tile: 'ship_deck', leftPit: false, rightPit: true },
      // Reactor Core central armored island (flanked by open glowing reactor chasms!)
      { x: 2590, y: deckY, w: 500,  h: 90, tile: 'ship_deck', leftPit: true,  rightPit: true },
      // Command Bridge Arena deck (3300 .. 4560)
      { x: 3300, y: deckY, w: 1260, h: 90, tile: 'ship_deck', leftPit: true,  rightPit: false },
    ];

    // Structurally grounded elevated decks:
    // - 'ship_catwalk' draws armored vertical steel pillars straight down to deckY!
    // - 'energy_bridge' is anchored cleanly between two floor-to-deck steel stanchions!
    // - 'hover_deck_static' uses the self-contained anti-grav thruster deck (for Command Bridge!)
    const oneWays = [
      { x: 260,  y: 342, w: 230, h: 16, style: 'ship_catwalk', supportBottomY: deckY },
      { x: 660,  y: 300, w: 220, h: 16, style: 'ship_catwalk', supportBottomY: deckY },
      { x: 1180, y: 336, w: 250, h: 16, style: 'ship_catwalk', supportBottomY: deckY },
      { x: 1660, y: 312, w: 270, h: 16, style: 'energy_bridge', supportBottomY: deckY },
      { x: 2040, y: 346, w: 240, h: 16, style: 'ship_catwalk', supportBottomY: deckY },
      { x: 2700, y: 316, w: 280, h: 16, style: 'energy_bridge', supportBottomY: deckY },
      // Command Bridge Boss Arena: two sleek self-contained anti-grav thruster decks!
      { x: 3710, y: 336, w: 160, h: 16, style: 'hover_deck_static' },
      { x: 4210, y: 336, w: 160, h: 16, style: 'hover_deck_static' },
    ];

    // Moving anti-grav hover decks spanning Reactor Core glowing plasma shafts!
    const movingPlatforms = [
      new CM.MovingPlatform({ x: 2434, y: 424, w: 114, rangeX: 20, rangeY: 30, speed: 1.7, setName: 'ship', sliceName: 'hover_deck' }),
      new CM.MovingPlatform({ x: 3142, y: 422, w: 114, rangeX: 20, rangeY: 26, speed: 1.9, phase: 1.4, setName: 'ship', sliceName: 'hover_deck' }),
    ];

    const ladders = [
      { x: 278,  y: 342, w: 30, h: 120, setName: 'ship', sliceName: 'ladder' },
      { x: 1196, y: 336, w: 30, h: 126, setName: 'ship', sliceName: 'ladder' },
    ];

    // Flush glowing cyan deck booster pads
    const jumpPads = [
      { x: 565,  y: deckY - 12, w: 72, h: 14, power: 785, style: 'ship_pad', color: '#48e5ff', pulse: 0 },
      { x: 1555, y: deckY - 12, w: 72, h: 14, power: 785, style: 'ship_pad', color: '#48e5ff', pulse: 0 },
      { x: 2620, y: deckY - 12, w: 72, h: 14, power: 795, style: 'ship_pad', color: '#48e5ff', pulse: 0 },
      { x: 4004, y: deckY - 12, w: 72, h: 14, power: 760, style: 'ship_pad', color: '#48e5ff', pulse: 0 },
    ];

    // Armored cover crates seated cleanly on steel decks
    const covers = [
      { x: 445,  y: deckY - 40, w: 62, h: 40, setName: 'ship', sliceName: 'crate_steel' },
      { x: 1320, y: deckY - 38, w: 62, h: 38, setName: 'ship', sliceName: 'crate_hazard' },
      { x: 1930, y: deckY - 40, w: 62, h: 40, setName: 'ship', sliceName: 'crate_steel' },
      { x: 2820, y: deckY - 38, w: 62, h: 38, setName: 'ship', sliceName: 'crate_hazard' },
    ];

    // Explosive cyan plasma cells & supply crates placed ONLY on solid steel decks/catwalks!
    const destructibles = [
      new CM.Destructible({ x: 755,  y: 300,   w: 36, h: 50, setName: 'ship', sliceName: 'energy_cell', explosive: true, drop: 'coolant' }),
      new CM.Destructible({ x: 1410, y: deckY, w: 36, h: 50, setName: 'ship', sliceName: 'energy_cell', explosive: true, drop: 'hp' }),
      new CM.Destructible({ x: 2140, y: 346,   w: 54, h: 38, setName: 'ship', sliceName: 'crate_hazard', drop: 'hp' }),
      new CM.Destructible({ x: 2270, y: deckY, w: 36, h: 50, setName: 'ship', sliceName: 'energy_cell', explosive: true, drop: 'coolant' }),
      new CM.Destructible({ x: 2955, y: deckY, w: 36, h: 50, setName: 'ship', sliceName: 'energy_cell', explosive: true, drop: 'hp' }),
      new CM.Destructible({ x: 3420, y: deckY, w: 54, h: 38, setName: 'ship', sliceName: 'crate_steel', drop: 'hp' }),
      new CM.Destructible({ x: 3485, y: deckY, w: 54, h: 38, setName: 'ship', sliceName: 'crate_hazard', drop: 'coolant' }),
    ];

    // Grounded architectural framing ONLY (zero floating fans, zero miniature standalone doors!)
    const decor = [
      { set: 'ship', slice: 'console_r', x: 165,  y: deckY - 66, w: 70,  h: 66 },
      { set: 'ship', slice: 'gantry',    x: 40,   y: 0,          w: 240, h: 64 },
      { set: 'ship', slice: 'gantry',    x: 680,  y: 0,          w: 240, h: 64 },
      // Full-height bulkhead transition pillar between Hangar & Corridor
      { set: 'ship', slice: 'pillar',    x: 1010, y: 0,          w: 76,  h: deckY },
      { set: 'ship', slice: 'gantry',    x: 1340, y: 0,          w: 260, h: 64 },
      { set: 'ship', slice: 'cryo_pod',  x: 1710, y: deckY - 82, w: 42,  h: 82 },
      { set: 'ship', slice: 'lockers',   x: 1765, y: deckY - 88, w: 76,  h: 88 },
      // Full-height bulkhead transition pillar into Reactor Core
      { set: 'ship', slice: 'pillar',    x: 2304, y: 0,          w: 76,  h: deckY },
      { set: 'ship', slice: 'conduit',   x: 2600, y: 0,          w: 32,  h: deckY },
      { set: 'ship', slice: 'conduit',   x: 3046, y: 0,          w: 32,  h: deckY },
      // Full-height bulkhead transition pillar into Command Bridge
      { set: 'ship', slice: 'pillar',    x: 3320, y: 0,          w: 76,  h: deckY },
    ];

    const spawns = [
      { type: 'drone', x: 540,  y: 205,   patrolDist: 110 },
      { type: 'light', x: 740,  y: deckY, patrolDist: 95 },
      { type: 'light', x: 1265, y: deckY, patrolDist: 105 },
      { type: 'heavy', x: 1475, y: deckY, patrolDist: 80 },
      { type: 'drone', x: 1770, y: 185,   patrolDist: 120 },
      { type: 'light', x: 2010, y: deckY, patrolDist: 95 },
      { type: 'heavy', x: 2210, y: deckY, patrolDist: 80 },
      { type: 'drone', x: 2790, y: 190,   patrolDist: 120 },
      { type: 'light', x: 2910, y: deckY, patrolDist: 85 },
    ];

    // High-contrast room-by-room backgrounds!
    const roomZones = [
      { minX: 0,    maxX: 1050, bg: 'ship_hangar',   fixed: false, label: 'HANGAR BAY' },
      { minX: 1050, maxX: 2340, bg: 'ship_corridor', fixed: false, label: 'MAIN CORRIDOR' },
      { minX: 2340, maxX: 3360, bg: 'ship_reactor',  fixed: false, label: 'REACTOR CORE' },
      { minX: 3360, maxX: W,    bg: 'ship_bridge',   fixed: true,  label: 'COMMAND BRIDGE' },
    ];

    const checkpoints = [
      new CM.Checkpoint({ x: 2230, y: deckY, codecId: 's3_checkpoint' }),
    ];

    const dataLogs = [
      new CM.DataLog({ x: 2835, y: 282, stageIndex: 2, codexId: 'log_3', codecId: 's3_log' }),
    ];

    return {
      index: 2,
      name: 'STAGE 03 — ORBITAL SHIP INTERIOR',
      subZones: roomZones.map((r) => ({ x: r.minX, label: r.label })),
      width: W,
      height: H,
      bounds: { minX: 0, maxX: W },
      spawn: { x: 96, y: deckY },
      goal: null,
      bg: { mode: 'ship_rooms', roomZones },
      tileSet: 'ship',
      solids,
      oneWays,
      movingPlatforms,
      ladders,
      covers,
      jumpPads,
      destructibles,
      decor,
      spawns,
      checkpoints,
      dataLogs,
      codecEvents: [
        { x: 1120, codecId: 's3_corridor', triggered: false },
      ],
      vnTrigger: {
        x: 3340,
        sceneId: 'ch3_reactor_reveal',
        triggered: false,
      },
      miniBossArena: null,
      bossArena: {
        triggerX: 3680,
        minX: 3560,
        maxX: 4520,
        floorY: deckY,
        active: false,
        wave: 0,
        boss: null,
      },
    };
  }

  CM.createStage = createStage;
  CM.STAGE_COUNT = 3;
})(window);
