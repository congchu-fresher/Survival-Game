/**
 * Island Adventure - Interactive Crafting Workspace Configuration & Data-Driven Recipes
 * Supports Assembly (tools/weapons), Construction (ground structures on selected tiles),
 * and Processing integration (referencing existing knapping/sharp-stone workflows).
 */

const WORKSPACE_CONFIG = {
    projection: {
        // Angled 2D work surface projection (world workspace coords in [-1..1] -> canvas pixels)
        tiltY: 0.62,
        skewX: -0.14,
        scaleX: 165,
        scaleY: 135,
        zLiftPx: 18
    },

    interaction: {
        snapRadius: 0.24,           // Workspace units for snapping onto valid anchor
        rotateStepDeg: 15,          // Q / E rotation increment
        defaultAngleTolDeg: 22      // Default alignment tolerance in degrees
    },

    qualityWeights: {
        material: 0.40,
        interaction: 0.30,
        skill: 0.20,
        environment: 0.10
    },

    qualityTiers: [
        { id: 'poor',       label: 'Thô Sơ',    minScore: 0.00, color: '#95a5a6', durabilityMult: 0.80, powerMult: 0.90 },
        { id: 'common',     label: 'Thường',    minScore: 0.45, color: '#dfe6e9', durabilityMult: 1.00, powerMult: 1.00 },
        { id: 'good',       label: 'Tốt',       minScore: 0.65, color: '#7bed9f', durabilityMult: 1.18, powerMult: 1.08 },
        { id: 'excellent',  label: 'Xuất Sắc',  minScore: 0.80, color: '#74b9ff', durabilityMult: 1.38, powerMult: 1.16 },
        { id: 'masterwork', label: 'Tuyệt Tác', minScore: 0.92, color: '#f7d547', durabilityMult: 1.65, powerMult: 1.25 }
    ],

    // Base material quality ratings (0..1)
    materialQuality: {
        stone_axe_head: 0.85,
        stone_pickaxe_head: 0.85,
        stone_sword_blade: 0.85,
        sharp_stone: 0.80,
        iron_ingot: 0.95,
        stone: 0.65,
        wood: 0.75,
        plank: 0.82,
        stick: 0.68,
        grass_bundle: 0.70,
        fiber: 0.72,
        coal: 0.80
    }
};

/**
 * Data-driven Interactive Workspace Recipes.
 * Each stage defines placement slots/anchors with accepted item IDs, target position (wx, wy, wz),
 * target rotation (deg), tolerance, and visual shape hints.
 */
const WORKSPACE_RECIPES = {
    // ================= A. ASSEMBLY WORKSPACE (TOOLS & WEAPONS) =================
    stone_axe: {
        id: 'stone_axe',
        name: 'Rìu Đá',
        category: 'Công Cụ (Lắp Ráp)',
        workspaceType: 'assembly',
        requiresTile: false,
        result: { kind: 'item', itemId: 'stone_axe', count: 1 },
        stages: [
            {
                id: 'align_parts',
                title: 'Bước 1: Đặt cán gỗ & đầu rìu đá',
                instruction: 'Kéo Que gỗ vào vị trí cán và Đầu Rìu Đá (hoặc Đá) vào đầu rìu, xoay khớp góc (Q/E/R).',
                slots: [
                    {
                        id: 'handle', label: 'Cán gỗ',
                        accepts: ['wooden_handle', 'stick', 'dry_wood'],
                        wx: 0.0, wy: 0.22, wz: 0,
                        targetRot: 0, rotTol: 25, posTol: 0.22,
                        shape: 'pole_v'
                    },
                    {
                        id: 'axe_head', label: 'Đầu rìu đá (Knapped/Mài)',
                        accepts: ['finished_axe_head', 'stone_axe_head'],
                        wx: 0.14, wy: -0.26, wz: 0.4,
                        targetRot: 0, rotTol: 25, posTol: 0.22,
                        shape: 'axe_head'
                    }
                ]
            },
            {
                id: 'bind_joint',
                title: 'Bước 2: Buộc cố định khớp nối',
                instruction: 'Đặt Dây Thừng Leo hoặc Dây Cỏ Khô vào khớp nối để cố định đầu rìu vào cán.',
                slots: [
                    {
                        id: 'binding', label: 'Dây buộc khớp',
                        accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'],
                        wx: 0.04, wy: -0.24, wz: 0.8,
                        targetRot: 0, rotTol: 180, posTol: 0.24,
                        shape: 'binding'
                    }
                ]
            }
        ]
    },

    stone_pickaxe: {
        id: 'stone_pickaxe',
        name: 'Cuốc Đá',
        category: 'Công Cụ (Lắp Ráp)',
        workspaceType: 'assembly',
        requiresTile: false,
        result: { kind: 'item', itemId: 'stone_pickaxe', count: 1 },
        stages: [
            {
                id: 'align_pickaxe',
                title: 'Bước 1: Đặt cán gỗ & đầu cuốc đá',
                instruction: 'Đặt Cán Gỗ (hoặc Que gỗ) và Đầu Cuốc Đá (Knapping) ngang đỉnh cán.',
                slots: [
                    { id: 'handle', label: 'Cán cuốc gỗ', accepts: ['wooden_handle', 'stick', 'dry_wood'], wx: 0.0, wy: 0.22, wz: 0, targetRot: 0, rotTol: 25, posTol: 0.22, shape: 'pole_v' },
                    { id: 'pick_head', label: 'Đầu cuốc đá', accepts: ['stone_pickaxe_head'], wx: 0.0, wy: -0.28, wz: 0.4, targetRot: 0, rotTol: 25, posTol: 0.22, shape: 'axe_head' }
                ]
            },
            {
                id: 'bind_pickaxe',
                title: 'Bước 2: Buộc cố định đầu cuốc',
                instruction: 'Quấn Dây Thừng Leo hoặc Dây Cỏ Khô quanh khớp chữ T.',
                slots: [
                    { id: 'binding', label: 'Dây buộc khớp', accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'], wx: 0.0, wy: -0.24, wz: 0.8, targetRot: 0, rotTol: 180, posTol: 0.24, shape: 'binding' }
                ]
            }
        ]
    },

    stone_knife: {
        id: 'stone_knife',
        name: 'Dao Đá',
        category: 'Công Cụ (Lắp Ráp)',
        workspaceType: 'assembly',
        requiresTile: false,
        result: { kind: 'item', itemId: 'stone_knife', count: 1 },
        stages: [
            {
                id: 'align_knife',
                title: 'Bước 1: Lắp lưỡi đá vào cán dao',
                instruction: 'Đặt Cán Gỗ (hoặc Que gỗ) và Lưỡi Đá Ghè / Lưỡi Mài Sắc vào đầu cán.',
                slots: [
                    { id: 'knife_handle', label: 'Cán dao gỗ', accepts: ['wooden_handle', 'stick'], wx: 0.0, wy: 0.24, wz: 0, targetRot: 0, rotTol: 22, posTol: 0.22, shape: 'pole_v' },
                    { id: 'knife_blade', label: 'Lưỡi đá', accepts: ['finished_blade', 'stone_sword_blade'], wx: 0.0, wy: -0.22, wz: 0.35, targetRot: 0, rotTol: 22, posTol: 0.22, shape: 'spear_tip' }
                ]
            },
            {
                id: 'bind_knife',
                title: 'Bước 2: Quấn dây cố định chuôi dao',
                instruction: 'Dùng Dây Thừng Leo hoặc Dây Cỏ Khô quấn chặt chuôi dao.',
                slots: [
                    { id: 'knife_bind', label: 'Dây buộc chuôi', accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'], wx: 0.0, wy: 0.02, wz: 0.75, targetRot: 0, rotTol: 180, posTol: 0.24, shape: 'binding' }
                ]
            }
        ]
    },

    stone_sword: {
        id: 'stone_sword',
        name: 'Kiếm Đá',
        category: 'Vũ Khí (Lắp Ráp)',
        workspaceType: 'assembly',
        requiresTile: false,
        result: { kind: 'item', itemId: 'stone_sword', count: 1 },
        stages: [
            {
                id: 'align_sword',
                title: 'Bước 1: Gắn lưỡi đá vào chuôi kiếm',
                instruction: 'Đặt Cán Gỗ và căn chỉnh Lưỡi Đá Ghè / Lưỡi Mài Sắc thẳng trục.',
                slots: [
                    { id: 'sword_hilt', label: 'Chuôi gỗ', accepts: ['wooden_handle', 'stick', 'dry_wood'], wx: 0.0, wy: 0.30, wz: 0, targetRot: 0, rotTol: 20, posTol: 0.22, shape: 'pole_v' },
                    { id: 'sword_blade', label: 'Lưỡi đá', accepts: ['finished_blade', 'stone_sword_blade'], wx: 0.0, wy: -0.24, wz: 0.4, targetRot: 0, rotTol: 20, posTol: 0.22, shape: 'spear_tip' }
                ]
            },
            {
                id: 'bind_sword',
                title: 'Bước 2: Buộc chặt đốc kiếm',
                instruction: 'Dùng Dây Thừng Leo hoặc Dây Cỏ Khô buộc cố định lưỡi và chuôi.',
                slots: [
                    { id: 'sword_bind', label: 'Dây buộc chuôi', accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'], wx: 0.0, wy: 0.06, wz: 0.8, targetRot: 0, rotTol: 180, posTol: 0.24, shape: 'binding' }
                ]
            }
        ]
    },

    // ================= C. MATERIAL PROCESSING WORKSPACE RECIPES =================
    break_stone: {
        id: 'break_stone',
        name: 'Đập Tách Đá Thô',
        category: 'Chế Biến Đá',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'small_stone', count: 2 },
        stages: [
            {
                id: 'place_stones',
                title: 'Bước 1: Đặt Đá Thô & Đá Đập',
                instruction: 'Đặt 1 viên Đá Thô làm phôi dưới và 1 viên Đá Thô phía trên để đập tách thành Đá Nhỏ.',
                slots: [
                    { id: 'base_stone', label: 'Đá Thô (Phôi)', accepts: ['stone'], wx: 0.0, wy: 0.14, wz: 0, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'rock' },
                    { id: 'hammer_stone', label: 'Đá Đập', accepts: ['stone'], wx: 0.06, wy: -0.18, wz: 0.5, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'rock' }
                ]
            }
        ]
    },

    finish_axe_head: {
        id: 'finish_axe_head',
        name: 'Mài Sắc Đầu Rìu Đá',
        category: 'Hoàn Thiện Đá',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'finished_axe_head', count: 1 },
        stages: [
            {
                id: 'grind_axe',
                title: 'Bước 1: Căn chỉnh đầu rìu & mài cạnh',
                instruction: 'Đặt Đầu Rìu Đá (Bán TP) lên bàn và dùng Đá Nhỏ mài nhẵn cạnh sắc.',
                slots: [
                    { id: 'raw_head', label: 'Đầu Rìu Đá (Bán TP)', accepts: ['stone_axe_head'], wx: 0.0, wy: 0.06, wz: 0, targetRot: 0, rotTol: 25, posTol: 0.22, shape: 'axe_head' },
                    { id: 'grinder', label: 'Đá Mài (Đá Nhỏ)', accepts: ['small_stone', 'stone'], wx: 0.20, wy: -0.10, wz: 0.4, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'rock' }
                ]
            }
        ]
    },

    finish_blade: {
        id: 'finish_blade',
        name: 'Mài Sắc Lưỡi Đá',
        category: 'Hoàn Thiện Đá',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'finished_blade', count: 1 },
        stages: [
            {
                id: 'grind_blade',
                title: 'Bước 1: Mài sắc lưỡi đá ghè',
                instruction: 'Đặt Lưỡi Đá Ghè (Bán TP) thẳng trục và đặt Đá Nhỏ mài cạnh bén.',
                slots: [
                    { id: 'raw_blade', label: 'Lưỡi Đá Ghè', accepts: ['stone_sword_blade'], wx: 0.0, wy: 0.04, wz: 0, targetRot: 0, rotTol: 22, posTol: 0.22, shape: 'spear_tip' },
                    { id: 'grinder', label: 'Đá Mài (Đá Nhỏ)', accepts: ['small_stone', 'stone'], wx: 0.18, wy: -0.08, wz: 0.4, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'rock' }
                ]
            }
        ]
    },

    finish_spearhead: {
        id: 'finish_spearhead',
        name: 'Mài Sắc Mũi Giáo Đá',
        category: 'Hoàn Thiện Đá',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'finished_spearhead', count: 1 },
        stages: [
            {
                id: 'grind_spear',
                title: 'Bước 1: Mài nhọn mũi giáo đá',
                instruction: 'Đặt Mũi Giáo Đá (Bán TP) và dùng Đá Nhỏ mài hai cạnh sắc.',
                slots: [
                    { id: 'raw_tip', label: 'Mũi Giáo Đá', accepts: ['stone_spearhead'], wx: 0.0, wy: 0.04, wz: 0, targetRot: 0, rotTol: 22, posTol: 0.22, shape: 'spear_tip' },
                    { id: 'grinder', label: 'Đá Mài (Đá Nhỏ)', accepts: ['small_stone', 'stone'], wx: 0.18, wy: -0.10, wz: 0.4, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'rock' }
                ]
            }
        ]
    },

    process_vine_fiber: {
        id: 'process_vine_fiber',
        name: 'Tước Sợi Dây Leo',
        category: 'Chế Biến Hữu Cơ',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'vine_fiber', count: 2 },
        stages: [
            {
                id: 'strip_vine',
                title: 'Bước 1: Trải thẳng Dây Leo Khô để tước sợi',
                instruction: 'Kéo Dây Leo Khô đặt thẳng hàng lên bàn chế biến để tách thành Sợi Dây Leo.',
                slots: [
                    { id: 'dry_vine_slot', label: 'Dây Leo Khô', accepts: ['dried_vine'], wx: 0.0, wy: 0.0, wz: 0, targetRot: 0, rotTol: 25, posTol: 0.24, shape: 'pole_h' }
                ]
            }
        ]
    },

    braid_vine_cord: {
        id: 'braid_vine_cord',
        name: 'Bện Dây Thừng Leo',
        category: 'Chế Biến Hữu Cơ',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'braided_vine_cord', count: 1 },
        stages: [
            {
                id: 'align_vine_strands',
                title: 'Bước 1: Xếp song song 2 bó Sợi Dây Leo & bện xoắn',
                instruction: 'Đặt 2 Sợi Dây Leo song song cân xứng để bện thành Dây Thừng Leo siêu bền.',
                slots: [
                    { id: 'strand_a', label: 'Sợi Leo A', accepts: ['vine_fiber'], wx: -0.18, wy: 0.0, wz: 0, targetRot: 0, rotTol: 22, posTol: 0.22, shape: 'pole_v' },
                    { id: 'strand_b', label: 'Sợi Leo B', accepts: ['vine_fiber'], wx: 0.18,  wy: 0.0, wz: 0.2, targetRot: 0, rotTol: 22, posTol: 0.22, shape: 'pole_v' }
                ]
            }
        ]
    },

    braid_grass_cord: {
        id: 'braid_grass_cord',
        name: 'Bện Dây Cỏ Khô',
        category: 'Chế Biến Hữu Cơ',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'braided_grass', count: 1 },
        stages: [
            {
                id: 'align_grass_strands',
                title: 'Bước 1: Xếp 2 bó Cỏ Khô & bện xoắn',
                instruction: 'Đặt 2 bó Cỏ Khô song song và căn chỉnh để bện thành Dây Cỏ Khô.',
                slots: [
                    { id: 'grass_a', label: 'Bó Cỏ Khô A', accepts: ['dry_grass'], wx: -0.18, wy: 0.0, wz: 0, targetRot: 0, rotTol: 25, posTol: 0.24, shape: 'pole_v' },
                    { id: 'grass_b', label: 'Bó Cỏ Khô B', accepts: ['dry_grass'], wx: 0.18,  wy: 0.0, wz: 0.2, targetRot: 0, rotTol: 25, posTol: 0.24, shape: 'pole_v' }
                ]
            }
        ]
    },

    bundle_dry_leaves: {
        id: 'bundle_dry_leaves',
        name: 'Bó Lá Khô Lợp Mái',
        category: 'Chế Biến Hữu Cơ',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'leaf_bundle', count: 1 },
        stages: [
            {
                id: 'stack_leaves',
                title: 'Bước 1: Xếp 3 lớp Lá Khô chồng khít',
                instruction: 'Xếp 3 phần Lá Khô chồng đều để tạo lớp lợp mái chống nắng/mưa.',
                slots: [
                    { id: 'leaf_1', label: 'Lớp Lá 1', accepts: ['dry_leaves'], wx: -0.18, wy: 0.05, wz: 0, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' },
                    { id: 'leaf_2', label: 'Lớp Lá 2', accepts: ['dry_leaves'], wx: 0.0,   wy: 0.0,  wz: 0.2, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' },
                    { id: 'leaf_3', label: 'Lớp Lá 3', accepts: ['dry_leaves'], wx: 0.18,  wy: 0.05, wz: 0.4, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' }
                ]
            },
            {
                id: 'tie_leaf_bundle',
                title: 'Bước 2: Buộc cố định bó lá',
                instruction: 'Dùng Dây Cỏ Khô hoặc Dây Thừng Leo buộc chặt bó lá.',
                slots: [
                    { id: 'bundle_tie', label: 'Dây buộc bó lá', accepts: ['braided_vine_cord', 'braided_grass', 'fiber'], wx: 0.0, wy: 0.02, wz: 0.7, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' }
                ]
            }
        ]
    },

    stone_spear: {
        id: 'stone_spear',
        name: 'Giáo Đá',
        category: 'Vũ Khí (Lắp Ráp)',
        workspaceType: 'assembly',
        requiresTile: false,
        result: { kind: 'item', itemId: 'stone_spear', count: 1 },
        stages: [
            {
                id: 'shaft_and_tip',
                title: 'Bước 1: Ghép thân giáo & mũi đá sắc',
                instruction: 'Đặt 2 Que gỗ nối dài làm thân giáo và Đá Sắc (hoặc Đá) ở đầu mũi giáo.',
                slots: [
                    {
                        id: 'shaft_low', label: 'Thân giáo',
                        accepts: ['wooden_shaft', 'stick'],
                        wx: 0.0, wy: 0.34, wz: 0,
                        targetRot: 0, rotTol: 20, posTol: 0.22,
                        shape: 'pole_v'
                    },
                    {
                        id: 'shaft_high', label: 'Đoạn nối thân',
                        accepts: ['wooden_shaft', 'stick'],
                        wx: 0.0, wy: -0.04, wz: 0.1,
                        targetRot: 0, rotTol: 20, posTol: 0.22,
                        shape: 'pole_v'
                    },
                    {
                        id: 'spear_tip', label: 'Mũi giáo đá (Knapped/Mài)',
                        accepts: ['finished_spearhead', 'stone_spearhead'],
                        wx: 0.0, wy: -0.44, wz: 0.4,
                        targetRot: 0, rotTol: 22, posTol: 0.22,
                        shape: 'spear_tip'
                    }
                ]
            },
            {
                id: 'bind_spear',
                title: 'Bước 2: Quấn dây cố định mũi giáo',
                instruction: 'Đặt Dây Thừng Leo hoặc Dây Cỏ Khô vào cổ mũi giáo để buộc chặt.',
                slots: [
                    {
                        id: 'collar_bind', label: 'Buộc cổ giáo',
                        accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine', 'fiber'],
                        wx: 0.0, wy: -0.32, wz: 0.8,
                        targetRot: 0, rotTol: 180, posTol: 0.24,
                        shape: 'binding'
                    }
                ]
            }
        ]
    },

    wooden_bow: {
        id: 'wooden_bow',
        name: 'Cung Săn',
        category: 'Vũ Khí (Lắp Ráp)',
        workspaceType: 'assembly',
        requiresTile: false,
        result: { kind: 'item', itemId: 'wooden_bow', count: 1 },
        stages: [
            {
                id: 'bow_stave',
                title: 'Bước 1: Tạo khung thân cung',
                instruction: 'Đặt Gỗ / Que gỗ vào 2 cánh cung trên và dưới.',
                slots: [
                    {
                        id: 'limb_top', label: 'Cánh cung trên',
                        accepts: ['wood', 'stick'],
                        wx: -0.10, wy: -0.26, wz: 0.1,
                        targetRot: 30, rotTol: 35, posTol: 0.24,
                        shape: 'pole_v'
                    },
                    {
                        id: 'limb_bot', label: 'Cánh cung dưới',
                        accepts: ['wood', 'stick'],
                        wx: -0.10, wy: 0.26, wz: 0.1,
                        targetRot: -30, rotTol: 35, posTol: 0.24,
                        shape: 'pole_v'
                    }
                ]
            },
            {
                id: 'bow_string',
                title: 'Bước 2: Căng dây cung',
                instruction: 'Đặt Bó Cỏ / Sợi vào 2 đầu mấu cung để căng dây.',
                slots: [
                    {
                        id: 'nock_top', label: 'Mấu dây trên',
                        accepts: ['grass_bundle', 'fiber'],
                        wx: 0.18, wy: -0.24, wz: 0.5,
                        targetRot: 0, rotTol: 180, posTol: 0.25,
                        shape: 'binding'
                    },
                    {
                        id: 'nock_bot', label: 'Mấu dây dưới',
                        accepts: ['grass_bundle', 'fiber'],
                        wx: 0.18, wy: 0.24, wz: 0.5,
                        targetRot: 0, rotTol: 180, posTol: 0.25,
                        shape: 'binding'
                    }
                ]
            }
        ]
    },

    // ================= B. CONSTRUCTION WORKSPACE (GROUND STRUCTURES) =================
    area_campfire: {
        id: 'area_campfire',
        name: 'Lửa Trại',
        category: 'Xây Dựng (Mặt Đất)',
        workspaceType: 'construction',
        requiresTile: true,
        areaRecipeId: 'area_campfire',
        result: { kind: 'structure', itemId: 'campfire' },
        stages: [
            {
                id: 'foundation_stones',
                title: 'Bước 1: Xếp vòng đá nền',
                instruction: 'Đặt 3 viên Đá quanh vòng tròn nền để chắn gió và giữ nhiệt.',
                slots: [
                    { id: 'stone_n',  label: 'Đá nền Bắc',   accepts: ['stone'], wx: 0.00,  wy: -0.36, wz: 0, targetRot: 0, rotTol: 180, posTol: 0.24, shape: 'stone' },
                    { id: 'stone_sw', label: 'Đá nền Tây Nam', accepts: ['stone'], wx: -0.34, wy: 0.24,  wz: 0, targetRot: 0, rotTol: 180, posTol: 0.24, shape: 'stone' },
                    { id: 'stone_se', label: 'Đá nền Đông Nam', accepts: ['stone'], wx: 0.34,  wy: 0.24,  wz: 0, targetRot: 0, rotTol: 180, posTol: 0.24, shape: 'stone' }
                ]
            },
            {
                id: 'tinder_kindling',
                title: 'Bước 2: Đặt mồi lửa & củi (chưa châm lửa)',
                instruction: 'Xếp Củi / Gỗ / Cỏ khô vào giữa vòng đá. Sau khi xây xong hãy tương tác để đánh lửa.',
                slots: [
                    { id: 'fuel_1', label: 'Củi lõi 1', accepts: ['firewood', 'dry_wood', 'wood', 'stick'], wx: -0.10, wy: -0.02, wz: 0.35, targetRot: 45,  rotTol: 45, posTol: 0.24, shape: 'log' },
                    { id: 'fuel_2', label: 'Củi lõi 2', accepts: ['firewood', 'dry_wood', 'wood', 'stick'], wx: 0.10,  wy: -0.02, wz: 0.55, targetRot: -45, rotTol: 45, posTol: 0.24, shape: 'log' },
                    { id: 'fuel_3', label: 'Mồi / Củi đỉnh', accepts: ['dry_grass', 'dry_leaves', 'bark', 'firewood', 'dry_wood', 'wood', 'stick', 'coal'], wx: 0.0, wy: 0.08, wz: 0.80, targetRot: 0, rotTol: 180, posTol: 0.24, shape: 'log' }
                ]
            }
        ]
    },

    area_drying_rack: {
        id: 'area_drying_rack',
        name: 'Cọc Phơi',
        category: 'Xây Dựng (Mặt Đất)',
        workspaceType: 'construction',
        requiresTile: true,
        areaRecipeId: 'area_drying_rack',
        result: { kind: 'structure', itemId: 'drying_rack' },
        stages: [
            {
                id: 'supporting_sides',
                title: 'Bước 1: Dựng 2 chân chữ A (4 cọc/que gỗ)',
                instruction: 'Đặt 2 Cọc Chống (hoặc Que gỗ) mỗi bên tạo 2 chân chữ A vững chắc.',
                slots: [
                    { id: 'side_l_1', label: 'Chân trái A', accepts: ['wooden_support', 'stick'], wx: -0.44, wy: 0.20, wz: 0, targetRot: 15,  rotTol: 30, posTol: 0.24, shape: 'pole_v' },
                    { id: 'side_l_2', label: 'Chân trái B', accepts: ['wooden_support', 'stick'], wx: -0.28, wy: 0.20, wz: 0.1, targetRot: -15, rotTol: 30, posTol: 0.24, shape: 'pole_v' },
                    { id: 'side_r_1', label: 'Chân phải A', accepts: ['wooden_support', 'stick'], wx: 0.28,  wy: 0.20, wz: 0, targetRot: 15,  rotTol: 30, posTol: 0.24, shape: 'pole_v' },
                    { id: 'side_r_2', label: 'Chân phải B', accepts: ['wooden_support', 'stick'], wx: 0.44,  wy: 0.20, wz: 0.1, targetRot: -15, rotTol: 30, posTol: 0.24, shape: 'pole_v' }
                ]
            },
            {
                id: 'bind_supports',
                title: 'Bước 2: Buộc cố định 2 đỉnh chân',
                instruction: 'Dùng Dây Thừng Leo hoặc Dây Cỏ Khô buộc chặt cả 2 đỉnh chân.',
                slots: [
                    { id: 'bind_left',  label: 'Buộc đỉnh trái', accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine'], wx: -0.36, wy: -0.18, wz: 0.55, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' },
                    { id: 'bind_right', label: 'Buộc đỉnh phải', accepts: ['braided_vine_cord', 'braided_grass', 'mountain_vine'], wx: 0.36,  wy: -0.18, wz: 0.55, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' }
                ]
            },
            {
                id: 'install_crossbar',
                title: 'Bước 3: Gác xà ngang thứ 5',
                instruction: 'Đặt Xà Ngang Gỗ (hoặc Que gỗ thứ 5) xoay ngang 90° (phím R) gác lên 2 đỉnh.',
                slots: [
                    { id: 'crossbar', label: 'Xà ngang (90°)', accepts: ['wooden_crossbar', 'stick'], wx: 0.0, wy: -0.22, wz: 0.90, targetRot: 90, rotTol: 25, posTol: 0.26, shape: 'pole_h' }
                ]
            }
        ]
    },

    // ================= D. SHELTER COMPONENTS & STAGED SHELTER CONSTRUCTION =================
    wooden_frame: {
        id: 'wooden_frame',
        name: 'Khung Gỗ Chịu Lực',
        category: 'Cấu Kiện Xây Dựng',
        workspaceType: 'assembly',
        requiresTile: false,
        result: { kind: 'item', itemId: 'wooden_frame', count: 1 },
        stages: [
            {
                id: 'frame_poles',
                title: 'Bước 1: Đặt 2 Cọc Chống & 1 Xà Ngang',
                instruction: 'Đặt 2 Cọc Chống Gỗ hai bên và 1 Xà Ngang Gỗ (xoay 90°) ở phía trên.',
                slots: [
                    { id: 'sup_l', label: 'Cọc Chống Trái', accepts: ['wooden_support'], wx: -0.26, wy: 0.14, wz: 0, targetRot: 12, rotTol: 28, posTol: 0.24, shape: 'pole_v' },
                    { id: 'sup_r', label: 'Cọc Chống Phải', accepts: ['wooden_support'], wx: 0.26,  wy: 0.14, wz: 0, targetRot: -12, rotTol: 28, posTol: 0.24, shape: 'pole_v' },
                    { id: 'beam',  label: 'Xà Ngang (90°)', accepts: ['wooden_crossbar'], wx: 0.0, wy: -0.22, wz: 0.4, targetRot: 90, rotTol: 25, posTol: 0.25, shape: 'pole_h' }
                ]
            },
            {
                id: 'frame_bind',
                title: 'Bước 2: Buộc cố định khung',
                instruction: 'Dùng Dây Thừng Leo hoặc Dây Cỏ Khô buộc chặt khớp khung gỗ.',
                slots: [
                    { id: 'bind', label: 'Dây buộc khung', accepts: ['braided_vine_cord', 'braided_grass'], wx: 0.0, wy: -0.20, wz: 0.8, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' }
                ]
            }
        ]
    },

    thatch_panel: {
        id: 'thatch_panel',
        name: 'Tấm Vách / Mái Cỏ',
        category: 'Cấu Kiện Xây Dựng',
        workspaceType: 'processing',
        requiresTile: false,
        result: { kind: 'item', itemId: 'thatch_panel', count: 1 },
        stages: [
            {
                id: 'layer_grass',
                title: 'Bước 1: Xếp 3 lớp Cỏ Khô thành tấm dày',
                instruction: 'Đặt 3 bó Cỏ Khô song song sát nhau để tạo lớp chống mưa.',
                slots: [
                    { id: 'g1', label: 'Lớp Cỏ Khô 1', accepts: ['dry_grass'], wx: -0.22, wy: 0.0, wz: 0, targetRot: 0, rotTol: 30, posTol: 0.25, shape: 'tinder' },
                    { id: 'g2', label: 'Lớp Cỏ Khô 2', accepts: ['dry_grass'], wx: 0.0,   wy: 0.0, wz: 0.15, targetRot: 0, rotTol: 30, posTol: 0.25, shape: 'tinder' },
                    { id: 'g3', label: 'Lớp Cỏ Khô 3', accepts: ['dry_grass'], wx: 0.22,  wy: 0.0, wz: 0.30, targetRot: 0, rotTol: 30, posTol: 0.25, shape: 'tinder' }
                ]
            },
            {
                id: 'bind_thatch',
                title: 'Bước 2: Buộc cố định tấm cỏ',
                instruction: 'Dùng Dây Thừng Leo hoặc Dây Cỏ Khô buộc chặt tấm cỏ khô.',
                slots: [
                    { id: 'tie', label: 'Dây buộc tấm', accepts: ['braided_vine_cord', 'braided_grass'], wx: 0.0, wy: 0.0, wz: 0.7, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' }
                ]
            }
        ]
    },

    area_shelter_leanto: {
        id: 'area_shelter_leanto',
        name: 'Lều Nghiêng (Lean-to)',
        category: 'Nơi Trú Ẩn (2×2)',
        workspaceType: 'construction',
        requiresTile: true,
        areaRecipeId: 'area_shelter_leanto',
        result: { kind: 'structure', itemId: 'shelter_leanto' },
        stages: [
            {
                id: 'frame',
                title: 'Giai đoạn 1 (Frame): Dựng cột & xà đỡ nghiêng',
                instruction: 'Đặt 2 Cọc Chống Gỗ hai bên và 1 Xà Ngang Gỗ (xoay 90°) phía trên.',
                slots: [
                    { id: 'sup_l', label: 'Cột Trái', accepts: ['wooden_support'], wx: -0.36, wy: 0.14, wz: 0, targetRot: 0, rotTol: 25, posTol: 0.24, shape: 'pole_v' },
                    { id: 'sup_r', label: 'Cột Phải', accepts: ['wooden_support'], wx: 0.36,  wy: 0.14, wz: 0, targetRot: 0, rotTol: 25, posTol: 0.24, shape: 'pole_v' },
                    { id: 'beam',  label: 'Xà Đỡ (90°)', accepts: ['wooden_crossbar'], wx: 0.0, wy: -0.24, wz: 0.4, targetRot: 90, rotTol: 25, posTol: 0.25, shape: 'pole_h' }
                ]
            },
            {
                id: 'assembly',
                title: 'Giai đoạn 2 (Assembly): Buộc cố định khung',
                instruction: 'Buộc 2 đầu khớp bằng Dây Thừng Leo hoặc Dây Cỏ Khô.',
                slots: [
                    { id: 'bind_l', label: 'Buộc Khớp Trái', accepts: ['braided_vine_cord', 'braided_grass'], wx: -0.34, wy: -0.22, wz: 0.65, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' },
                    { id: 'bind_r', label: 'Buộc Khớp Phải', accepts: ['braided_vine_cord', 'braided_grass'], wx: 0.34,  wy: -0.22, wz: 0.65, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' }
                ]
            },
            {
                id: 'roofing',
                title: 'Giai đoạn 3 (Roofing): Lợp mái che nghiêng',
                instruction: 'Phủ 2 Bó Lá Lợp Mái hoặc Tấm Mái Cỏ lên khung để hoàn thiện nơi trú ẩn.',
                slots: [
                    { id: 'roof_l', label: 'Mái Trái', accepts: ['thatch_panel', 'leaf_bundle'], wx: -0.20, wy: 0.02, wz: 0.90, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' },
                    { id: 'roof_r', label: 'Mái Phải', accepts: ['thatch_panel', 'leaf_bundle'], wx: 0.20,  wy: 0.02, wz: 0.90, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' }
                ]
            }
        ]
    },

    area_shelter_aframe: {
        id: 'area_shelter_aframe',
        name: 'Lều Chữ A (A-Frame)',
        category: 'Nơi Trú Ẩn (2×2)',
        workspaceType: 'construction',
        requiresTile: true,
        areaRecipeId: 'area_shelter_aframe',
        result: { kind: 'structure', itemId: 'shelter_aframe' },
        stages: [
            {
                id: 'frame',
                title: 'Giai đoạn 1 (Frame): Dựng 2 Khung Chữ A & Xà Đỉnh',
                instruction: 'Đặt 2 Khung Gỗ Chịu Lực trước/sau và gác Xà Ngang Gỗ (90°) nối đỉnh.',
                slots: [
                    { id: 'fr_l', label: 'Khung Chữ A Trái', accepts: ['wooden_frame'], wx: -0.32, wy: 0.08, wz: 0, targetRot: 0, rotTol: 25, posTol: 0.25, shape: 'pole_v' },
                    { id: 'fr_r', label: 'Khung Chữ A Phải', accepts: ['wooden_frame'], wx: 0.32,  wy: 0.08, wz: 0, targetRot: 0, rotTol: 25, posTol: 0.25, shape: 'pole_v' },
                    { id: 'ridge', label: 'Xà Đỉnh (90°)', accepts: ['wooden_crossbar'], wx: 0.0, wy: -0.26, wz: 0.45, targetRot: 90, rotTol: 25, posTol: 0.25, shape: 'pole_h' }
                ]
            },
            {
                id: 'assembly',
                title: 'Giai đoạn 2 (Assembly): Giằng dây cố định 2 đầu khung',
                instruction: 'Cố định 2 đỉnh khung chữ A bằng Dây Thừng Leo hoặc Dây Cỏ Khô.',
                slots: [
                    { id: 'bind_l', label: 'Giằng Đỉnh Trái', accepts: ['braided_vine_cord', 'braided_grass'], wx: -0.30, wy: -0.24, wz: 0.70, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' },
                    { id: 'bind_r', label: 'Giằng Đỉnh Phải', accepts: ['braided_vine_cord', 'braided_grass'], wx: 0.30,  wy: -0.24, wz: 0.70, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' }
                ]
            },
            {
                id: 'roofing',
                title: 'Giai đoạn 3 (Roofing): Lợp 2 mái kín chống mưa gió',
                instruction: 'Phủ Tấm Mái Cỏ (hoặc Bó Lá Lợp Mái) lên 2 mái nghiêng để hoàn thiện.',
                slots: [
                    { id: 'roof_a', label: 'Mái Trước', accepts: ['thatch_panel', 'leaf_bundle'], wx: -0.18, wy: 0.04, wz: 0.95, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' },
                    { id: 'roof_b', label: 'Mái Sau',   accepts: ['thatch_panel', 'leaf_bundle'], wx: 0.18,  wy: 0.04, wz: 0.95, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' }
                ]
            }
        ]
    },

    area_shelter_hut: {
        id: 'area_shelter_hut',
        name: 'Nhà Gỗ Nhỏ (Small Hut)',
        category: 'Nơi Trú Ẩn (3×2)',
        workspaceType: 'construction',
        requiresTile: true,
        areaRecipeId: 'area_shelter_hut',
        result: { kind: 'structure', itemId: 'shelter_hut' },
        stages: [
            {
                id: 'foundation',
                title: 'Giai đoạn 1 (Foundation): Lát nền móng gỗ',
                instruction: 'Đặt 2 Sàn Gỗ (hoặc Ván Gỗ) tạo nền móng vững chắc chống ẩm đất.',
                slots: [
                    { id: 'fnd_l', label: 'Nền Trái', accepts: ['floor_wood', 'plank'], wx: -0.22, wy: 0.22, wz: 0, targetRot: 0, rotTol: 30, posTol: 0.25, shape: 'log' },
                    { id: 'fnd_r', label: 'Nền Phải', accepts: ['floor_wood', 'plank'], wx: 0.22,  wy: 0.22, wz: 0, targetRot: 0, rotTol: 30, posTol: 0.25, shape: 'log' }
                ]
            },
            {
                id: 'frame',
                title: 'Giai đoạn 2 (Frame): Dựng 2 Khung Gỗ & Vách Chắn Gió',
                instruction: 'Đặt 2 Khung Gỗ Chịu Lực và 2 Vách Gỗ (hoặc Tấm Cỏ) che chắn gió lạnh.',
                slots: [
                    { id: 'fr_l', label: 'Khung Trái', accepts: ['wooden_frame'], wx: -0.34, wy: 0.0, wz: 0.2, targetRot: 0, rotTol: 25, posTol: 0.25, shape: 'pole_v' },
                    { id: 'fr_r', label: 'Khung Phải', accepts: ['wooden_frame'], wx: 0.34,  wy: 0.0, wz: 0.2, targetRot: 0, rotTol: 25, posTol: 0.25, shape: 'pole_v' },
                    { id: 'wl_l', label: 'Vách Trái',  accepts: ['wall_wood', 'thatch_panel'], wx: -0.14, wy: -0.06, wz: 0.4, targetRot: 0, rotTol: 30, posTol: 0.25, shape: 'log' },
                    { id: 'wl_r', label: 'Vách Phải',  accepts: ['wall_wood', 'thatch_panel'], wx: 0.14,  wy: -0.06, wz: 0.4, targetRot: 0, rotTol: 30, posTol: 0.25, shape: 'log' }
                ]
            },
            {
                id: 'roofing',
                title: 'Giai đoạn 3 (Roofing): Buộc giằng & Lợp mái kín',
                instruction: 'Cố định bằng 2 dây buộc và lợp 2 Tấm Mái Cỏ (hoặc Bó Lá) lên đỉnh mái.',
                slots: [
                    { id: 'bind_1', label: 'Dây Giằng Trái', accepts: ['braided_vine_cord', 'braided_grass'], wx: -0.30, wy: -0.22, wz: 0.7, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' },
                    { id: 'bind_2', label: 'Dây Giằng Phải', accepts: ['braided_vine_cord', 'braided_grass'], wx: 0.30,  wy: -0.22, wz: 0.7, targetRot: 0, rotTol: 180, posTol: 0.25, shape: 'binding' },
                    { id: 'roof_1', label: 'Mái Kín Trái',   accepts: ['thatch_panel', 'leaf_bundle'], wx: -0.16, wy: -0.12, wz: 0.95, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' },
                    { id: 'roof_2', label: 'Mái Kín Phải',   accepts: ['thatch_panel', 'leaf_bundle'], wx: 0.16,  wy: -0.12, wz: 0.95, targetRot: 0, rotTol: 45, posTol: 0.26, shape: 'tinder' }
                ]
            }
        ]
    }
};

window.WORKSPACE_CONFIG = WORKSPACE_CONFIG;
window.WORKSPACE_RECIPES = WORKSPACE_RECIPES;
