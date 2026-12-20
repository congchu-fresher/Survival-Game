/**
 * Island Adventure - Crafting & Knapping Recipes
 */

// Công thức chỉ chế tạo được khi tương tác với Đá lớn
// MỌI sản phẩm Knapping chỉ là bộ phận bán thành phẩm (knapped_component), không dùng trực tiếp được.
const ROCK_RECIPES = [
    {
        id: 'stone_axe_head',
        name: 'Đầu Rìu Đá (Bán TP)',
        stoneCost: 1,
        result: { id: 'stone_axe_head', count: 1 },
        blueprint: [
            [0, 0, 1, 1, 1, 1, 0, 0],
            [0, 1, 1, 1, 1, 1, 0, 0],
            [1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [0, 0, 0, 0, 0, 1, 1, 0]
        ]
    },
    {
        id: 'stone_pickaxe_head',
        name: 'Đầu Cuốc Đá (Bán TP)',
        stoneCost: 1,
        result: { id: 'stone_pickaxe_head', count: 1 },
        blueprint: [
            [0, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [0, 0, 0, 0, 1, 1, 1, 1],
            [0, 0, 0, 0, 0, 1, 1, 1],
            [0, 0, 0, 0, 0, 0, 1, 1],
            [0, 0, 0, 0, 0, 0, 1, 1],
            [0, 0, 0, 0, 0, 0, 1, 1],
            [0, 0, 0, 0, 0, 0, 1, 0]
        ]
    },
    {
        id: 'stone_sword_blade',
        name: 'Lưỡi Đá Ghè (Bán TP)',
        stoneCost: 1,
        result: { id: 'stone_sword_blade', count: 1 },
        blueprint: [
            [0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 1, 1, 0],
            [0, 0, 0, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 0, 0],
            [1, 1, 1, 1, 1, 1, 0, 0],
            [1, 1, 1, 1, 1, 0, 0, 0],
            [0, 1, 1, 1, 1, 0, 0, 0],
            [0, 0, 1, 1, 0, 0, 0, 0]
        ]
    },
    {
        id: 'stone_spearhead',
        name: 'Mũi Giáo Đá (Bán TP)',
        stoneCost: 1,
        result: { id: 'stone_spearhead', count: 1 },
        blueprint: [
            [0, 0, 0, 1, 1, 0, 0, 0],
            [0, 0, 1, 1, 1, 1, 0, 0],
            [0, 0, 1, 1, 1, 1, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 1, 1, 1, 1, 0, 0],
            [0, 0, 0, 1, 1, 0, 0, 0],
            [0, 0, 0, 1, 1, 0, 0, 0]
        ]
    },
    {
        id: 'stone_scraper',
        name: 'Đá Nạo (Bán TP)',
        stoneCost: 1,
        result: { id: 'stone_scraper', count: 1 },
        blueprint: [
            [0, 0, 1, 1, 1, 1, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 1, 1, 1, 1, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0]
        ]
    }
];

const RECIPES = [
    { id: 'craft_planks', name: 'Planks (x4)', category: 'Building', inputs: [{ id: 'wood', count: 1 }], output: { id: 'plank', count: 4 } },
    { id: 'craft_sticks', name: 'Sticks (x4)', category: 'Tools', inputs: [{ id: 'plank', count: 2 }], output: { id: 'stick', count: 4 } },
    { id: 'craft_torch', name: 'Torches (x4)', category: 'Building', inputs: [{ id: 'stick', count: 1 }, { id: 'coal', count: 1 }], output: { id: 'torch', count: 4 } },
    { id: 'craft_campfire', name: 'Campfire', category: 'Building', inputs: [{ id: 'wood', count: 3 }, { id: 'stone', count: 3 }, { id: 'coal', count: 1 }], output: { id: 'campfire', count: 1 } },
    { id: 'craft_floor', name: 'Wood Bridge/Floor (x2)', category: 'Building', inputs: [{ id: 'plank', count: 2 }], output: { id: 'floor_wood', count: 2 } },
    { id: 'craft_wall', name: 'Wooden Wall (x2)', category: 'Building', inputs: [{ id: 'plank', count: 3 }], output: { id: 'wall_wood', count: 2 } },
    { id: 'craft_fence', name: 'Wooden Fence (x2)', category: 'Building', inputs: [{ id: 'plank', count: 2 }, { id: 'stick', count: 2 }], output: { id: 'fence_wood', count: 2 } },
    { id: 'craft_chest', name: 'Storage Chest', category: 'Building', inputs: [{ id: 'plank', count: 8 }], output: { id: 'chest', count: 1 } },
    { id: 'craft_drying_rack', name: 'Cọc Phơi', category: 'Building', inputs: [{ id: 'stick', count: 3 }], output: { id: 'drying_rack', count: 1 } },

    { id: 'craft_wooden_pickaxe', name: 'Wooden Pickaxe', category: 'Tools', inputs: [{ id: 'plank', count: 3 }, { id: 'stick', count: 2 }], output: { id: 'wooden_pickaxe', count: 1 } },
    { id: 'craft_iron_pickaxe', name: 'Iron Pickaxe', category: 'Tools', inputs: [{ id: 'iron_ingot', count: 3 }, { id: 'stick', count: 2 }], output: { id: 'iron_pickaxe', count: 1 } },
    { id: 'craft_wooden_axe', name: 'Wooden Axe', category: 'Tools', inputs: [{ id: 'plank', count: 3 }, { id: 'stick', count: 2 }], output: { id: 'wooden_axe', count: 1 } },
    { id: 'craft_iron_axe', name: 'Iron Axe', category: 'Tools', inputs: [{ id: 'iron_ingot', count: 3 }, { id: 'stick', count: 2 }], output: { id: 'iron_axe', count: 1 } },

    { id: 'craft_wooden_sword', name: 'Wooden Sword', category: 'Combat', inputs: [{ id: 'plank', count: 2 }, { id: 'stick', count: 1 }], output: { id: 'wooden_sword', count: 1 } },
    { id: 'craft_iron_sword', name: 'Iron Broadsword', category: 'Combat', inputs: [{ id: 'iron_ingot', count: 2 }, { id: 'stick', count: 1 }], output: { id: 'iron_sword', count: 1 } },
    { id: 'craft_wooden_bow', name: 'Hunter Bow (Ranged)', category: 'Combat', inputs: [{ id: 'stick', count: 3 }, { id: 'fiber', count: 3 }], output: { id: 'wooden_bow', count: 1 } },
    { id: 'craft_flintlock_pistol', name: 'Flintlock Pistol (Ranged)', category: 'Combat', inputs: [{ id: 'iron_ingot', count: 3 }, { id: 'plank', count: 1 }, { id: 'coal', count: 2 }], output: { id: 'flintlock_pistol', count: 1 } },
    { id: 'craft_wooden_shield', name: 'Wooden Shield', category: 'Combat', inputs: [{ id: 'plank', count: 4 }, { id: 'fiber', count: 2 }], output: { id: 'wooden_shield', count: 1 } },
    { id: 'craft_iron_shield', name: 'Iron Shield', category: 'Combat', inputs: [{ id: 'iron_ingot', count: 4 }, { id: 'plank', count: 2 }], output: { id: 'iron_shield', count: 1 } },

    { id: 'craft_potion_hp', name: 'Health Elixir', category: 'Survival', inputs: [{ id: 'berry', count: 3 }, { id: 'fiber', count: 2 }], output: { id: 'potion_hp', count: 1 } },
    { id: 'cook_meat', name: 'Cooked Steak', category: 'Survival', inputs: [{ id: 'raw_meat', count: 1 }, { id: 'coal', count: 1 }], output: { id: 'cooked_meat', count: 1 } },
    { id: 'craft_bomb', name: 'Island Bomb', category: 'Combat', inputs: [{ id: 'coal', count: 2 }, { id: 'stone', count: 2 }, { id: 'fiber', count: 1 }], output: { id: 'bomb', count: 1 } },
    { id: 'smelt_iron', name: 'Smelt Iron Ingot', category: 'Tools', inputs: [{ id: 'iron_ore', count: 1 }, { id: 'coal', count: 1 }], output: { id: 'iron_ingot', count: 1 } },
    { id: 'craft_braided_grass', name: 'Bện Dây Cỏ Khô (Xưởng)', category: 'Survival', workspaceRecipeId: 'braid_grass_cord', inputs: [{ id: 'dry_grass', count: 2 }], output: { id: 'braided_grass', count: 1 } },
    { id: 'ws_vine_fiber', name: 'Tước Sợi Dây Leo (Xưởng)', category: 'Survival', workspaceRecipeId: 'process_vine_fiber', inputs: [{ id: 'dried_vine', count: 1 }], output: { id: 'vine_fiber', count: 2 } },
    { id: 'ws_braid_vine_cord', name: 'Bện Dây Thừng Leo (Xưởng)', category: 'Survival', workspaceRecipeId: 'braid_vine_cord', inputs: [{ id: 'vine_fiber', count: 2 }], output: { id: 'braided_vine_cord', count: 1 } },
    { id: 'ws_leaf_bundle', name: 'Bó Lá Lợp Mái (Xưởng)', category: 'Building', workspaceRecipeId: 'bundle_dry_leaves', inputs: [{ id: 'dry_leaves', count: 3 }, { id: 'braided_grass', count: 1 }], output: { id: 'leaf_bundle', count: 1 } },
    { id: 'ws_thatch_panel', name: 'Tấm Vách / Mái Cỏ (Xưởng)', category: 'Building', workspaceRecipeId: 'thatch_panel', inputs: [{ id: 'dry_grass', count: 3 }, { id: 'braided_grass', count: 1 }], output: { id: 'thatch_panel', count: 1 } },
    { id: 'ws_wooden_frame', name: 'Khung Gỗ Chịu Lực (Xưởng)', category: 'Building', workspaceRecipeId: 'wooden_frame', inputs: [{ id: 'wooden_support', count: 2 }, { id: 'wooden_crossbar', count: 1 }, { id: 'braided_grass', count: 1 }], output: { id: 'wooden_frame', count: 1 } },
    { id: 'ws_break_stone', name: 'Đập Tách Đá Thô (Xưởng)', category: 'Tools', workspaceRecipeId: 'break_stone', inputs: [{ id: 'stone', count: 2 }], output: { id: 'small_stone', count: 2 } },
    { id: 'ws_finish_axe_head', name: 'Mài Sắc Đầu Rìu Đá (Xưởng)', category: 'Tools', workspaceRecipeId: 'finish_axe_head', inputs: [{ id: 'stone_axe_head', count: 1 }, { id: 'small_stone', count: 1 }], output: { id: 'finished_axe_head', count: 1 } },
    { id: 'ws_finish_blade', name: 'Mài Sắc Lưỡi Đá (Xưởng)', category: 'Tools', workspaceRecipeId: 'finish_blade', inputs: [{ id: 'stone_sword_blade', count: 1 }, { id: 'small_stone', count: 1 }], output: { id: 'finished_blade', count: 1 } },
    { id: 'ws_finish_spearhead', name: 'Mài Sắc Mũi Giáo Đá (Xưởng)', category: 'Tools', workspaceRecipeId: 'finish_spearhead', inputs: [{ id: 'stone_spearhead', count: 1 }, { id: 'small_stone', count: 1 }], output: { id: 'finished_spearhead', count: 1 } },
    { id: 'craft_stone_axe', name: 'Rìu Đá (Lắp Ráp)', category: 'Tools', workspaceRecipeId: 'stone_axe', inputs: [{ id: 'stone_axe_head', count: 1 }, { id: 'wooden_handle', count: 1 }, { id: 'braided_grass', count: 1 }], output: { id: 'stone_axe', count: 1 } },
    { id: 'craft_stone_pickaxe', name: 'Cuốc Đá (Lắp Ráp)', category: 'Tools', workspaceRecipeId: 'stone_pickaxe', inputs: [{ id: 'stone_pickaxe_head', count: 1 }, { id: 'wooden_handle', count: 1 }, { id: 'braided_grass', count: 1 }], output: { id: 'stone_pickaxe', count: 1 } },
    { id: 'craft_stone_knife', name: 'Dao Đá (Lắp Ráp)', category: 'Tools', workspaceRecipeId: 'stone_knife', inputs: [{ id: 'stone_sword_blade', count: 1 }, { id: 'wooden_handle', count: 1 }, { id: 'braided_grass', count: 1 }], output: { id: 'stone_knife', count: 1 } },
    { id: 'craft_stone_spear', name: 'Giáo Đá (Lắp Ráp)', category: 'Combat', workspaceRecipeId: 'stone_spear', inputs: [{ id: 'stone_spearhead', count: 1 }, { id: 'wooden_shaft', count: 1 }, { id: 'braided_grass', count: 1 }], output: { id: 'stone_spear', count: 1 } },
    { id: 'craft_stone_sword', name: 'Kiếm Đá (Lắp Ráp)', category: 'Combat', workspaceRecipeId: 'stone_sword', inputs: [{ id: 'stone_sword_blade', count: 1 }, { id: 'wooden_handle', count: 1 }, { id: 'braided_grass', count: 1 }], output: { id: 'stone_sword', count: 1 } },
    { id: 'craft_wooden_bow_ws', name: 'Cung Săn (Lắp Ráp)', category: 'Combat', workspaceRecipeId: 'wooden_bow', inputs: [{ id: 'stick', count: 2 }, { id: 'braided_grass', count: 2 }], output: { id: 'wooden_bow', count: 1 } },
    { id: 'craft_straw_hat', name: 'Mũ Rơm (Chống Nóng)', category: 'Survival', inputs: [{ id: 'grass_bundle', count: 4 }], output: { id: 'straw_hat', count: 1 } },
    { id: 'craft_fiber_tunic', name: 'Áo Sợi Cỏ (Giữ Ấm Nhẹ)', category: 'Survival', inputs: [{ id: 'grass_bundle', count: 6 }, { id: 'stick', count: 1 }], output: { id: 'fiber_tunic', count: 1 } },
    { id: 'craft_rain_cloak', name: 'Áo Choàng Mưa (Chống Ướt)', category: 'Survival', inputs: [{ id: 'grass_bundle', count: 5 }, { id: 'slime_ball', count: 3 }], output: { id: 'rain_cloak', count: 1 } },
    { id: 'craft_fur_coat', name: 'Áo Khoác Ấm (Chống Lạnh)', category: 'Survival', inputs: [{ id: 'grass_bundle', count: 8 }, { id: 'raw_meat', count: 2 }], output: { id: 'fur_coat', count: 1 } },
    { id: 'craft_dried_meat', name: 'Thịt Phơi Khô (Bảo Quản)', category: 'Survival', inputs: [{ id: 'raw_meat', count: 1 }, { id: 'dry_grass', count: 2 }], output: { id: 'dried_meat', count: 1 } },
    { id: 'craft_clean_water', name: 'Đun Nước Sạch (Bếp Lửa)', category: 'Survival', requiresCampfire: true, inputs: [{ id: 'stick', count: 1 }], output: { id: 'clean_water', count: 2 } },
    { id: 'craft_cloth_bandage', name: 'Băng Gạc Thảo Dược', category: 'Survival', inputs: [{ id: 'braided_grass', count: 2 }, { id: 'dry_leaves', count: 2 }], output: { id: 'cloth_bandage', count: 2 } },
    { id: 'craft_herbal_poultice', name: 'Thuốc Đắp Thảo Mộc', category: 'Survival', inputs: [{ id: 'mushroom', count: 2 }, { id: 'fresh_leaves', count: 2 }, { id: 'berry', count: 2 }], output: { id: 'herbal_poultice', count: 1 } }
];

window.ROCK_RECIPES = ROCK_RECIPES;
window.RECIPES = RECIPES;

// Công thức chế tạo trực tiếp trên vùng chọn đã đánh dấu (phím F)
// size: { w, h } là kích thước yêu cầu; rotatable: true cho phép khớp cả w×h lẫn h×w;
// fillArea: true cho phép phủ toàn bộ vùng (chi phí nhân theo số ô).
const AREA_BUILD_RECIPES = [
    {
        id: 'area_drying_rack',
        name: 'Cọc Phơi',
        itemId: 'drying_rack',
        size: { w: 1, h: 1 },
        rotatable: false,
        description: 'Phơi khô cỏ & lá nhanh gấp 4 lần (cần 5 que gỗ + 2 dây buộc).',
        inputs: [{ id: 'stick', count: 5 }, { id: 'braided_grass', count: 2 }]
    },
    {
        id: 'area_campfire',
        name: 'Lửa Trại',
        itemId: 'campfire',
        size: { w: 1, h: 1 },
        rotatable: false,
        description: 'Sưởi ấm, nấu thịt và hồi máu xung quanh (1×1).',
        inputs: [{ id: 'wood', count: 3 }, { id: 'stone', count: 3 }]
    },
    {
        id: 'area_chest',
        name: 'Rương Gỗ',
        itemId: 'chest',
        size: { w: 1, h: 1 },
        rotatable: false,
        description: 'Lưu trữ 16 ô vật phẩm (1×1).',
        inputs: [{ id: 'plank', count: 8 }]
    },
    {
        id: 'area_bed',
        name: 'Giường Ngủ',
        itemId: 'bed',
        size: { w: 1, h: 2 },
        rotatable: true,
        description: 'Giường nghỉ ngơi đơn giản (1×2 hoặc 2×1).',
        inputs: [{ id: 'wood', count: 4 }, { id: 'grass_bundle', count: 4 }]
    },
    {
        id: 'area_floor_wood',
        name: 'Sàn Gỗ (Phủ vùng)',
        itemId: 'floor_wood',
        fillArea: true,
        minTiles: 2,
        description: 'Lát sàn gỗ toàn bộ các ô trong vùng chọn.',
        inputs: [{ id: 'plank', count: 1 }]
    },
    {
        id: 'area_shelter_leanto',
        name: 'Lều Nghiêng (Lean-to)',
        itemId: 'shelter_leanto',
        size: { w: 2, h: 2 },
        rotatable: false,
        description: 'Nơi trú ẩn sơ khai 2×2 (chống mưa 65%, gió 35%). Dùng cấu kiện gỗ & mái lá/cỏ.',
        inputs: [{ id: 'wooden_support', count: 2 }, { id: 'wooden_crossbar', count: 1 }, { id: 'braided_grass', count: 2 }, { id: 'leaf_bundle', count: 2 }]
    },
    {
        id: 'area_shelter_aframe',
        name: 'Lều Chữ A (A-Frame)',
        itemId: 'shelter_aframe',
        size: { w: 2, h: 2 },
        rotatable: false,
        description: 'Lều chữ A 2×2 vững chắc (chống mưa 85%, gió 68%, ổn định nhiệt 68%).',
        inputs: [{ id: 'wooden_frame', count: 2 }, { id: 'wooden_crossbar', count: 1 }, { id: 'braided_grass', count: 2 }, { id: 'thatch_panel', count: 2 }]
    },
    {
        id: 'area_shelter_hut',
        name: 'Nhà Gỗ Nhỏ (Small Hut)',
        itemId: 'shelter_hut',
        size: { w: 3, h: 2 },
        rotatable: true,
        description: 'Nhà gỗ hoàn chỉnh 3×2: nền, khung, vách & mái kín (chống mưa 96%, gió 90%).',
        inputs: [{ id: 'floor_wood', count: 2 }, { id: 'wooden_frame', count: 2 }, { id: 'wall_wood', count: 2 }, { id: 'braided_grass', count: 2 }, { id: 'thatch_panel', count: 2 }]
    }
];

window.AREA_BUILD_RECIPES = AREA_BUILD_RECIPES;
