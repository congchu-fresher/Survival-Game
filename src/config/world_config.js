/**
 * Island Adventure - Procedural World Generation Parameters
 */

const DEFAULT_WORLD_CONFIG = {
    // Tần số thấp: lục địa và biome trải dài thành mảng lớn thay vì đổi
    // liên tục trong vài màn hình. Warp vẫn giữ đường bờ hữu cơ.
    warpScale: 0.008,
    warpStrength: 20.0,

    continentScale: 0.0042,
    continentOctaves: 4,
    // Hạ bias để các lục địa được ngăn bằng biển sâu/lớn rõ ràng.
    landmassBias: -0.04,
    spawnSafeRadius: 36,
    spawnSafeBoost: 0.52,
    spawnFlatRadius: 14,
    spawnTargetElevation: 0.22,

    erosionScale: 0.007,
    erosionStrength: 0.25,

    // Larger mountain fields form readable plateau shapes instead of many
    // tiny elevation steps.
    ridgeScale: 0.008,
    ridgeOctaves: 4,
    // Núi cao hơn để đủ chỗ cho nhiều tầng.
    mountainWeight: 0.82,
    wildness: 0.10,
    canyonDepth: 0.08,

    temperatureScale: 0.003,
    moistureScale: 0.009,
    forestMoistureThreshold: 0.54,

    // Mảng cỏ trên mặt đá núi: noise riêng, rất thấp tần để cỏ chỉ mọc
    // thành vài cụm lớn thay vì lốm đốm từng ô.
    mountainGrassPatchScale: 0.009,
    mountainGrassHighlandThreshold: 0.68,
    mountainGrassPeakThreshold: 0.78,

    // Núi đất vs núi đá: noise tần số rất thấp quyết định cả một vùng núi là
    // đất hay đá. noise >= ngưỡng -> núi đất (không có khoáng sản).
    // Giảm ngưỡng = nhiều núi đất hơn.
    dirtMountainScale: 0.005,
    dirtMountainThreshold: 0.54,

    // Địa hình bậc thang: cao độ dùng cho vách/biome được làm mượt bằng
    // kernel 3x3 trên lưới macro, rồi "terrace" để mặt bằng phẳng rộng,
    // vách gọn. Giá trị lớn hơn = mượt hơn, ít mỏm vụn hơn.
    terrainSmoothing: 1.0,
    terraceSharpness: 0.55,
    // Ngưỡng các tầng núi (mỗi bậc cao thêm 2 tầng Z: 3, 5, 7, 9) -> mặt cao nguyên rộng và vách tầng trên cao rõ rệt.
    zBands: [0.42, 0.54, 0.66, 0.78],


    deepOceanThreshold: -0.48,
    shallowWaterThreshold: -0.03,
    // Bãi cát rộng thêm một dải mỏng trước khi chuyển sang đồng cỏ.
    beachThreshold: 0.18,
    highlandThreshold: 0.43,
    peakThreshold: 0.74
};

window.DEFAULT_WORLD_CONFIG = DEFAULT_WORLD_CONFIG;
