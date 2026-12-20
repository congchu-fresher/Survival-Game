/**
 * Island Adventure - Knapping Stations & Materials Registry
 * ------------------------------------------------------------------
 * Định nghĩa các entity làm bàn gọt (KNAP_STATIONS) và các loại nguyên liệu
 * có thể kéo từ Hotbar vào để gọt (KNAP_MATERIALS).
 * Thêm trạm hoặc nguyên liệu mới chỉ cần khai báo thêm tại đây + công thức
 * tương ứng trong ROCK_RECIPES (src/data/recipes.js).
 */

const KNAP_STATIONS = {
    rock: {
        id: 'rock',
        image: 'assets/UI/Misc/knap_boulder.png',
        scale: 3.3,                 // Phóng to 1.5x (2.2 * 1.5 = 3.3 -> ~634x502 px, tự co nếu màn nhỏ)
        tileSize: 42,               // 28 * 1.5 = 42px (lưới 8x8 = 336x336 px)
        sheetOffset: { x: 0, y: -9 },
        acceptedMaterials: ['stone'],
        oneTimeUse: true,
        depletedType: 'broken_rock',
        depletedTileId: 126
    }
};

const KNAP_MATERIALS = {
    stone: {
        id: 'stone',
        itemIds: ['stone', 'knapping_stone'],
        skillId: 'knapping',
        handImage: 'assets/UI/Misc/knap_hand.png',
        handScale: 2.45,            // 1.65 * 1.5 ≈ 2.45
        handAnchor: { x: 8, y: 39 },
        shades: ['#767d89', '#717884', '#7a818d', '#6e7581', '#747b87'],
        highlightEdge: 'rgba(255, 255, 255, 0.14)',
        shadowEdge: 'rgba(0, 0, 0, 0.28)',
        speckleColor: 'rgba(0, 0, 0, 0.14)',
        particleShades: ['#959ca6', '#747b84', '#b2b8c2', '#5c626a'],
        crackColor: '#1e2124'
    }
};

function getKnapStationForObject(obj) {
    if (!obj || !obj.type) return null;
    return KNAP_STATIONS[obj.type] || null;
}

function getKnapMaterialForItem(itemId, station = null) {
    if (!itemId) return null;
    for (const mat of Object.values(KNAP_MATERIALS)) {
        if (station && Array.isArray(station.acceptedMaterials) && !station.acceptedMaterials.includes(mat.id)) {
            continue;
        }
        if (mat.itemIds.includes(itemId)) return mat;
    }
    return null;
}

window.KNAP_STATIONS = KNAP_STATIONS;
window.KNAP_MATERIALS = KNAP_MATERIALS;
window.getKnapStationForObject = getKnapStationForObject;
window.getKnapMaterialForItem = getKnapMaterialForItem;
