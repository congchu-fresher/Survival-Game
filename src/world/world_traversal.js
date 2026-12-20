/**
 * Island Adventure - Elevation, Cliff Collision & Traversal Tools (World mixin)
 */

extendClass(World, class {
    getTraversalPassage(wx, wy) {
        const mod = this.modifiedTiles.get(this.getTileKey(wx, wy));
        if (!mod) return null;

        const type = mod.traversalType || mod.itemId;
        // Đã bỏ cơ chế đào đường (ramp/mined_path): chỉ còn thang và dây.
        if (type === 'ladder' || type === 'rope') {
            return { type, maxSpan: mod.maxSpan || 2 };
        }
        return null;
    }

    canTraverseElevation(fromWx, fromWy, toWx, toWy) {
        const zFrom = this.getEffectiveTileZ(fromWx, fromWy);
        const zTo = this.getEffectiveTileZ(toWx, toWy);

        if (zFrom < 1 && zTo < 1) return true;
        if (zFrom < 1 || zTo < 1) {
            return Math.max(zFrom, zTo) <= 1;
        }

        if (zFrom === zTo) return true;

        const diff = Math.abs(zTo - zFrom);
        // Dây leo tự nhiên trên vách: leo lên/xuống dọc theo cột dây.
        if (diff <= 5 && this.isVineColumn(fromWx, fromWy) && this.isVineColumn(toWx, toWy)) return true;
        const pFrom = this.getTraversalPassage(fromWx, fromWy);
        const pTo = this.getTraversalPassage(toWx, toWy);
        const maxAllowedSpan = Math.max(
            pFrom ? pFrom.maxSpan : 0,
            pTo ? pTo.maxSpan : 0
        );

        return maxAllowedSpan >= diff;
    }

    crossesBlockedCliffEdge(x0, y0, x1, y1) {
        const wx0 = Math.floor(x0 / TILE_SIZE);
        const wy0 = Math.floor(y0 / TILE_SIZE);
        const wx1 = Math.floor(x1 / TILE_SIZE);
        const wy1 = Math.floor(y1 / TILE_SIZE);

        if (wx0 === wx1 && wy0 === wy1) return false;

        if (wx0 !== wx1 && wy0 === wy1) {
            const stepX = wx1 > wx0 ? 1 : -1;
            let curWx = wx0;
            while (curWx !== wx1) {
                const nextWx = curWx + stepX;
                if (!this.canTraverseElevation(curWx, wy0, nextWx, wy0)) {
                    const edgeX = stepX > 0 ? (curWx + 1) * TILE_SIZE : curWx * TILE_SIZE;
                    const crossed = stepX > 0 ? (x0 < edgeX && x1 >= edgeX) : (x0 > edgeX && x1 <= edgeX);
                    if (crossed) return true;
                }
                curWx = nextWx;
            }
            return false;
        }

        if (wy0 !== wy1 && wx0 === wx1) {
            const stepY = wy1 > wy0 ? 1 : -1;
            let curWy = wy0;
            while (curWy !== wy1) {
                const nextWy = curWy + stepY;
                if (!this.canTraverseElevation(wx0, curWy, wx0, nextWy)) {
                    const edgeY = stepY > 0 ? (curWy + 1) * TILE_SIZE : curWy * TILE_SIZE;
                    const crossed = stepY > 0 ? (y0 < edgeY && y1 >= edgeY) : (y0 > edgeY && y1 <= edgeY);
                    if (crossed) return true;
                }
                curWy = nextWy;
            }
            return false;
        }

        const stepX = wx1 > wx0 ? 1 : -1;
        const stepY = wy1 > wy0 ? 1 : -1;
        const edgeX = (stepX > 0 ? wx0 + 1 : wx0) * TILE_SIZE;
        const edgeY = (stepY > 0 ? wy0 + 1 : wy0) * TILE_SIZE;

        const crossedX = stepX > 0 ? (x0 < edgeX && x1 >= edgeX) : (x0 > edgeX && x1 <= edgeX);
        const crossedY = stepY > 0 ? (y0 < edgeY && y1 >= edgeY) : (y0 > edgeY && y1 <= edgeY);

        if (crossedX && !this.canTraverseElevation(wx0, wy0, wx0 + stepX, wy0)) return true;
        if (crossedY && !this.canTraverseElevation(wx0, wy0, wx0, wy0 + stepY)) return true;

        if (crossedX && crossedY) {
            if (!this.canTraverseElevation(wx0 + stepX, wy0, wx1, wy1)) return true;
            if (!this.canTraverseElevation(wx0, wy0 + stepY, wx1, wy1)) return true;
        }

        return false;
    }

    /**
     * Các mặt vách quay xuống Nam được renderer vẽ chồng lên 2 ô thấp phía
     * dưới rìa cao. Nếu chỉ xét chênh lệch độ cao, các ô đó vẫn là đất thấp
     * hợp lệ và nhân vật có thể đi lọt vào sprite vách. Hàm này lặp lại đúng
     * footprint của drawSouthCliffFace để coi phần thân vách là địa hình rắn.
     */
    isSouthCliffFaceTile(wx, wy) {
        // Cột có dây leo: phần thân vách đi xuyên được (đang leo dây).
        if (this.isVineColumn(wx, wy)) return false;
        return this.isSouthCliffFaceTileRaw(wx, wy);
    }

    /** Mặt vách hợp lệ cho dây leo (SOUTH=1, EAST=2, NORTH=4, WEST=8). */
    _getVineFaces() {
        return [
            { bit: 1, dx: 0,  dy: 1  }, // SOUTH
            { bit: 2, dx: 1,  dy: 0  }, // EAST
            { bit: 4, dx: 0,  dy: -1 }, // NORTH
            { bit: 8, dx: -1, dy: 0  }  // WEST
        ];
    }

    /** Ô nguồn (wx, wy) có dây leo tự nhiên trên mặt faceBit (hoặc bất kỳ mặt nào nếu faceBit = 0)? */
    hasVineOnFace(wx, wy, faceBit = 0) {
        const chunk = this.getChunk(Math.floor(wx / CHUNK_SIZE), Math.floor(wy / CHUNK_SIZE));
        const mask = (chunk && chunk.vine) ? chunk.vine[this._localIdx(wx, wy)] : 0;
        if (!mask) return false;
        return faceBit ? ((mask & faceBit) !== 0) : true;
    }

    /** Tương thích ngược: có dây leo tại ô nguồn (mặt bất kỳ). */
    hasVineAt(wx, wy) {
        return this.hasVineOnFace(wx, wy, 0);
    }

    getVineStateKey(wx, wy, faceBit) {
        return `${wx},${wy},${faceBit}`;
    }

    getVineState(wx, wy, faceBit) {
        if (!this.vineStates) this.vineStates = new Map();
        return this.vineStates.get(this.getVineStateKey(wx, wy, faceBit)) || null;
    }

    /** Tổng số đốt dọc của dây leo từ mép trên xuống chân vách. */
    getVineSpan(wx, wy, faceBit) {
        const faces = this._getVineFaces();
        const face = faces.find(f => f.bit === faceBit) || faces[0];
        const srcZ = this.getTileZ(wx, wy);
        const belowZ = this.getTileZ(wx + face.dx, wy + face.dy);
        return Math.max(2, Math.min(4, (srcZ - Math.max(1, belowZ)) + 1));
    }

    /** Tìm tọa độ ô nguồn & mặt vách của dây leo nếu (wx, wy) nằm trên cột dây leo. */
    getVineSourceAt(wx, wy, preferredFaceBit = 0) {
        const faces = this._getVineFaces();
        const ordered = preferredFaceBit
            ? [faces.find(f => f.bit === preferredFaceBit), ...faces.filter(f => f.bit !== preferredFaceBit)].filter(Boolean)
            : faces;

        for (let f = 0; f < ordered.length; f++) {
            const face = ordered[f];
            // Kiểm tra từ ô hiện tại ngược vào phía vách (0..3 ô)
            for (let k = 0; k <= 3; k++) {
                const sx = wx - face.dx * k;
                const sy = wy - face.dy * k;
                if (!this.hasVineOnFace(sx, sy, face.bit)) continue;
                const srcZ = this.getTileZ(sx, sy);
                let ok = true;
                for (let j = 1; j <= k; j++) {
                    if (this.getTileZ(sx + face.dx * j, sy + face.dy * j) >= srcZ) {
                        ok = false;
                        break;
                    }
                }
                if (ok) {
                    const span = this.getVineSpan(sx, sy, face.bit);
                    const st = this.getVineState(sx, sy, face.bit);
                    const harvestedCount = st ? (st.harvestedCount || 0) : 0;
                    return {
                        wx: sx,
                        wy: sy,
                        faceBit: face.bit,
                        dx: face.dx,
                        dy: face.dy,
                        span,
                        harvestedCount,
                        activeSpan: Math.max(1, span - harvestedCount),
                        regrowthTimer: st ? (st.regrowthTimer || 0) : 0
                    };
                }
            }
        }
        return null;
    }

    /**
     * Thu hoạch CHỈ đốt dây leo dưới cùng gần mặt đất nhất.
     * Các đốt phía trên giữ nguyên và bắt đầu đếm thời gian tái sinh đốt dưới cùng.
     */
    cutVineAt(wx, wy, preferredFaceBit = 0) {
        const src = this.getVineSourceAt(wx, wy, preferredFaceBit);
        if (!src) return { ok: false, reason: 'Không tìm thấy dây leo.' };
        if (!this.vineStates) this.vineStates = new Map();

        const vCfg = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.vine)
            ? SURVIVAL_CONFIG.vine
            : { regrowthDurationSec: 90, cutCooldownMs: 650, yieldPerSegment: 1 };

        const key = this.getVineStateKey(src.wx, src.wy, src.faceBit);
        const now = Date.now();
        const existing = this.vineStates.get(key) || {
            wx: src.wx,
            wy: src.wy,
            faceBit: src.faceBit,
            dx: src.dx,
            dy: src.dy,
            harvestedCount: 0,
            regrowthTimer: 0,
            regrowthDuration: vCfg.regrowthDurationSec,
            lastCutAt: 0
        };

        if (now - (existing.lastCutAt || 0) < (vCfg.cutCooldownMs || 650)) {
            return { ok: false, reason: 'cooldown' };
        }
        if (existing.harvestedCount >= 1) {
            return { ok: false, reason: 'regrowing', remainingSec: Math.ceil(existing.regrowthTimer || 0) };
        }

        existing.harvestedCount = 1;
        existing.regrowthDuration = vCfg.regrowthDurationSec;
        existing.regrowthTimer = vCfg.regrowthDurationSec;
        existing.lastCutAt = now;
        this.vineStates.set(key, existing);

        return {
            ok: true,
            src,
            yieldCount: vCfg.yieldPerSegment || 1,
            regrowthSec: vCfg.regrowthDurationSec
        };
    }

    /** Ô nằm trong cột dây leo (từ mép vách xuống tới chân vách). */
    isVineColumn(wx, wy) {
        const src = this.getVineSourceAt(wx, wy);
        return !!(src && src.harvestedCount === 0);
    }

    isSouthCliffFaceTileRaw(wx, wy) {
        const SOUTH_FACE = 1;
        const maxFaceLayers = 3; // drawSouthCliffFace: lower edge + 2 body rows

        for (let layer = 1; layer < maxFaceLayers; layer++) {
            const sourceY = wy - layer;
            const sourceInfo = this.getCliffEdgeInfo(wx, sourceY);
            if (!sourceInfo || sourceInfo.z <= 1 || (sourceInfo.edgeMask & SOUTH_FACE) === 0) {
                continue;
            }

            const southZ = this.getEffectiveTileZ(wx, sourceY + 1);
            if (southZ >= sourceInfo.z) continue;

            // Same early-stop condition as the renderer: a wall never draws
            // through terrain that reaches the original plateau elevation.
            let faceReachesTile = true;
            for (let drawnLayer = 1; drawnLayer <= layer; drawnLayer++) {
                const belowZ = this.getEffectiveTileZ(wx, sourceY + drawnLayer + 1);
                if (belowZ >= sourceInfo.z) {
                    faceReachesTile = false;
                    break;
                }
            }

            if (faceReachesTile) return true;
        }

        return false;
    }

    _isTileSolidAt(wx, wy, fromWx = null, fromWy = null) {
        const key = this.getTileKey(wx, wy);
        const mod = this.modifiedTiles.get(key);
        if (mod && mod.solid === true) return true;

        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunkKey = this.getChunkKey(cx, cy);
        if (this.chunks.has(chunkKey)) {
            const chunk = this.chunks.get(chunkKey);
            const obj = this._findObj(chunk, wx, wy);
            
            // Nếu object có hitbox, không chặn cả ô, để canMoveHitbox xử lý
            if (obj && obj.solid) {
                if (!obj.hitbox) return true; 
            }
        }

        const { macroX, macroY } = this.getMacroCoords(wx, wy);
        const elev = this.generator.getElevation(macroX, macroY);
        if (elev < -0.3) {
            if (mod && mod.placeCategory === 'floor') return false;
            return true;
        }

        // Va chạm vách núi xử lý hoàn toàn theo ranh giới cao độ vật lý (crossesBlockedCliffEdge),
        // nhất quán ở cả 4 hướng xoay camera (chân vách nằm đúng tại ô z >= 2).

        const originWx = fromWx !== null ? fromWx : (this.playerTile ? this.playerTile.wx : null);
        const originWy = fromWy !== null ? fromWy : (this.playerTile ? this.playerTile.wy : null);

        if (originWx !== null && originWy !== null && (originWx !== wx || originWy !== wy)) {
            return this.crossesBlockedCliffEdge(
                originWx * TILE_SIZE + TILE_SIZE * 0.5,
                originWy * TILE_SIZE + TILE_SIZE * 0.5,
                wx * TILE_SIZE + TILE_SIZE * 0.5,
                wy * TILE_SIZE + TILE_SIZE * 0.5
            );
        }

        return false;
    }

    isSolid(wx, wy, fromWx = null, fromWy = null) {
        return this._isTileSolidAt(wx, wy, fromWx, fromWy);
    }

    canMoveBetween(fromX, fromY, toX, toY) {
        return this.canMoveHitbox(fromX, fromY, toX, toY);
    }

    canMoveHitbox(fromX, fromY, toX, toY, { halfW = 5, footOffsetY = 8, footHalfH = 3 } = {}) {
        const curFootY = fromY + footOffsetY;
        const nextFootY = toY + footOffsetY;

        const fromWx = Math.floor(fromX / TILE_SIZE);
        const fromWy = Math.floor(curFootY / TILE_SIZE);
        this.playerTile = { wx: fromWx, wy: fromWy };

        // 1. Kiểm tra va chạm với địa hình (vách đá, nước sâu)
        const sampleOffsets = [
            { dx: -halfW, dy: -footHalfH }, { dx: halfW, dy: -footHalfH },
            { dx: -halfW, dy: footHalfH },  { dx: halfW, dy: footHalfH },
            { dx: 0, dy: 0 }
        ];

        for (let i = 0; i < sampleOffsets.length; i++) {
            const { dx, dy } = sampleOffsets[i];
            const sx0 = fromX + dx;
            const sy0 = curFootY + dy;
            const sx1 = toX + dx;
            const sy1 = nextFootY + dy;

            if (this.crossesBlockedCliffEdge(sx0, sy0, sx1, sy1)) return false;

            const toWx = Math.floor(sx1 / TILE_SIZE);
            const toWy = Math.floor(sy1 / TILE_SIZE);

            if (this._isTileSolidAt(toWx, toWy, fromWx, fromWy)) {
                return false;
            }
        }

        // 2. Kiểm tra va chạm với Object (Hitbox AABB)
        const playerRect = {
            x: toX - halfW,
            y: nextFootY - footHalfH,
            w: halfW * 2,
            h: footHalfH * 2
        };

        const minTileX = Math.floor((toX - halfW - 32) / TILE_SIZE);
        const maxTileX = Math.floor((toX + halfW + 32) / TILE_SIZE);
        const minTileY = Math.floor((nextFootY - footHalfH - 32) / TILE_SIZE);
        const maxTileY = Math.floor((nextFootY + footHalfH + 32) / TILE_SIZE);

        for (let wy = minTileY; wy <= maxTileY; wy++) {
            for (let wx = minTileX; wx <= maxTileX; wx++) {
                const cx = Math.floor(wx / CHUNK_SIZE);
                const cy = Math.floor(wy / CHUNK_SIZE);
                const chunkKey = this.getChunkKey(cx, cy);
                
                if (this.chunks.has(chunkKey)) {
                    const chunk = this.chunks.get(chunkKey);
                    const obj = this._findObj(chunk, wx, wy);
                    
                    if (obj && obj.solid && obj.hitbox) {
                        const objRect = {
                            x: wx * TILE_SIZE + obj.hitbox.x,
                            y: wy * TILE_SIZE + obj.hitbox.y,
                            w: obj.hitbox.w,
                            h: obj.hitbox.h
                        };
                        
                        if (
                            playerRect.x < objRect.x + objRect.w &&
                            playerRect.x + playerRect.w > objRect.x &&
                            playerRect.y < objRect.y + objRect.h &&
                            playerRect.y + playerRect.h > objRect.y
                        ) {
                            return false;
                        }
                    }
                }
            }
        }

        return true;
    }

    placeTraversalTool(wx, wy, toolType = 'ladder') {
        const info = this.getCliffEdgeInfo(wx, wy);
        const zHere = this.getEffectiveTileZ(wx, wy);
        if (zHere < 1) return { success: false, reason: 'invalid_terrain' };

        const neighbors = [
            this.getEffectiveTileZ(wx, wy - 1),
            this.getEffectiveTileZ(wx, wy + 1),
            this.getEffectiveTileZ(wx - 1, wy),
            this.getEffectiveTileZ(wx + 1, wy)
        ];
        const hasHeightStep = (info && info.edgeMask !== 0) || neighbors.some(nz => nz >= 1 && nz !== zHere);
        if (!hasHeightStep) {
            return { success: false, reason: 'no_cliff_edge' };
        }

        const key = this.getTileKey(wx, wy);
        const isLadder = toolType === 'ladder';
        const modData = {
            tileId: isLadder ? this.TILES.WOOD_BRIDGE : this.TILES.DIRT,
            placeCategory: 'traversal',
            traversalType: isLadder ? 'ladder' : 'rope',
            itemId: isLadder ? 'ladder' : 'rope',
            maxSpan: 2,
            solid: false,
            lightRadius: 0,
            hp: 40
        };

        this.modifiedTiles.set(key, modData);
        this.saveToStorage();
        return { success: true, type: modData.traversalType };
    }

    /** Cơ chế đào đường lên núi đã bị loại bỏ. Giữ hàm để code cũ không lỗi. */
    canMineAt() { return false; }
    mineTierAt() { return 1; }
    mineTile() { return { success: false }; }
});
