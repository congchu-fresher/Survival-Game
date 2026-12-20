/**
 * Island Adventure - World State, Chunk Streaming, Drops, Projectiles & Persistence
 * (Extended by world_traversal.js and world_spawner.js)
 */

class World {
    constructor(seed = 4289, customConfig = {}) {
        this.seed = seed;
        this.generator = new WorldGenerator(seed, customConfig);
        this.chunks = new Map();
        this.pendingChunkKeys = new Set();
        this.pendingChunkQueue = [];
        this.chunkProcessAccumulator = 0;
        this.modifiedTiles = new Map();
        this.removedObjects = new Set();
        this.vineStates = new Map();
        this.berryStates = new Map();
        this.activeChunks = new Set();
        this.activeChunkCenter = null;
        this.lastStreamingStats = { changed: false, generated: 0, active: 0 };
        this.droppedItems = [];
        this.projectiles = [];
        this.bossSpawned = false;

        this.playerTile = null;

        this.TILES = {
            WATER_DEEP: 962, WATER_SHALLOW: 962, WATER_FOAM: 962,
            // Tile chính đứng đầu, các ALT là decor rải thưa.
            SAND: 998, SAND_ALT: 999, SAND_ALT2: 959, SAND_ALT3: 960,
            GRASS: 1144, GRASS_ALT: 1105, GRASS_ALT2: 1106, GRASS_ALT3: 1145,
            DIRT: 263,
            STONE_FLOOR: 147, STONE_FLOOR_ALT: 146,
            STONE_FLOOR2: 107, STONE_FLOOR3: 108,
            // Nền núi đất (khối nâu trong Tiled.png): 151 phẳng hoàn toàn, còn lại là decor.
            DIRT_FLOOR: 151, DIRT_FLOOR_ALT: 112, DIRT_FLOOR_ALT2: 113, DIRT_FLOOR_ALT3: 152,
            WOOD_BRIDGE: 475, WOOD_WALL: 1113, WOOD_FENCE: 1111,
            CHEST_CLOSED: 165, CHEST_OPEN: 166,
            RED_FLOWER: 161, BLUE_FLOWER: 158, YELLOW_FLOWER: 160,
            FOREST_GRASS: 1144, HIGHLAND_STONE: 147,
            MOUNTAIN_ROCK: 146, BOSS_FLOOR: 108,
            // Ao nước nhỏ trong đồng cỏ (4x3: 462-465, 501-504, 540-543)
            POND_TL: 462, POND_T1: 463, POND_T2: 464, POND_TR: 465,
            POND_L:  501, POND_W1: 502, POND_W2: 503, POND_R:  504,
            POND_BL: 540, POND_B1: 541, POND_B2: 542, POND_BR: 543
        };

        this.GRASS_AUTOTILE = {
            TL: 1138, T: 1183, TR: 1139,
            L: 1107, C: 1105, R: 1104,
            BL: 1177, B: 1067, BR: 1178,
            INNER_TL: 1185, INNER_TR: 1182,
            INNER_BL: 1068, INNER_BR: 1065
        };

        this.CLIFF_TILES = {
            TOP: [67, 68, 69, 70],
            SIDE_LEFT: [106, 145],
            SIDE_RIGHT: [109, 148],
            LOWER_EDGE: [184, 185, 186, 187],
            BODY_1: [223, 224, 225, 226],
            BODY_2: [262, 263, 264, 265],
            BOT: [301, 302, 303, 304]
        };

        // Vách núi ĐẤT: khối nâu 4x6 trong Tiled.png (cùng bố cục với vách đá).
        // Không có BODY_2 riêng nên dùng lại BODY_1.
        this.CLIFF_TILES_DIRT = {
            TOP: [72, 73, 74, 75],
            SIDE_LEFT: [111, 150],
            SIDE_RIGHT: [114, 153],
            LOWER_EDGE: [189, 190, 191, 192],
            BODY_1: [228, 229, 230, 231],
            BODY_2: [228, 229, 230, 231],
            BOT: [267, 268, 269, 270]
        };
    }

    /** Chất liệu núi tại ô: 'dirt' | 'rock'. */
    getMountainMaterialAt(wx, wy) {
        const { macroX, macroY } = this.getMacroCoords(wx, wy);
        return this.generator.getMountainMaterial(macroX, macroY);
    }

    /** Bộ tile vách tương ứng với chất liệu núi của ô nguồn (mép trên vách). */
    getCliffTilesAt(wx, wy) {
        return this.getMountainMaterialAt(wx, wy) === 'dirt'
            ? this.CLIFF_TILES_DIRT
            : this.CLIFF_TILES;
    }

    /** Index ô -> object của chunk (O(1) thay cho objects.find mỗi frame). */
    _chunkObjIndex(chunk) {
        if (!chunk._objIdx || chunk._objDirty || chunk._objIdxLen !== chunk.objects.length) {
            const m = new Map();
            for (const o of chunk.objects) {
                const k = this._localIdx(o.wx, o.wy);
                if (!m.has(k)) m.set(k, o);
            }
            chunk._objIdx = m;
            chunk._objIdxLen = chunk.objects.length;
            chunk._objDirty = false;
        }
        return chunk._objIdx;
    }

    _localIdx(wx, wy) {
        const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const ly = ((wy % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        return ly * CHUNK_SIZE + lx;
    }

    _findObj(chunk, wx, wy) {
        if (!chunk || !chunk.objects || chunk.objects.length === 0) return undefined;
        return this._chunkObjIndex(chunk).get(this._localIdx(wx, wy));
    }

    spawnObject(chunk, type, wx, wy) {
        // Lấy thuộc tính từ OBJECT_PROPERTIES (đã khai báo trong entities.js)
        const props = (typeof OBJECT_PROPERTIES !== 'undefined' && OBJECT_PROPERTIES[type])
            ? OBJECT_PROPERTIES[type]
            : { solid: false };

        const newObj = {
            type: type,
            wx: wx,
            wy: wy,
            solid: props.solid,
            hitbox: props.hitbox || null
        };

        // Xử lý riêng cho rương (có loot)
        if (type === 'chest') {
            newObj.opened = false;
            newObj.loot = [{ id: 'gold_ore', count: 3 }, { id: 'potion_hp', count: 2 }];
        } else if (type === 'yellow_flower' || type === 'red_flower' || type === 'blue_flower' || type === 'daisy_flower') {
            newObj.liftable = true;
        }

        chunk.objects.push(newObj);
        if (chunk._occ) chunk._occ[this._localIdx(wx, wy)] = 1;
    }

    regenerateWithSeed(newSeed, { clearMods = true, config = null } = {}) {
        const parsedSeed = Number.isFinite(Number(newSeed))
            ? (Number(newSeed) | 0)
            : Math.floor(Math.random() * 1000000);

        if (config && typeof config === 'object') {
            this.generator.setConfig(config);
        }

        this.seed = parsedSeed;
        this.generator.setSeed(parsedSeed);
        this.chunks.clear();
        this.pendingChunkKeys.clear();
        this.pendingChunkQueue.length = 0;
        this.chunkProcessAccumulator = 0;
        this.activeChunks.clear();
        this.activeChunkCenter = null;
        this.lastStreamingStats = { changed: false, generated: 0, active: 0 };
        this.droppedItems = [];
        this.projectiles = [];
        this.bossSpawned = false;
        this.playerTile = null;

        if (clearMods) {
            this.modifiedTiles.clear();
            this.removedObjects.clear();
            if (this.vineStates) this.vineStates.clear();
            if (this.berryStates) this.berryStates.clear();
        }

        return this.seed;
    }

    async initStandardMap() {
        return;
    }

    getMacroCoords(wx, wy) {
        const macroX = Math.floor(wx / 2) * 2;
        const macroY = Math.floor(wy / 2) * 2;
        return { macroX, macroY };
    }

    getObjectAt(wx, wy) {
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = this.getChunk(cx, cy);
        return this._findObj(chunk, wx, wy);
    }

    /** Mã tile nền tại một ô (dùng cho autotile bờ nước). */
    getTileIdAt(wx, wy) {
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = this.getChunk(cx, cy);
        if (!chunk || !chunk.tiles) return 0;
        const lx = wx - cx * CHUNK_SIZE;
        const ly = wy - cy * CHUNK_SIZE;
        return chunk.tiles[ly * CHUNK_SIZE + lx] || 0;
    }

    peekTileIdAt(wx, wy) {
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = this.chunks.get(this.getChunkKey(cx, cy));
        if (!chunk || !chunk.tiles) return 0;
        const lx = wx - cx * CHUNK_SIZE;
        const ly = wy - cy * CHUNK_SIZE;
        return chunk.tiles[ly * CHUNK_SIZE + lx] || 0;
    }

    /** Ô mặt nước của ao nhỏ (502, 503). */
    isPondWaterTileId(id) {
        return id === 502 || id === 503;
    }

    /** Bất kỳ ô nào thuộc cụm ao nước nhỏ (462-465, 501-504, 540-543). */
    isPondTileId(id) {
        return (id >= 462 && id <= 465) || (id >= 501 && id <= 504) || (id >= 540 && id <= 543);
    }

    /** Ô nước? (biển + mặt nước ao nhỏ). */
    isWaterTileId(id) {
        const T = this.TILES || {};
        return id === T.WATER_DEEP || id === T.WATER_SHALLOW || id === T.WATER_FOAM || this.isPondWaterTileId(id);
    }

    /** Ô cát? Dùng cùng một định nghĩa cho bờ nước và viền cỏ. */
    isSandTileId(id) {
        const T = this.TILES || {};
        return id === T.SAND || id === T.SAND_ALT || id === T.SAND_ALT2 || id === T.SAND_ALT3;
    }

    /** Ô nền cỏ có thể nhận tile viền cỏ. */
    isGrassTileId(id) {
        const T = this.TILES || {};
        return id === T.GRASS || id === T.GRASS_ALT || id === T.GRASS_ALT2 || id === T.GRASS_ALT3;
    }

    /** Nền mặt núi (đá HOẶC đất), không gồm vách render ở overlay. */
    isMountainRockTileId(id) {
        const T = this.TILES || {};
        return id === T.STONE_FLOOR || id === T.STONE_FLOOR_ALT
            || id === T.STONE_FLOOR2 || id === T.STONE_FLOOR3
            || id === T.DIRT_FLOOR || id === T.DIRT_FLOOR_ALT
            || id === T.DIRT_FLOOR_ALT2 || id === T.DIRT_FLOOR_ALT3;
    }

    /**
     * Mô tả tile tại ô (wx, wy) để hiển thị trên HUD: { name, z } hoặc null nếu
     * chunk chưa nạp. Không sinh chunk mới.
     */
    describeTileAt(wx, wy) {
        const id = this.peekTileIdAt(wx, wy);
        if (!id) return null;
        const T = this.TILES || {};
        const z = this.getTileZ(wx, wy);
        const { macroX, macroY } = this.getMacroCoords(wx, wy);
        const biome = this.generator.getBiome(macroX, macroY);
        const matLabel = () => (this.getMountainMaterialAt(wx, wy) === 'dirt' ? 'đất' : 'đá');

        let name;
        const edge = this.peekCliffEdgeInfo(wx, wy);
        if (biome === 'BOSS_ARENA') {
            name = 'Sàn đấu trùm';
        } else if (this.isPondWaterTileId(id)) {
            name = 'Ao nước nhỏ';
        } else if (this.isPondTileId(id)) {
            name = 'Bờ ao';
        } else if (this.isWaterTileId(id)) {
            name = biome === 'DEEP_OCEAN' ? 'Biển sâu' : 'Nước nông';
        } else if (edge && edge.edgeMask !== 0) {
            name = 'Vách núi ' + matLabel();
        } else if (this.isSandTileId(id)) {
            name = 'Cát';
        } else if (this.isGrassTileId(id)) {
            name = 'Cỏ';
        } else if (id === T.DIRT_FLOOR || id === T.DIRT_FLOOR_ALT
            || id === T.DIRT_FLOOR_ALT2 || id === T.DIRT_FLOOR_ALT3) {
            name = 'Nền núi đất';
        } else if (this.isMountainRockTileId(id)) {
            name = 'Nền núi đá';
        } else if (id === T.WOOD_BRIDGE) {
            name = 'Cầu gỗ';
        } else if (id === T.DIRT) {
            name = 'Đất';
        } else {
            name = 'Tile #' + id;
        }
        return { name, z };
    }

    /** Hộp bao (world px) của vật thể — khớp đúng sprite đang vẽ. */    getObjectBox(obj) {
        if (!obj) return null;
        if (typeof getObjectVisualBox === 'function') return getObjectVisualBox(obj);
        const x = obj.wx * TILE_SIZE;
        const y = obj.wy * TILE_SIZE;
        return { x, y, w: TILE_SIZE, h: TILE_SIZE };
    }

    /**
     * Như getObjectAt nhưng CHỈ tìm trong chunk đã nạp (không sinh chunk mới).
     * Dùng cho việc dò chuột mỗi frame để tránh sinh chunk ngoài vùng nhìn.
     */
    peekObjectAt(wx, wy) {
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = this.chunks.get(this.getChunkKey(cx, cy));
        if (!chunk || !chunk.objects) return null;
        return this._findObj(chunk, wx, wy);
    }

    /**
     * Tìm vật thể nằm dưới một điểm world (dùng cho hover chuột và click).
     * Phải quét các ô lân cận vì sprite cây/bụi tràn ra ngoài ô đăng ký
     * (cây cao tới 4 ô phía trên, bụi rộng 2 ô).
     */
    getObjectAtPoint(px, py) {
        const wx = Math.floor(px / TILE_SIZE);
        const wy = Math.floor(py / TILE_SIZE);

        let best = null;
        let bestDist = Infinity;

        // Sprite cây kéo dài LÊN TRÊN nên ô gốc nằm dưới điểm trỏ;
        // bụi lớn rộng 2 ô nên cần quét ngang thêm.
        for (let dy = -2; dy <= 5; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
                const obj = this.peekObjectAt(wx + dx, wy + dy);
                if (!obj) continue;
                const box = this.getObjectBox(obj);
                if (px >= box.x && px < box.x + box.w && py >= box.y && py < box.y + box.h) {
                    const d = Math.hypot(px - (box.x + box.w / 2), py - (box.y + box.h / 2));
                    if (d < bestDist) {
                        bestDist = d;
                        best = obj;
                    }
                }
            }
        }
        return best;
    }

    removeObjectAt(wx, wy) {
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = this.getChunk(cx, cy);
        const idx = chunk.objects.findIndex(o => o.wx === wx && o.wy === wy);
        if (idx !== -1) {
            const removed = chunk.objects.splice(idx, 1)[0];
            chunk._objDirty = true;
            this.removedObjects.add(this.getTileKey(wx, wy));
            if (removed.type === 'altar') {
                this.bossSpawned = false;
            } else if (removed.type === 'rabbit_burrow') {
                const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
                const ly = ((wy % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
                chunk.tiles[ly * CHUNK_SIZE + lx] = 152;
            }
            return removed;
        }
        return null;
    }

    /** Biến đổi một vật thể trên bản đồ sang loại mới (vd: rock -> broken_rock) và lưu bền vững. */
    transformObject(obj, newType, newTileId = null) {
        if (!obj || obj.wx === undefined || obj.wy === undefined) return false;
        const props = (typeof OBJECT_PROPERTIES !== 'undefined' && OBJECT_PROPERTIES[newType])
            ? OBJECT_PROPERTIES[newType]
            : { solid: obj.solid, hitbox: obj.hitbox };
        const vis = (typeof OBJECT_VISUALS !== 'undefined' && OBJECT_VISUALS[newType])
            ? OBJECT_VISUALS[newType]
            : null;
        const resolvedTileId = newTileId != null ? newTileId : (vis && vis.tileId ? vis.tileId : obj.tileId);

        obj.type = newType;
        obj.solid = props.solid;
        obj.hitbox = props.hitbox || null;
        if (resolvedTileId != null) obj.tileId = resolvedTileId;

        const key = this.getTileKey(obj.wx, obj.wy);
        const existing = this.modifiedTiles.get(key) || {};
        this.modifiedTiles.set(key, {
            ...existing,
            transformedType: newType,
            tileId: resolvedTileId
        });

        const cx = Math.floor(obj.wx / CHUNK_SIZE);
        const cy = Math.floor(obj.wy / CHUNK_SIZE);
        const chunk = this.chunks.get(this.getChunkKey(cx, cy));
        if (chunk) chunk._objDirty = true;
        return true;
    }

    placeTile(wx, wy, item, extra = null) {
        if (item && (item.id === 'ladder' || item.id === 'rope' || item.placeCategory === 'ladder' || item.placeCategory === 'rope')) {
            const type = (item.id === 'rope' || item.placeCategory === 'rope') ? 'rope' : 'ladder';
            return this.placeTraversalTool(wx, wy, type).success;
        }

        const key = this.getTileKey(wx, wy);
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = this.getChunk(cx, cy);

        this.removeObjectAt(wx, wy);

        const isCampfire = item.placeCategory === 'campfire';
        const isDryingRack = item.placeCategory === 'drying_rack';
        const isShelter = item.placeCategory === 'shelter';
        const unlitIds = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.campfire?.unlitTileIds)
            ? SURVIVAL_CONFIG.campfire.unlitTileIds
            : [245, 246];
        const unlitTileId = isCampfire ? unlitIds[Math.abs(wx + wy) % unlitIds.length] : null;
        const rackCap = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.dryingRack?.capacity)
            ? SURVIVAL_CONFIG.dryingRack.capacity
            : 4;
        const shelterState = (isShelter && typeof ShelterSystem !== 'undefined')
            ? ShelterSystem.createShelterState(item.id, extra?.usedMaterials || [], extra?.qualityTier || null, 'finished')
            : null;

        const modData = {
            tileId: isCampfire ? unlitTileId : item.tileId,
            placeCategory: item.placeCategory,
            itemId: item.id,
            solid: !!item.solid,
            lightRadius: isCampfire ? 0 : (item.lightRadius || 0),
            hp: item.hp || 50,
            chestItems: item.placeCategory === 'chest' ? new Array(16).fill(null) : null,
            spanW: extra?.spanW || (isShelter ? 2 : 1),
            spanH: extra?.spanH || (isShelter ? 2 : 1),
            orientation: extra?.orientation || 'vertical',
            quality: extra?.quality || null,
            qualityLabel: extra?.qualityLabel || null,
            qualityScore: extra?.qualityScore || null
        };
        if (isCampfire) {
            modData.lit = false;
            modData.fuel = 0;
            modData.heatOutput = 0;
            modData.unlitTileId = unlitTileId;
        }
        if (isDryingRack) {
            modData.dryingSlots = new Array(rackCap).fill(null);
            modData.dryingEfficiency = extra?.dryingEfficiency || 1.0;
        }
        if (isShelter && shelterState) {
            modData.shelterId = shelterState.shelterId;
            modData.stage = shelterState.stage;
            modData.parts = shelterState.parts;
            modData.protection = shelterState.protection;
        }

        this.modifiedTiles.set(key, modData);

        if (item.placeCategory === 'chest' || isCampfire || item.placeCategory === 'torch' || isDryingRack || item.placeCategory === 'bed' || isShelter) {
            // Lấy hitbox từ OBJECT_PROPERTIES (nếu có)
            const props = (typeof OBJECT_PROPERTIES !== 'undefined' && OBJECT_PROPERTIES[item.placeCategory])
                ? OBJECT_PROPERTIES[item.placeCategory]
                : { solid: !!item.solid, hitbox: null };

            let hitbox = props.hitbox;
            if (item.placeCategory === 'bed') {
                const bw = (modData.spanW || 1) * TILE_SIZE - 2;
                const bh = (modData.spanH || 2) * TILE_SIZE - 4;
                hitbox = { x: 1, y: 2, w: bw, h: bh };
            }

            const placedObj = {
                type: item.placeCategory,
                wx, wy,
                solid: isShelter ? false : props.solid,
                lightRadius: modData.lightRadius,
                chestItems: modData.chestItems,
                hitbox,
                spanW: modData.spanW,
                spanH: modData.spanH,
                orientation: modData.orientation,
                quality: modData.quality,
                qualityLabel: modData.qualityLabel,
                qualityScore: modData.qualityScore
            };
            if (isCampfire) {
                placedObj.lit = false;
                placedObj.fuel = 0;
                placedObj.heatOutput = 0;
                placedObj.unlitTileId = unlitTileId;
            }
            if (isDryingRack) {
                placedObj.dryingSlots = modData.dryingSlots;
                placedObj.dryingEfficiency = modData.dryingEfficiency;
            }
            if (isShelter && shelterState) {
                placedObj.shelterId = shelterState.shelterId;
                placedObj.stage = shelterState.stage;
                placedObj.parts = shelterState.parts;
                placedObj.protection = shelterState.protection;
            }
            chunk.objects.push(placedObj);
            chunk._objDirty = true;
        }

        return true;
    }

    dropItem(x, y, itemId, count = 1, pickupDelay = 0, vx = null, vy = null, opts = null) {
        let finalVx, finalVy;
        if (vx !== null && vy !== null) {
            finalVx = vx;
            finalVy = vy;
        } else {
            const angle = Math.random() * Math.PI * 2;
            const speed = 25 + Math.random() * 35;
            finalVx = Math.cos(angle) * speed;
            finalVy = Math.sin(angle) * speed;
        }
        const entry = {
            id: itemId,
            count,
            x,
            y,
            vx: finalVx,
            vy: finalVy,
            life: 0,
            bounce: 0,
            pickupDelay,
            placed: Boolean(opts && opts.placed)
        };
        if (opts && typeof opts.durability === 'number') {
            entry.durability = opts.durability;
        }
        this.droppedItems.push(entry);
    }

    update(playerX, playerY, dt, game = (typeof window !== 'undefined' ? window.game : null)) {
        const pWx = Math.floor(playerX / TILE_SIZE);
        const pWy = Math.floor((playerY + 8) / TILE_SIZE);
        this.playerTile = { wx: pWx, wy: pWy };

        const centerCx = Math.floor(pWx / CHUNK_SIZE);
        const centerCy = Math.floor(pWy / CHUNK_SIZE);
        // Chỉ cập nhật vùng chunk khi người chơi thực sự bước sang chunk mới.
        if (!this.activeChunkCenter ||
            this.activeChunkCenter.cx !== centerCx ||
            this.activeChunkCenter.cy !== centerCy) {
            // Camera mặc định zoom 2.5 chỉ nhìn khoảng 1 chunk quanh người chơi.
            // Giữ thêm một vòng đệm để sprite lớn không bật/tắt, nhưng tránh sinh
            // 49 chunk cùng lúc (nguyên nhân chính gây khựng khi đi xa).
            const RADIUS = 2;

            const newActive = new Set();
            let generated = 0;
            for (let dy = -RADIUS; dy <= RADIUS; dy++) {
                for (let dx = -RADIUS; dx <= RADIUS; dx++) {
                    const cx = centerCx + dx;
                    const cy = centerCy + dy;
                    const key = this.getChunkKey(cx, cy);
                    newActive.add(key);
                    if (!this.chunks.has(key)) {
                        generated++;
                        this.queueChunk(cx, cy);
                    }
                }
            }

            // Bỏ các yêu cầu cũ phía sau người chơi và ưu tiên chunk gần tâm mới.
            const queued = this.pendingChunkQueue.filter(item => newActive.has(item.key) && !this.chunks.has(item.key));
            this.pendingChunkKeys.clear();
            for (const item of queued) this.pendingChunkKeys.add(item.key);
            this.pendingChunkQueue = queued;
            this.pendingChunkQueue.sort((a, b) =>
                (Math.abs(a.cx - centerCx) + Math.abs(a.cy - centerCy)) -
                (Math.abs(b.cx - centerCx) + Math.abs(b.cy - centerCy))
            );

            const UNLOAD_RADIUS = RADIUS + 3;
            for (const [key, chunk] of this.chunks.entries()) {
                const dist = Math.max(Math.abs(chunk.cx - centerCx), Math.abs(chunk.cy - centerCy));
                if (dist > UNLOAD_RADIUS) {
                    this.chunks.delete(key);
                }
            }

            this.activeChunks = newActive;
            this.activeChunkCenter = { cx: centerCx, cy: centerCy };
            this.lastStreamingStats = { changed: true, generated, active: newActive.size };
        } else {
            this.lastStreamingStats.changed = false;
        }

        // Không sinh chunk ở mọi frame liên tiếp: mỗi 0.05s xử lý một chunk,
        // tránh để streaming chiếm trọn CPU trong lúc nhân vật đang di chuyển.
        this.chunkProcessAccumulator += dt;
        if (this.chunkProcessAccumulator >= 0.05) {
            this.chunkProcessAccumulator = 0;
            this.processChunkQueue(1);
        }

        for (let i = this.droppedItems.length - 1; i >= 0; i--) {
            const item = this.droppedItems[i];
            item.life += dt;
            if (item.pickupDelay > 0) {
                item.pickupDelay -= dt;
            }
            item.x += item.vx * dt;
            item.y += item.vy * dt;
            item.vx *= 0.88;
            item.vy *= 0.88;

            if (!item.placed && item.life > 120) {
                this.droppedItems.splice(i, 1);
            }
        }

        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const proj = this.projectiles[i];
            if (proj.isParabolic && typeof ProjectileSystem !== 'undefined') {
                if (ProjectileSystem.updateLiveProjectile(proj, dt, this, game)) {
                    this.projectiles.splice(i, 1);
                }
                continue;
            }
            proj.x += proj.vx * dt;
            proj.y += proj.vy * dt;
            proj.life += dt;

            if (proj.isWeaponProjectile) {
                proj.height = 2;

                const tileX = Math.floor(proj.x / TILE_SIZE);
                const tileY = Math.floor(proj.y / TILE_SIZE);
                const hitObj = this.getObjectAt(tileX, tileY);
                if (hitObj && hitObj.solid) {
                    if (proj.onHit) proj.onHit(proj.x, proj.y);
                    this.projectiles.splice(i, 1);
                    continue;
                }

                if (proj.owner === 'player' && game && Array.isArray(game.monsters)) {
                    let hitMonster = false;
                    const r = proj.hitRadius || 10;
                    for (let mIdx = 0; mIdx < game.monsters.length; mIdx++) {
                        const m = game.monsters[mIdx];
                        if (!m || m.isDead) continue;
                        const dist = Math.hypot(proj.x - m.x, proj.y - m.y);
                        if (dist <= r + m.width * 0.45) {
                            m.takeDamage(proj.damage || 15, proj.x - proj.vx * 0.05, game);
                            if (proj.onHit) proj.onHit(proj.x, proj.y);
                            hitMonster = true;
                            break;
                        }
                    }
                    if (hitMonster) {
                        this.projectiles.splice(i, 1);
                        continue;
                    }
                }
            } else {
                proj.height = Math.sin((proj.life / proj.maxLife) * Math.PI) * 20;
            }

            if (proj.life >= proj.maxLife) {
                if (proj.onImpact) proj.onImpact(proj.x, proj.y);
                this.projectiles.splice(i, 1);
            }
        }
    }

    saveToStorage() {
        try {
            const mods = [];
            for (const [key, val] of this.modifiedTiles.entries()) {
                mods.push({ key, val });
            }
            localStorage.setItem('island_adventure_world_mods', JSON.stringify(mods));
            localStorage.setItem('island_adventure_removed_objs', JSON.stringify([...this.removedObjects]));
            if (this.vineStates) {
                const vines = [];
                for (const [k, v] of this.vineStates.entries()) {
                    if (v && v.harvestedCount > 0) vines.push({ key: k, val: v });
                }
                localStorage.setItem('island_adventure_vine_states', JSON.stringify(vines));
            }
            if (this.berryStates) {
                const berries = [];
                for (const [k, v] of this.berryStates.entries()) {
                    if (v && v.state !== 'Ripe') berries.push({ key: k, val: v });
                }
                localStorage.setItem('island_adventure_berry_states', JSON.stringify(berries));
            }
        } catch (e) {
            console.warn("Could not save world mods:", e);
        }
    }

    loadFromStorage() {
        try {
            const raw = localStorage.getItem('island_adventure_world_mods');
            if (raw) {
                const mods = JSON.parse(raw);
                mods.forEach(m => this.modifiedTiles.set(m.key, m.val));
            }

            const removedRaw = localStorage.getItem('island_adventure_removed_objs');
            if (removedRaw) {
                const removed = JSON.parse(removedRaw);
                removed.forEach(k => this.removedObjects.add(k));
            }

            const vineRaw = localStorage.getItem('island_adventure_vine_states');
            if (vineRaw && this.vineStates) {
                const vines = JSON.parse(vineRaw);
                vines.forEach(v => {
                    if (v && v.key && v.val) this.vineStates.set(v.key, v.val);
                });
            }
            const berryRaw = localStorage.getItem('island_adventure_berry_states');
            if (berryRaw && this.berryStates) {
                const berries = JSON.parse(berryRaw);
                berries.forEach(b => {
                    if (b && b.key && b.val) this.berryStates.set(b.key, b.val);
                });
            }
        } catch (e) {
            console.warn("Could not load world mods:", e);
        }
    }
}

window.World = World;
