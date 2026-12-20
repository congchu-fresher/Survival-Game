/**
 * Island Adventure - Item, Crafting, and Loot Registry
 *
 * ICON ITEM: trường `icon` của mỗi item hiện để trống ('').
 * Để thêm asset ngoài, điền đường dẫn ảnh (khuyến nghị PNG 16x16), ví dụ:
 *     wood: { ..., icon: 'assets/Items/wood.png' }
 * Ảnh sẽ tự hiển thị ở: ô túi đồ, hotbar, bàn chế tạo, vật phẩm rơi dưới đất
 * và vật đang cầm trên tay (trừ khi item có sẵn `sprite` riêng).
 * Item chưa có icon thì ô hiển thị trống (không còn emoji).
 */

const ITEM_ICON_SHEET_SRC = 'assets/Items/Items_Sheet.png';
const ITEM_ICON_SHEET_SIZE = 16;

const ITEM_TYPES = {
    RESOURCE: 'resource',
    TOOL: 'tool',
    WEAPON: 'weapon',
    SHIELD: 'shield',
    CLOTHING: 'clothing',
    CONSUMABLE: 'consumable',
    PLACEABLE: 'placeable'
};

const WEAPON_SUBTYPES = {
    MELEE: 'melee',
    RANGED: 'ranged'
};

const ITEM_CRAFT_STAGES = {
    RAW_MATERIAL: 'raw_material',
    PROCESSED_MATERIAL: 'processed_material',
    SEMI_FINISHED: 'semi_finished',
    KNAPPED_COMPONENT: 'knapped_component',
    ASSEMBLED_TOOL: 'assembled_tool',
    USABLE_TOOL: 'usable_tool'
};

const ITEMS = {
    // --- Natural Resources & Processed Materials (with physical properties & centralized weight in kg) ---
    wood: { id: 'wood', name: 'Gỗ Thô', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, processingState: 'raw', weight: 2.4, moisture: 65, hardness: 0.65, flammability: 0.38, dryingProfile: 'raw_wood', transformsInto: 'dry_wood', description: 'Thân gỗ tươi chặt từ cây. Đặt lên gốc cây để bóc vỏ/chẻ hoặc phơi khô.', maxStack: 64, iconSheet: [0, 0] },
    dry_wood: { id: 'dry_wood', name: 'Gỗ Khô', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'dried', weight: 1.85, moisture: 12, hardness: 0.78, flammability: 0.78, description: 'Khúc gỗ đã phơi khô: nhẹ hơn, cháy tốt hơn và gia công bộ phận chắc chắn hơn.', maxStack: 64, iconSheet: [0, 0] },
    plank: { id: 'plank', name: 'Ván Gỗ', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'shaped', weight: 0.8, moisture: 16, hardness: 0.70, description: 'Ván gỗ xẻ từ thân cây trên gốc cây, dùng cho xây dựng.', maxStack: 64, iconSheet: [0, 0] },
    stick: { id: 'stick', name: 'Que Gỗ', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, processingState: 'raw', weight: 0.35, moisture: 18, hardness: 0.55, flexibility: 0.45, flammability: 0.74, description: 'Que gỗ nhỏ dùng làm mồi lửa kindling hoặc khung nhẹ.', maxStack: 64, iconSheet: [2, 0] },
    wooden_handle: { id: 'wooden_handle', name: 'Cán Gỗ (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'shaped', weight: 0.55, moisture: 15, hardness: 0.72, description: 'Cán gỗ đẽo trên gốc cây để lắp Rìu Đá, Cuốc Đá, Dao Đá, Kiếm Đá.', maxStack: 32, iconSheet: [2, 0] },
    wooden_shaft: { id: 'wooden_shaft', name: 'Thân Giáo Gỗ (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'shaped', weight: 0.95, moisture: 14, hardness: 0.75, flexibility: 0.35, description: 'Thân giáo dài gọt thẳng trên gốc cây để lắp Giáo Đá.', maxStack: 16, iconSheet: [2, 0] },
    wooden_support: { id: 'wooden_support', name: 'Cọc Chống Gỗ (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'shaped', weight: 0.75, moisture: 16, hardness: 0.76, description: 'Cọc chống chịu lực đẽo trên gốc cây cho giàn phơi và công trình.', maxStack: 32, iconSheet: [2, 0] },
    wooden_crossbar: { id: 'wooden_crossbar', name: 'Xà Ngang Gỗ (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'shaped', weight: 0.85, moisture: 16, hardness: 0.76, description: 'Xà ngang đẽo trên gốc cây cho giàn phơi và mái che.', maxStack: 32, iconSheet: [2, 0] },
    wooden_frame: { id: 'wooden_frame', name: 'Khung Gỗ Chịu Lực', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'shaped', weight: 1.8, moisture: 15, hardness: 0.82, description: 'Khung gỗ lắp từ 2 Cọc Chống, 1 Xà Ngang và dây buộc để dựng nơi trú ẩn.', maxStack: 16, iconSheet: [0, 0] },
    thatch_panel: { id: 'thatch_panel', name: 'Tấm Vách / Mái Cỏ', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'processed', weight: 0.75, moisture: 10, flexibility: 0.70, description: 'Tấm cỏ khô bện dày dùng lợp mái hoặc dựng vách chống mưa gió cực tốt.', maxStack: 32, iconSheet: [5, 0] },
    stone: { id: 'stone', name: 'Đá Thô', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, processingState: 'raw', weight: 0.85, hardness: 0.75, fractureResistance: 0.60, description: 'Đá thô khai thác từ tảng đá. Dùng để đập tách đá nhỏ hoặc Knapping.', maxStack: 64, iconSheet: [3, 0] },
    small_stone: { id: 'small_stone', name: 'Đá Nhỏ', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'processed', weight: 0.35, hardness: 0.72, fractureResistance: 0.55, description: 'Đá nhỏ tách ra từ đá thô. Dùng để mài hoàn thiện lưỡi đá hoặc ném.', maxStack: 64, iconSheet: [3, 0] },
    stone_fragment: { id: 'stone_fragment', name: 'Mảnh Đá Vỡ', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'processed', weight: 0.15, hardness: 0.65, sharpness: 0.45, description: 'Mảnh đá sắc cạnh tách ra khi đập đá thô.', maxStack: 64, iconSheet: [3, 0] },
    coal: { id: 'coal', name: 'Coal', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, processingState: 'raw', weight: 0.5, moisture: 5, flammability: 0.65, description: 'Fuel for torches and campfires.', maxStack: 64, iconSheet: [] },
    iron_ore: { id: 'iron_ore', name: 'Iron Ore', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, weight: 1.4, hardness: 0.85, description: 'Raw metallic iron ore.', maxStack: 64, iconSheet: [] },
    iron_ingot: { id: 'iron_ingot', name: 'Iron Ingot', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, weight: 1.2, hardness: 0.90, description: 'Smelted iron bar for sturdy tools.', maxStack: 64, iconSheet: [] },
    gold_ore: { id: 'gold_ore', name: 'Gold Ore', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, weight: 1.6, hardness: 0.70, description: 'Shining gold ore from deep ruins.', maxStack: 64, iconSheet: [] },
    diamond: { id: 'diamond', name: 'Island Diamond', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, weight: 0.3, hardness: 1.0, description: 'Extremely rare and precious gemstone.', maxStack: 64, iconSheet: [] },
    mushroom: { id: 'mushroom', name: 'Wild Mushroom', type: ITEM_TYPES.CONSUMABLE, weight: 0.15, cooldown: 0.3, description: 'Forest mushroom. Restores 5 HP and 10 Hunger.', maxStack: 32, iconSheet: [7, 0], healHp: 5, healHunger: 10 },
    fiber: { id: 'fiber', name: 'Plant Fiber', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'processed', weight: 0.15, flexibility: 0.80, description: 'Harvested from bushes and wild grass.', maxStack: 64, iconSheet: [] },
    grass_bundle: { id: 'grass_bundle', name: 'Cỏ Tươi', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, processingState: 'fresh', weight: 0.3, category: 'organic', condition: 'fresh', moisture: 85, flexibility: 0.75, flammability: 0.05, dryingProfile: 'grass', transformsInto: 'dry_grass', description: 'Cỏ tươi cắt bằng đá sắc. Phơi khô trên đất hoặc Giàn Phơi để bện dây/nhóm lửa.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 5, y: 0, size: 16 } },
    dry_grass: { id: 'dry_grass', name: 'Cỏ Khô', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'dried', weight: 0.18, category: 'fuel', condition: 'dry', moisture: 8, flexibility: 0.55, flammability: 0.95, description: 'Cỏ đã phơi khô. Mồi lửa Tinder tuyệt vời và dùng để bện Dây Cỏ Khô.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 5, y: 1, size: 16 } },
    braided_grass: { id: 'braided_grass', name: 'Dây Cỏ Khô', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'processed', weight: 0.22, category: 'binding', condition: 'dry', moisture: 10, flexibility: 0.85, description: 'Dây bện thủ công từ cỏ khô trong Xưởng Chế Tạo, dùng buộc cọc và công cụ.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 5, y: 0, size: 16 } },
    mountain_vine: { id: 'mountain_vine', name: 'Dây Leo Tươi', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, processingState: 'fresh', weight: 0.32, category: 'organic', condition: 'fresh', moisture: 78, flexibility: 0.88, dryingProfile: 'vine', transformsInto: 'dried_vine', description: 'Dây leo tươi cắt từ vách núi. Phơi khô rồi tước sợi để bện thành Dây Thừng Leo siêu bền.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 5, y: 0, size: 16 } },
    dried_vine: { id: 'dried_vine', name: 'Dây Leo Khô', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'dried', weight: 0.20, category: 'organic', condition: 'dry', moisture: 14, flexibility: 0.72, description: 'Dây leo đã phơi khô. Tước sợi trong Xưởng Chế Tạo để lấy Sợi Dây Leo.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 5, y: 0, size: 16 } },
    vine_fiber: { id: 'vine_fiber', name: 'Sợi Dây Leo (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'processed', weight: 0.10, category: 'organic', condition: 'dry', moisture: 12, flexibility: 0.92, description: 'Sợi dẻo tước từ dây leo khô. Bện trong Xưởng Chế Tạo thành Dây Thừng Leo.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 5, y: 0, size: 16 } },
    braided_vine_cord: { id: 'braided_vine_cord', name: 'Dây Thừng Leo', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'finished', weight: 0.20, category: 'binding', condition: 'dry', moisture: 10, flexibility: 0.95, quality: 'good', description: 'Dây buộc chất lượng cao bện từ Sợi Dây Leo, tăng độ chắc chắn khi lắp công cụ & công trình.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 5, y: 0, size: 16 } },
    fresh_leaves: { id: 'fresh_leaves', name: 'Lá Tươi', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, processingState: 'fresh', weight: 0.2, category: 'organic', condition: 'fresh', moisture: 80, flammability: 0.05, dryingProfile: 'leaves', transformsInto: 'dry_leaves', description: 'Lá tươi rụng khi chặt cây/bụi. Phơi khô để làm mồi lửa hoặc bó lợp mái.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 8, y: 0, size: 16 } },
    dry_leaves: { id: 'dry_leaves', name: 'Lá Khô', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'dried', weight: 0.1, category: 'fuel', condition: 'dry', moisture: 6, flammability: 0.96, description: 'Lá đã phơi khô: mồi lửa Tinder lý tưởng hoặc bó thành Bó Lá Lợp Mái.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 8, y: 1, size: 16 } },
    fresh_branch: { id: 'fresh_branch', name: 'Cành Cây Tươi', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, processingState: 'fresh', weight: 0.3, category: 'organic', condition: 'fresh', moisture: 75, flammability: 0.08, dryingProfile: 'branch', transformsInto: 'dry_branch', description: 'Cành cây tươi rơi ra khi chặt bụi cây. Phơi dưới đất hoặc trên giàn phơi thành Cành Cây Khô để nhóm lửa và đốt.', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 13, y: 0, size: 16 } },
    dry_branch: { id: 'dry_branch', name: 'Cành Cây Khô', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'dried', weight: 0.18, category: 'fuel', condition: 'dry', moisture: 8, flammability: 0.88, description: 'Cành cây đã phơi khô: dùng để nhóm lửa trại và làm nhiên liệu đốt (không dùng chế tạo công cụ).', maxStack: 64, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 13, y: 1, size: 16 } },
    leaf_bundle: { id: 'leaf_bundle', name: 'Bó Lá Lợp Mái', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.SEMI_FINISHED, processingState: 'processed', weight: 0.45, category: 'building', condition: 'dry', moisture: 10, description: 'Bó lá khô buộc gọn để lợp mái che, lót giường và cách nhiệt.', maxStack: 32, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 5, y: 0, size: 16 } },
    bark: { id: 'bark', name: 'Vỏ Cây', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'processed', weight: 0.25, category: 'fuel', condition: 'dry', moisture: 15, flammability: 0.80, description: 'Vỏ cây bóc từ khúc gỗ trên gốc cây. Dùng làm nhiên liệu phụ hoặc mồi lửa.', maxStack: 64, icon: '', iconSheet: [0, 0] },
    debarked_log: { id: 'debarked_log', name: 'Gỗ Đã Bóc Vỏ', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'debarked', weight: 1.9, category: 'fuel', condition: 'raw', moisture: 50, hardness: 0.68, dryingProfile: 'debarked_wood', transformsInto: 'dry_wood', description: 'Khúc gỗ đã bóc vỏ: phơi khô nhanh hơn hoặc đẽo thành cán/cọc/ván trên gốc cây.', maxStack: 64, icon: '', iconSheet: [0, 0] },
    firewood: { id: 'firewood', name: 'Củi Chẻ', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.PROCESSED_MATERIAL, processingState: 'split', weight: 0.9, category: 'fuel', condition: 'dry', moisture: 12, hardness: 0.72, flammability: 0.85, description: 'Củi đã chẻ trên gốc cây. Cháy lâu và tỏa nhiệt mạnh.', maxStack: 64, icon: '', iconSheet: [0, 0] },
    slime_ball: { id: 'slime_ball', name: 'Bóng Nhờn', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.RAW_MATERIAL, weight: 0.25, description: 'Soft green gel from defeated slimes.', maxStack: 64, iconSheet: [6, 0] },
    // --- Knapped & Finished Stone Components (Bán thành phẩm - KHÔNG thể sử dụng trực tiếp làm công cụ hoàn chỉnh) ---
    sharp_stone: { id: 'sharp_stone', name: 'Đá Sắc', type: ITEM_TYPES.TOOL, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, processingState: 'finished', weight: 0.55, sharpness: 0.65, hardness: 0.72, weaponType: WEAPON_SUBTYPES.MELEE, toolType: 'knife', power: 1, damage: 7, range: 34, arcAngle: 1.4, cooldown: 0.32, durability: 30, description: 'Mảnh đá sắc sơ khai: cắt cỏ, cắt dây leo và hỗ trợ sơ chế.', maxStack: 1, icon: '', iconSheet: { src: 'assets/Items/Items_Sheet.png', x: 4, y: 0, size: 16 } },
    stone_axe_head: { id: 'stone_axe_head', name: 'Đầu Rìu Đá (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.KNAPPED_COMPONENT, processingState: 'knapped', weight: 0.75, hardness: 0.76, sharpness: 0.55, fractureResistance: 0.62, description: 'Bán thành phẩm từ Knapping. Có thể mài hoàn thiện rồi lắp với cán gỗ & dây buộc.', maxStack: 16, iconSheet: [4, 0] },
    finished_axe_head: { id: 'finished_axe_head', name: 'Đầu Rìu Đá Mài Sắc', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.KNAPPED_COMPONENT, processingState: 'finished', weight: 0.70, hardness: 0.82, sharpness: 0.85, fractureResistance: 0.75, quality: 'good', description: 'Đầu rìu đá đã mài hoàn thiện cạnh sắc, tăng chất lượng khi lắp Rìu Đá.', maxStack: 16, iconSheet: [4, 0] },
    stone_pickaxe_head: { id: 'stone_pickaxe_head', name: 'Đầu Cuốc Đá (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.KNAPPED_COMPONENT, processingState: 'knapped', weight: 0.80, hardness: 0.78, sharpness: 0.55, fractureResistance: 0.65, description: 'Bán thành phẩm từ Knapping. Cần lắp với cán gỗ và dây buộc để tạo Cuốc Đá.', maxStack: 16, iconSheet: [4, 0] },
    stone_sword_blade: { id: 'stone_sword_blade', name: 'Lưỡi Đá Ghè (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.KNAPPED_COMPONENT, processingState: 'knapped', weight: 0.65, hardness: 0.75, sharpness: 0.60, fractureResistance: 0.58, description: 'Bán thành phẩm từ Knapping. Có thể mài sắc rồi lắp thành Dao Đá hoặc Kiếm Đá.', maxStack: 16, iconSheet: [4, 0] },
    finished_blade: { id: 'finished_blade', name: 'Lưỡi Đá Mài Sắc', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.KNAPPED_COMPONENT, processingState: 'finished', weight: 0.60, hardness: 0.80, sharpness: 0.90, fractureResistance: 0.70, quality: 'good', description: 'Lưỡi đá đã mài hoàn thiện cạnh bén, lắp thành Dao/Kiếm chất lượng cao.', maxStack: 16, iconSheet: [4, 0] },
    stone_spearhead: { id: 'stone_spearhead', name: 'Mũi Giáo Đá (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.KNAPPED_COMPONENT, processingState: 'knapped', weight: 0.55, hardness: 0.76, sharpness: 0.62, fractureResistance: 0.60, description: 'Bán thành phẩm từ Knapping. Có thể mài sắc rồi lắp với Thân Giáo Gỗ & dây buộc.', maxStack: 16, iconSheet: [4, 0] },
    finished_spearhead: { id: 'finished_spearhead', name: 'Mũi Giáo Đá Mài Sắc', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.KNAPPED_COMPONENT, processingState: 'finished', weight: 0.50, hardness: 0.82, sharpness: 0.90, fractureResistance: 0.72, quality: 'good', description: 'Mũi giáo đá đã mài hoàn thiện, lắp thành Giáo Đá sắc bén.', maxStack: 16, iconSheet: [4, 0] },
    stone_scraper: { id: 'stone_scraper', name: 'Đá Nạo (Bán TP)', type: ITEM_TYPES.RESOURCE, craftStage: ITEM_CRAFT_STAGES.KNAPPED_COMPONENT, processingState: 'knapped', weight: 0.45, hardness: 0.74, sharpness: 0.65, description: 'Bán thành phẩm từ Knapping, dùng hỗ trợ bóc vỏ gỗ và tước sợi dây leo.', maxStack: 16, iconSheet: [4, 0] },

    // --- Consumables & Food ---
    berry: { id: 'berry', name: 'Island Berry', type: ITEM_TYPES.CONSUMABLE, weight: 0.1, cooldown: 0.3, description: 'Sweet juicy berry. Restores 15 HP and 5 Hunger.', maxStack: 32, icon: '', healHp: 15, healHunger: 5, iconSheet: [9, 0] },
    apple: { id: 'apple', name: 'Fresh Apple', type: ITEM_TYPES.CONSUMABLE, weight: 0.2, cooldown: 0.3, description: 'Crisp fruit from green trees. Restores 20 HP and 25 Hunger.', maxStack: 32, icon: '', healHp: 20, healHunger: 25 },
    raw_meat: { id: 'raw_meat', name: 'Raw Meat', type: ITEM_TYPES.CONSUMABLE, weight: 0.45, cooldown: 0.35, description: 'Meat from island critters. Better cooked at campfire.', maxStack: 32, icon: '', healHp: 5, healHunger: 15 },
    cooked_meat: { id: 'cooked_meat', name: 'Roasted Meat', type: ITEM_TYPES.CONSUMABLE, weight: 0.4, cooldown: 0.35, description: 'Delicious hot steak! Restores 50 HP and 60 Hunger.', maxStack: 32, icon: '', healHp: 50, healHunger: 60 },
    dried_meat: { id: 'dried_meat', name: 'Thịt Phơi Khô', type: ITEM_TYPES.CONSUMABLE, weight: 0.25, cooldown: 0.35, description: 'Thịt bảo quản lâu, giàu đạm & sắt nhưng hơi khô (giảm ít nước).', maxStack: 32, icon: '', healHp: 22, healHunger: 40 },
    clean_water: { id: 'clean_water', name: 'Nước Sạch Đun Sôi', type: ITEM_TYPES.CONSUMABLE, weight: 0.4, cooldown: 0.35, description: 'Nước an toàn đã xử lý: giải khát (+42 Nước) và hỗ trợ hồi phục bệnh.', maxStack: 16, icon: '', healThirst: 42 },
    cloth_bandage: { id: 'cloth_bandage', name: 'Băng Gạc Thảo Dược', type: ITEM_TYPES.CONSUMABLE, weight: 0.15, cooldown: 0.5, description: 'Làm sạch & băng bó vết thương, giảm nguy cơ và hỗ trợ hồi phục nhiễm trùng.', maxStack: 16, icon: '', medical: true, healHp: 8 },
    herbal_poultice: { id: 'herbal_poultice', name: 'Thuốc Đắp Thảo Mộc', type: ITEM_TYPES.CONSUMABLE, weight: 0.2, cooldown: 0.6, description: 'Giảm triệu chứng & tăng tốc hồi phục bệnh tiêu hóa, đường nước, hô hấp.', maxStack: 16, icon: '', medical: true, healHp: 10 },
    potion_hp: { id: 'potion_hp', name: 'Health Elixir', type: ITEM_TYPES.CONSUMABLE, weight: 0.35, cooldown: 0.6, description: 'Powerful medicine. Restores 75 HP instantly.', maxStack: 16, icon: '', healHp: 75, healHunger: 10 },
    potion_stamina: { id: 'potion_stamina', name: 'Stamina Brew', type: ITEM_TYPES.CONSUMABLE, weight: 0.35, cooldown: 0.6, description: 'Refills stamina bar completely and grants speed boost.', maxStack: 16, icon: '', healStamina: 100 },

    // --- Tools (Usable Tools) ---
    stone_knife: { id: 'stone_knife', name: 'Dao Đá', type: ITEM_TYPES.TOOL, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 0.9, weaponType: WEAPON_SUBTYPES.MELEE, toolType: 'knife', power: 2, damage: 11, range: 36, arcAngle: 1.5, cooldown: 0.3, durability: 75, description: 'Dao đá hoàn chỉnh: cắt dây leo, cỏ, sơ chế gỗ và chiến đấu cận chiến.', maxStack: 1, iconSheet: [4, 0] },
    wooden_pickaxe: { id: 'wooden_pickaxe', name: 'Wooden Pickaxe', type: ITEM_TYPES.TOOL, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.4, weaponType: WEAPON_SUBTYPES.MELEE, toolType: 'pickaxe', power: 1, damage: 9, range: 42, arcAngl: 1.5, cooldown: 0.42, durability: 60, description: 'Basic pickaxe to mine stone and coal.', maxStack: 1, iconSheet: [] },
    stone_pickaxe: { id: 'stone_pickaxe', name: 'Stone Pickaxe', type: ITEM_TYPES.TOOL, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.9, weaponType: WEAPON_SUBTYPES.MELEE, toolType: 'pickaxe', power: 2, damage: 12, range: 44, arcAngle: 1.5, cooldown: 0.38, durability: 130, description: 'Stronger pickaxe capable of mining iron ore.', maxStack: 1, iconSheet: [] },
    iron_pickaxe: { id: 'iron_pickaxe', name: 'Iron Pickaxe', type: ITEM_TYPES.TOOL, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 2.5, weaponType: WEAPON_SUBTYPES.MELEE, toolType: 'pickaxe', power: 3, damage: 16, range: 46, arcAngle: 1.5, cooldown: 0.34, durability: 250, description: 'Heavy duty pickaxe for gold and diamonds.', maxStack: 1, iconSheet: [] },
    wooden_axe: { id: 'wooden_axe', name: 'Wooden Axe', type: ITEM_TYPES.TOOL, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.4, weaponType: WEAPON_SUBTYPES.MELEE, toolType: 'axe', power: 1, damage: 11, range: 40, arcAngle: 1.6, cooldown: 0.45, durability: 60, description: 'Chops trees and wooden barriers.', maxStack: 1, iconSheet: [] },
    stone_axe: { id: 'stone_axe', name: 'Stone Axe', type: ITEM_TYPES.TOOL, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.85, weaponType: WEAPON_SUBTYPES.MELEE, toolType: 'axe', power: 2, damage: 15, range: 42, arcAngle: 1.6, cooldown: 0.4, durability: 130, description: 'Sharp stone axe for fast timber harvesting.', maxStack: 1, iconSheet: [] },
    iron_axe: { id: 'iron_axe', name: 'Iron Axe', type: ITEM_TYPES.TOOL, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 2.4, weaponType: WEAPON_SUBTYPES.MELEE, toolType: 'axe', power: 3, damage: 20, range: 44, arcAngle: 1.6, cooldown: 0.36, durability: 250, description: 'Masterwork axe for swift tree felling.', maxStack: 1, iconSheet: [] },

    // --- Weapons & Shields ---
    wooden_sword: { id: 'wooden_sword', name: 'Wooden Sword', type: ITEM_TYPES.WEAPON, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.1, weaponType: WEAPON_SUBTYPES.MELEE, damage: 14, range: 44, arcAngle: 1.75, cooldown: 0.32, durability: 70, description: 'Carved training sword. Fast melee slashes.', maxStack: 1, iconSheet: [] },
    stone_sword: { id: 'stone_sword', name: 'Stone Blade', type: ITEM_TYPES.WEAPON, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.6, weaponType: WEAPON_SUBTYPES.MELEE, damage: 22, range: 48, arcAngle: 1.8, cooldown: 0.35, durability: 140, description: 'Sharpened flint blade for island combat.', maxStack: 1, iconSheet: [] },
    stone_spear: { id: 'stone_spear', name: 'Giáo Đá', type: ITEM_TYPES.WEAPON, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.75, weaponType: WEAPON_SUBTYPES.MELEE, damage: 18, range: 52, arcAngle: 1.25, cooldown: 0.45, durability: 110, description: 'Giáo đá tầm đánh dài, lắp ráp từ cán gỗ và mũi giáo đá.', maxStack: 1, iconSheet: [4, 0] },
    iron_sword: { id: 'iron_sword', name: 'Iron Broadsword', type: ITEM_TYPES.WEAPON, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 2.2, weaponType: WEAPON_SUBTYPES.MELEE, damage: 35, range: 54, arcAngle: 1.9, cooldown: 0.38, durability: 260, description: 'Lethal forged steel blade with wide sweeping reach.', maxStack: 1, iconSheet: [] },
    wooden_bow: { id: 'wooden_bow', name: 'Hunter Bow', type: ITEM_TYPES.WEAPON, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.2, weaponType: WEAPON_SUBTYPES.RANGED, damage: 18, range: 220, projectileSpeed: 310, projectileType: 'arrow', cooldown: 0.55, durability: 90, description: 'Ranged wooden bow. Fires fast arrows toward mouse cursor.', maxStack: 1, iconSheet: [] },
    flintlock_pistol: { id: 'flintlock_pistol', name: 'Flintlock Pistol', type: ITEM_TYPES.WEAPON, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.8, weaponType: WEAPON_SUBTYPES.RANGED, damage: 32, range: 260, projectileSpeed: 420, projectileType: 'bullet', cooldown: 0.75, durability: 120, description: 'High-velocity ranged firearm. Pierces targets from afar.', maxStack: 1, iconSheet: [] },
    wooden_shield: { id: 'wooden_shield', name: 'Wooden Buckler', type: ITEM_TYPES.SHIELD, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 1.8, blockReduction: 0.6, cooldown: 0.2, durability: 80, description: 'Hold [Right Click] or [C] to block 60% of damage.', maxStack: 1, iconSheet: [] },
    iron_shield: { id: 'iron_shield', name: 'Knight Kite Shield', type: ITEM_TYPES.SHIELD, craftStage: ITEM_CRAFT_STAGES.USABLE_TOOL, weight: 3.2, blockReduction: 0.85, cooldown: 0.2, durability: 180, description: 'Hold [Right Click] or [C] to block 85% of incoming damage.', maxStack: 1, iconSheet: [] },

    // --- Survival Clothing (Thermal Resistance) ---
    straw_hat: { id: 'straw_hat', name: 'Mũ Rơm', type: ITEM_TYPES.CLOTHING, weight: 0.35, equipSlot: 'head', durability: 120, description: 'Chống nắng nóng tốt, giảm nhiệt khi trời nắng gắt.', maxStack: 1, iconSheet: [5, 0] },
    fiber_tunic: { id: 'fiber_tunic', name: 'Áo Sợi Cỏ', type: ITEM_TYPES.CLOTHING, weight: 0.7, equipSlot: 'body', durability: 140, description: 'Giữ ấm nhẹ và thoáng mát cân bằng.', maxStack: 1, iconSheet: [5, 0] },
    rain_cloak: { id: 'rain_cloak', name: 'Áo Choàng Mưa', type: ITEM_TYPES.CLOTHING, weight: 0.9, equipSlot: 'body', durability: 160, description: 'Chống nước mưa & cản gió tốt, mau khô.', maxStack: 1, iconSheet: [6, 0] },
    fur_coat: { id: 'fur_coat', name: 'Áo Khoác Ấm', type: ITEM_TYPES.CLOTHING, weight: 1.5, equipSlot: 'body', durability: 200, description: 'Cách nhiệt cao & cản gió mạnh, giữ ấm khi lên núi tuyết.', maxStack: 1, iconSheet: [0, 0] },

    // --- Placeable Blocks & Structures ---
    floor_wood: { id: 'floor_wood', name: 'Wood Floor / Bridge', type: ITEM_TYPES.PLACEABLE, weight: 1.2, placeCategory: 'floor', tileId: 475, range: 80, cooldown: 0.18, description: 'Place on land or over water to build bridges!', maxStack: 64, iconSheet: [] },
    wall_wood: { id: 'wall_wood', name: 'Wooden Wall', type: ITEM_TYPES.PLACEABLE, weight: 1.8, placeCategory: 'wall', tileId: 1113, solid: true, hp: 100, range: 80, cooldown: 0.18, description: 'Fortifies your island shelter against monsters.', maxStack: 64, iconSheet: [] },
    fence_wood: { id: 'fence_wood', name: 'Wooden Fence', type: ITEM_TYPES.PLACEABLE, weight: 1.0, placeCategory: 'wall', tileId: 1111, solid: true, hp: 60, range: 80, cooldown: 0.18, description: 'Perimeter fence to keep critters and monsters out.', maxStack: 64, iconSheet: [] },
    torch: { id: 'torch', name: 'Island Torch', type: ITEM_TYPES.PLACEABLE, weight: 0.4, placeCategory: 'torch', tileId: 1215, lightRadius: 130, range: 80, cooldown: 0.18, description: 'Provides bright warm light during the night.', maxStack: 64, iconSheet: [] },
    campfire: { id: 'campfire', name: 'Campfire', type: ITEM_TYPES.PLACEABLE, weight: 3.0, placeCategory: 'campfire', tileId: 1211, lightRadius: 180, range: 80, cooldown: 0.25, description: 'Warms player, cooks meat, and heals nearby health!', maxStack: 16, iconSheet: [] },
    chest: { id: 'chest', name: 'Storage Chest', type: ITEM_TYPES.PLACEABLE, weight: 3.5, placeCategory: 'chest', tileId: 165, solid: true, range: 80, cooldown: 0.25, description: 'Placeable container to store up to 16 item stacks.', maxStack: 16, iconSheet: [] },
    drying_rack: { id: 'drying_rack', name: 'Cọc Phơi', type: ITEM_TYPES.PLACEABLE, weight: 2.2, placeCategory: 'drying_rack', tileId: 475, solid: true, hp: 50, range: 96, cooldown: 0.25, description: 'Chế tạo trên vùng chọn 1x1 bằng phím F.', maxStack: 16, iconSheet: [] },
    bed: { id: 'bed', name: 'Giường Ngủ', type: ITEM_TYPES.PLACEABLE, weight: 4.0, placeCategory: 'bed', tileId: 0, solid: true, hp: 60, range: 96, cooldown: 0.25, description: 'Giường đơn giản kích thước 1x2 (hoặc 2x1), chế tạo trên vùng chọn bằng phím F.', maxStack: 4, iconSheet: [] },
    shelter_leanto: { id: 'shelter_leanto', name: 'Lều Nghiêng (Lean-to)', type: ITEM_TYPES.PLACEABLE, weight: 5.0, placeCategory: 'shelter', tileId: 0, solid: false, hp: 100, range: 96, cooldown: 0.25, description: 'Nơi trú ẩn sơ khai 2×2: che mưa/nắng cơ bản, có thể nâng cấp lên Lều Chữ A.', maxStack: 1, iconSheet: [] },
    shelter_aframe: { id: 'shelter_aframe', name: 'Lều Chữ A (A-Frame)', type: ITEM_TYPES.PLACEABLE, weight: 7.0, placeCategory: 'shelter', tileId: 0, solid: false, hp: 150, range: 96, cooldown: 0.25, description: 'Nơi trú ẩn khung chữ A 2×2: chống mưa gió tốt, có thể nâng cấp lên Nhà Gỗ Nhỏ.', maxStack: 1, iconSheet: [] },
    shelter_hut: { id: 'shelter_hut', name: 'Nhà Gỗ Nhỏ (Small Hut)', type: ITEM_TYPES.PLACEABLE, weight: 12.0, placeCategory: 'shelter', tileId: 0, solid: false, hp: 220, range: 96, cooldown: 0.25, description: 'Nhà gỗ 3×2 đầy đủ nền, khung, vách và mái kín chống bão tuyệt vời.', maxStack: 1, iconSheet: [] },
    bomb: { id: 'bomb', name: 'Island Bomb', type: ITEM_TYPES.CONSUMABLE, weight: 1.1, weaponType: WEAPON_SUBTYPES.RANGED, range: 160, cooldown: 0.65, description: 'Throw with [Click/Q] toward cursor to blast obstacles and foes!', maxStack: 16, iconSheet: [] },
    key: { id: 'key', name: 'Ancient Key', type: ITEM_TYPES.RESOURCE, weight: 0.1, description: 'Golden skeleton key that unlocks rare ancient chests.', maxStack: 16, iconSheet: [] },
    boss_crown: { id: 'boss_crown', name: 'Chieftain Crown', type: ITEM_TYPES.RESOURCE, weight: 0.8, description: 'Legendary trophy dropped by the Island Chieftain!', maxStack: 1, iconSheet: [] }
};

function getItemWeight(itemId) {
    const def = ITEMS[itemId];
    if (def && typeof def.weight === 'number' && Number.isFinite(def.weight)) return Math.max(0, def.weight);
    return (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.weight?.defaultItemWeight)
        ? SURVIVAL_CONFIG.weight.defaultItemWeight
        : 0.4;
}

window.ITEM_TYPES = ITEM_TYPES;
window.WEAPON_SUBTYPES = WEAPON_SUBTYPES;
window.ITEM_CRAFT_STAGES = ITEM_CRAFT_STAGES;
window.ITEMS = ITEMS;
window.getItemWeight = getItemWeight;

// ---------------------------------------------------------------------------
// Helper hiển thị icon item từ ảnh ngoài (dùng chung cho DOM + canvas)
// ---------------------------------------------------------------------------

/** Đường dẫn ảnh icon của item, hoặc '' nếu chưa có. */
function getItemIconSrc(def) {
    return (def && typeof def.icon === 'string') ? def.icon.trim() : '';
}

function resolveIconSheet(def) {
    if (!def || !def.iconSheet) return null;
    const s = def.iconSheet;
    const x = Array.isArray(s) ? s[0] : s.x;
    const y = Array.isArray(s) ? s[1] : s.y;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const size = (!Array.isArray(s) && s.size) ? s.size : ITEM_ICON_SHEET_SIZE;
    const src = (!Array.isArray(s) && s.src) ? s.src : ITEM_ICON_SHEET_SRC;
    return { src, x, y, size };
}

/** <img> hoặc <canvas> cho ô DOM (túi đồ / hotbar). Trả về null nếu item chưa có icon. */
function createItemIconElement(def, className) {
    const s = resolveIconSheet(def);
    if (s) {
        const sz = s.size;
        const cv = document.createElement('canvas');
        cv.width = sz;
        cv.height = sz;
        cv.className = className || 'item-icon-img';
        cv.style.imageRendering = 'pixelated';
        const draw = (img) => {
            const c = cv.getContext('2d');
            c.imageSmoothingEnabled = false;
            c.clearRect(0, 0, sz, sz);
            c.drawImage(img, s.x * sz, s.y * sz, sz, sz, 0, 0, sz, sz);
        };
        let img = _itemIconImageCache[s.src];
        if (!img) {
            img = new Image();
            img.src = s.src;
            _itemIconImageCache[s.src] = img;
        }
        if (img.complete && img.naturalWidth > 0) {
            draw(img);
        } else {
            img.addEventListener('load', () => draw(img), { once: true });
        }
        return cv;
    }
    const src = getItemIconSrc(def);
    if (!src) return null;
    const img = document.createElement('img');
    img.className = className || 'item-icon-img';
    img.src = src;
    img.alt = '';
    img.draggable = false;
    return img;
}

/** Chuỗi HTML <img> cho template literal (danh sách công thức). '' nếu chưa có icon. */
function getItemIconHTML(def) {
    const s = resolveIconSheet(def);
    if (s) {
        return `<div class="item-icon-img" style="background-image:url('${s.src}');background-position:${(s.x / 99) * 100}% ${(s.y / 99) * 100}%;background-size:10000% 10000%;image-rendering:pixelated;"></div>`;
    }
    const src = getItemIconSrc(def);
    if (!src) return '';
    const safe = src.replace(/"/g, '&quot;');
    return `<img class="item-icon-img" src="${safe}" alt="" draggable="false">`;
}

const _itemIconImageCache = {};

/** HTMLImageElement đã load xong để drawImage lên canvas; null nếu chưa có / chưa load. */
function getItemIconImage(def) {
    const src = getItemIconSrc(def);
    if (!src) return null;
    let img = _itemIconImageCache[src];
    if (!img) {
        img = new Image();
        img.src = src;
        _itemIconImageCache[src] = img;
    }
    return (img.complete && img.naturalWidth > 0) ? img : null;
}

/** Trả về ảnh nguồn (HTMLImageElement đã load) cho một đường dẫn bất kỳ. */
function getCachedIconSheetImage(src) {
    if (!src) return null;
    let img = _itemIconImageCache[src];
    if (!img) {
        img = new Image();
        img.src = src;
        _itemIconImageCache[src] = img;
    }
    return (img.complete && img.naturalWidth > 0) ? img : null;
}

window.resolveIconSheet = resolveIconSheet;
window.getItemIconSrc = getItemIconSrc;
window.createItemIconElement = createItemIconElement;
window.getItemIconHTML = getItemIconHTML;
window.getItemIconImage = getItemIconImage;
window.getCachedIconSheetImage = getCachedIconSheetImage;
