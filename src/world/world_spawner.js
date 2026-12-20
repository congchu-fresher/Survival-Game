/**
 * Island Adventure - Chunk Tile, Cliff, Flora, Ore & Creature Spawning (World mixin)
 */

extendClass(World, class {
    getChunkKey(cx, cy) {
        return `${cx},${cy}`;
    }

    getTileKey(wx, wy) {
        return `${wx},${wy}`;
    }

    getTileZ(wx, wy) {
        // Fast path: chunk đã sinh thì đọc mảng heights (không tính noise).
        const loaded = this.chunks.get(this.getChunkKey(Math.floor(wx / CHUNK_SIZE), Math.floor(wy / CHUNK_SIZE)));
        if (loaded && loaded.isGenerated) return loaded.heights[this._localIdx(wx, wy)];
        return this._computeTileZ(wx, wy);
    }

    /**
     * Z sau khi dọn mỏm vụn. Hàm thuần theo toạ độ nên biên chunk luôn khớp.
     * - Ô cao hơn ≥3/4 hàng xóm, hoặc kẹp giữa Bắc-Nam thấp hơn (mỏm mỏng 1 ô
     *   không đủ chỗ cho vách Nam) -> hạ 1 bậc.
     * - Ô thấp hơn ≥3/4 hàng xóm (hố lỗ chỗ) -> nâng 1 bậc.
     */
    _computeTileZ(wx, wy) {
        const z = this._rawTileZ(wx, wy);
        if (z < 1) return z;
        const zn = this._rawTileZ(wx, wy - 1);
        const zs = this._rawTileZ(wx, wy + 1);
        const zw = this._rawTileZ(wx - 1, wy);
        const ze = this._rawTileZ(wx + 1, wy);
        let lower = 0, higher = 0;
        for (const nz of [zn, zs, zw, ze]) {
            if (nz < 1) continue;
            if (nz < z) lower++;
            else if (nz > z) higher++;
        }
        if (lower >= 3 || (zn >= 1 && zn < z && zs >= 1 && zs < z)) {
            let target = 1;
            for (const nz of [zn, zs, zw, ze]) {
                if (nz >= 1 && nz < z && nz > target) target = nz;
            }
            return target;
        }
        if (higher >= 3) {
            let target = z;
            for (const nz of [zn, zs, zw, ze]) {
                if (nz > z && (target === z || nz < target)) target = nz;
            }
            return target;
        }
        return z;
    }

    _rawTileZ(wx, wy) {
        const { macroX, macroY } = this.getMacroCoords(wx, wy);
        const biome = this.generator.getBiome(macroX, macroY);

        if (
            biome === 'DEEP_OCEAN' ||
            biome === 'SHALLOW_WATER' ||
            biome === 'BEACH' ||
            biome === 'BOSS_ARENA'
        ) {
            return -1;
        }

        // Cao độ đã làm mượt + terrace: vách liền mạch, cao nguyên rộng.
        const elev = this.generator.getTerrainElevation(macroX, macroY);

        // Broad elevation bands: mỗi bậc núi cao thêm 2 điểm Z (z = 3, 5, 7, 9)
        // để cả vách chân núi lẫn các tầng núi phía trên đều có thân vách cao rõ rệt.
        const bands = this.generator.config.zBands || [0.42, 0.54, 0.66, 0.78];
        let z = 1;
        for (let i = 0; i < bands.length; i++) {
            if (elev >= bands[i]) z = 1 + (i + 1) * 2; else break;
        }
        return z;
    }

    getEffectiveTileZ(wx, wy) {
        return this.getTileZ(wx, wy);
    }

    getCliffEdgeInfo(wx, wy) {
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = this.getChunk(cx, cy);
        const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const ly = ((wy % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const idx = ly * CHUNK_SIZE + lx;

        return {
            z: chunk.heights[idx],
            edgeMask: chunk.cliffEdgeMask[idx],
            diff: chunk.cliffDiff[idx]
        };
    }

    peekCliffEdgeInfo(wx, wy) {
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = this.chunks.get(this.getChunkKey(cx, cy));
        if (!chunk) return null;
        const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const ly = ((wy % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const idx = ly * CHUNK_SIZE + lx;
        return { z: chunk.heights[idx], edgeMask: chunk.cliffEdgeMask[idx], diff: chunk.cliffDiff[idx] };
    }

    getChunk(cx, cy) {
        const key = this.getChunkKey(cx, cy);
        if (this.chunks.has(key)) {
            return this.chunks.get(key);
        }

        const chunk = new WorldChunk(cx, cy);
        this.generateChunk(chunk);
        this.chunks.set(key, chunk);
        return chunk;
    }

    queueChunk(cx, cy) {
        const key = this.getChunkKey(cx, cy);
        if (this.chunks.has(key) || this.pendingChunkKeys.has(key)) return;
        this.pendingChunkKeys.add(key);
        this.pendingChunkQueue.push({ cx, cy, key });
    }

    processChunkQueue(maxChunks = 1) {
        for (let i = 0; i < maxChunks && this.pendingChunkQueue.length > 0; i++) {
            const next = this.pendingChunkQueue.shift();
            this.pendingChunkKeys.delete(next.key);
            if (!this.chunks.has(next.key)) this.getChunk(next.cx, next.cy);
        }
    }

    /**
     * Tính thông tin ao nước nhỏ xác định (deterministic) theo ô lưới vĩ mô 22x22 tile.
     * Đảm bảo không bao giờ bị cắt đứt ở ranh giới chunk và chỉ nằm trên PLAINS phẳng (z = 1).
     */
    _getPondInCell(cellX, cellY) {
        if (!this._pondCellCache) this._pondCellCache = new Map();
        const key = `${cellX},${cellY}`;
        if (this._pondCellCache.has(key)) return this._pondCellCache.get(key);

        const CELL = 22;
        const h1 = this._tileHash(cellX * 37 + 19, cellY * 53 + 7);
        // ~40% ô đồng cỏ có 1 ao nước nhỏ
        if ((h1 % 100) >= 40) {
            this._pondCellCache.set(key, null);
            return null;
        }

        const h2 = this._tileHash(cellX * 97 + 13, cellY * 41 + 29);
        const pw = 4 + (h2 % 3);          // Rộng 4..6 tile
        const ph = 3 + ((h2 >> 3) % 2);   // Cao 3..4 tile
        const margin = 4;
        const ox = margin + (h1 % Math.max(1, CELL - pw - margin * 2));
        const oy = margin + ((h2 >> 5) % Math.max(1, CELL - ph - margin * 2));
        const px = cellX * CELL + ox;
        const py = cellY * CELL + oy;

        // Kiểm tra toàn bộ vùng ao + viền đệm 2 tile xung quanh phải là PLAINS phẳng (z = 1)
        for (let ty = py - 2; ty <= py + ph + 1; ty += 2) {
            for (let tx = px - 2; tx <= px + pw + 1; tx += 2) {
                const { macroX, macroY } = this.getMacroCoords(tx, ty);
                if (this.generator.getBiome(macroX, macroY) !== 'PLAINS') {
                    this._pondCellCache.set(key, null);
                    return null;
                }
                if (this._rawTileZ(tx, ty) !== 1) {
                    this._pondCellCache.set(key, null);
                    return null;
                }
            }
        }

        const info = { px, py, pw, ph };
        this._pondCellCache.set(key, info);
        return info;
    }

    /** Trả về tile ID ao nước (462-465, 501-504, 540-543) nếu (wx, wy) thuộc ao nhỏ; ngược lại trả 0. */
    _getPondTileAt(wx, wy) {
        const CELL = 22;
        const pond = this._getPondInCell(Math.floor(wx / CELL), Math.floor(wy / CELL));
        if (!pond) return 0;
        const dx = wx - pond.px;
        const dy = wy - pond.py;
        if (dx < 0 || dx >= pond.pw || dy < 0 || dy >= pond.ph) return 0;

        // Hàng trên cùng: 462 (góc TL), 463/464 (cạnh trên), 465 (góc TR)
        if (dy === 0) {
            if (dx === 0) return 462;
            if (dx === pond.pw - 1) return 465;
            return (dx % 2 === 1) ? 463 : 464;
        }
        // Hàng dưới cùng: 540 (góc BL), 541/542 (cạnh dưới), 543 (góc BR)
        if (dy === pond.ph - 1) {
            if (dx === 0) return 540;
            if (dx === pond.pw - 1) return 543;
            return (dx % 2 === 1) ? 541 : 542;
        }
        // Các hàng giữa: 501 (bờ trái), 502/503 (mặt nước ao), 504 (bờ phải)
        if (dx === 0) return 501;
        if (dx === pond.pw - 1) return 504;
        return ((dx + dy) % 2 === 0) ? 502 : 503;
    }

    /** Kiểm tra (wx, wy) có nằm ngay rìa ngoài bờ ao nhỏ (cách 1..maxDist tile) hay không. */
    _isNearPondBank(wx, wy, maxDist = 2) {
        const CELL = 22;
        const cx = Math.floor(wx / CELL);
        const cy = Math.floor(wy / CELL);
        const pond = this._getPondInCell(cx, cy);
        if (!pond) return false;

        // Loại bỏ các ô nằm bên trong ao
        if (wx >= pond.px && wx < pond.px + pond.pw && wy >= pond.py && wy < pond.py + pond.ph) {
            return false;
        }
        const distX = wx < pond.px ? (pond.px - wx) : (wx >= pond.px + pond.pw ? (wx - (pond.px + pond.pw - 1)) : 0);
        const distY = wy < pond.py ? (pond.py - wy) : (wy >= pond.py + pond.ph ? (wy - (pond.py + pond.ph - 1)) : 0);
        const cheb = Math.max(distX, distY);
        return cheb >= 1 && cheb <= maxDist;
    }

    generateChunk(chunk) {
        const startX = chunk.cx * CHUNK_SIZE;
        const startY = chunk.cy * CHUNK_SIZE;

        for (let ly = 0; ly < CHUNK_SIZE; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE; lx++) {
                const wx = startX + lx;
                const wy = startY + ly;
                const idx = ly * CHUNK_SIZE + lx;

                const { macroX, macroY } = this.getMacroCoords(wx, wy);
                const biome = this.generator.getBiome(macroX, macroY);
                const elev = this.generator.getElevation(macroX, macroY);
                const moisture = this.generator.getMoisture(wx, wy);
                const mountainGrassness = this.generator.getMountainGrassness(wx, wy);

                let tileId = this.TILES.WATER_DEEP;

                if (biome === 'DEEP_OCEAN') {
                    tileId = this.TILES.WATER_DEEP;
                } else if (biome === 'SHALLOW_WATER') {
                    tileId = elev > -0.1 ? this.TILES.WATER_FOAM : this.TILES.WATER_SHALLOW;
                } else if (biome === 'BEACH') {
                    tileId = this._pickDecor(wx, wy, 'sand');
                } else if (biome === 'PLAINS' || biome === 'FOREST') {
                    const pondTile = (biome === 'PLAINS') ? this._getPondTileAt(wx, wy) : 0;
                    tileId = pondTile || this._pickDecor(wx, wy, 'grass');
                } else if (biome === 'HIGHLANDS') {
                    // Đá là nền chính. Cỏ chỉ dùng noise tần số thấp để tạo
                    // cụm rộng, liền mạch trên một phần mặt núi.
                    const h = this._tileHash(wx, wy);
                    const mtKind = this.generator.getMountainMaterial(macroX, macroY) === 'dirt' ? 'dirt' : 'stone';
                    tileId = this._pickDecor(wx, wy, mtKind); // không còn mảng cỏ trên mặt núi (đá & đất)
                } else if (biome === 'MOUNTAIN_PEAK') {
                    // Đỉnh cao khô hơn: cùng mảng noise nhưng ngưỡng cao hơn
                    // để đá vẫn áp đảo rõ ràng.
                    const h = this._tileHash(wx, wy);
                    const mtKind = this.generator.getMountainMaterial(macroX, macroY) === 'dirt' ? 'dirt' : 'stone';
                    tileId = this._pickDecor(wx, wy, mtKind); // không còn mảng cỏ trên mặt núi (đá & đất)
                } else if (biome === 'BOSS_ARENA') {
                    tileId = this.TILES.BOSS_FLOOR;
                }

                chunk.tiles[idx] = tileId;

                if (
                    biome === 'DEEP_OCEAN' ||
                    biome === 'SHALLOW_WATER' ||
                    biome === 'BEACH' ||
                    biome === 'BOSS_ARENA'
                ) {
                    chunk.heights[idx] = -1;
                } else {
                    chunk.heights[idx] = this._computeTileZ(wx, wy);
                }
            }
        }

        const dirs = [
            { dx: 0,  dy: 1,  bit: 1 },
            { dx: 1,  dy: 0,  bit: 2 },
            { dx: 0,  dy: -1, bit: 4 },
            { dx: -1, dy: 0,  bit: 8 }
        ];

        for (let ly = 0; ly < CHUNK_SIZE; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE; lx++) {
                const wx = startX + lx;
                const wy = startY + ly;
                const idx = ly * CHUNK_SIZE + lx;
                const currentZ = chunk.heights[idx];

                if (currentZ <= 1) {
                    chunk.cliffEdgeMask[idx] = 0;
                    chunk.cliffDiff[idx] = 0;
                    continue;
                }

                let mask = 0;
                let maxDiff = 0;

                for (let d = 0; d < dirs.length; d++) {
                    const { dx, dy, bit } = dirs[d];
                    const lnx = lx + dx, lny = ly + dy;
                    const neighborZ = (lnx >= 0 && lnx < CHUNK_SIZE && lny >= 0 && lny < CHUNK_SIZE)
                        ? chunk.heights[lny * CHUNK_SIZE + lnx]
                        : this.getTileZ(wx + dx, wy + dy);

                    if (neighborZ >= 1 && neighborZ < currentZ) {
                        mask |= bit;
                        const diff = currentZ - neighborZ;
                        if (diff > maxDiff) maxDiff = diff;
                    }
                }

                chunk.cliffEdgeMask[idx] = mask;
                chunk.cliffDiff[idx] = Math.min(2, maxDiff);
            }
        }

        this._generateVines(chunk, startX, startY);

        for (let ly = 0; ly < CHUNK_SIZE; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE; lx++) {
                const wx = startX + lx;
                const wy = startY + ly;
                const idx = ly * CHUNK_SIZE + lx;

                if (chunk.cliffEdgeMask[idx] !== 0) continue;

                const { macroX, macroY } = this.getMacroCoords(wx, wy);
                const biome = this.generator.getBiome(macroX, macroY);
                const moisture = this.generator.getMoisture(wx, wy);
                this.generateTileObject(chunk, wx, wy, biome, moisture);
            }
        }

        this._generateRockSpits(chunk, startX, startY);
        this.generateChunkEntities(chunk);
        chunk.isGenerated = true;
    }

    _hash01(wx, wy, salt) {
        const h = Math.sin(wx * 127.1 + wy * 311.7 + salt * 74.7 + this.seed * 0.37) * 43758.5453;
        return h - Math.floor(h);
    }

    /** Tile nền: chủ yếu tile chính, ~10% decor rải ngẫu nhiên. */
    _pickDecor(wx, wy, kind) {
        const T = this.TILES;
        const sets = {
            grass: [T.GRASS, T.GRASS_ALT, T.GRASS_ALT2, T.GRASS_ALT3],
            sand:  [T.SAND, T.SAND_ALT, T.SAND_ALT2, T.SAND_ALT3],
            stone: [T.STONE_FLOOR, T.STONE_FLOOR_ALT, T.STONE_FLOOR2, T.STONE_FLOOR3],
            dirt:  [T.DIRT_FLOOR, T.DIRT_FLOOR_ALT, T.DIRT_FLOOR_ALT2, T.DIRT_FLOOR_ALT3]
        };
        const set = sets[kind];
        const r = this._hash01(wx, wy, 5.3);
        if (r >= 0.10) return set[0];
        return set[1 + Math.floor(r * 30) % 3];
    }

    _isWaterTile(wx, wy) {
        const { macroX, macroY } = this.getMacroCoords(wx, wy);
        const b = this.generator.getBiome(macroX, macroY);
        return b === 'DEEP_OCEAN' || b === 'SHALLOW_WATER';
    }

    /** Ô có nước trong 8 ô xung quanh -> có tile bờ nước, không đặt đá lên. */
    _touchesWater(wx, wy) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if ((dx || dy) && this._isWaterTile(wx + dx, wy + dy)) return true;
        }
        return false;
    }

    /** Ô nước thoáng: cả 8 ô xung quanh đều là nước (không dính bờ). */
    _isOpenWater(wx, wy, r = 1) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (!this._isWaterTile(wx + dx, wy + dy)) return false;
        }
        return true;
    }

    /**
     * Toàn bộ vùng sprite (theo OBJECT_VISUALS: cols/rows/ox/oy) không được
     * phủ lên nước hay ô cát có tile bờ nước. Áp dụng cho dừa, bụi, cây...
     */
    _footprintClearOfShore(type, wx, wy) {
        const v = (typeof OBJECT_VISUALS !== 'undefined' && OBJECT_VISUALS[type]) || {};
        const x0 = wx + Math.floor((v.ox || 0) / TILE_SIZE);
        const y0 = wy + Math.floor((v.oy || 0) / TILE_SIZE);
        const cols = v.cols || 1, rows = v.rows || 1;
        for (let y = y0; y < y0 + rows; y++) {
            for (let x = x0; x < x0 + cols; x++) {
                if (this._isWaterTile(x, y) || this._touchesWater(x, y)) return false;
            }
        }
        return true;
    }

    _spawnVariant(chunk, type, wx, wy, tileId) {
        this.spawnObject(chunk, type, wx, wy);
        chunk.objects[chunk.objects.length - 1].tileId = tileId;
    }

    /**
     * Dây leo đa mặt vách đá: sinh trên cả 4 hướng vách (Nam=1, Đông=2, Bắc=4, Tây=8)
     * dưới dạng bitmask trong chunk.vine[idx]. Cách nhau >=4 ô theo phương tiếp tuyến.
     */
    _generateVines(chunk, startX, startY) {
        const FACES = [
            { bit: 1, dx: 0,  dy: 1,  tx: 1, ty: 0, salt: 9.1  }, // SOUTH
            { bit: 2, dx: 1,  dy: 0,  tx: 0, ty: 1, salt: 13.7 }, // EAST
            { bit: 4, dx: 0,  dy: -1, tx: 1, ty: 0, salt: 19.3 }, // NORTH
            { bit: 8, dx: -1, dy: 0,  tx: 0, ty: 1, salt: 23.9 }  // WEST
        ];
        const Z = (x, y) => this._computeTileZ(x, y);

        for (let f = 0; f < FACES.length; f++) {
            const face = FACES[f];
            // Duyệt theo đường tiếp tuyến để đảm bảo khoảng cách >= 4 ô trên từng mặt
            for (let outer = 1; outer < CHUNK_SIZE - 1; outer++) {
                let lastPos = -99;
                for (let inner = 1; inner < CHUNK_SIZE - 1; inner++) {
                    const lx = face.tx ? inner : outer;
                    const ly = face.ty ? inner : outer;
                    const idx = ly * CHUNK_SIZE + lx;
                    const z = chunk.heights[idx];
                    if (z < 2 || !(chunk.cliffEdgeMask[idx] & face.bit)) continue;

                    const prevIdx = (ly - face.ty) * CHUNK_SIZE + (lx - face.tx);
                    const nextIdx = (ly + face.ty) * CHUNK_SIZE + (lx + face.tx);
                    if (!(chunk.cliffEdgeMask[prevIdx] & face.bit) || !(chunk.cliffEdgeMask[nextIdx] & face.bit)) continue;
                    if (inner - lastPos < 4) continue;

                    const wx = startX + lx, wy = startY + ly;
                    // Phía sau vách không có vách cao hơn che khuất, phía ngoài là nền phẳng đủ 2-3 ô
                    if (Z(wx - face.dx, wy - face.dy) > z || Z(wx - face.dx * 2, wy - face.dy * 2) > z) continue;
                    const below = Z(wx + face.dx, wy + face.dy);
                    if (below < 1 || z - below > 3) continue;
                    if (Z(wx + face.dx * 2, wy + face.dy * 2) !== below || Z(wx + face.dx * 3, wy + face.dy * 3) !== below) continue;

                    if (this._hash01(wx, wy, face.salt) < 0.11) {
                        chunk.vine[idx] |= face.bit;
                        lastPos = inner;
                    }
                }
            }
        }
    }

    /**
     * Thỉnh thoảng một dải đá nhỏ chạy từ bãi cát ra biển.
     * Đá trên cạn -> pebble (125/163/164/165); dưới nước -> sea_pebble có
     * animation sóng. Bỏ qua ô có tile bờ nước.
     */
    _generateRockSpits(chunk, startX, startY) {
        if (!chunk._occ) chunk._occ = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
        const LAND = [125, 163, 164, 165];
        const WATER = [51, 207];
        for (let ly = 2; ly < CHUNK_SIZE - 2; ly++) {
            for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
                const wx = startX + lx, wy = startY + ly;
                if (this._hash01(wx, wy, 17.7) > 0.006) continue;
                const { macroX, macroY } = this.getMacroCoords(wx, wy);
                if (this.generator.getBiome(macroX, macroY) !== 'BEACH') continue;
                // Hướng ra biển = trung bình hướng tới các ô nước trong bán kính 3
                let dx = 0, dy = 0;
                for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) {
                    if (this._isWaterTile(wx + ox, wy + oy)) { dx += ox; dy += oy; }
                }
                const len = Math.hypot(dx, dy);
                if (len < 1) continue;
                dx /= len; dy /= len;
                const steps = 6 + Math.floor(this._hash01(wx, wy, 3.3) * 7);
                for (let i = -2; i < steps; i++) {
                    if (this._hash01(wx + i, wy, 8.8) < 0.3) continue; // ngắt quãng tự nhiên
                    const jit = (this._hash01(wx, wy + i, 4.4) - 0.5) * 1.6;
                    const px = Math.round(wx + dx * i - dy * jit);
                    const py = Math.round(wy + dy * i + dx * jit);
                    const plx = px - startX, ply = py - startY;
                    if (plx < 0 || plx >= CHUNK_SIZE || ply < 0 || ply >= CHUNK_SIZE) continue;
                    const pidx = ply * CHUNK_SIZE + plx;
                    if (chunk._occ[pidx] || chunk.cliffEdgeMask[pidx]) continue;
                    if (this.removedObjects.has(this.getTileKey(px, py))) continue;
                    const v = this._tileHash(px, py);
                    if (this._isWaterTile(px, py)) {
                        if (this._isOpenWater(px, py)) this._spawnVariant(chunk, 'sea_pebble', px, py, WATER[v % 2]);
                    } else if (!this._touchesWater(px, py)) {
                        this._spawnVariant(chunk, 'pebble', px, py, LAND[v % 4]);
                    }
                }
            }
        }
    }

    _tileHash(wx, wy) {
        const h = Math.sin(wx * 12.9898 + wy * 78.233 + this.seed * 0.1) * 43758.5453;
        return Math.abs(Math.floor(h));
    }

    /** Ô (và vùng lân cận bán kính r) trong chunk còn trống? Dùng lưới chiếm chỗ. */
    _isAreaFree(chunk, wx, wy, r) {
        const occ = chunk._occ;
        const lx0 = wx - chunk.cx * CHUNK_SIZE;
        const ly0 = wy - chunk.cy * CHUNK_SIZE;
        for (let dy = -r; dy <= r; dy++) {
            const ly = ly0 + dy;
            if (ly < 0 || ly >= CHUNK_SIZE) continue;
            for (let dx = -r; dx <= r; dx++) {
                const lx = lx0 + dx;
                if (lx < 0 || lx >= CHUNK_SIZE) continue;
                if (occ[ly * CHUNK_SIZE + lx]) return false;
            }
        }
        return true;
    }

    /** Ô thấp nằm ngay dưới vách Nam (bị sprite vách che) -> không đặt vật thể. */
    _isUnderCliff(wx, wy) {
        const z = this._computeTileZ(wx, wy);
        return this._computeTileZ(wx, wy - 1) > z || this._computeTileZ(wx, wy - 2) > z;
    }

    /**
     * Mật độ đã giảm mạnh so với bản cũ:
     *  - Núi: cũ ~19% ô có đá/quặng -> nay ~3%. Quặng chỉ nằm trong "mạch"
     *    (noise tần số thấp) nên đi tìm quặng có mục tiêu, không rải khắp nơi.
     *  - Rừng: cũ ~30% -> ~11%, có trảng trống tự nhiên. Đồng cỏ: 18% -> ~6%.
     *  - Cây cần khoảng trống bán kính 2 ô để tán không chồng nhau.
     */
    generateTileObject(chunk, wx, wy, biome, moisture) {
        const key = this.getTileKey(wx, wy);
        const mod = this.modifiedTiles.get(key);
        if (mod && mod.transformedType) {
            if (!chunk._occ) chunk._occ = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
            this.spawnObject(chunk, mod.transformedType, wx, wy);
            const spawned = chunk.objects[chunk.objects.length - 1];
            if (spawned) {
                if (mod.tileId != null) spawned.tileId = mod.tileId;
                if (mod.stumpLog) spawned.stumpLog = { ...mod.stumpLog };
            }
            return;
        }
        if (mod && (mod.placeCategory === 'chest' || mod.placeCategory === 'campfire' || mod.placeCategory === 'torch' || mod.placeCategory === 'drying_rack' || mod.placeCategory === 'bed' || mod.placeCategory === 'shelter')) {
            if (!chunk._occ) chunk._occ = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
            const props = (typeof OBJECT_PROPERTIES !== 'undefined' && OBJECT_PROPERTIES[mod.placeCategory])
                ? OBJECT_PROPERTIES[mod.placeCategory]
                : { solid: !!mod.solid, hitbox: null };
            let hitbox = props.hitbox;
            if (mod.placeCategory === 'bed') {
                hitbox = { x: 1, y: 2, w: (mod.spanW || 1) * TILE_SIZE - 2, h: (mod.spanH || 2) * TILE_SIZE - 4 };
            }
            const restored = {
                type: mod.placeCategory,
                wx, wy,
                solid: mod.placeCategory === 'shelter' ? false : props.solid,
                lightRadius: mod.placeCategory === 'campfire' ? (mod.lit ? (mod.lightRadius || 160) : 0) : (mod.lightRadius || 0),
                chestItems: mod.chestItems || null,
                hitbox,
                spanW: mod.spanW || 1,
                spanH: mod.spanH || 1,
                orientation: mod.orientation || 'vertical',
                quality: mod.quality || null,
                qualityLabel: mod.qualityLabel || null,
                qualityScore: mod.qualityScore || null
            };
            if (mod.placeCategory === 'shelter') {
                restored.shelterId = mod.shelterId || mod.itemId || 'shelter_leanto';
                restored.stage = mod.stage || 'finished';
                restored.parts = mod.parts ? JSON.parse(JSON.stringify(mod.parts)) : null;
                restored.protection = mod.protection ? { ...mod.protection } : null;
                if (typeof ShelterSystem !== 'undefined') {
                    if (!restored.parts) {
                        const fresh = ShelterSystem.createShelterState(restored.shelterId);
                        if (fresh) {
                            restored.parts = fresh.parts;
                            restored.protection = fresh.protection;
                        }
                    } else {
                        ShelterSystem.recomputeProtection(restored);
                    }
                }
            }
            if (mod.placeCategory === 'campfire') {
                restored.lit = mod.lit === true;
                restored.fuel = typeof mod.fuel === 'number' ? mod.fuel : (restored.lit ? 35 : 0);
                restored.heatOutput = typeof mod.heatOutput === 'number' ? mod.heatOutput : (restored.lit ? 0.7 : 0);
                restored.unlitTileId = mod.unlitTileId || ((Math.abs(wx + wy) & 1) ? 246 : 245);
            }
            if (mod.placeCategory === 'drying_rack') {
                const cap = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.dryingRack?.capacity) ? SURVIVAL_CONFIG.dryingRack.capacity : 4;
                restored.dryingSlots = Array.isArray(mod.dryingSlots)
                    ? mod.dryingSlots.map(s => (s ? { ...s } : null))
                    : new Array(cap).fill(null);
                restored.dryingEfficiency = typeof mod.dryingEfficiency === 'number' ? mod.dryingEfficiency : 1.0;
            }
            chunk.objects.push(restored);
            if (chunk._occ) chunk._occ[this._localIdx(wx, wy)] = 1;
            return;
        }
        if (this.removedObjects.has(key)) return;
        if (!chunk._occ) chunk._occ = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);

        const hash = Math.sin(wx * 12.9898 + wy * 78.233 + this.seed) * 43758.5453;
        const rand = hash - Math.floor(hash);

        if (!this._isAreaFree(chunk, wx, wy, 1)) return;

        const gen = this.generator;
        const place = (type, spacing = 1) => {
            if (spacing > 1 && !this._isAreaFree(chunk, wx, wy, spacing)) return false;
            if (!this._footprintClearOfShore(type, wx, wy)) return false;
            this.spawnObject(chunk, type, wx, wy);
            return true;
        };

        if (biome === 'BOSS_ARENA') {
            const distToBossCenter = Math.hypot(wx - 180, wy - 180);
            if (distToBossCenter < 3 && !this.bossSpawned) {
                this.spawnObject(chunk, 'altar', wx, wy);
            } else if (distToBossCenter > 10 && rand < 0.04) {
                this.spawnObject(chunk, 'ruin_pillar', wx, wy);
            }
            return;
        }

        // --- Biển: đá giữa nước thoáng + "núi đá ngầm" ở vùng nước rộng ---
        if (biome === 'DEEP_OCEAN' || biome === 'SHALLOW_WATER') {
            this._spawnSeaObjects(chunk, wx, wy, biome, rand);
            return;
        }

        // --- Vật nhặt được rải rác (cành khô, nấm, đá nhỏ) ---
        if (this._spawnPickups(chunk, wx, wy, biome)) return;

        if (rand > 0.2) return; // thoát sớm: >80% ô không bao giờ có vật thể
        if (biome !== 'BEACH' && this._isUnderCliff(wx, wy)) return;

        if (biome === 'BEACH') {
            if (rand < 0.012) place('palm_tree', 2);
            else if (rand < 0.025) place('bush_small');
            return;
        }

        if (biome === 'PLAINS') {
            // Không sinh vật thể/cây đè lên ao nước nhỏ
            const curTileId = chunk.tiles[this._localIdx(wx, wy)];
            if (this.isPondTileId && this.isPondTileId(curTileId)) return;

            // Cây chuối (2x2: 1162,1163 / 1201,1202) CHỈ mọc gần bờ các ao nước nhỏ trong đồng cỏ (không gần biển)
            if (this._isNearPondBank(wx, wy, 2)) {
                const nearOceanOrBeach = [[4,0],[-4,0],[0,4],[0,-4],[3,3],[3,-3],[-3,3],[-3,-3]].some(([dx, dy]) => {
                    const mc = this.getMacroCoords(wx + dx, wy + dy);
                    const b = this.generator.getBiome(mc.macroX, mc.macroY);
                    return b === 'BEACH' || b === 'SHALLOW_WATER' || b === 'DEEP_OCEAN';
                });
                if (!nearOceanOrBeach && rand < 0.24) {
                    if (place('banana_tree', 2)) return;
                }
            }

            // Lùm cây rải rác: chỉ mọc cây lớn ở nơi noise lùm cao.
            const grove = gen.getFeatureDensity(wx, wy, 0.06, 11.3);
            if (rand < 0.035 * grove) {
                place(rand < 0.02 * grove ? 'oak_tree_medium' : 'pine_tree_medium', 2);
            } else if (rand < 0.045) {
                place((this._tileHash(wx + 2, wy + 9) % 8 === 0) ? 'berry_bush' : 'bush_large');
            } else if (rand < 0.06) {
                place('bush_small');
            } else if (rand < 0.066) {
                place('rock');
            } else if (rand < 0.074) {
                const flowers = ['red_flower', 'yellow_flower', 'blue_flower', 'daisy_flower'];
                place(flowers[this._tileHash(wx + 3, wy + 11) % flowers.length]);
            } else if (rand < 0.095) {
                place('grass');
            } else if (rand < 0.0965) {
                const nearBeach = [[3,0],[-3,0],[0,3],[0,-3],[2,2],[2,-2],[-2,2],[-2,-2]].some(([dx, dy]) => {
                    const mc = this.getMacroCoords(wx + dx, wy + dy);
                    return this.generator.getBiome(mc.macroX, mc.macroY) === 'BEACH';
                });
                const hasBurrow = chunk.objects.some(o => o.type === 'rabbit_burrow');
                if (!nearBeach && !hasBurrow) {
                    chunk.objects.push({ type: 'rabbit_burrow', wx, wy, solid: false });
                    chunk._occ[this._localIdx(wx, wy)] = 1;
                    const hx = wx * TILE_SIZE + TILE_SIZE / 2;
                    const hy = wy * TILE_SIZE + TILE_SIZE / 2;
                    const rabbitCount = 1 + (this._tileHash(wx + 5, wy + 7) % 2); // tối đa 2 thỏ/hang
                    for (let i = 0; i < rabbitCount; i++) {
                        const angle = (i / rabbitCount) * Math.PI * 2;
                        chunk.entities.push({
                            type: 'rabbit', creatureType: 'rabbit',
                            x: hx + Math.cos(angle) * 12, y: hy + Math.sin(angle) * 12,
                            homeX: hx, homeY: hy
                        });
                    }
                }
            } else if (rand < 0.0972 && this._isAreaFree(chunk, wx, wy, 3) && (typeof SURVIVAL_CONFIG === 'undefined' || SURVIVAL_CONFIG.spawns?.enableGoblin !== false)) {
                const hasTent = chunk.objects.some(o => o.type === 'goblin_tent');
                if (!hasTent && place('goblin_tent', 3)) {
                    const tx = wx * TILE_SIZE + TILE_SIZE / 2;
                    const ty = wy * TILE_SIZE + TILE_SIZE / 2;
                    const gCount = 2 + (this._tileHash(wx + 11, wy + 3) % 2); // 2-3 goblin mỗi lều
                    for (let i = 0; i < gCount; i++) {
                        const angle = (i / gCount) * Math.PI * 2;
                        chunk.entities.push({
                            type: 'goblin', creatureType: 'goblin',
                            x: tx + Math.cos(angle) * 18, y: ty + Math.sin(angle) * 18,
                            homeX: tx, homeY: ty
                        });
                    }
                }
            }
            return;
        }

        if (biome === 'FOREST') {
            // Mật độ rừng biến thiên: lõi rừng dày, xen trảng trống.
            const dens = gen.getFeatureDensity(wx, wy, 0.045, 3.7);
            const treeChance = 0.03 + 0.11 * dens * dens;
            if (rand < treeChance) {
                place(rand < treeChance * 0.6 ? 'oak_tree_medium' : 'pine_tree_medium', 2);
            } else if (rand < treeChance + 0.02) {
                place((this._tileHash(wx + 4, wy + 13) % 8 === 0) ? 'berry_bush' : 'bush_large');
            } else if (rand < treeChance + 0.035) {
                place('bush_small');
            } else if (rand < treeChance + 0.042) {
                place('rock');
            } else if (rand < treeChance + 0.052) {
                const flowers = ['yellow_flower', 'blue_flower', 'daisy_flower', 'red_flower'];
                place(flowers[this._tileHash(wx + 7, wy + 5) % flowers.length]);
            }
            return;
        }

        if (biome === 'HIGHLANDS' || biome === 'MOUNTAIN_PEAK') {
            const isPeak = biome === 'MOUNTAIN_PEAK';
            // Núi ĐẤT: chỉ có đá lẻ, tuyệt đối không spawn khoáng sản.
            if (this.getMountainMaterialAt(wx, wy) === 'dirt') {
                if (rand < 0.022) place('rock');
                return;
            }
            // Mạch quặng: vùng hẹp nơi noise vượt ngưỡng.
            const vein = gen.getFeatureDensity(wx, wy, 0.07, 27.1);
            const inVein = vein > 0.66;
            if (inVein) {
                // Trong mạch: quặng dày vừa phải, loại quặng theo độ cao.
                if (rand < 0.07) {
                    const roll = this._tileHash(wx + 13, wy - 7) % 100;
                    let ore = 'ore_coal';
                    if (isPeak) {
                        if (roll < 6) ore = 'ore_diamond';
                        else if (roll < 26) ore = 'ore_gold';
                        else if (roll < 60) ore = 'ore_iron';
                    } else if (roll < 40) {
                        ore = 'ore_iron';
                    }
                    place(ore);
                }
            } else if (rand < 0.022) {
                place('rock');
            } else if (rand < 0.026) {
                place('ore_coal');
            }
        }
    }

    _spawnPickups(chunk, wx, wy, biome) {
        const r = this._hash01(wx, wy, 21.9);
        if (r > 0.03) return false;
        if (biome !== 'BEACH' && this._isUnderCliff(wx, wy)) return false;
        const v = this._tileHash(wx, wy);
        let type = null, tileId = 0;
        if (biome === 'FOREST') {
            if (r < 0.012) { type = 'twig'; tileId = 474 + (v % 2); }
            else if (r < 0.020) { type = 'mushroom'; tileId = 157; }
            else if (r < 0.026) { type = 'pebble'; }
        } else if (biome === 'PLAINS') {
            if (r < 0.005) { type = 'twig'; tileId = 474 + (v % 2); }
            else if (r < 0.007) { type = 'mushroom'; tileId = 157; }
            else if (r < 0.014) { type = 'pebble'; }
        } else if (biome === 'BEACH') {
            if (r < 0.008 && !this._touchesWater(wx, wy)) type = 'pebble';
        } else if (biome === 'HIGHLANDS' || biome === 'MOUNTAIN_PEAK') {
            if (r < 0.010) type = 'pebble';
        }
        if (!type) return false;
        if (type === 'pebble') tileId = [125, 163, 164, 165][v % 4];
        this._spawnVariant(chunk, type, wx, wy, tileId);
        return true;
    }

    /**
     * Đá trên biển:
     *  - sea_pebble rải rất thưa ở nước thoáng.
     *  - sea_stack: cụm "núi đá" giữa biển, CHỈ ở vùng nước rộng (bán kính 6 ô
     *    toàn nước), gom cụm bằng noise nên thành khối chứ không lốm đốm.
     */
    _spawnSeaObjects(chunk, wx, wy, biome, rand) {
        if (!this._isOpenWater(wx, wy)) return;
        const gen = this.generator;
        const cluster = gen.getFeatureDensity(wx, wy, 0.09, 55.5);
        if (biome === 'DEEP_OCEAN' && cluster > 0.80 && rand < 0.9) {
            // nước rộng: kiểm tra 8 hướng ở bán kính 6
            const R = 6;
            const dirs = [[R,0],[-R,0],[0,R],[0,-R],[R,R],[R,-R],[-R,R],[-R,-R]];
            for (const [dx, dy] of dirs) if (!this._isWaterTile(wx + dx, wy + dy)) return;
            const big = [129, 285, 363];
            this._spawnVariant(chunk, 'sea_stack', wx, wy, big[this._tileHash(wx, wy) % 3]);
            return;
        }
        if (rand < 0.004) {
            this._spawnVariant(chunk, 'sea_pebble', wx, wy, [51, 207][this._tileHash(wx, wy) % 2]);
        }
    }

    generateChunkEntities(chunk) {
    const startX = chunk.cx * CHUNK_SIZE;
    const startY = chunk.cy * CHUNK_SIZE;

    // 1. Hàm helper tìm 1 ô đất liền hợp lệ trong chunk
    const findValidLandTile = (seedVal) => {
        for (let attempt = 0; attempt < 15; attempt++) {
            const rx = Math.floor(Math.abs(Math.sin(seedVal * (attempt + 1) * 31.5)) * CHUNK_SIZE);
            const ry = Math.floor(Math.abs(Math.cos(seedVal * (attempt + 1) * 47.3)) * CHUNK_SIZE);
            const wx = startX + rx;
            const wy = startY + ry;
            const { macroX, macroY } = this.getMacroCoords(wx, wy);
            const elev = this.generator.getElevation(macroX, macroY);
            if (elev > 0.1 && elev < 0.72) {
                return { wx, wy, macroX, macroY };
            }
        }
        return null;
    };

    const rawSeed = Math.sin(chunk.cx * 53.1 + chunk.cy * 91.7 + this.seed) * 10000;
    const rand = rawSeed - Math.floor(rawSeed);

    // 2. Vùng an toàn quanh gốc tọa độ: giảm tỉ lệ cáo xuống thấp
    if (Math.abs(chunk.cx) <= 1 && Math.abs(chunk.cy) <= 1) {
        if (rand < 0.12) {
            const spot = findValidLandTile(rand || 0.5);
            if (spot) {
                chunk.entities.push({
                    type: 'fox',
                    creatureType: 'fox',
                    x: spot.wx * TILE_SIZE,
                    y: spot.wy * TILE_SIZE
                });
            }
        }
        return;
    }

    // 3. Boss chỉ spawn đúng tại chunk chứa tọa độ (180, 180)
    const allowBoss = (typeof SURVIVAL_CONFIG === 'undefined' || SURVIVAL_CONFIG.spawns?.enableBoss !== false);
    const bossChunkX = Math.floor(180 / CHUNK_SIZE);
    const bossChunkY = Math.floor(180 / CHUNK_SIZE);
    if (allowBoss && chunk.cx === bossChunkX && chunk.cy === bossChunkY && !this.bossSpawned) {
        chunk.entities.push({
            type: 'goblin',
            creatureType: 'goblin',
            isBoss: true,
            x: 180 * TILE_SIZE,
            y: 180 * TILE_SIZE
        });
        this.bossSpawned = true;
        return;
    }

    // 4. Spawn mob thường theo biome — chỉ ~55% chunk có quái để thế giới bớt đông.
    const mobRoll = Math.abs(Math.sin(chunk.cx * 17.3 + chunk.cy * 29.9 + this.seed * 0.7) * 9999) % 1;
    if (mobRoll > 0.55) return;
    const spot = findValidLandTile(rand);
    if (!spot) return;

    const spawnX = spot.wx * TILE_SIZE;
    const spawnY = spot.wy * TILE_SIZE;
    const biome = (this.generator.getBiome(spot.macroX, spot.macroY) || '').toUpperCase();

    const allowSlime = (typeof SURVIVAL_CONFIG === 'undefined' || SURVIVAL_CONFIG.spawns?.enableSlime !== false);
    let creatureType = 'rabbit';
    if (biome === 'BEACH') {
        creatureType = (allowSlime && rand >= 0.7) ? 'slime' : 'crab';
    } else if (biome === 'PLAINS') {
        creatureType = rand < 0.001 ? 'fox' : 'boar';
    } else if (biome === 'FOREST') {
        creatureType = rand < 0.001 ? 'fox' : 'boar';
    } else if (biome === 'HIGHLANDS' || biome === 'MOUNTAIN_PEAK') {
        creatureType = rand < 0.6 ? 'boar' : 'buffalo';
    }

    chunk.entities.push({
        type: creatureType,
        creatureType,
        x: spawnX,
        y: spawnY
    });
}
});
