/**
 * Island Adventure - Terrain, Elevation, Moisture & Biome Generator
 */

class WorldGenerator {
    constructor(seed = 4289, customConfig = {}) {
        this.config = { ...DEFAULT_WORLD_CONFIG, ...customConfig };
        this.setSeed(seed);
    }

    setSeed(seed) {
        this.seed = seed | 0;
        this.continentNoise = new SimplexNoise(this.seed);
        this.erosionNoise = new SimplexNoise(this.seed + 101);
        this.ridgeNoise = new SimplexNoise(this.seed + 202);
        this.moistureNoise = new SimplexNoise(this.seed + 303);
        this.temperatureNoise = new SimplexNoise(this.seed + 404);
        this.warpXNoise = new SimplexNoise(this.seed + 505);
        this.warpYNoise = new SimplexNoise(this.seed + 606);
        this.riftNoise = new SimplexNoise(this.seed + 707);
        this.wildNoise = new SimplexNoise(this.seed + 808);
        this.mountainGrassNoise = new SimplexNoise(this.seed + 909);
        this.mountainMaterialNoise = new SimplexNoise(this.seed + 1212);
        this.featureNoise = new SimplexNoise(this.seed + 1010);
        this.clearCache();
    }

    /** Noise tần số thấp [0..1] dùng để gom quặng thành mạch và cây thành rừng/trảng. */
    getFeatureDensity(wx, wy, scale = 0.05, offset = 0) {
        return (this.featureNoise.fbm2D(wx * scale + offset, wy * scale - offset, 2, 0.5, 2.0) + 1) * 0.5;
    }

    setConfig(partialConfig = {}) {
        this.config = { ...this.config, ...partialConfig };
        this.clearCache();
    }

    clearCache() {
        this._elevCache = new Map();
        this._terrainCache = new Map();
        this._moistCache = new Map();
        this._biomeCache = new Map();
        this._matCache = new Map();
    }


    _key(wx, wy) {
        // Chính xác cho |toạ độ| < 2^20, không cấp phát chuỗi.
        return (wx + 1048576) * 2097152 + (wy + 1048576);
    }

    _cacheGet(map, key) {
        return map.get(key);
    }

    _cacheSet(map, key, v) {
        if (map.size > 300000) map.clear();
        map.set(key, v);
    }

    getConfig() {
        return { ...this.config };
    }

    getWarpedCoords(wx, wy) {
        const cfg = this.config;
        const qx = this.warpXNoise.fbm2D(wx * cfg.warpScale, wy * cfg.warpScale, 3, 0.5, 2.0);
        const qy = this.warpYNoise.fbm2D(wx * cfg.warpScale, wy * cfg.warpScale, 3, 0.5, 2.0);
        const swirl = this.wildNoise.noise2D(wx * (cfg.warpScale * 1.6), wy * (cfg.warpScale * 1.6));
        const extra = cfg.wildness * 6.0 * swirl;

        return {
            x: wx + qx * cfg.warpStrength + extra,
            y: wy + qy * cfg.warpStrength - extra
        };
    }

    getSpawnFlatFactor(wx, wy) {
        const cfg = this.config;
        const flatRadius = Math.max(1, cfg.spawnFlatRadius || 14);
        const dist = Math.hypot(wx, wy);
        if (dist >= flatRadius) return 0;
        const u = 1.0 - dist / flatRadius;
        return u * u * (3 - 2 * u); // smoothstep
    }

    getContinentalness(wx, wy) {
        const cfg = this.config;
        const { x, y } = this.getWarpedCoords(wx, wy);

        let c = this.continentNoise.fbm2D(
            x * cfg.continentScale,
            y * cfg.continentScale,
            cfg.continentOctaves,
            0.52,
            2.05
        );

        c += cfg.landmassBias;

        const spawnDist = Math.hypot(wx, wy);
        if (spawnDist < cfg.spawnSafeRadius) {
            const t = 1.0 - spawnDist / cfg.spawnSafeRadius;
            c = Math.max(c, -0.05 + t * (cfg.spawnSafeBoost * 0.55));
        }

        const flatFactor = this.getSpawnFlatFactor(wx, wy);
        if (flatFactor > 0) {
            const targetC = cfg.spawnTargetElevation ?? 0.22;
            c = c * (1 - flatFactor) + targetC * flatFactor;
        }

        const bossDist = Math.hypot(wx - 180, wy - 180);
        if (bossDist < 34) {
            const t = 1.0 - bossDist / 34;
            c = Math.max(c, 0.22 + t * 0.45);
        }

        return Math.max(-1.0, Math.min(1.0, c));
    }

    getErosion(wx, wy) {
        const cfg = this.config;
        const { x, y } = this.getWarpedCoords(wx, wy);
        const e = (this.erosionNoise.fbm2D(x * cfg.erosionScale, y * cfg.erosionScale, 3, 0.5, 2.0) + 1.0) * 0.5;
        return Math.max(0.0, Math.min(1.0, e));
    }

    getPeaksAndRidges(wx, wy) {
        const cfg = this.config;
        const { x, y } = this.getWarpedCoords(wx, wy);
        const r = this.ridgeNoise.ridged2D(x * cfg.ridgeScale, y * cfg.ridgeScale, cfg.ridgeOctaves, 0.5, 2.1);
        return Math.max(0.0, Math.min(1.0, r));
    }

    getWildModifier(wx, wy, continent) {
        const cfg = this.config;
        const wild = Math.max(0.0, Math.min(1.0, cfg.wildness));
        if (wild <= 0.001) return 0;

        const { x, y } = this.getWarpedCoords(wx, wy);
        const landMask = Math.max(0.0, Math.min(1.0, (continent + 0.08) * 1.5));

        const rVal = Math.abs(this.riftNoise.fbm2D(x * 0.016, y * 0.016, 3, 0.5, 2.0));
        const canyonFactor = Math.max(0.0, 1.0 - rVal / 0.09);
        const flatDampen = 1.0 - this.getSpawnFlatFactor(wx, wy);
        return -Math.pow(canyonFactor, 2.0) * cfg.canyonDepth * wild * landMask * flatDampen;
    }

    getElevation(wx, wy) {
        const key = this._key(wx, wy);
        const cached = this._elevCache.get(key);
        if (cached !== undefined) return cached;
        const v = this._computeElevation(wx, wy);
        this._cacheSet(this._elevCache, key, v);
        return v;
    }

    /** Giống công thức cũ nhưng chỉ tính domain-warp MỘT lần (trước đây 4 lần). */
    _computeElevation(wx, wy) {
        const cfg = this.config;
        const { x, y } = this.getWarpedCoords(wx, wy);

        // continentalness (giữ nguyên logic spawn/boss)
        let continent = this.continentNoise.fbm2D(x * cfg.continentScale, y * cfg.continentScale, cfg.continentOctaves, 0.52, 2.05);
        continent += cfg.landmassBias;
        const spawnDist = Math.hypot(wx, wy);
        if (spawnDist < cfg.spawnSafeRadius) {
            const t = 1.0 - spawnDist / cfg.spawnSafeRadius;
            continent = Math.max(continent, -0.05 + t * (cfg.spawnSafeBoost * 0.55));
        }
        const flatFactor = this.getSpawnFlatFactor(wx, wy);
        if (flatFactor > 0) {
            const targetC = cfg.spawnTargetElevation ?? 0.22;
            continent = continent * (1 - flatFactor) + targetC * flatFactor;
        }
        const bossDist = Math.hypot(wx - 180, wy - 180);
        if (bossDist < 34) {
            const t = 1.0 - bossDist / 34;
            continent = Math.max(continent, 0.22 + t * 0.45);
        }
        continent = Math.max(-1.0, Math.min(1.0, continent));

        const erosion = Math.max(0, Math.min(1, (this.erosionNoise.fbm2D(x * cfg.erosionScale, y * cfg.erosionScale, 3, 0.5, 2.0) + 1.0) * 0.5));
        const peaks = Math.max(0, Math.min(1, this.ridgeNoise.ridged2D(x * cfg.ridgeScale, y * cfg.ridgeScale, cfg.ridgeOctaves, 0.5, 2.1)));

        let wildMod = 0;
        const wild = Math.max(0.0, Math.min(1.0, cfg.wildness));
        if (wild > 0.001) {
            const lm = Math.max(0.0, Math.min(1.0, (continent + 0.08) * 1.5));
            const rVal = Math.abs(this.riftNoise.fbm2D(x * 0.016, y * 0.016, 3, 0.5, 2.0));
            const canyonFactor = Math.max(0.0, 1.0 - rVal / 0.09);
            wildMod = -canyonFactor * canyonFactor * cfg.canyonDepth * wild * lm * (1.0 - flatFactor);
        }

        const reliefScale = 1.0 - flatFactor;
        const landMask = Math.max(0.0, Math.min(1.0, (continent + 0.05) * 1.6));
        const cliffAmplifier = 1.0 - erosion * cfg.erosionStrength * 1.8;
        // Mũ 1.6: chân núi thoải, đỉnh dốc hơn -> khối núi rõ ràng thay vì gò lổn nhổn.
        const mountainHeight = Math.pow(peaks, 1.6) * cfg.mountainWeight * Math.max(0.3, cliffAmplifier) * landMask * reliefScale;
        const erosionOffset = (erosion - 0.5) * 0.14 * landMask * reliefScale;

        const finalElev = continent + mountainHeight + erosionOffset + wildMod;
        return Math.max(-1.0, Math.min(1.0, finalElev));
    }

    /**
     * Cao độ địa hình dùng cho tầng vách (z) và biome đất liền.
     * - Làm mượt 3x3 trên lưới macro (bước 2 ô) để xoá mỏm cao 1-2 ô và vách răng cưa.
     * - Terrace: kéo giá trị về gần giữa mỗi bậc để mặt cao nguyên phẳng, rộng.
     * Nước/bờ biển vẫn dùng getElevation thô nên đường bờ không đổi.
     */
    getTerrainElevation(wx, wy) {
        const key = this._key(wx, wy);
        const cached = this._terrainCache.get(key);
        if (cached !== undefined) return cached;

        const cfg = this.config;
        const raw = this.getElevation(wx, wy);
        let v = raw;
        const k = cfg.terrainSmoothing ?? 1.0;
        if (k > 0 && raw > cfg.beachThreshold - 0.08) {
            const s = 2; // bước lưới macro
            let sum = raw * 4, wsum = 4;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    const w = (dx === 0 || dy === 0) ? 2 : 1;
                    sum += this.getElevation(wx + dx * s, wy + dy * s) * w;
                    wsum += w;
                }
            }
            const smooth = sum / wsum;
            v = raw + (smooth - raw) * Math.min(1, k);
            v = this._terrace(v);
        }
        this._cacheSet(this._terrainCache, key, v);
        return v;
    }

    _terrace(v) {
        const cfg = this.config;
        const sharp = cfg.terraceSharpness ?? 0;
        if (sharp <= 0) return v;
        // Biên bậc trùng với World.getTileZ: 0.46 / 0.60 / 0.74
        const bands = [cfg.beachThreshold, ...(cfg.zBands || [0.46, 0.60, 0.74]), 1.0];
        for (let i = 0; i < bands.length - 1; i++) {
            const a = bands[i], b = bands[i + 1];
            if (v >= a && v < b) {
                const t = (v - a) / (b - a);
                // Hàm S: giữ nguyên biên, dẹt ở giữa -> mặt phẳng rộng.
                const flat = 0.5 + Math.sign(t - 0.5) * Math.pow(Math.abs(2 * t - 1), 1 + sharp * 2) * 0.5;
                return a + (b - a) * flat;
            }
        }
        return v;
    }

    isFlatSpawnTile(wx, wy) {
        const cfg = this.config;
        const elev = this.getElevation(wx, wy);

        // Phải trên đất liền và thấp hơn vùng núi/cao nguyên
        if (elev < cfg.shallowWaterThreshold || elev >= cfg.highlandThreshold) {
            return false;
        }

        // Kiểm tra chênh lệch độ cao xung quanh trong bán kính 2 ô
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                const nElev = this.getElevation(wx + dx, wy + dy);
                if (nElev < cfg.shallowWaterThreshold || nElev >= cfg.highlandThreshold) {
                    return false;
                }
                if (Math.abs(nElev - elev) > 0.06) {
                    return false;
                }
            }
        }

        return true;
    }

    findFlatSpawn(startWx = 0, startWy = 0, maxRadius = 80) {
        if (this.isFlatSpawnTile(startWx, startWy)) {
            return { wx: startWx, wy: startWy, elevation: this.getElevation(startWx, startWy) };
        }

        for (let r = 1; r <= maxRadius; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
                    const wx = startWx + dx;
                    const wy = startWy + dy;
                    if (this.isFlatSpawnTile(wx, wy)) {
                        return { wx, wy, elevation: this.getElevation(wx, wy) };
                    }
                }
            }
        }

        return { wx: startWx, wy: startWy, elevation: this.getElevation(startWx, startWy) };
    }

    getTemperature(wx, wy) {
        const cfg = this.config;
        const { x, y } = this.getWarpedCoords(wx, wy);
        const t = (this.temperatureNoise.fbm2D(x * cfg.temperatureScale, y * cfg.temperatureScale, 3, 0.5, 2.0) + 1.0) * 0.5;
        return Math.max(0.0, Math.min(1.0, t));
    }

    getMoisture(wx, wy) {
        const key = this._key(wx, wy);
        const c = this._moistCache.get(key);
        if (c !== undefined) return c;
        const v = this._computeMoisture(wx, wy);
        this._cacheSet(this._moistCache, key, v);
        return v;
    }

    _computeMoisture(wx, wy) {
        const cfg = this.config;
        const { x, y } = this.getWarpedCoords(wx, wy);
        const m = (this.moistureNoise.fbm2D(x * cfg.moistureScale, y * cfg.moistureScale, 3, 0.5, 2.0) + 1.0) * 0.5;
        return Math.max(0.0, Math.min(1.0, m));
    }

    getMountainGrassness(wx, wy) {
        const cfg = this.config;
        const { x, y } = this.getWarpedCoords(wx, wy);
        const patch = (this.mountainGrassNoise.fbm2D(
            x * cfg.mountainGrassPatchScale,
            y * cfg.mountainGrassPatchScale,
            2,
            0.55,
            2.0
        ) + 1.0) * 0.5;
        return Math.max(0.0, Math.min(1.0, patch));
    }

    /**
     * Chất liệu của vùng núi tại ô macro: 'dirt' (núi đất) hoặc 'rock' (núi đá).
     * Nền núi, vách và việc có spawn khoáng sản đều dựa trên giá trị này.
     */
    getMountainMaterial(wx, wy) {
        const key = this._key(wx, wy);
        let m = this._matCache.get(key);
        if (m === undefined) {
            const cfg = this.config;
            const n = (this.mountainMaterialNoise.fbm2D(
                wx * cfg.dirtMountainScale,
                wy * cfg.dirtMountainScale,
                2, 0.5, 2.0
            ) + 1.0) * 0.5;
            m = n >= cfg.dirtMountainThreshold ? 'dirt' : 'rock';
            this._cacheSet(this._matCache, key, m);
        }
        return m;
    }

    getBiome(wx, wy) {
        const key = this._key(wx, wy);
        let b = this._biomeCache.get(key);
        if (b === undefined) {
            b = this._computeBiome(wx, wy);
            this._cacheSet(this._biomeCache, key, b);
        }
        return b;
    }

    _computeBiome(wx, wy) {
        const cfg = this.config;
        const rawElev = this.getElevation(wx, wy);
        // Đất liền dùng cao độ đã làm mượt để biome đá khớp với vách.
        const elev = rawElev >= cfg.beachThreshold
            ? Math.max(cfg.beachThreshold, this.getTerrainElevation(wx, wy))
            : rawElev;
        const moisture = this.getMoisture(wx, wy);

        if (Math.hypot(wx - 180, wy - 180) < 26 && elev > 0.1) {
            return 'BOSS_ARENA';
        }

        if (elev < cfg.deepOceanThreshold) return 'DEEP_OCEAN';
        if (elev < cfg.shallowWaterThreshold) return 'SHALLOW_WATER';
        if (elev < cfg.beachThreshold) return 'BEACH';
        if (elev < cfg.highlandThreshold) {
            return moisture > cfg.forestMoistureThreshold ? 'FOREST' : 'PLAINS';
        }
        if (elev < cfg.peakThreshold) return 'HIGHLANDS';
        return 'MOUNTAIN_PEAK';
    }
}

window.WorldGenerator = WorldGenerator;
