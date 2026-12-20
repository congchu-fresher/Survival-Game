/**
 * Island Adventure - Terrain, Shore Autotile, Grass Fringe & Cliff Renderer (Renderer mixin)
 */

extendClass(Renderer, class {
    renderTerrain(ctx, game) {
        const isRain = game.weather === 'rain';
        const tileset = this.images['tileset'];
        if (!tileset) return;
        const world = game.world;
        const basis = this.getViewBasis ? this.getViewBasis() : {
            quad: 0, snapAngle: 0, rx: 1, ry: 0, lx: -1, ly: 0, dx: 0, dy: 1, ux: 0, uy: -1
        };

        const baseHalfW = (this.canvas.width / this.scale) * 0.6;
        const baseHalfH = (this.canvas.height / this.scale) * 0.6;
        const absCos = Math.abs(Math.cos(this.camAngle || 0));
        const absSin = Math.abs(Math.sin(this.camAngle || 0));
        const halfW = baseHalfW * absCos + baseHalfH * absSin;
        const halfH = baseHalfW * absSin + baseHalfH * absCos;

        const minTileX = Math.floor((this.camX - halfW) / TILE_SIZE);
        const maxTileX = Math.ceil((this.camX + halfW) / TILE_SIZE);
        const minTileY = Math.floor((this.camY - halfH) / TILE_SIZE);
        const maxTileY = Math.ceil((this.camY + halfH) / TILE_SIZE);

        const minCx = Math.floor(minTileX / CHUNK_SIZE);
        const maxCx = Math.floor(maxTileX / CHUNK_SIZE);
        const minCy = Math.floor(minTileY / CHUNK_SIZE);
        const maxCy = Math.floor(maxTileY / CHUNK_SIZE);

        for (let cy = minCy; cy <= maxCy; cy++) {
            for (let cx = minCx; cx <= maxCx; cx++) {
                // Chunk được streaming theo từng frame; không sinh đồng bộ trong render.
                const chunkKey = game.world.getChunkKey(cx, cy);
                const chunk = game.world.chunks.get(chunkKey);
                if (!chunk) continue;
                const startX = cx * CHUNK_SIZE;
                const startY = cy * CHUNK_SIZE;

                for (let ly = 0; ly < CHUNK_SIZE; ly++) {
                    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
                        const wx = startX + lx;
                        const wy = startY + ly;
                        if (wx < minTileX || wx > maxTileX || wy < minTileY || wy > maxTileY) continue;

                        const idx = ly * CHUNK_SIZE + lx;
                        const hz = chunk.heights[idx];
                        const tileId = chunk.tiles[idx];

                        // Với ô địa hình cao (z >= 2): chỉ lót nền thấp hơn kề cạnh (đúng loại địa hình thấp hơn, không ép mặc định cỏ xanh)
                        // để góc bo trong suốt của chân vách khớp màu nền xung quanh mà không lộ nền xanh canvas hay viền cỏ trên núi đá.
                        if (hz >= 2) {
                            let baseGroundId = tileId;
                            const nOffsets = [[0, 1], [0, -1], [1, 0], [-1, 0]];
                            let minNeighborZ = hz;
                            for (let k = 0; k < nOffsets.length; k++) {
                                const nx = wx + nOffsets[k][0];
                                const ny = wy + nOffsets[k][1];
                                const nz = world.getTileZ(nx, ny);
                                if (nz >= 1 && nz < minNeighborZ && world.peekTileIdAt) {
                                    const nid = world.peekTileIdAt(nx, ny);
                                    if (nid && (!world.isWaterTileId || !world.isWaterTileId(nid))) {
                                        minNeighborZ = nz;
                                        baseGroundId = nid;
                                    }
                                }
                            }
                            this.drawTile(ctx, tileset, baseGroundId, wx * TILE_SIZE, wy * TILE_SIZE, true, true);
                            continue;
                        }

                        this.drawTile(ctx, tileset, tileId, wx * TILE_SIZE, wy * TILE_SIZE, true, true);

                        if(world.isWaterTileId && world.isWaterTileId(tileId)){
                            this.drawWaterEffect(ctx, world, wx, wy, isRain);
                        }

                        // ---- Ren bờ: đều đắp trên ô CÁT ----
                        // Bờ nước và mép cỏ cùng bắt đầu từ nền cát để hai
                        // lớp chuyển tiếp có cách hoạt động đồng nhất.
                        if (world.isWaterTileId && !world.isWaterTileId(tileId)) {
                            const T = world.TILES || {};
                            const isBeach = tileId === T.SAND || tileId === T.SAND_ALT
                                || tileId === T.SAND_ALT2 || tileId === T.SAND_ALT3;
                            if (isBeach) {
                                const grassFringe = this.resolveGrassFringeTile(world, wx, wy, basis);
                                if (grassFringe) {
                                    this.drawTileUpright(ctx, tileset, grassFringe, wx, wy, basis.snapAngle, false);
                                }

                                const shore = this.resolveShoreTile(world, wx, wy, basis);
                                if (shore) {
                                    this.drawTileUpright(ctx, tileset, shore.gid, wx, wy, basis.snapAngle, true);
                                }
                            }
                        }

                    }
                }
            }
        }
    }
/**
 * Vẽ hiệu ứng lấp lánh mặt nước và sóng vỗ bờ bằng pixel thuần
 */
drawWaterEffect(ctx, world, wx, wy, isRain = false) {
    const px = wx * TILE_SIZE;
    const py = wy * TILE_SIZE;
    const speed = isRain ? 4.2 : 2.2;
    const hash = ((wx * 73856093) ^ (wy * 19349663)) >>> 0;

    // Vệt sáng lấp lánh trôi nhẹ trên mặt nước (chỉ vẽ trên ~35% số ô để tự nhiên)
    if ((hash % 100) < 35) {
        const phase = (hash % 360) * (Math.PI / 180);
        const wave = Math.sin(this.animTime * speed + phase);
        if (wave > 0.1) {
            const offsetX = Math.round(3 + (hash % 6) + Math.cos(this.animTime * 1.5 + phase) * 2);
            const offsetY = Math.round(4 + ((hash >> 4) % 8));
            const len = wave > 0.65 ? 5 : 3;

            ctx.fillStyle = `rgba(220, 245, 255, ${(wave * 0.35).toFixed(2)})`;
            ctx.fillRect(px + offsetX, py + offsetY, len, 1);
        }
    }
}

    /**
     * Lớp phủ sáng theo tầng độ cao. TẮT mặc định: nó chỉ phủ lên nền còn tile
     * mép vách vẽ sau không được phủ, làm nền trong núi nhạt hơn mép vách.
     * Đặt renderer.useTierTint = true để bật lại.
     */
    get useTierTint() { return this._useTierTint === true; }
    set useTierTint(v) { this._useTierTint = !!v; }

    tierTint(z) {
        if (!this._tierTints) {
            this._tierTints = [];
            for (let i = 0; i <= 8; i++) {
                const a = Math.min(0.30, Math.max(0, (i - 1) * 0.05));
                this._tierTints[i] = `rgba(235, 240, 255, ${a.toFixed(3)})`;
            }
        }
        return this._tierTints[Math.min(8, z)];
    }

    drawTileUpright(ctx, tileset, tileId, wx, wy, snapAngle, animate = true) {
        if (!tileId || tileId <= 0) return;
        if (!snapAngle) {
            this.drawTile(ctx, tileset, tileId, wx * TILE_SIZE, wy * TILE_SIZE, animate, true);
            return;
        }
        ctx.save();
        ctx.translate(wx * TILE_SIZE + TILE_SIZE * 0.5, wy * TILE_SIZE + TILE_SIZE * 0.5);
        if (this.applyExactRotation) {
            this.applyExactRotation(ctx, -snapAngle);
        } else {
            ctx.rotate(-snapAngle);
        }
        this.drawTile(ctx, tileset, tileId, -TILE_SIZE * 0.5, -TILE_SIZE * 0.5, animate, true);
        ctx.restore();
    }

    /**
     * Dây leo tự nhiên rủ từ mép vách xuống chân vách (theo hướng xuống màn hình), ghép từ tile trong Tiled.png:
     *   đỉnh = 361, thân giữa = 400 hoặc 439 (xen kẽ ngẫu nhiên), chân = 478.
     */
    drawCliffVine(ctx, world, wx, wy, sourceZ, maxLayers, basis) {
        const tileset = this.images['tileset'];
        if (!tileset) return;

        let rows = 1;
        const limit = Math.min(3, Math.max(1, (maxLayers || 2) - 1));
        for (let i = 1; i <= limit; i++) {
            const nx = wx + basis.dx * i;
            const ny = wy + basis.dy * i;
            if (world.getTileZ(nx, ny) >= sourceZ) break;
            rows = i + 1;
        }

        const VINE = { TOP: 361, MID: [400, 439], BOTTOM: 478 };
        for (let r = 0; r < rows; r++) {
            let tileId;
            if (r === 0) tileId = VINE.TOP;
            else if (r === rows - 1) tileId = VINE.BOTTOM;
            else tileId = VINE.MID[((wx * 7 + wy * 5 + r * 13) >>> 0) & 1];
            this.drawTileUpright(ctx, tileset, tileId, wx + basis.dx * r, wy + basis.dy * r, basis.snapAngle, false);
        }
    }

    getCliffEdgeColumn(hasPrev, hasNext, wx, wy) {
        if (!hasPrev) return 0;
        if (!hasNext) return 3;
        return ((wx + wy) & 1) ? 2 : 1;
    }

    drawSouthCliffFace(ctx, tileset, world, cliffTiles, sourceZ, southZ, heightDiff, wx, wy, column, basis) {
        const minCliffLayers = Math.max(2, (heightDiff || 1) + 1);
        const rows = [];
        for (let i = 0; i < minCliffLayers; i++) {
            if (i === 0) rows.push(cliffTiles.LOWER_EDGE);
            else if (i === minCliffLayers - 1) rows.push(cliffTiles.BOT);
            else rows.push(i % 2 === 1 ? cliffTiles.BODY_1 : cliffTiles.BODY_2);
        }

        let drawnLayers = 0;
        for (let layer = 0; layer < rows.length; layer++) {
            const targetX = wx + basis.dx * layer;
            const targetY = wy + basis.dy * layer;
            if (layer > 0) {
                const belowZ = typeof world.getEffectiveTileZ === 'function'
                    ? world.getEffectiveTileZ(targetX + basis.dx, targetY + basis.dy)
                    : world.getTileZ(targetX + basis.dx, targetY + basis.dy);
                if (belowZ >= sourceZ) break;
            }

            const tileId = rows[layer][column];
            this.drawTileUpright(ctx, tileset, tileId, targetX, targetY, basis.snapAngle);
            drawnLayers++;
        }
        return drawnLayers;
    }

    /**
     * Các tile mép vách (TOP / SIDE) có góc bo trong suốt. Nếu để nguyên, nền
     * đá/đất của chính ô đó (đã vẽ ở renderTerrain) lộ qua các góc này và tạo
     * thành mảng hình chữ nhật thừa ngoài viền vách. Lót nền của ô thấp hơn
     * (ô nằm ngoài vách) xuống trước để góc trong suốt khớp với địa hình bên ngoài.
     * Áp dụng chung cho núi đá và núi đất.
     */
    drawCliffCornerBackdrop(ctx, tileset, world, wx, wy, nx, ny) {
        const id = world.peekTileIdAt ? world.peekTileIdAt(nx, ny) : 0;
        if (!id) return;
        this.drawTile(ctx, tileset, id, wx * TILE_SIZE, wy * TILE_SIZE);
        const nz = world.getTileZ(nx, ny);
        if (this.useTierTint && nz >= 2) {
            ctx.fillStyle = this.tierTint(nz);
            ctx.fillRect(wx * TILE_SIZE, wy * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
    }

    /**
     * Vẽ một ô địa hình cao (z >= 2) theo phép chiếu 2.5D dựng nổi lên trên màn hình:
     * - Chân vách nằm ĐÚNG tại tọa độ vật lý (wx, wy).
     * - Mặt trên được đẩy lên trên màn hình (ux, uy) * (z - 1) ô, nhờ đó che khuất tự nhiên
     *   các thực thể (người chơi, quái, cây...) đứng phía sau vách núi ở độ sâu nhỏ hơn.
     */
    drawElevatedTile(ctx, tileset, world, wx, wy, z, tileId, basis) {
        if (!tileset || !world || z < 2) return;

        const elev = z - 1;
        const topWx = wx + basis.ux * elev;
        const topWy = wy + basis.uy * elev;

        const info = world.peekCliffEdgeInfo ? world.peekCliffEdgeInfo(wx, wy) : null;
        const mask = info ? info.edgeMask : 0;

        const SOUTH = 1, EAST = 2, NORTH = 4, WEST = 8;
        const S_BIT = [SOUTH, EAST, NORTH, WEST][basis.quad];
        const E_BIT = [EAST, NORTH, WEST, SOUTH][basis.quad];
        const N_BIT = [NORTH, WEST, SOUTH, EAST][basis.quad];
        const W_BIT = [WEST, SOUTH, EAST, NORTH][basis.quad];

        const hasNorth = (mask & N_BIT) !== 0;
        const hasSouth = (mask & S_BIT) !== 0;
        const hasWest = (mask & W_BIT) !== 0;
        const hasEast = (mask & E_BIT) !== 0;

        const C = (world.getCliffTilesAt ? world.getCliffTilesAt(wx, wy) : world.CLIFF_TILES) || null;
        const southZ = hasSouth ? world.getEffectiveTileZ(wx + basis.dx, wy + basis.dy) : z;
        const willDrawSouthWall = Boolean(C && hasSouth && southZ < z);

        let drewRoundedEdge = false;
        if (C && !willDrawSouthWall) {
            if (hasNorth) {
                const northZ = world.getTileZ(wx + basis.ux, wy + basis.uy);
                if (northZ >= 1 && northZ < z) {
                    const leftInfo = world.peekCliffEdgeInfo(wx + basis.lx, wy + basis.ly);
                    const rightInfo = world.peekCliffEdgeInfo(wx + basis.rx, wy + basis.ry);
                    const hasPrev = !!leftInfo && (leftInfo.z === z) && ((leftInfo.edgeMask & N_BIT) !== 0);
                    const hasNext = !!rightInfo && (rightInfo.z === z) && ((rightInfo.edgeMask & N_BIT) !== 0);
                    const col = this.getCliffEdgeColumn(hasPrev, hasNext, wx, wy);
                    this.drawTileUpright(ctx, tileset, C.TOP[col], topWx, topWy, basis.snapAngle);
                    drewRoundedEdge = true;
                }
            }

            if (!drewRoundedEdge && hasWest && !hasNorth && !hasSouth) {
                const westZ = world.getTileZ(wx + basis.lx, wy + basis.ly);
                if (westZ >= 1 && westZ < z) {
                    const sideCoord = basis.quad % 2 === 0 ? wy : wx;
                    const leftTile = (sideCoord & 1) ? C.SIDE_LEFT[1] : C.SIDE_LEFT[0];
                    this.drawTileUpright(ctx, tileset, leftTile, topWx, topWy, basis.snapAngle);
                    drewRoundedEdge = true;
                }
            }

            if (!drewRoundedEdge && hasEast && !hasNorth && !hasSouth) {
                const eastZ = world.getTileZ(wx + basis.rx, wy + basis.ry);
                if (eastZ >= 1 && eastZ < z) {
                    const sideCoord = basis.quad % 2 === 0 ? wy : wx;
                    const rightTile = (sideCoord & 1) ? C.SIDE_RIGHT[1] : C.SIDE_RIGHT[0];
                    this.drawTileUpright(ctx, tileset, rightTile, topWx, topWy, basis.snapAngle);
                    drewRoundedEdge = true;
                }
            }
        }

        if (!drewRoundedEdge && !willDrawSouthWall) {
            this.drawTile(ctx, tileset, tileId, topWx * TILE_SIZE, topWy * TILE_SIZE, true, true);
            if (this.useTierTint && z >= 2) {
                ctx.fillStyle = this.tierTint(z);
                ctx.fillRect(topWx * TILE_SIZE, topWy * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            }
            if (world.isGrassTileId && world.isGrassTileId(tileId)) {
                const mountainGrass = this.resolveMountainGrassTile(world, wx, wy, basis);
                if (mountainGrass) {
                    this.drawTileUpright(ctx, tileset, mountainGrass, topWx, topWy, basis.snapAngle, false);
                }
            }
        }

        // Mặt vách đứng hướng về camera: chân vách đặt tại e = baseElev (sát chân núi (wx, wy))
        // và dựng thẳng lên tới mép trên e = elev.
        if (willDrawSouthWall) {
            {
                const leftInfo = world.peekCliffEdgeInfo(wx + basis.lx, wy + basis.ly);
                const rightInfo = world.peekCliffEdgeInfo(wx + basis.rx, wy + basis.ry);
                const hasPrev = !!leftInfo && (leftInfo.z === z) && ((leftInfo.edgeMask & S_BIT) !== 0);
                const hasNext = !!rightInfo && (rightInfo.z === z) && ((rightInfo.edgeMask & S_BIT) !== 0);
                const col = this.getCliffEdgeColumn(hasPrev, hasNext, wx, wy);

                const baseElev = Math.max(0, southZ - 1);
                const topElev = elev;
                for (let e = baseElev; e <= topElev; e++) {
                    let wallTile;
                    if (e === topElev) wallTile = C.LOWER_EDGE[col];
                    else if (e === baseElev) wallTile = C.BOT[col];
                    else wallTile = ((topElev - e) % 2 === 1) ? C.BODY_1[col] : C.BODY_2[col];

                    this.drawTileUpright(
                        ctx, tileset, wallTile,
                        wx + basis.ux * e,
                        wy + basis.uy * e,
                        basis.snapAngle
                    );
                }

                // Dây leo rủ từ mép trên xuống chân vách (chỉ hiện dây leo thuộc mặt đang hướng về camera S_BIT)
                if (world.hasVineOnFace && world.hasVineOnFace(wx, wy, S_BIT)) {
                    const VINE = { TOP: 361, MID: [400, 439], BOTTOM: 478 };
                    const span = topElev - baseElev + 1;
                    const st = world.getVineState ? world.getVineState(wx, wy, S_BIT) : null;
                    const harvested = st ? Math.min(span - 1, st.harvestedCount || 0) : 0;
                    const activeSpan = Math.max(1, span - harvested);
                    for (let r = 0; r < activeSpan; r++) {
                        let vTile;
                        if (r === 0) vTile = VINE.TOP;
                        else if (r === span - 1 && harvested === 0) vTile = VINE.BOTTOM;
                        else vTile = VINE.MID[((wx * 7 + wy * 5 + r * 13) >>> 0) & 1];
                        const e = topElev - r;
                        this.drawTileUpright(
                            ctx, tileset, vTile,
                            wx + basis.ux * e,
                            wy + basis.uy * e,
                            basis.snapAngle,
                            false
                        );
                    }
                }
            }
        }
        // Dây leo trên mặt bên (E_BIT / W_BIT): vẽ dấu hiệu dây leo bám mép bên đúng độ sâu tầng elev
        if (world.hasVineOnFace) {
            const sideChecks = [
                { bit: E_BIT, offX: TILE_SIZE - 4 },
                { bit: W_BIT, offX: 1 }
            ];
            for (let sc = 0; sc < sideChecks.length; sc++) {
                const { bit, offX } = sideChecks[sc];
                if (!world.hasVineOnFace(wx, wy, bit)) continue;
                const st = world.getVineState ? world.getVineState(wx, wy, bit) : null;
                const harvested = st ? (st.harvestedCount || 0) : 0;
                const px = (wx + basis.ux * elev) * TILE_SIZE;
                const py = (wy + basis.uy * elev) * TILE_SIZE;
                ctx.save();
                ctx.translate(px + TILE_SIZE * 0.5, py + TILE_SIZE * 0.5);
                if (basis.snapAngle) {
                    if (this.applyExactRotation) this.applyExactRotation(ctx, -basis.snapAngle);
                    else ctx.rotate(-basis.snapAngle);
                }
                const h = harvested > 0 ? 9 : 14;
                ctx.fillStyle = '#2d5a1e';
                ctx.fillRect(-TILE_SIZE * 0.5 + offX, -TILE_SIZE * 0.5 + 2, 3, h);
                ctx.fillStyle = '#5ea832';
                ctx.fillRect(-TILE_SIZE * 0.5 + offX + 1, -TILE_SIZE * 0.5 + 3, 2, Math.max(4, h - 2));
                ctx.restore();
            }
        }
    }

    renderCliffs(ctx, game, minTileX, maxTileX, minTileY, maxTileY) {
        const tileset = this.images['tileset'];
        const world = game.world;
        if (!tileset || !world || !world.CLIFF_TILES) return;

        const basis = this.getViewBasis ? this.getViewBasis() : {
            quad: 0, snapAngle: 0, rx: 1, ry: 0, lx: -1, ly: 0, dx: 0, dy: 1, ux: 0, uy: -1
        };

        // Ánh xạ 4 bit cạnh world (SOUTH=1, EAST=2, NORTH=4, WEST=8) sang 4 hướng màn hình theo góc xoay 90°
        const SOUTH = 1, EAST = 2, NORTH = 4, WEST = 8;
        const S_BIT = [SOUTH, EAST, NORTH, WEST][basis.quad];
        const E_BIT = [EAST, NORTH, WEST, SOUTH][basis.quad];
        const N_BIT = [NORTH, WEST, SOUTH, EAST][basis.quad];
        const W_BIT = [WEST, SOUTH, EAST, NORTH][basis.quad];

        const drawCliffTile = (wx, wy) => {
            const info = world.peekCliffEdgeInfo(wx, wy);
            if (!info || info.edgeMask === 0) return;

            // Núi đất dùng bộ vách nâu, núi đá dùng bộ vách xám.
            const C = world.getCliffTilesAt ? world.getCliffTilesAt(wx, wy) : world.CLIFF_TILES;

            const mask = info.edgeMask;
            const hasNorth = (mask & N_BIT) !== 0;
            const hasSouth = (mask & S_BIT) !== 0;
            const hasWest = (mask & W_BIT) !== 0;
            const hasEast = (mask & E_BIT) !== 0;

            if (hasNorth) {
                const nx = wx + basis.ux, ny = wy + basis.uy;
                const northZ = world.getTileZ(nx, ny);
                if (northZ >= 1 && northZ < info.z) {
                    const leftInfo = world.peekCliffEdgeInfo(wx + basis.lx, wy + basis.ly);
                    const rightInfo = world.peekCliffEdgeInfo(wx + basis.rx, wy + basis.ry);
                    const hasPrev = !!leftInfo && (leftInfo.z === info.z) && ((leftInfo.edgeMask & N_BIT) !== 0);
                    const hasNext = !!rightInfo && (rightInfo.z === info.z) && ((rightInfo.edgeMask & N_BIT) !== 0);
                    const col = this.getCliffEdgeColumn(hasPrev, hasNext, wx, wy);
                    this.drawCliffCornerBackdrop(ctx, tileset, world, wx, wy, nx, ny);
                    this.drawTileUpright(ctx, tileset, C.TOP[col], wx, wy, basis.snapAngle);
                }
            }

            if (hasWest && !hasNorth && !hasSouth) {
                const lx = wx + basis.lx, ly = wy + basis.ly;
                const westZ = world.getTileZ(lx, ly);
                if (westZ >= 1 && westZ < info.z) {
                    const sideCoord = basis.quad % 2 === 0 ? wy : wx;
                    const leftTile = (sideCoord & 1) ? C.SIDE_LEFT[1] : C.SIDE_LEFT[0];
                    this.drawCliffCornerBackdrop(ctx, tileset, world, wx, wy, lx, ly);
                    this.drawTileUpright(ctx, tileset, leftTile, wx, wy, basis.snapAngle);
                }
            }

            if (hasEast && !hasNorth && !hasSouth) {
                const rx = wx + basis.rx, ry = wy + basis.ry;
                const eastZ = world.getTileZ(rx, ry);
                if (eastZ >= 1 && eastZ < info.z) {
                    const sideCoord = basis.quad % 2 === 0 ? wy : wx;
                    const rightTile = (sideCoord & 1) ? C.SIDE_RIGHT[1] : C.SIDE_RIGHT[0];
                    this.drawCliffCornerBackdrop(ctx, tileset, world, wx, wy, rx, ry);
                    this.drawTileUpright(ctx, tileset, rightTile, wx, wy, basis.snapAngle);
                }
            }

            if (hasSouth) {
                const sx = wx + basis.dx, sy = wy + basis.dy;
                const southZ = world.getEffectiveTileZ(sx, sy);
                if (southZ < info.z) {
                    const leftInfo = world.peekCliffEdgeInfo(wx + basis.lx, wy + basis.ly);
                    const rightInfo = world.peekCliffEdgeInfo(wx + basis.rx, wy + basis.ry);
                    const hasPrev = !!leftInfo && (leftInfo.z === info.z) && ((leftInfo.edgeMask & S_BIT) !== 0);
                    const hasNext = !!rightInfo && (rightInfo.z === info.z) && ((rightInfo.edgeMask & S_BIT) !== 0);
                    const col = this.getCliffEdgeColumn(hasPrev, hasNext, wx, wy);
                    const diff = Math.max(2, info.z - southZ);
                    const drawnLayers = this.drawSouthCliffFace(ctx, tileset, world, C, info.z, southZ, diff, wx, wy, col, basis);
                    if (world.hasVineAt && world.hasVineAt(wx, wy)) {
                        this.drawCliffVine(ctx, world, wx, wy, info.z, drawnLayers, basis);
                    }
                }
            }
        };

        // Duyệt từ xa đến gần camera theo hướng nhìn hiện tại để vách gần đè đúng lên vách xa
        const x0 = minTileX - 3, x1 = maxTileX + 3;
        const y0 = minTileY - 3, y1 = maxTileY + 3;
        if (basis.quad === 0) {
            for (let wy = y0; wy <= y1; wy++) {
                for (let wx = x0; wx <= x1; wx++) drawCliffTile(wx, wy);
            }
        } else if (basis.quad === 1) {
            for (let wx = x0; wx <= x1; wx++) {
                for (let wy = y1; wy >= y0; wy--) drawCliffTile(wx, wy);
            }
        } else if (basis.quad === 2) {
            for (let wy = y1; wy >= y0; wy--) {
                for (let wx = x1; wx >= x0; wx--) drawCliffTile(wx, wy);
            }
        } else {
            for (let wx = x1; wx >= x0; wx--) {
                for (let wy = y0; wy <= y1; wy++) drawCliffTile(wx, wy);
            }
        }
    }

    drawTile(ctx, tileset, tileId, dx, dy, animate = true, seamBleed = false) {
        if (!tileId || tileId <= 0) return;
        if (animate) tileId = this.animatedTileId(tileId);
        const id = tileId - 1;
        const tileW = 16;
        const tileH = 16;
        // Cache số cột/tổng tile trên ảnh (trước đây tính lại cho mọi ô mỗi frame).
        let cols = tileset._cols, totalTiles = tileset._total;
        if (cols === undefined) {
            cols = tileset._cols = Math.floor(tileset.width / tileW);
            totalTiles = tileset._total = cols * Math.floor(tileset.height / tileH);
        }
        if (id >= totalTiles) return;

        const sx = (id % cols) * tileW;
        const sy = Math.floor(id / cols) * tileH;

        const pad = seamBleed ? (0.55 / Math.max(1, this.scale || 1)) : 0;
        ctx.drawImage(
            tileset,
            sx, sy, tileW, tileH,
            Math.floor(dx) - pad * 0.5,
            Math.floor(dy) - pad * 0.5,
            tileW + pad,
            tileH + pad
        );
    }

    /** Như drawTile nhưng có lật ngang/dọc (dùng cho autotile bờ nước). */
    drawTileEx(ctx, tileset, tileId, dx, dy, flipH, flipV, animate = true) {
        if (!flipH && !flipV) {
            this.drawTile(ctx, tileset, tileId, dx, dy, animate);
            return;
        }
        if (!tileId || tileId <= 0) return;
        if (animate) tileId = this.animatedTileId(tileId);
        const id = tileId - 1;
        const tileW = 16, tileH = 16;
        const cols = Math.floor(tileset.width / tileW);
        const sx = (id % cols) * tileW;
        const sy = Math.floor(id / cols) * tileH;
        if (sx + tileW > tileset.width || sy + tileH > tileset.height) return;

        ctx.save();
        ctx.translate(Math.floor(dx) + (flipH ? tileW : 0), Math.floor(dy) + (flipV ? tileH : 0));
        ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
        ctx.drawImage(tileset, sx, sy, tileW, tileH, 0, 0, tileW, tileH);
        ctx.restore();
    }

    /** GID hiện tại của một tile có animation (bờ nước, sóng, đá) - bảng sinh từ Tile.tsx. */
    animatedTileId(tileId) {
        if (typeof TILE_ANIMATIONS === 'undefined') return tileId;
        const frames = TILE_ANIMATIONS[tileId];
        if (!frames || frames.length < 2) return tileId;
        const idx = Math.floor(this.animTime * 5) % frames.length;    // ~200ms / frame
        return frames[idx][0];
    }

    /**
     * Chọn tile bờ nước cho một ô ĐẤT, dựa vào các ô NƯỚC kề cạnh
     * (bit 1=N, 2=E, 4=S, 8=W là nước).
     *
     * Các tile bờ của pack có ~60% là cát + phần nước lấn sang phía có nước,
     * nên đặt trên ô đất là khớp; đặt trên ô nước sẽ đè cát ra biển.
     * ID đã được phân loại bằng ma trận cát/nước 4x4 của từng tile:
     *
     *  nước N -> 135 (nước ở trên)      nước S -> 798 (nước ở dưới)
     *  nước E -> 408 (nước ở phải)      nước W -> 330 (nước ở trái)
     *  nước NE -> 252 (nước trên+phải)  nước NW -> 57  (nước trên+trái)
     *  nước SE -> 876 (nước dưới+phải)  nước SW -> 642 (nước dưới+trái)
     */
    resolveShoreTile(world, wx, wy, basis) {
        const b = basis || { ux: 0, uy: -1, rx: 1, ry: 0, dx: 0, dy: 1, lx: -1, ly: 0 };
        const isWater = (x, y) => world.isWaterTileId(world.peekTileIdAt(x, y));

        const wn = isWater(wx + b.ux, wy + b.uy);
        const we = isWater(wx + b.rx, wy + b.ry);
        const ws = isWater(wx + b.dx, wy + b.dy);
        const ww = isWater(wx + b.lx, wy + b.ly);
        const mask = (wn ? 1 : 0) | (we ? 2 : 0) | (ws ? 4 : 0) | (ww ? 8 : 0);

        // --- Ô đất KHÔNG có nước kề cạnh nhưng CHÉO với nước ---
        if (mask === 0) {
            if (isWater(wx + b.lx + b.ux, wy + b.ly + b.uy)) return { gid: 743, fh: 0, fv: 0 };
            if (isWater(wx + b.rx + b.ux, wy + b.ry + b.uy)) return { gid: 587, fh: 0, fv: 0 };
            if (isWater(wx + b.rx + b.dx, wy + b.ry + b.dy)) return { gid: 509, fh: 0, fv: 0 };
            if (isWater(wx + b.lx + b.dx, wy + b.ly + b.dy)) return { gid: 665, fh: 0, fv: 0 };
            return null;
        }

        const SHORE_BY_WATER = {
            1: 135,   // nước phía Bắc
            2: 408,   // nước phía Đông
            4: 798,   // nước phía Nam
            8: 330,   // nước phía Tây
            3: 252,   // nước Bắc + Đông  -> góc ngoài NE
            9: 57,    // nước Bắc + Tây   -> góc ngoài NW
            6: 876,   // nước Nam + Đông  -> góc ngoài SE
            12: 642,  // nước Nam + Tây   -> góc ngoài SW
            7: 509,   // nước 3 phía (hở Đông) -> mép trong
            11: 743,  // nước 3 phía (hở Tây)  -> mép trong
            13: 587,  // nước 3 phía (hở Bắc)  -> mép trong
            14: 665,  // nước 3 phía (hở Nam)  -> mép trong
            5: 798,   // kênh ngang
            10: 330,  // kênh dọc
            15: 665   // ao kín
        };

        const gid = SHORE_BY_WATER[mask];
        return gid ? { gid, fh: 0, fv: 0 } : null;
    }

    resolveGrassFringeTile(world, wx, wy, basis) {
        if (!world.GRASS_AUTOTILE || !world.isGrassTileId) return null;
        const b = basis || { ux: 0, uy: -1, rx: 1, ry: 0, dx: 0, dy: 1, lx: -1, ly: 0 };
        const isGrass = (x, y) => world.isGrassTileId(world.peekTileIdAt(x, y));

        const gn = isGrass(wx + b.ux, wy + b.uy);
        const ge = isGrass(wx + b.rx, wy + b.ry);
        const gs = isGrass(wx + b.dx, wy + b.dy);
        const gw = isGrass(wx + b.lx, wy + b.ly);
        const mask = (gn ? 1 : 0) | (ge ? 2 : 0) | (gs ? 4 : 0) | (gw ? 8 : 0);
        const G = world.GRASS_AUTOTILE;

        // Same flow as resolveShoreTile: no direct neighbour, but a diagonal
        // neighbour means this current beach tile needs an inner corner.
        if (mask === 0) {
            if (isGrass(wx + b.lx + b.ux, wy + b.ly + b.uy)) return G.INNER_TL;
            if (isGrass(wx + b.rx + b.ux, wy + b.ry + b.uy)) return G.INNER_TR;
            if (isGrass(wx + b.rx + b.dx, wy + b.ry + b.dy)) return G.INNER_BR;
            if (isGrass(wx + b.lx + b.dx, wy + b.ly + b.dy)) return G.INNER_BL;
            return null;
        }

        const GRASS_BY_NEIGHBOUR = {
            1: G.T,
            2: G.R,
            4: G.B,
            8: G.L,
            3: G.TR,
            6: G.BR,
            9: G.TL,
            12: G.BL,
            5: G.C,
            10: G.C,
            7: G.INNER_TR,
            11: G.INNER_TL,
            13: G.INNER_BL,
            14: G.INNER_BR,
            15: G.C
        };

        return GRASS_BY_NEIGHBOUR[mask] || null;
    }

    /**
     * Ren cỏ trên núi: chỉ nhận các hình cạnh/góc cơ bản của một mảng đá.
     * Những mask phức tạp được giữ nguyên tile nền cỏ, tránh tạo các đảo cỏ
     * lởm chởm trên đỉnh núi.
     */
    resolveMountainGrassTile(world, wx, wy, basis) {
        if (!world.GRASS_AUTOTILE || !world.isMountainRockTileId) return null;
        const b = basis || { ux: 0, uy: -1, rx: 1, ry: 0, dx: 0, dy: 1, lx: -1, ly: 0 };
        const isRock = (x, y) => world.isMountainRockTileId(world.peekTileIdAt(x, y));

        const rn = isRock(wx + b.ux, wy + b.uy);
        const re = isRock(wx + b.rx, wy + b.ry);
        const rs = isRock(wx + b.dx, wy + b.dy);
        const rw = isRock(wx + b.lx, wy + b.ly);
        const mask = (rn ? 1 : 0) | (re ? 2 : 0) | (rs ? 4 : 0) | (rw ? 8 : 0);
        const G = world.GRASS_AUTOTILE;

        const SIMPLE_MOUNTAIN_GRASS = {
            1: G.T,
            2: G.R,
            4: G.B,
            8: G.L,
            3: G.TR,
            6: G.BR,
            9: G.TL,
            12: G.BL
        };

        return SIMPLE_MOUNTAIN_GRASS[mask] || null;
    }

    drawLargeSprite(ctx, tileset, startId, colSpan, rowSpan, dx, dy) {
        if (!tileset || !startId) return;
        const id = startId - 1;
        const tileW = 16;
        const tileH = 16;
        const cols = Math.floor(tileset.width / tileW);
        
        const sx = (id % cols) * tileW;
        const sy = Math.floor(id / cols) * tileH;
        
        ctx.drawImage(
            tileset,
            sx, sy, colSpan * tileW, rowSpan * tileH,
            Math.floor(dx), Math.floor(dy), colSpan * tileW, rowSpan * tileH
        );
    }
});
