/**
 * Island Adventure - Survival Realism Configuration
 * Centralizes organic drying profiles, fuel flammability & moisture formulas,
 * tree stump wood processing outputs, and fire-starting ignition & skill progression.
 */

const SURVIVAL_CONFIG = {
    sim: {
        updateInterval: 0.50 // Periodic simulation step (2 Hz) for drying & campfire burning
    },

    // Organic material drying profiles (natural drying instead of destructive spoilage)
    dryingProfiles: {
        grass: {
            id: 'grass',
            freshItemId: 'grass_bundle',
            dryItemId: 'dry_grass',
            baseDuration: 80,            // Seconds at 100% efficiency in mild weather
            groundEfficiency: 0.25,      // Ground drying is 4x slower than Drying Rack
            dryingRackEfficiency: 1.00
        },
        leaves: {
            id: 'leaves',
            freshItemId: 'fresh_leaves',
            dryItemId: 'dry_leaves',
            baseDuration: 65,
            groundEfficiency: 0.25,
            dryingRackEfficiency: 1.00
        },
        branch: {
            id: 'branch',
            freshItemId: 'fresh_branch',
            dryItemId: 'dry_branch',
            baseDuration: 75,
            groundEfficiency: 0.25,
            dryingRackEfficiency: 1.00
        },
        vine: {
            id: 'vine',
            freshItemId: 'mountain_vine',
            dryItemId: 'dried_vine',
            baseDuration: 95,
            groundEfficiency: 0.22,
            dryingRackEfficiency: 1.00
        },
        raw_wood: {
            id: 'raw_wood',
            freshItemId: 'wood',
            dryItemId: 'dry_wood',
            baseDuration: 150,
            groundEfficiency: 0.20,
            dryingRackEfficiency: 0.85
        },
        debarked_wood: {
            id: 'debarked_wood',
            freshItemId: 'debarked_log',
            dryItemId: 'dry_wood',
            baseDuration: 110,
            groundEfficiency: 0.25,
            dryingRackEfficiency: 1.00
        }
    },

    dryingRack: {
        capacity: 4
    },

    // Fuel properties by item ID with explicit fuelCategory (tinder / kindling / firewood / bark / coal)
    fuelProperties: {
        grass_bundle: { category: 'organic', fuelCategory: 'tinder',   condition: 'fresh', flammability: 0.05, moistureSensitivity: 1.00, ignitionSuitability: 0.05, burnDuration: 4,  heatOutput: 0.10 },
        fresh_leaves: { category: 'organic', fuelCategory: 'tinder',   condition: 'fresh', flammability: 0.05, moistureSensitivity: 1.00, ignitionSuitability: 0.05, burnDuration: 4,  heatOutput: 0.10 },
        dry_grass:    { category: 'fuel',    fuelCategory: 'tinder',   condition: 'dry',   flammability: 0.95, moistureSensitivity: 0.90, ignitionSuitability: 0.95, burnDuration: 14, heatOutput: 0.35 },
        dry_leaves:   { category: 'fuel',    fuelCategory: 'tinder',   condition: 'dry',   flammability: 0.96, moistureSensitivity: 0.92, ignitionSuitability: 0.96, burnDuration: 11, heatOutput: 0.30 },
        fresh_branch: { category: 'organic', fuelCategory: 'kindling', condition: 'fresh', flammability: 0.08, moistureSensitivity: 0.95, ignitionSuitability: 0.06, burnDuration: 6,  heatOutput: 0.12 },
        dry_branch:   { category: 'fuel',    fuelCategory: 'kindling', condition: 'dry',   flammability: 0.88, moistureSensitivity: 0.78, ignitionSuitability: 0.82, burnDuration: 22, heatOutput: 0.55 },
        bark:         { category: 'fuel',    fuelCategory: 'bark',     condition: 'dry',   flammability: 0.80, moistureSensitivity: 0.70, ignitionSuitability: 0.72, burnDuration: 24, heatOutput: 0.55 },
        stick:        { category: 'fuel',    fuelCategory: 'kindling', condition: 'dry',   flammability: 0.74, moistureSensitivity: 0.65, ignitionSuitability: 0.38, burnDuration: 20, heatOutput: 0.50 },
        wood:         { category: 'fuel',    fuelCategory: 'firewood', condition: 'raw',   flammability: 0.38, moistureSensitivity: 0.75, ignitionSuitability: 0.06, burnDuration: 34, heatOutput: 0.62 },
        debarked_log: { category: 'fuel',    fuelCategory: 'firewood', condition: 'raw',   flammability: 0.48, moistureSensitivity: 0.68, ignitionSuitability: 0.10, burnDuration: 40, heatOutput: 0.75 },
        dry_wood:     { category: 'fuel',    fuelCategory: 'firewood', condition: 'dry',   flammability: 0.78, moistureSensitivity: 0.50, ignitionSuitability: 0.22, burnDuration: 54, heatOutput: 1.02 },
        firewood:     { category: 'fuel',    fuelCategory: 'firewood', condition: 'dry',   flammability: 0.85, moistureSensitivity: 0.45, ignitionSuitability: 0.28, burnDuration: 62, heatOutput: 1.15 },
        coal:         { category: 'fuel',    fuelCategory: 'coal',     condition: 'dry',   flammability: 0.65, moistureSensitivity: 0.25, ignitionSuitability: 0.10, burnDuration: 95, heatOutput: 1.35 }
    },

    // Data-driven Material Processing definitions for Tree Stump Woodworking Station
    materialProcesses: [
        {
            id: 'stump_debark',
            name: 'Bóc Vỏ Gỗ',
            station: 'tree_stump',
            accepts: ['wood'],
            requiredTools: ['knife', 'axe', 'sharp_stone', 'stone_scraper'],
            toolHint: 'Cần Dao Đá, Đá Sắc, Dụng Cụ Nạo hoặc Rìu!',
            strikes: 2,
            transformOnStumpTo: 'debarked_log',
            nextStumpState: 'debarked',
            outputs: [{ id: 'bark', count: 2 }]
        },
        {
            id: 'stump_split_firewood',
            name: 'Chẻ Củi & Que',
            station: 'tree_stump',
            accepts: ['wood', 'debarked_log', 'dry_wood'],
            requiredTools: ['axe', 'knife', 'sharp_stone'],
            toolHint: 'Cần Rìu hoặc Đá Sắc để chẻ gỗ!',
            strikes: 3,
            dryBonus: true,
            outputs: [{ id: 'firewood', count: 2 }, { id: 'stick', count: 2 }]
        },
        {
            id: 'stump_shape_handle',
            name: 'Đẽo Cán Gỗ',
            station: 'tree_stump',
            accepts: ['debarked_log', 'dry_wood', 'firewood'],
            requiredTools: ['knife', 'axe', 'sharp_stone'],
            toolHint: 'Cần Dao Đá, Đá Sắc hoặc Rìu để đẽo cán!',
            strikes: 2,
            outputs: [{ id: 'wooden_handle', count: 2 }]
        },
        {
            id: 'stump_shape_shaft',
            name: 'Gọt Thân Giáo',
            station: 'tree_stump',
            accepts: ['debarked_log', 'dry_wood'],
            requiredTools: ['knife', 'axe', 'sharp_stone'],
            toolHint: 'Cần Dao Đá, Đá Sắc hoặc Rìu để gọt thân giáo!',
            strikes: 3,
            dryBonus: true,
            outputs: [{ id: 'wooden_shaft', count: 1 }, { id: 'stick', count: 1 }]
        },
        {
            id: 'stump_shape_support',
            name: 'Đẽo Cọc Chống & Xà Ngang',
            station: 'tree_stump',
            accepts: ['debarked_log', 'dry_wood'],
            requiredTools: ['axe', 'knife', 'sharp_stone'],
            toolHint: 'Cần Rìu hoặc Dao Đá để đẽo cọc & xà!',
            strikes: 3,
            outputs: [{ id: 'wooden_support', count: 2 }, { id: 'wooden_crossbar', count: 1 }]
        },
        {
            id: 'stump_shape_planks',
            name: 'Xẻ Ván Gỗ',
            station: 'tree_stump',
            accepts: ['debarked_log', 'dry_wood'],
            requiredTools: ['axe'],
            toolHint: 'Cần Rìu để xẻ ván gỗ!',
            strikes: 3,
            dryBonus: true,
            outputs: [{ id: 'plank', count: 3 }]
        },
        {
            id: 'stump_shape_sticks',
            name: 'Chẻ Que Gỗ',
            station: 'tree_stump',
            accepts: ['firewood', 'plank'],
            requiredTools: ['knife', 'axe', 'sharp_stone'],
            toolHint: 'Cần Dao Đá, Đá Sắc hoặc Rìu!',
            strikes: 2,
            outputs: [{ id: 'stick', count: 3 }]
        }
    ],

    // Tree Stump tiles (1071, 1072) & wood processing outputs
    stump: {
        tileIds: [1071, 1072],
        debarkStrikes: 2,
        splitStrikes: 3,
        debarkOutputs: [{ id: 'bark', count: 2 }],
        splitOutputs: [{ id: 'firewood', count: 2 }, { id: 'stick', count: 2 }]
    },

    // Campfire unlit tiles (245, 246), ignition & fire_starting skill
    campfire: {
        unlitTileIds: [245, 246],
        maxFuel: 180,
        initialLitFuel: 45,
        lowFuelThreshold: 22,
        baseBurnRatePerSec: 0.85
    },

    fireIgnition: {
        skillId: 'fire_starting',
        baseSuccessChance: 0.05,         // 5% base probability for Level 1 Beginner
        minChance: 0.02,
        maxChance: 0.92,
        requiredStoneCount: 2,           // Two-stone striking tool
        acceptedIgnitionMaterials: ['dry_grass', 'dry_leaves', 'dry_branch', 'bark'],
        xpPerSuccess: 25,
        levelThresholds: [0, 25, 70, 140, 240, 380],
        stageNames: ['Tập Sự', 'Học Việc', 'Quen Tay', 'Thành Thạo', 'Chuyên Gia', 'Bậc Thầy'],
        // Skill bonus added per level above 1 (Lv1: +0%, Lv2: +8%, Lv3: +17%, Lv4: +27%, Lv5: +38%, Lv6: +50%)
        levelBonuses: [0.00, 0.08, 0.17, 0.27, 0.38, 0.50]
    },

    // Multi-face cliff vine harvesting & regrowth
    vine: {
        regrowthDurationSec: 90,         // Time (sec) for the cut bottom segment to regrow
        cutCooldownMs: 650,              // Minimum ms between vine cuts
        minRegrowthTemp: 2,              // Pauses regrowth in freezing temperatures (< 2°C)
        blockedWeathers: ['blizzard'],   // Pauses regrowth during severe blizzards
        yieldPerSegment: 1               // mountain_vine gained per harvested bottom tile
    },

    // Berry Bush logic-only harvesting & regrowth (uses single unchanged sprite tile 1160)
    berryBush: {
        itemId: 'berry',
        minYield: 2,
        maxYield: 3,
        harvestedCooldownSec: 10,        // Harvested -> Regrowing transition
        regrowDurationSec: 240           // Regrowing -> Ripe duration (4 min)
    },

    // Temporary creature spawn toggles (flip to true to re-enable)
    spawns: {
        enableSlime: false,
        enableGoblin: false,
        enableBoss: false
    },

    // Weight & Carry Capacity system (replaces fixed slot limit)
    weight: {
        baseCarryCapacity: 30.0,         // Base max carry weight (kg), extensible via carryCapacityBonus
        defaultItemWeight: 0.4,          // Fallback weight (kg) if an item omits explicit weight
        thresholds: {
            heavy: 0.70,                 // >= 70% carryRatio -> Heavy Load
            overloaded: 1.00             // >= 100% carryRatio -> Overloaded
        },
        states: {
            normal:     { id: 'normal',     label: 'Bình thường', color: '#4ade80', speedMult: 1.00, staminaDrainMult: 1.00, canSprint: true,  canPickup: true  },
            heavy:      { id: 'heavy',      label: 'Nặng',        color: '#facc15', speedMult: 0.76, staminaDrainMult: 1.45, canSprint: false, canPickup: true  },
            overloaded: { id: 'overloaded', label: 'Quá tải',     color: '#f87171', speedMult: 0.45, staminaDrainMult: 2.00, canSprint: false, canPickup: false }
        }
    },

    // Auto-expanding slotless inventory layout (independent of carry capacity)
    inventory: {
        columns: 4,                      // Matches 4-column .ui-bag-grid
        minSlots: 16,                    // Minimum initial slots (4 rows)
        expandBatch: 4,                  // Add 1 full row (4 slots) each expansion
        keepTrailingEmptyRows: 1         // Keep 1 buffer empty row at bottom to avoid UI jitter
    },

    // Configurable input bindings (Mouse Wheel -> Hotbar switching; Keyboard -> Camera Zoom)
    inputBindings: {
        wheelZoomEnabled: false,
        wheelUp: 'hotbar_next',
        wheelDown: 'hotbar_prev',
        wheelDebounceMs: 45,
        wheelMinDelta: 4,
        zoomInKeys: ['Equal', 'NumpadAdd'],
        zoomOutKeys: ['Minus', 'NumpadSubtract'],
        zoomResetKeys: ['Digit0', 'Numpad0'],
        zoomStep: 0.25,
        zoomMin: 1.75,
        zoomMax: 4.0,
        zoomDefault: 2.5
    },

    // Tool Degradation, Component Structure & Maintenance Configuration
    toolMaintenance: {
        overallStates: [
            { id: 'excellent', label: 'Tuyệt hảo', minRatio: 0.90, effMult: 1.00, color: '#4ade80' },
            { id: 'good',      label: 'Tốt',       minRatio: 0.70, effMult: 0.96, color: '#a3e635' },
            { id: 'worn',      label: 'Đã mòn',    minRatio: 0.40, effMult: 0.82, color: '#facc15' },
            { id: 'damaged',   label: 'Hư hại',    minRatio: 0.15, effMult: 0.55, color: '#fb923c' },
            { id: 'critical',  label: 'Nguy kịch', minRatio: 0.01, effMult: 0.28, color: '#f87171' },
            { id: 'broken',    label: 'Hỏng',      minRatio: 0.00, effMult: 0.00, color: '#ef4444' }
        ],
        roleStates: {
            blade: [
                { id: 'sharp',    label: 'Sắc bén',  minRatio: 0.90, color: '#4ade80' },
                { id: 'worn',     label: 'Hơi mòn',  minRatio: 0.70, color: '#a3e635' },
                { id: 'dull',     label: 'Cùn',      minRatio: 0.40, color: '#facc15' },
                { id: 'damaged',  label: 'Sứt mẻ',   minRatio: 0.15, color: '#fb923c' },
                { id: 'critical', label: 'Nứt vỡ',   minRatio: 0.01, color: '#f87171' },
                { id: 'broken',   label: 'Gãy vỡ',   minRatio: 0.00, color: '#ef4444' }
            ],
            handle: [
                { id: 'good',     label: 'Chắc chắn', minRatio: 0.90, color: '#4ade80' },
                { id: 'worn',     label: 'Mòn nhẹ',   minRatio: 0.70, color: '#a3e635' },
                { id: 'cracked',  label: 'Nứt nhẹ',   minRatio: 0.40, color: '#facc15' },
                { id: 'damaged',  label: 'Hư hại',    minRatio: 0.15, color: '#fb923c' },
                { id: 'critical', label: 'Sắp gãy',   minRatio: 0.01, color: '#f87171' },
                { id: 'broken',   label: 'Gãy rời',   minRatio: 0.00, color: '#ef4444' }
            ],
            binding: [
                { id: 'tight',    label: 'Chặt chẽ',  minRatio: 0.90, color: '#4ade80' },
                { id: 'loosened', label: 'Hơi lỏng',  minRatio: 0.70, color: '#a3e635' },
                { id: 'weak',     label: 'Yếu dần',   minRatio: 0.40, color: '#facc15' },
                { id: 'damaged',  label: 'Sờn đứt',   minRatio: 0.15, color: '#fb923c' },
                { id: 'critical', label: 'Sắp bung',  minRatio: 0.01, color: '#f87171' },
                { id: 'broken',   label: 'Đứt rời',   minRatio: 0.00, color: '#ef4444' }
            ]
        },
        // Wear distribution weights per action type
        actionWear: {
            chop:     { actionMult: 1.0, roles: { blade: 1.0, handle: 0.55, binding: 0.40 } },
            mine:     { actionMult: 1.1, roles: { blade: 1.1, handle: 0.60, binding: 0.45 } },
            gather:   { actionMult: 0.7, roles: { blade: 0.85, handle: 0.25, binding: 0.25 } },
            combat:   { actionMult: 1.0, roles: { blade: 0.95, handle: 0.45, binding: 0.35 } },
            woodwork: { actionMult: 0.8, roles: { blade: 0.90, handle: 0.30, binding: 0.25 } },
            ranged:   { actionMult: 0.75, roles: { blade: 0.30, handle: 0.50, binding: 0.90 } },
            block:    { actionMult: 1.1, roles: { blade: 0.90, handle: 0.65, binding: 0.50 } },
            improper: { actionMult: 2.2, roles: { blade: 1.4, handle: 1.1, binding: 0.9 } }
        },
        maxRepairCapDecayPerRepair: 0.04,
        minRepairCap: 0.65,
        wetBindingDecayPerSec: 0.06,
        // Multi-part tool structures (matching actual game recipes)
        blueprints: {
            stone_axe: [
                { key: 'head',    label: 'Đầu Rìu Đá', role: 'blade',   essential: true,  defaultItem: 'stone_axe_head',     accepts: ['finished_axe_head', 'stone_axe_head'], maintainWith: ['small_stone', 'stone'], maxDur: 120 },
                { key: 'handle',  label: 'Cán Gỗ',     role: 'handle',  essential: true,  defaultItem: 'wooden_handle',      accepts: ['wooden_handle', 'stick', 'dry_wood'],  maintainWith: ['bark', 'stick'],        maxDur: 130 },
                { key: 'binding', label: 'Dây Buộc',   role: 'binding', essential: true,  defaultItem: 'braided_grass',      accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'], maintainWith: ['braided_vine_cord', 'braided_grass', 'fiber'], maxDur: 95 }
            ],
            stone_pickaxe: [
                { key: 'head',    label: 'Đầu Cuốc Đá', role: 'blade',   essential: true,  defaultItem: 'stone_pickaxe_head', accepts: ['stone_pickaxe_head'],                  maintainWith: ['small_stone', 'stone'], maxDur: 125 },
                { key: 'handle',  label: 'Cán Gỗ',      role: 'handle',  essential: true,  defaultItem: 'wooden_handle',      accepts: ['wooden_handle', 'stick', 'dry_wood'],  maintainWith: ['bark', 'stick'],        maxDur: 130 },
                { key: 'binding', label: 'Dây Buộc',    role: 'binding', essential: true,  defaultItem: 'braided_grass',      accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'], maintainWith: ['braided_vine_cord', 'braided_grass', 'fiber'], maxDur: 95 }
            ],
            stone_spear: [
                { key: 'tip',     label: 'Mũi Giáo Đá', role: 'blade',   essential: true,  defaultItem: 'stone_spearhead',    accepts: ['finished_spearhead', 'stone_spearhead'], maintainWith: ['small_stone', 'stone'], maxDur: 105 },
                { key: 'shaft',   label: 'Thân Giáo',   role: 'handle',  essential: true,  defaultItem: 'wooden_shaft',       accepts: ['wooden_shaft', 'stick'],                 maintainWith: ['bark', 'stick'],        maxDur: 115 },
                { key: 'binding', label: 'Dây Buộc',    role: 'binding', essential: true,  defaultItem: 'braided_grass',      accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'], maintainWith: ['braided_vine_cord', 'braided_grass', 'fiber'], maxDur: 85 }
            ],
            stone_knife: [
                { key: 'blade',   label: 'Lưỡi Dao Đá', role: 'blade',   essential: true,  defaultItem: 'stone_sword_blade',  accepts: ['finished_blade', 'stone_sword_blade'], maintainWith: ['small_stone', 'stone'], maxDur: 80 },
                { key: 'handle',  label: 'Cán Dao',     role: 'handle',  essential: true,  defaultItem: 'wooden_handle',      accepts: ['wooden_handle', 'stick'],              maintainWith: ['bark', 'stick'],        maxDur: 90 },
                { key: 'binding', label: 'Dây Quấn',    role: 'binding', essential: false, defaultItem: 'braided_grass',      accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'], maintainWith: ['braided_vine_cord', 'braided_grass', 'fiber'], maxDur: 75 }
            ],
            stone_sword: [
                { key: 'blade',   label: 'Lưỡi Kiếm Đá', role: 'blade',   essential: true,  defaultItem: 'stone_sword_blade', accepts: ['finished_blade', 'stone_sword_blade'], maintainWith: ['small_stone', 'stone'], maxDur: 135 },
                { key: 'hilt',    label: 'Chuôi Gỗ',     role: 'handle',  essential: true,  defaultItem: 'wooden_handle',     accepts: ['wooden_handle', 'stick'],              maintainWith: ['bark', 'stick'],        maxDur: 140 },
                { key: 'binding', label: 'Dây Quấn Đốc', role: 'binding', essential: false, defaultItem: 'braided_grass',     accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'], maintainWith: ['braided_vine_cord', 'braided_grass', 'fiber'], maxDur: 100 }
            ],
            wooden_bow: [
                { key: 'stave',   label: 'Thân Cung Gỗ', role: 'handle',  essential: true,  defaultItem: 'stick',             accepts: ['wooden_shaft', 'stick', 'dry_wood'],   maintainWith: ['bark', 'stick'],        maxDur: 100 },
                { key: 'string',  label: 'Dây Cung',     role: 'binding', essential: true,  defaultItem: 'braided_grass',     accepts: ['braided_vine_cord', 'braided_grass', 'fiber'], maintainWith: ['braided_vine_cord', 'braided_grass', 'fiber'], maxDur: 80 }
            ],
            sharp_stone: [
                { key: 'edge',    label: 'Cạnh Đá Sắc',  role: 'blade',   essential: true,  defaultItem: 'sharp_stone',       accepts: ['sharp_stone'],                         maintainWith: ['small_stone', 'stone'], maxDur: 30 }
            ]
        }
    },

    // Shelter Construction Blueprints (Lean-to -> A-Frame -> Small Wooden Hut)
    shelters: {
        blueprints: {
            shelter_leanto: {
                id: 'shelter_leanto',
                name: 'Lều Nghiêng (Lean-to)',
                size: { w: 2, h: 2 },
                interiorRadius: 36,
                baseProtection: { rain: 0.65, wind: 0.35, temp: 0.45 },
                parts: [
                    { key: 'supports', label: 'Cột Chịu Lực', role: 'frame',   defaultItem: 'wooden_support',  accepts: ['wooden_support', 'wooden_frame'], maxDur: 120 },
                    { key: 'beam',     label: 'Thanh Đỡ Ngang', role: 'frame', defaultItem: 'wooden_crossbar', accepts: ['wooden_crossbar', 'wooden_support'], maxDur: 110 },
                    { key: 'binding',  label: 'Liên Kết Dây', role: 'binding', defaultItem: 'braided_grass',   accepts: ['braided_vine_cord', 'braided_grass'], maxDur: 90 },
                    { key: 'roof',     label: 'Mái Che Nghiêng', role: 'roof', defaultItem: 'leaf_bundle',     accepts: ['thatch_panel', 'leaf_bundle'], maxDur: 100 }
                ],
                upgradeTo: 'shelter_aframe',
                upgradeInputs: [
                    { id: 'wooden_frame', count: 1 },
                    { id: 'braided_grass', count: 1 },
                    { id: 'thatch_panel', count: 1 }
                ]
            },
            shelter_aframe: {
                id: 'shelter_aframe',
                name: 'Lều Chữ A (A-Frame)',
                size: { w: 2, h: 2 },
                interiorRadius: 44,
                baseProtection: { rain: 0.85, wind: 0.68, temp: 0.68 },
                parts: [
                    { key: 'frame',    label: 'Khung Chữ A',  role: 'frame',   defaultItem: 'wooden_frame',    accepts: ['wooden_frame', 'wooden_support'], maxDur: 160 },
                    { key: 'beam',     label: 'Xà Đỉnh Ngang', role: 'frame',  defaultItem: 'wooden_crossbar', accepts: ['wooden_crossbar'], maxDur: 145 },
                    { key: 'binding',  label: 'Dây Giằng Khung', role: 'binding', defaultItem: 'braided_vine_cord', accepts: ['braided_vine_cord', 'braided_grass'], maxDur: 125 },
                    { key: 'roof',     label: 'Mái Kín 2 Mái', role: 'roof',   defaultItem: 'thatch_panel',    accepts: ['thatch_panel', 'leaf_bundle'], maxDur: 150 }
                ],
                upgradeTo: 'shelter_hut',
                upgradeInputs: [
                    { id: 'floor_wood', count: 2 },
                    { id: 'wall_wood', count: 2 },
                    { id: 'thatch_panel', count: 1 }
                ]
            },
            shelter_hut: {
                id: 'shelter_hut',
                name: 'Nhà Gỗ Nhỏ (Small Hut)',
                size: { w: 3, h: 2 },
                interiorRadius: 56,
                baseProtection: { rain: 0.96, wind: 0.90, temp: 0.88 },
                parts: [
                    { key: 'foundation', label: 'Nền Móng Gỗ', role: 'frame',  defaultItem: 'floor_wood',     accepts: ['floor_wood', 'plank'], maxDur: 220 },
                    { key: 'frame',      label: 'Khung Cột Gỗ', role: 'frame', defaultItem: 'wooden_frame',   accepts: ['wooden_frame'], maxDur: 210 },
                    { key: 'walls',      label: 'Vách Chắn Gió', role: 'wall', defaultItem: 'wall_wood',      accepts: ['wall_wood', 'thatch_panel'], maxDur: 200 },
                    { key: 'binding',    label: 'Liên Kết Dây', role: 'binding', defaultItem: 'braided_vine_cord', accepts: ['braided_vine_cord', 'braided_grass'], maxDur: 160 },
                    { key: 'roof',       label: 'Mái Nhà Kín', role: 'roof',   defaultItem: 'thatch_panel',   accepts: ['thatch_panel', 'leaf_bundle'], maxDur: 200 }
                ],
                upgradeTo: null,
                upgradeInputs: []
            }
        }
    }
};

window.SURVIVAL_CONFIG = SURVIVAL_CONFIG;
