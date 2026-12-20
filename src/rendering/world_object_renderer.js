/**
 * Island Adventure - Placed Structures & Y-Sorted World Object Renderer (Renderer mixin)
 */

extendClass(Renderer, class {
    renderPlacedFloors(ctx, game) {
        const tileset = this.images['tileset'];
        if (!tileset) return;

        for (const [key, mod] of game.world.modifiedTiles.entries()) {
            const parts = key.split(',');
            const wx = parseInt(parts[0], 10);
            const wy = parseInt(parts[1], 10);
            const px = wx * TILE_SIZE;
            const py = wy * TILE_SIZE;

            if (mod.placeCategory === 'floor') {
                this.drawTile(ctx, tileset, mod.tileId, px, py);
            }

            if (mod.traversalType === 'ladder' || mod.itemId === 'ladder') {
                ctx.fillStyle = '#8b5a2b';
                ctx.fillRect(px + 4, py - 4, 2, 24);
                ctx.fillRect(px + 10, py - 4, 2, 24);
                ctx.fillStyle = '#c68b53';
                for (let ry = py - 2; ry <= py + 18; ry += 4) {
                    ctx.fillRect(px + 4, ry, 8, 1.5);
                }
            }

            if (mod.traversalType === 'rope' || mod.itemId === 'rope') {
                ctx.fillStyle = '#5a3a1a';
                ctx.fillRect(px + 6, py - 2, 4, 3);
                ctx.fillStyle = '#d9b36c';
                ctx.fillRect(px + 7, py, 2, 26);
                ctx.fillStyle = '#a8803c';
                for (let ry = py + 2; ry <= py + 24; ry += 4) {
                    ctx.fillRect(px + 7, ry, 2, 1.5);
                }
            }
        }
    }

    getObjectGroundPivot(obj) {
        const x = obj.wx * TILE_SIZE;
        const y = obj.wy * TILE_SIZE;
        if (obj.hitbox) {
            return {
                x: x + obj.hitbox.x + obj.hitbox.w * 0.5,
                y: y + obj.hitbox.y + obj.hitbox.h * 0.5
            };
        }
        return { x: x + TILE_SIZE * 0.5, y: y + TILE_SIZE * 0.5 };
    }

    getElevationPixelOffset(world, tileX, tileY, basis) {
        if (!world || typeof world.getTileZ !== 'function') return { ox: 0, oy: 0 };
        const z = world.getTileZ(tileX, tileY);
        const elev = Math.max(0, z - 1);
        if (elev === 0) return { ox: 0, oy: 0 };
        const b = basis || (this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 });
        return { ox: b.ux * elev * TILE_SIZE, oy: b.uy * elev * TILE_SIZE };
    }

    renderDepthObjects(ctx, game) {
        const renderList = [];
        const world = game.world;
        const tileset = this.images['tileset'];
        const basis = this.getViewBasis ? this.getViewBasis() : {
            quad: 0, snapAngle: 0, rx: 1, ry: 0, lx: -1, ly: 0, dx: 0, dy: 1, ux: 0, uy: -1
        };
        const bounds = this.getWorldRenderBounds(224);
        const minTileX = Math.floor(bounds.left / TILE_SIZE);
        const maxTileX = Math.ceil(bounds.right / TILE_SIZE);
        const minTileY = Math.floor(bounds.top / TILE_SIZE);
        const maxTileY = Math.ceil(bounds.bottom / TILE_SIZE);
        const minCx = Math.floor(minTileX / CHUNK_SIZE);
        const maxCx = Math.floor(maxTileX / CHUNK_SIZE);
        const minCy = Math.floor(minTileY / CHUNK_SIZE);
        const maxCy = Math.floor(maxTileY / CHUNK_SIZE);

        for (const chunkKey of world.activeChunks) {
            const chunk = world.chunks.get(chunkKey);
            if (!chunk) continue;
            if (chunk.cx < minCx || chunk.cx > maxCx || chunk.cy < minCy || chunk.cy > maxCy) continue;

            // 1. Thu thập các ô địa hình cao (z >= 2) để vẽ theo thứ tự độ sâu (che khuất thực thể phía sau núi)
            const startX = chunk.cx * CHUNK_SIZE;
            const startY = chunk.cy * CHUNK_SIZE;
            for (let ly = 0; ly < CHUNK_SIZE; ly++) {
                const wy = startY + ly;
                if (wy < minTileY || wy > maxTileY) continue;
                for (let lx = 0; lx < CHUNK_SIZE; lx++) {
                    const wx = startX + lx;
                    if (wx < minTileX || wx > maxTileX) continue;
                    const idx = ly * CHUNK_SIZE + lx;
                    const hz = chunk.heights[idx];
                    if (hz >= 2) {
                        renderList.push({
                            type: 'elevated_tile',
                            order: 0,
                            y: this.getScreenDepth((wx + 0.5) * TILE_SIZE, (wy + 0.5) * TILE_SIZE) - 7.5,
                            wx,
                            wy,
                            z: hz,
                            tileId: chunk.tiles[idx]
                        });
                    }
                }
            }

            // 2. Thu thập vật thể thế giới (cây, đá, bụi, rương...)
            chunk.objects.forEach(obj => {
                const box = (typeof world.getObjectBox === 'function')
                    ? world.getObjectBox(obj)
                    : { x: obj.wx * TILE_SIZE, y: obj.wy * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE };
                if (!this.isWorldBoxVisible(box, bounds)) return;
                const pivot = this.getObjectGroundPivot(obj);
                renderList.push({
                    type: 'world_object',
                    order: 1,
                    y: this.getScreenDepth(pivot.x, pivot.y),
                    data: obj,
                    box,
                    pivot
                });
            });
        }

        if (Array.isArray(world.droppedItems)) {
            world.droppedItems.forEach(item => {
                const box = { x: item.x - 8, y: item.y - 8, w: 16, h: 16 };
                if (!this.isWorldBoxVisible(box, bounds)) return;
                renderList.push({
                    type: 'dropped_item',
                    order: 1,
                    y: this.getScreenDepth(item.x, item.y),
                    data: item
                });
            });
        }

        // Thu thập vùng tròn chống che khuất khớp theo hitbox quanh Player và các Mob (không làm mờ mob)
        const occludeTargets = [];
        const MOB_OCCLUDE_SCALES = {
            boss_goblin: 1.6,
            goblin: 0.8,
            rabbit: 0.65,
            fox: 0.8
        };

        game.monsters.forEach(m => {
            const box = { x: m.x - 18, y: m.y - 26, w: 36, h: 44 };
            if (!this.isWorldBoxVisible(box, bounds)) return;
            const mDepth = this.getScreenDepth(m.x, m.y + 8);
            renderList.push({
                type: 'monster',
                order: 1,
                y: mDepth,
                data: m
            });
            if (!m.inBurrow) {
                const mTx = Math.floor(m.x / TILE_SIZE);
                const mTy = Math.floor((m.y + 8) / TILE_SIZE);
                const mZ = (world && world.getTileZ) ? Math.max(1, world.getTileZ(mTx, mTy)) : 1;
                const mElev = this.getElevationPixelOffset(world, mTx, mTy, basis);
                const scaleMult = m.scale ?? MOB_OCCLUDE_SCALES[m.creatureType] ?? (m.creatureType === 'boss_goblin' ? 1.6 : 1.0);
                const hitRadius = (typeof m.radius === 'number' && m.radius > 0)
                    ? m.radius + 4
                    : Math.max(8, Math.round(12 * scaleMult));
                occludeTargets.push({
                    x: m.x + mElev.ox,
                    y: m.y + mElev.oy,
                    z: mZ,
                    depth: mDepth,
                    radius: hitRadius
                });
            }
        });

        const playerDepth = this.getScreenDepth(game.player.x, game.player.y + 8) + (game.player.isClimbing ? 2 : 0);
        renderList.push({
            type: 'player',
            order: 1,
            y: playerDepth,
            data: game.player
        });
        {
            const pZ = (typeof game.player.visualZ === 'number' && Number.isFinite(game.player.visualZ))
                ? game.player.visualZ
                : (world && world.getTileZ ? Math.max(1, world.getTileZ(Math.floor(game.player.x / TILE_SIZE), Math.floor((game.player.y + 8) / TILE_SIZE))) : 1);
            const pElev = Math.max(0, pZ - 1);
            const playerHitRadius = (typeof game.player.radius === 'number' && game.player.radius > 0)
                ? game.player.radius + 4
                : 13;
            occludeTargets.push({
                x: game.player.x + basis.ux * pElev * TILE_SIZE,
                y: game.player.y + basis.uy * pElev * TILE_SIZE,
                z: pZ,
                depth: playerDepth,
                radius: playerHitRadius
            });
        }

        const calcOccluderAlpha = (itemDepth, vx, vy, extraReach = 4, terrainZ = null) => {
            let minAlpha = 1.0;
            for (let i = 0; i < occludeTargets.length; i++) {
                const t = occludeTargets[i];
                // Chỉ làm mờ khi địa hình/chướng ngại vật thực sự nằm PHÍA TRƯỚC player hoặc mob
                if (itemDepth <= t.depth + 0.5) continue;
                // Địa hình chỉ che khuất khi có cao độ z cao hơn thực thể (tránh tự làm mờ vách khi đang đứng trên mặt núi cùng tầng z)
                if (terrainZ !== null && terrainZ <= t.z + 0.1) continue;
                const dist = Math.hypot(vx - t.x, vy - t.y);
                const maxR = t.radius + extraReach;
                if (dist >= maxR) continue;
                const innerR = maxR * 0.55;
                const a = dist <= innerR
                    ? 0.34
                    : 0.34 + ((dist - innerR) / (maxR - innerR)) * 0.66;
                if (a < minAlpha) minAlpha = a;
            }
            return minAlpha;
        };

        renderList.sort((a, b) => (a.y - b.y) || ((a.order || 0) - (b.order || 0)));

        renderList.forEach(item => {
            if (item.type === 'elevated_tile') {
                const elev = item.z - 1;
                const topCx = (item.wx + basis.ux * elev + 0.5) * TILE_SIZE;
                const topCy = (item.wy + basis.uy * elev + 0.5) * TILE_SIZE;
                const footCx = (item.wx + 0.5) * TILE_SIZE;
                const footCy = (item.wy + 0.5) * TILE_SIZE;
                // Lấy độ mờ mạnh nhất giữa mặt đỉnh và thân vách của ô núi này
                const alpha = Math.min(
                    calcOccluderAlpha(item.y, topCx, topCy, 5, item.z),
                    calcOccluderAlpha(item.y, (topCx + footCx) * 0.5, (topCy + footCy) * 0.5, 5, item.z)
                );
                if (alpha < 0.99) {
                    ctx.save();
                    ctx.globalAlpha = alpha;
                    this.drawElevatedTile(ctx, tileset, world, item.wx, item.wy, item.z, item.tileId, basis);
                    ctx.restore();
                } else {
                    this.drawElevatedTile(ctx, tileset, world, item.wx, item.wy, item.z, item.tileId, basis);
                }
            } else if (item.type === 'world_object') {
                const obj = item.data;
                const pivot = item.pivot || this.getObjectGroundPivot(obj);
                const box = item.box || { x: obj.wx * TILE_SIZE, y: obj.wy * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE };
                const elevOff = this.getElevationPixelOffset(world, obj.wx, obj.wy, basis);
                const localCx = (box.x + box.w * 0.5) - pivot.x;
                const localCy = (box.y + box.h * 0.5) - pivot.y;
                const visCx = pivot.x + elevOff.ox + localCx * basis.rx + localCy * basis.dx;
                const visCy = pivot.y + elevOff.oy + localCx * basis.ry + localCy * basis.dy;
                const reach = Math.min(12, Math.max(box.w, box.h) * 0.25);
                const alpha = calcOccluderAlpha(item.y, visCx, visCy, reach, null);
                if (alpha < 0.99) {
                    ctx.save();
                    ctx.globalAlpha = alpha;
                    this.drawWorldObject(ctx, obj, game, basis);
                    ctx.restore();
                } else {
                    this.drawWorldObject(ctx, obj, game, basis);
                }
            } else if (item.type === 'dropped_item') {
                this.drawDroppedItem(ctx, item.data, world, basis);
            } else if (item.type === 'monster') {
                this.drawMonster(ctx, item.data, world, basis);
            } else if (item.type === 'player') {
                this.drawPlayer(ctx, item.data, world, basis);
            }
        });
    }

isWindAffectedObject(type) {
    if (!type) return false;
    return /tree|bush|grass|flower|fern|plant|reed|sapling|crop/i.test(type);
}

drawWorldObject(ctx, obj, game, basis) {
    const tileset = this.images['tileset'];
    const animTiles = this.images['animTiles'];
    const x = obj.wx * TILE_SIZE;
    const y = obj.wy * TILE_SIZE;
    const elevOff = this.getElevationPixelOffset(game && game.world, obj.wx, obj.wy, basis);
    const hasElev = elevOff.ox !== 0 || elevOff.oy !== 0;

    const isBillboard = Boolean(this.camAngle) && obj.type !== 'bed';
    const isSwaying = this.isWindAffectedObject(obj.type);
    if (hasElev || isBillboard || isSwaying) {
        const pivot = this.getObjectGroundPivot(obj);
        ctx.save();
        if (hasElev) ctx.translate(elevOff.ox, elevOff.oy);
        ctx.translate(pivot.x, pivot.y);
        if (isBillboard) {
            if (this.applyExactRotation) {
                this.applyExactRotation(ctx, -this.camAngle);
            } else {
                ctx.rotate(-this.camAngle);
            }
        }
        if (isSwaying) {
            const g = game || window.game;
            const ts = g && g.temperatureSystem;
            const isRain = (g && g.weather === 'rain');
            const rawWind = ts && typeof ts.windSpeed === 'number' ? ts.windSpeed : (isRain ? 1.65 : 1.0);
            const windFactor = Math.max(0.6, Math.min(2.6, rawWind));
            const windSpeed = 2.0 + (windFactor - 0.8) * 2.4;
            // Cây cao đung đưa biên độ nhỏ hơn cỏ/hoa thấp, tỉ lệ thuận với tốc độ gió thời tiết
            const isTallTree = /tree/i.test(obj.type);
            const amp = (isTallTree ? 0.048 : 0.095) * (0.65 + windFactor * 0.55);
            const phase = obj.wx * 0.75 + obj.wy * 0.45;
            const gust = Math.sin(this.animTime * windSpeed + phase)
                       + Math.sin(this.animTime * (windSpeed * 0.43) + phase * 0.5) * 0.4;
            const sway = gust * amp;

            // Neo tâm nghiêng gió ngay tại đáy gốc thực tế của sprite để phần gốc đứng yên, chỉ phần ngọn đung đưa
            const vis = (typeof OBJECT_VISUALS !== 'undefined') ? OBJECT_VISUALS[obj.type] : null;
            const spriteBottomY = y + (vis ? ((vis.oy || 0) + (vis.rows || 1) * TILE_SIZE) : TILE_SIZE);
            const rootOffsetY = spriteBottomY - pivot.y;
            ctx.translate(0, rootOffsetY);
            ctx.transform(1, 0, sway, 1, 0, 0);
            ctx.translate(0, -rootOffsetY);
        }
        ctx.translate(-pivot.x, -pivot.y);
    }

    // --- Các loại vẽ đặc biệt (animation 32x32 hoặc nhiều mảnh) ---
    if (obj.type === 'campfire') {
        if (obj.lit === true) {
            const lowFuel = (typeof obj.fuel === 'number' && obj.fuel < 22);
            if (animTiles) {
                const frame = this.calcUniformFrameIndex(this.animTime, 5);
                ctx.save();
                if (lowFuel) {
                    ctx.globalAlpha = 0.78;
                    ctx.drawImage(animTiles, frame * 32, 32, 32, 32, x - 5, y - 10, 26, 26);
                } else {
                    ctx.drawImage(animTiles, frame * 32, 32, 32, 32, x - 8, y - 16, 32, 32);
                }
                ctx.restore();
            } else {
                this.drawTile(ctx, tileset, 1211, x, y);
            }
        } else {
            // Bếp lửa chưa nhóm: ghép đủ 2 mảnh trái (245) và phải (246) ngang 32px
            const unlitIds = (typeof SURVIVAL_CONFIG !== 'undefined' && Array.isArray(SURVIVAL_CONFIG.campfire?.unlitTileIds) && SURVIVAL_CONFIG.campfire.unlitTileIds.length >= 2)
                ? SURVIVAL_CONFIG.campfire.unlitTileIds
                : [245, 246];
            this.drawTile(ctx, tileset, unlitIds[0], x - 8, y);
            this.drawTile(ctx, tileset, unlitIds[1], x + 8, y);
        }
    } else if (obj.type === 'tree_stump') {
        const stumpIds = (typeof SURVIVAL_CONFIG !== 'undefined' && Array.isArray(SURVIVAL_CONFIG.stump?.tileIds) && SURVIVAL_CONFIG.stump.tileIds.length >= 2)
            ? SURVIVAL_CONFIG.stump.tileIds
            : [1071, 1072];
        // Khớp chính xác tâm gốc cây của sprite cây 2x3 (tileId 1110, tâm thân tại x = -1)
        this.drawTile(ctx, tileset, stumpIds[0], x - 16, y);
        this.drawTile(ctx, tileset, stumpIds[1], x, y);
        if (obj.stumpLog) {
            ctx.save();
            const isDebarked = obj.stumpLog.state === 'debarked';
            // Khúc gỗ đặt trên mặt gốc cây
            ctx.fillStyle = '#2b1d12';
            ctx.fillRect(x - 6, y + 1, 12, 6);
            ctx.fillStyle = isDebarked ? '#d9b382' : '#7a5230';
            ctx.fillRect(x - 5, y + 2, 10, 4);
            ctx.fillStyle = isDebarked ? '#f0d4a8' : '#a67b5b';
            ctx.fillRect(x - 5, y + 2, 10, 1);
            // Đầu cắt gỗ
            ctx.fillStyle = '#e6c28b';
            ctx.fillRect(x + 12, y + 2, 2, 4);
            // Thanh tiến độ nếu đang bóc vỏ / chẻ
            if (obj.stumpLog.strikes > 0 && obj.stumpLog.maxStrikes > 0) {
                const pct = Math.min(1, obj.stumpLog.strikes / obj.stumpLog.maxStrikes);
                ctx.fillStyle = 'rgba(0,0,0,0.65)';
                ctx.fillRect(x + 2, y - 3, 12, 2);
                ctx.fillStyle = '#f5c542';
                ctx.fillRect(x + 2, y - 3, Math.round(12 * pct), 2);
            }
            ctx.restore();
        }
    } else if (obj.type === 'drying_rack') {
        // Vẽ khung giàn phơi gỗ chữ A + xà ngang + các bó cỏ/lá đang phơi
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.fillRect(x - 1, y + 12, 18, 3);
        // 2 chân chữ A trái & phải
        ctx.strokeStyle = '#6e4727';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 1, y + 14); ctx.lineTo(x + 3, y + 2);
        ctx.moveTo(x + 5, y + 14); ctx.lineTo(x + 3, y + 2);
        ctx.moveTo(x + 11, y + 14); ctx.lineTo(x + 13, y + 2);
        ctx.moveTo(x + 15, y + 14); ctx.lineTo(x + 13, y + 2);
        ctx.stroke();
        // Dây buộc 2 đỉnh
        ctx.fillStyle = '#c9a653';
        ctx.fillRect(x + 2, y + 2, 3, 2);
        ctx.fillRect(x + 11, y + 2, 3, 2);
        // Xà ngang thanh thứ 5
        ctx.fillStyle = '#8b5a2b';
        ctx.fillRect(x, y + 2, 16, 2);
        ctx.fillStyle = '#a8723e';
        ctx.fillRect(x, y + 2, 16, 1);
        // Các bó nguyên liệu treo trên giàn
        if (Array.isArray(obj.dryingSlots)) {
            for (let si = 0; si < obj.dryingSlots.length; si++) {
                const slot = obj.dryingSlots[si];
                if (!slot) continue;
                const bx = x + 2 + si * 3;
                const by = y + 4;
                const p = slot.done ? 1 : (slot.progress || 0);
                ctx.fillStyle = p >= 1 ? '#d9a441' : (p >= 0.45 ? '#a8a632' : '#4da83b');
                ctx.fillRect(bx, by, 2.5, 6);
                ctx.fillStyle = p >= 1 ? '#f5d47a' : '#73c95b';
                ctx.fillRect(bx, by, 1.2, 4);
            }
        }
        ctx.restore();
    } else if (obj.type === 'shelter') {
        const bw = (obj.spanW || 2) * TILE_SIZE;
        const bh = (obj.spanH || 2) * TILE_SIZE;
        const sid = obj.shelterId || 'shelter_leanto';
        const roofMat = obj.parts?.roof?.materialId || 'leaf_bundle';
        const isThatch = roofMat === 'thatch_panel';
        const roofMain = isThatch ? '#c8a348' : '#4a7c38';
        const roofLight = isThatch ? '#e0be66' : '#659c4d';
        const roofDark = isThatch ? '#8f7028' : '#325724';
        const damaged = obj.parts && Object.values(obj.parts).some(p => p.isBroken || (p.durability / p.maxDurability) < 0.35);

        ctx.save();
        // Bóng nội thất che chắn bên trong nơi trú ẩn
        ctx.fillStyle = 'rgba(10, 14, 24, 0.36)';
        ctx.fillRect(x + 2, y + 4, bw - 4, bh - 4);

        if (sid === 'shelter_hut') {
            // Nền móng gỗ + Vách gỗ + Mái nhà kín 2 dốc
            ctx.fillStyle = '#5c3a21';
            ctx.fillRect(x, y + bh - 6, bw, 6);
            ctx.fillStyle = '#7a4e2d';
            ctx.fillRect(x + 2, y + 8, bw - 4, bh - 12);
            // Cửa ra vào phía trước
            ctx.fillStyle = '#24170e';
            ctx.fillRect(x + Math.floor(bw / 2) - 5, y + bh - 12, 10, 10);
            // Mái nhà 2 dốc
            ctx.fillStyle = roofDark;
            ctx.fillRect(x - 2, y - 4, bw + 4, bh - 10);
            ctx.fillStyle = roofMain;
            ctx.fillRect(x - 1, y - 3, bw + 2, bh - 13);
            ctx.fillStyle = roofLight;
            ctx.fillRect(x, y - 2, bw, 4);
            // Sống mái gỗ
            ctx.fillStyle = '#5c3a21';
            ctx.fillRect(x - 2, y + Math.floor((bh - 14) / 2) - 2, bw + 4, 3);
        } else if (sid === 'shelter_aframe') {
            // Lều Chữ A: 2 mái nghiêng chụm vào sống giữa
            ctx.fillStyle = '#5c3a21';
            ctx.fillRect(x + 1, y + bh - 4, 3, 4);
            ctx.fillRect(x + bw - 4, y + bh - 4, 3, 4);
            ctx.fillStyle = roofDark;
            ctx.fillRect(x, y - 2, bw, bh - 6);
            ctx.fillStyle = roofMain;
            ctx.fillRect(x + 2, y - 1, bw - 4, bh - 9);
            ctx.fillStyle = roofLight;
            ctx.fillRect(x + 3, y, bw - 6, 4);
            // Sống đỉnh chữ A + dây buộc
            ctx.fillStyle = '#6e4727';
            ctx.fillRect(x, y + Math.floor(bh * 0.35), bw, 3);
            ctx.fillStyle = '#d4af37';
            ctx.fillRect(x + 3, y + Math.floor(bh * 0.35), 2, 3);
            ctx.fillRect(x + bw - 5, y + Math.floor(bh * 0.35), 2, 3);
        } else {
            // Lều Nghiêng (Lean-to): 2 cột trước + xà đỡ + mái nghiêng đơn
            ctx.fillStyle = '#6e4727';
            ctx.fillRect(x + 2, y + 2, 3, bh - 3);
            ctx.fillRect(x + bw - 5, y + 2, 3, bh - 3);
            ctx.fillStyle = roofDark;
            ctx.fillRect(x + 1, y, bw - 2, Math.floor(bh * 0.65));
            ctx.fillStyle = roofMain;
            ctx.fillRect(x + 2, y + 1, bw - 4, Math.floor(bh * 0.58));
            ctx.fillStyle = roofLight;
            ctx.fillRect(x + 2, y + 1, bw - 4, 3);
            ctx.fillStyle = '#c9a653';
            ctx.fillRect(x + 2, y + 2, 3, 2);
            ctx.fillRect(x + bw - 5, y + 2, 3, 2);
        }

        if (damaged) {
            ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, bw, bh);
        }
        ctx.restore();
    } else if (obj.type === 'torch') {
        if (animTiles) {
            const frame = this.calcUniformFrameIndex(this.animTime, 5);
            ctx.drawImage(animTiles, frame * 32, 64, 32, 32, x - 8, y - 16, 32, 32);
        } else {
            this.drawTile(ctx, tileset, 1215, x, y);
        }
    } else if (obj.type === 'altar') {
        this.drawTile(ctx, tileset, 1073, x - 8, y);
        this.drawTile(ctx, tileset, 1074, x + 8, y);
    } else if (obj.type === 'ruin_pillar') {
        this.drawTile(ctx, tileset, 353, x, y - 16);
        this.drawTile(ctx, tileset, 392, x, y);
    } else if (obj.type === 'bed') {
        // Giường ngủ đơn giản (1×2 dọc hoặc 2×1 ngang)
        const horiz = obj.orientation === 'horizontal' || (obj.spanW > obj.spanH);
        const bw = (horiz ? 2 : 1) * TILE_SIZE;
        const bh = (horiz ? 1 : 2) * TILE_SIZE;
        ctx.save();
        // Bóng đổ nhẹ
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x + 1, y + bh - 3, bw - 2, 4);
        // Khung gỗ
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(x + 1, y + 1, bw - 2, bh - 3);
        ctx.fillStyle = '#8b5a2b';
        ctx.fillRect(x + 2, y + 2, bw - 4, bh - 5);
        // Nệm rơm/vải + gối + chăn
        if (horiz) {
            ctx.fillStyle = '#e8dcc4';
            ctx.fillRect(x + 3, y + 3, bw - 6, bh - 7);
            // Gối bên trái
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x + 4, y + 4, 6, bh - 9);
            // Chăn bên phải
            ctx.fillStyle = '#c0392b';
            ctx.fillRect(x + 12, y + 3, bw - 15, bh - 7);
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(x + 13, y + 4, bw - 17, 3);
        } else {
            ctx.fillStyle = '#e8dcc4';
            ctx.fillRect(x + 3, y + 3, bw - 6, bh - 7);
            // Gối phía trên
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x + 4, y + 4, bw - 8, 6);
            // Chăn phía dưới
            ctx.fillStyle = '#c0392b';
            ctx.fillRect(x + 3, y + 12, bw - 6, bh - 16);
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(x + 4, y + 13, bw - 8, 3);
        }
        ctx.restore();
    } else {
        // --- Còn lại: thông số lấy từ OBJECT_VISUALS ---
        const v = (typeof OBJECT_VISUALS !== 'undefined') ? OBJECT_VISUALS[obj.type] : null;
        if (v && v.tileId) {
            const baseId = obj.tileId || v.tileId;
            let tileId = (obj.type === 'chest' && obj.opened) ? (v.closedId || baseId) : baseId;
            if (obj.type === 'berry_bush' && v.emptyTileId && typeof SurvivalRealism !== 'undefined') {
                const wRef = (game && game.world) || (window.game && window.game.world) || null;
                const bState = SurvivalRealism.getBerryBushState(wRef, obj.wx, obj.wy);
                if (bState !== 'Ripe') tileId = v.emptyTileId;
            }
            const dx = x + (v.ox || 0);
            const dy = y + (v.oy || 0);
            if (v.cols && v.rows) {
                this.drawLargeSprite(ctx, tileset, tileId, v.cols, v.rows, dx, dy);
            } else {
                this.drawTile(ctx, tileset, tileId, dx, dy);
            }
        }
    }

    if (hasElev || isBillboard || isSwaying) {
        ctx.restore();
    }

    // --- DEBUG: vùng tương tác (lam) + hitbox va chạm (đỏ) ---
    if (window.game && window.game.debugHitbox) {
        ctx.save();
        if (hasElev) ctx.translate(elevOff.ox, elevOff.oy);
        if (typeof getObjectVisualBox === 'function') {
            const box = getObjectVisualBox(obj);
            ctx.strokeStyle = 'rgba(80, 190, 255, 0.85)';
            ctx.lineWidth = 1;
            ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
        }
        if (obj.solid) {
            if (obj.hitbox) {
                ctx.fillStyle = 'rgba(255, 0, 0, 0.4)';
                ctx.fillRect(x + obj.hitbox.x, y + obj.hitbox.y, obj.hitbox.w, obj.hitbox.h);
            } else {
                ctx.fillStyle = 'rgba(255, 165, 0, 0.3)';
                ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            }
        }
        ctx.restore();
    }
}
});
