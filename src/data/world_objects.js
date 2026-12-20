/**
 * Island Adventure - World Object Definitions (Harvesting, Hitboxes, Sprites, Pickups)
 */

const GATHER_REQUIREMENTS = {
    // Bụi & cỏ (tay không)
    shell:            { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    mushroom:         { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    bush_small:       { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    bush_large:       { requiredTool: null,      minTier: 0, baseHp: 2,  handHarvestable: true },
    berry_bush:       { requiredTool: null,      minTier: 0, baseHp: 99, handHarvestable: true },
    grass:            { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    twig:             { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    pebble:           { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    sea_pebble:       { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    sea_stack:        { requiredTool: 'pickaxe', minTier: 9, baseHp: 999, handHarvestable: false },

    // Cây gỗ (cần rìu)
    pine_tree_large:  { requiredTool: 'axe',     minTier: 1, baseHp: 15, handHarvestable: false },
    pine_tree_medium: { requiredTool: 'axe',     minTier: 1, baseHp: 12, handHarvestable: false },
    pine_tree_small:  { requiredTool: 'axe',     minTier: 1, baseHp: 8,  handHarvestable: false },
    oak_tree_large:   { requiredTool: 'axe',     minTier: 1, baseHp: 18, handHarvestable: false },
    oak_tree_medium:  { requiredTool: 'axe',     minTier: 1, baseHp: 12, handHarvestable: false },
    palm_tree:        { requiredTool: 'axe',     minTier: 1, baseHp: 10, handHarvestable: false },
    banana_tree:      { requiredTool: 'axe',     minTier: 1, baseHp: 10, handHarvestable: false },

    // Đá & quặng (cần cuốc)
    river_rock:       { requiredTool: 'pickaxe', minTier: 1, baseHp: 12, handHarvestable: false },
    rock:             { requiredTool: 'pickaxe', minTier: 1, baseHp: 14, handHarvestable: false },
    broken_rock:      { requiredTool: 'pickaxe', minTier: 1, baseHp: 6,  handHarvestable: false },
    ore_coal:         { requiredTool: 'pickaxe', minTier: 1, baseHp: 16, handHarvestable: false },
    ore_iron:         { requiredTool: 'pickaxe', minTier: 2, baseHp: 22, handHarvestable: false },
    ore_gold:         { requiredTool: 'pickaxe', minTier: 3, baseHp: 28, handHarvestable: false },
    ore_diamond:      { requiredTool: 'pickaxe', minTier: 3, baseHp: 36, handHarvestable: false },

    // Đồ vật (tay không)
    red_flower:       { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    yellow_flower:    { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    blue_flower:      { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true },
    daisy_flower:     { requiredTool: null,      minTier: 0, baseHp: 1,  handHarvestable: true }
};

// Thêm vào entities.js
const OBJECT_PROPERTIES = {
    // --- Cây cối ---
    pine_tree_large:  { solid: true, hitbox: { x: -6, y: 6, w: 12, h: 8 } },
    pine_tree_medium: { solid: true, hitbox: { x: -6, y: 6, w: 12, h: 8 } },
    pine_tree_small:  { solid: true, hitbox: { x: -6, y: 6, w: 12, h: 8 } },
    oak_tree_large:   { solid: true, hitbox: { x: -6, y: 6, w: 12, h: 8 } },
    oak_tree_medium:  { solid: true, hitbox: { x: -6, y: 6, w: 12, h: 8 } },
    palm_tree:        { solid: true, hitbox: { x: -8, y: 8, w: 16, h: 8 } },
    banana_tree:      { solid: true, hitbox: { x: 2, y: 6, w: 12, h: 8 } },
    
    // --- Bụi cỏ (Không chặn đường nên không cần hitbox) ---
    bush_large:       { solid: false, hitbox: { x: -8, y: 8, w: 16, h: 8 }},
    bush_small:       { solid: false },
    berry_bush:       { solid: false, hitbox: { x: -8, y: 8, w: 16, h: 8 }},

    // --- Đá & Quặng --- 
    rock:             { solid: true, hitbox: { x: 2, y: 2, w: 12, h: 12 } },
    broken_rock:      { solid: true, hitbox: { x: 2, y: 2, w: 12, h: 12 } },
    ore_coal:         { solid: true, hitbox: { x: 2, y: 2, w: 12, h: 12 } },
    ore_iron:         { solid: true, hitbox: { x: 2, y: 2, w: 12, h: 12 } },
    ore_gold:         { solid: true, hitbox: { x: 2, y: 2, w: 12, h: 12 } },
    ore_diamond:      { solid: true, hitbox: { x: 2, y: 2, w: 12, h: 12 } },
    
    // --- Đồ vật ---
    chest:            { solid: true, hitbox: { x: 2, y: 2, w: 12, h: 12 } },
    yellow_flower:    { solid: false },
    red_flower:       { solid: false },
    blue_flower:      { solid: false },
    daisy_flower:     { solid: false },
    
    // --- Các vật thể khác (nếu có) ---
    altar:            { solid: true, hitbox: { x: 0, y: 0, w: 16, h: 16 } },
    goblin_tent:      { solid: true, hitbox: { x: -8, y: -4, w: 32, h: 20 } },
    tree_stump:       { solid: true, hitbox: { x: -6, y: 6, w: 12, h: 8 } },
    drying_rack:      { solid: true, hitbox: { x: 2, y: 4, w: 12, h: 10 } },
    bed:              { solid: true, hitbox: { x: 1, y: 2, w: 14, h: 12 } },

    // --- Vật nhặt được (không chặn đường) ---
    twig:             { solid: false },
    mushroom:         { solid: false },
    pebble:           { solid: false },
    sea_pebble:       { solid: false },
    // Đá lớn giữa biển (trang trí, nằm trên nước nên vốn không đi tới được)
    sea_stack:        { solid: true, hitbox: { x: 1, y: 2, w: 14, h: 12 } },
    ruin_pillar:      { solid: true, hitbox: { x: 2, y: 2, w: 12, h: 12 } }
};

// Nhớ export ra window để file khác dùng
window.OBJECT_PROPERTIES = OBJECT_PROPERTIES;

/**
 * VÙNG HIỂN THỊ của vật thể (px, gốc = góc trên-trái của ô đăng ký).
 * ------------------------------------------------------------------
 * Đây là nguồn dữ liệu DUY NHẤT cho: vẽ sprite, khung hover, và vùng click.
 * `hitbox` ở trên chỉ dùng cho va chạm (chặn di chuyển) — thường là thân cây,
 * nhỏ hơn nhiều so với tán lá, nên KHÔNG dùng để bắt chuột.
 *
 * ox/oy âm nghĩa là sprite tràn ra ngoài ô (cây cao lên trên, bụi rộng 2 ô).
 */
const OBJECT_VISUALS = {
    // --- Cây (sprite 2x3 chuẩn khớp khít gốc cây 1071+1072 khi chặt đổ; fallback tương thích save cũ) ---
    oak_tree_large:   { tileId: 1110, cols: 2, rows: 3, ox: -16, oy: -32 },
    pine_tree_large:  { tileId: 1110, cols: 2, rows: 3, ox: -16, oy: -32 },
    pine_tree_medium: { tileId: 1110, cols: 2, rows: 3, ox: -16, oy: -32 },
    oak_tree_medium:  { tileId: 1110, cols: 2, rows: 3, ox: -16, oy: -32 },
    oak_tree_small:   { tileId: 1110, cols: 2, rows: 3, ox: -16, oy: -32 },
    palm_tree:        { tileId: 915,  cols: 2, rows: 4, ox: -16, oy: -48 },
    banana_tree:      { tileId: 1162, cols: 2, rows: 2, ox: -8,  oy: -16 },
    bush_large:       { tileId: 1158, cols: 2, rows: 2, ox: -16, oy: -16 },
    berry_bush:       { tileId: 1160, emptyTileId: 1158, cols: 2, rows: 2, ox: -16, oy: -16 },
    bush_small:       { tileId: 1196 },
    grass:            { tileId: 120 },
    goblin_tent:      { tileId: 353, cols: 2, rows: 2, ox: -8, oy: -16 },

    // --- Đá & quặng (1 ô) ---
    rock:             { tileId: 127 },
    broken_rock:      { tileId: 126 },
    ore_coal:         { tileId: 400 },
    ore_iron:         { tileId: 439 },
    ore_gold:         { tileId: 285 },
    ore_diamond:      { tileId: 363 },

    // --- Đồ vật (1 ô) ---
    chest:            { tileId: 80, closedId: 79 },   // closedId: dùng khi đã mở
    blue_flower:      { tileId: 158 },
    daisy_flower:     { tileId: 159 },
    yellow_flower:    { tileId: 160 },
    red_flower:       { tileId: 161 },
    wall:             { tileId: 1113 },
    rabbit_burrow:    { tileId: 40 },

    // --- Vật nhặt được / đá biển (obj.tileId ghi đè biến thể) ---
    twig:             { tileId: 474 },
    mushroom:         { tileId: 157 },
    pebble:           { tileId: 125 },
    sea_pebble:       { tileId: 51 },   // tile có animation sóng
    sea_stack:        { tileId: 129 },

    // --- Vật thể vẽ đặc biệt (animation / nhiều mảnh) -> chỉ khai báo hộp bao ---
    tree_stump:       { tileId: 1071, cols: 2, rows: 1, ox: -16, oy: 0 },
    campfire:         { ox: -8, oy: -16, cols: 2, rows: 2 },
    torch:            { ox: -8, oy: -16, cols: 2, rows: 2 },
    altar:            { ox: -8, oy: 0, cols: 2, rows: 1 },
    ruin_pillar:      { ox: 0, oy: -16, cols: 1, rows: 2 },
    drying_rack:      { tileId: 475 },
    bed:              { ox: 0, oy: 0, cols: 1, rows: 2 }
};

/**
 * Hộp bao (world px) của một vật thể — dùng cho hover / click / khung chọn.
 * @returns {{x:number,y:number,w:number,h:number}}
 */
function getObjectVisualBox(obj) {
    if (!obj) return null;
    const tileX = obj.wx * TILE_SIZE;
    const tileY = obj.wy * TILE_SIZE;
    const v = OBJECT_VISUALS[obj.type];

    if (!v) return { x: tileX, y: tileY, w: TILE_SIZE, h: TILE_SIZE };

    const cols = v.cols || 1;
    const rows = v.rows || 1;
    return {
        x: tileX + (v.ox || 0),
        y: tileY + (v.oy || 0),
        w: cols * TILE_SIZE,
        h: rows * TILE_SIZE
    };
}

/**
 * Vật nhặt bằng CHUỘT PHẢI (hoặc click trái) -> vào thẳng túi đồ.
 * type -> { id: item nhận được, count, label }
 */
const PICKUP_ITEMS = {
    twig:       { id: 'dry_branch', count: 1, label: 'Cành cây khô' },
    mushroom:   { id: 'mushroom', count: 1, label: 'Nấm' },
    pebble:     { id: 'stone',    count: 1, label: 'Đá nhỏ' },
    sea_pebble: { id: 'stone',    count: 1, label: 'Đá nhỏ' }
};
window.PICKUP_ITEMS = PICKUP_ITEMS;

// Export cho world.js / renderer.js / game.js dùng chung
window.OBJECT_VISUALS = OBJECT_VISUALS;
window.getObjectVisualBox = getObjectVisualBox;
window.GATHER_REQUIREMENTS = GATHER_REQUIREMENTS;
