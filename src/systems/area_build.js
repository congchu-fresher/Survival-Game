/**
 * Island Adventure - Shift + Right-Drag Area Selection & Marked Build Zones
 * ------------------------------------------------------------------
 * Cơ chế chung để chọn & lưu vùng xây dựng trên mặt đất (ground):
 * 1. Giữ Shift: con trỏ chuyển thành khung 4 góc (từ cursors.png ô [4,2]) bao viền tile ground.
 * 2. Giữ Shift + nhấn giữ & kéo Chuột phải: camera lia theo chuột để kéo chọn kích thước vùng.
 * 3. Thả Chuột phải: giữ nguyên khung tạm (pending) để người chơi kiểm tra lại kích thước.
 * 4. Nhấn Chuột phải 1 lần nữa: XÁC NHẬN & LƯU vùng đã chọn (đánh dấu nổi bật trên bản đồ).
 *    (Nhấn Esc hoặc Chuột trái để hủy khung tạm khi chưa xác nhận.)
 * 5. Chỉ chuột vào vùng đã đánh dấu (hoặc đứng cạnh) rồi bấm [F]:
 *    mở bảng chọn công thức phù hợp với kích thước vùng (Cọc phơi 1×1, Lửa trại 1×1, Giường 1×2...).
 */

const AreaBuild = {
    active: false,          // Đang giữ chuột phải kéo vùng
    pendingConfirm: false,  // Đã thả chuột phải, chờ nhấn chuột phải lần nữa để xác nhận
    startTile: null,
    endTile: null,
    itemDef: null,
    savedZones: [],         // Danh sách các vùng đã xác nhận: { id, minTx, maxTx, minTy, maxTy, w, h }
    _nextZoneId: 1,
    _cursorImg: null,

    // Sprite khung 4 góc trắng viền đen nằm ở ô (col=4, row=2) kích thước 16x16 trong cursors.png
    // Mỗi góc thật sự chiếm 4x4 pixel bên trong ô (offset +3 và +9).
    CURSOR_SHEET_SRC: 'assets/UI/Cursors/cursors.png',
    CURSOR_CELL_X: 64,
    CURSOR_CELL_Y: 32,

    getCursorImage() {
        if (!this._cursorImg && typeof Image !== 'undefined') {
            const img = new Image();
            img.src = this.CURSOR_SHEET_SRC;
            this._cursorImg = img;
        }
        return (this._cursorImg && this._cursorImg.complete && this._cursorImg.naturalWidth > 0)
            ? this._cursorImg
            : null;
    },

    isShiftHeld(game) {
        const k = game?.keys;
        return Boolean(k && (k['ShiftLeft'] || k['ShiftRight'] || k['Shift'] || k['shift']));
    },

    isGroundTile(world, tx, ty) {
        if (!world || typeof world.peekTileIdAt !== 'function') return true;
        const tid = world.peekTileIdAt(tx, ty);
        if (!tid) return false;
        if (typeof world.isWaterTileId === 'function' && world.isWaterTileId(tid)) return false;
        return true;
    },

    /** Vẽ 4 góc bo tròn trắng viền đen cắt từ cursors.png (ô 4,2) bao quanh khung (sx, sy, sw, sh). */
    drawBracket(ctx, sx, sy, sw, sh, pad = 2) {
        const img = this.getCursorImage();
        const x = Math.round(sx - pad);
        const y = Math.round(sy - pad);
        const w = Math.round(sw + pad * 2);
        const h = Math.round(sh + pad * 2);

        if (!img) {
            ctx.save();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, w, h);
            ctx.restore();
            return;
        }

        const ox = this.CURSOR_CELL_X;
        const oy = this.CURSOR_CELL_Y;
        // Scale theo bội số nguyên để giữ pixel sắc nét (mỗi góc gốc là 4x4 px)
        const pxScale = Math.max(2, Math.min(3, Math.round(Math.min(w, h) / 16)));
        const cs = 4 * pxScale;

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        // Trên-trái (67, 35, 4, 4)
        ctx.drawImage(img, ox + 3, oy + 3, 4, 4, x, y, cs, cs);
        // Trên-phải (73, 35, 4, 4)
        ctx.drawImage(img, ox + 9, oy + 3, 4, 4, x + w - cs, y, cs, cs);
        // Dưới-trái (67, 41, 4, 4)
        ctx.drawImage(img, ox + 3, oy + 9, 4, 4, x, y + h - cs, cs, cs);
        // Dưới-phải (73, 41, 4, 4)
        ctx.drawImage(img, ox + 9, oy + 9, 4, 4, x + w - cs, y + h - cs, cs, cs);
        ctx.restore();
    },

    /** Bắt đầu kéo chọn vùng (Shift + Chuột phải). */
    start(tx, ty, itemDef, game) {
        if (!game?.world) return false;
        const allowWater = itemDef && itemDef.id === 'floor_wood';
        if (!allowWater && !this.isGroundTile(game.world, tx, ty)) return false;

        this.active = true;
        this.pendingConfirm = false;
        this.startTile = { tx, ty };
        this.endTile = { tx, ty };
        this.itemDef = itemDef || null;
        if (game.renderer && game.mouse) {
            game.renderer.setCameraFocus?.(game.mouse.worldX, game.mouse.worldY, game.renderer.scale, 0.5, 0.5);
        }
        return true;
    },

    update(game) {
        if (!this.active || !game?.mouse || !game.renderer) return;
        const m = game.mouse;
        const tx = Math.floor(m.worldX / TILE_SIZE);
        const ty = Math.floor(m.worldY / TILE_SIZE);
        this.endTile = { tx, ty };
        // Cursor trở thành trung tâm màn hình, camera lia theo chuột
        game.renderer.setCameraFocus?.(m.worldX, m.worldY, game.renderer.scale, 0.5, 0.5);
    },

    /** Khi thả chuột phải sau khi kéo: giữ khung chờ người chơi nhấn chuột phải lần nữa để xác nhận. */
    finishDrag(game) {
        if (!this.active) return;
        this.active = false;
        this.pendingConfirm = true;
        game?.renderer?.clearCameraFocus?.();
    },

    getBounds() {
        if (!this.startTile || !this.endTile) return null;
        const minTx = Math.min(this.startTile.tx, this.endTile.tx);
        const maxTx = Math.max(this.startTile.tx, this.endTile.tx);
        const minTy = Math.min(this.startTile.ty, this.endTile.ty);
        const maxTy = Math.max(this.startTile.ty, this.endTile.ty);
        return {
            minTx, maxTx, minTy, maxTy,
            w: maxTx - minTx + 1,
            h: maxTy - minTy + 1
        };
    },

    /** Nhấn chuột phải lần 2 -> xác nhận & lưu vùng đã chọn để bấm [F] chế tạo. */
    confirmPending(game) {
        if (!this.pendingConfirm) return false;
        const b = this.getBounds();
        this.cancel(game);
        if (!b || !game?.world) return false;

        // Xóa các vùng cũ bị chồng lấn với vùng mới
        this.savedZones = this.savedZones.filter(z =>
            z.maxTx < b.minTx || z.minTx > b.maxTx || z.maxTy < b.minTy || z.minTy > b.maxTy
        );

        const zone = {
            id: this._nextZoneId++,
            minTx: b.minTx,
            maxTx: b.maxTx,
            minTy: b.minTy,
            maxTy: b.maxTy,
            w: b.w,
            h: b.h
        };
        this.savedZones.push(zone);

        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) {
            soundEngine.playPickup();
        }
        return true;
    },

    cancel(game) {
        this.active = false;
        this.pendingConfirm = false;
        this.startTile = null;
        this.endTile = null;
        this.itemDef = null;
        game?.renderer?.clearCameraFocus?.();
    },

    removeZone(zoneId) {
        this.savedZones = this.savedZones.filter(z => z.id !== zoneId);
    },

    getZoneAtTile(tx, ty) {
        for (let i = this.savedZones.length - 1; i >= 0; i--) {
            const z = this.savedZones[i];
            if (tx >= z.minTx && tx <= z.maxTx && ty >= z.minTy && ty <= z.maxTy) {
                return z;
            }
        }
        return null;
    },

    /** Tìm vùng đã đánh dấu đang được trỏ chuột vào hoặc gần nhân vật nhất để mở bằng phím F. */
    getInteractableZone(game) {
        if (!this.savedZones.length || !game) return null;

        // 1. Ưu tiên vùng đang nằm dưới con trỏ chuột
        if (game.mouse && Number.isFinite(game.mouse.worldX)) {
            const mtx = Math.floor(game.mouse.worldX / TILE_SIZE);
            const mty = Math.floor(game.mouse.worldY / TILE_SIZE);
            const hovered = this.getZoneAtTile(mtx, mty);
            if (hovered) return hovered;
        }

        // 2. Nếu chuột không trỏ trực tiếp, kiểm tra vùng nằm trong tầm đứng của nhân vật (<= 2.5 ô)
        if (game.player) {
            const ptx = game.player.x / TILE_SIZE;
            const pty = game.player.y / TILE_SIZE;
            let best = null;
            let bestDist = 2.6;
            for (const z of this.savedZones) {
                const clampedX = Math.max(z.minTx, Math.min(z.maxTx + 1, ptx));
                const clampedY = Math.max(z.minTy, Math.min(z.maxTy + 1, pty));
                const d = Math.hypot(ptx - clampedX, pty - clampedY);
                if (d < bestDist) {
                    bestDist = d;
                    best = z;
                }
            }
            return best;
        }
        return null;
    },

    /** Lọc danh sách công thức phù hợp với kích thước vùng (w × h). */
    getMatchingRecipes(zone) {
        if (!zone || typeof AREA_BUILD_RECIPES === 'undefined') return [];
        const totalTiles = zone.w * zone.h;
        return AREA_BUILD_RECIPES.filter(r => {
            if (r.fillArea) {
                return totalTiles >= (r.minTiles || 1);
            }
            if (!r.size) return false;
            const direct = (zone.w === r.size.w && zone.h === r.size.h);
            const rotated = r.rotatable && (zone.w === r.size.h && zone.h === r.size.w);
            return direct || rotated;
        });
    },

    /** Tính nguyên liệu cần cho công thức trên vùng (có nhân theo số ô nếu là fillArea). */
    getRecipeInputs(recipe, zone) {
        const mult = recipe.fillArea ? (zone.w * zone.h) : 1;
        return (recipe.inputs || []).map(inp => ({ id: inp.id, count: inp.count * mult }));
    },

    canCraftInZone(recipe, zone, game) {
        if (!game?.inv) return false;
        const inputs = this.getRecipeInputs(recipe, zone);
        return inputs.every(inp => game.inv.getItemCount(inp.id) >= inp.count);
    },

    /** Chế tạo & dựng công trình trực tiếp vào vùng đã đánh dấu. */
    buildRecipeInZone(zone, recipe, game) {
        if (!zone || !recipe || !game?.world || !game?.inv) return false;
        const itemDef = typeof ITEMS !== 'undefined' ? ITEMS[recipe.itemId] : null;
        if (!itemDef) return false;

        if (!this.canCraftInZone(recipe, zone, game)) {
            game.addFloatingText?.(game.player.x, game.player.y - 20, 'Thiếu nguyên liệu!', '#ff7675', 11);
            return false;
        }

        // Kiểm tra mặt đất hợp lệ (trừ sàn gỗ được lát trên nước)
        const allowWater = itemDef.id === 'floor_wood';
        if (!allowWater) {
            for (let ty = zone.minTy; ty <= zone.maxTy; ty++) {
                for (let tx = zone.minTx; tx <= zone.maxTx; tx++) {
                    if (!this.isGroundTile(game.world, tx, ty)) {
                        game.addFloatingText?.(game.player.x, game.player.y - 20, 'Cần mặt đất khô!', '#ff7675', 11);
                        return false;
                    }
                }
            }
        }

        // Trừ nguyên liệu
        const inputs = this.getRecipeInputs(recipe, zone);
        for (const inp of inputs) {
            game.inv.removeItem(inp.id, inp.count);
        }

        // Đặt công trình vào thế giới
        if (recipe.fillArea) {
            for (let ty = zone.minTy; ty <= zone.maxTy; ty++) {
                for (let tx = zone.minTx; tx <= zone.maxTx; tx++) {
                    game.world.placeTile(tx, ty, itemDef);
                }
            }
        } else {
            const orientation = (zone.w > zone.h) ? 'horizontal' : 'vertical';
            const extra = { spanW: zone.w, spanH: zone.h, orientation };
            // Xóa vật cản nhỏ trong các ô phụ của công trình nhiều ô (ví dụ giường 1x2)
            for (let ty = zone.minTy; ty <= zone.maxTy; ty++) {
                for (let tx = zone.minTx; tx <= zone.maxTx; tx++) {
                    if (tx !== zone.minTx || ty !== zone.minTy) {
                        game.world.removeObjectAt?.(tx, ty);
                    }
                }
            }
            game.world.placeTile(zone.minTx, zone.minTy, itemDef, extra);
        }

        // Xóa đánh dấu sau khi xây xong
        this.removeZone(zone.id);

        if (typeof soundEngine !== 'undefined' && soundEngine.playCraft) {
            soundEngine.playCraft();
        }
        const cx = ((zone.minTx + zone.maxTx + 1) / 2) * TILE_SIZE;
        const cy = zone.minTy * TILE_SIZE - 8;
        game.addFloatingText?.(cx, cy, `Đã xây ${recipe.name}!`, '#7bed9f', 12);
        game.uiPack?.renderHotbar?.(game);
        game.refreshModalGrids?.();
        return true;
    },

    /** Vẽ tất cả các vùng đã lưu (đánh dấu) + khung đang kéo / chờ xác nhận. */
    renderOverlay(ctx, renderer, w, h, game) {
        const s = renderer.scale;
        const hoveredZone = this.getInteractableZone(game);

        ctx.save();
        if (renderer.camAngle) {
            ctx.translate(w / 2, h / 2);
            ctx.rotate(renderer.camAngle);
            ctx.translate(-w / 2, -h / 2);
        }

        // 1. Vẽ các vùng đã xác nhận (đánh dấu bền vững trên bản đồ)
        for (const z of this.savedZones) {
            const sx = Math.round((z.minTx * TILE_SIZE - renderer.camX) * s + w / 2);
            const sy = Math.round((z.minTy * TILE_SIZE - renderer.camY) * s + h / 2);
            const sw = Math.round(z.w * TILE_SIZE * s);
            const sh = Math.round(z.h * TILE_SIZE * s);

            // Bỏ qua nếu ngoài màn hình (nới biên khi camera đang xoay)
            const pad = renderer.camAngle ? Math.max(w, h) * 0.5 : 32;
            if (sx + sw < -pad || sy + sh < -pad || sx > w + pad || sy > h + pad) continue;

            const isFocused = hoveredZone && hoveredZone.id === z.id;
            const pulse = 0.5 + 0.5 * Math.sin((renderer.animTime || 0) * 4);

            ctx.save();
            ctx.fillStyle = isFocused
                ? `rgba(247, 213, 71, ${(0.20 + pulse * 0.08).toFixed(3)})`
                : 'rgba(247, 213, 71, 0.13)';
            ctx.fillRect(sx, sy, sw, sh);

            // Lưới ô con bên trong vùng đã lưu
            ctx.strokeStyle = 'rgba(255, 240, 160, 0.30)';
            ctx.lineWidth = 1;
            for (let tx = z.minTx + 1; tx <= z.maxTx; tx++) {
                const lx = Math.round((tx * TILE_SIZE - renderer.camX) * s + w / 2);
                ctx.beginPath(); ctx.moveTo(lx, sy); ctx.lineTo(lx, sy + sh); ctx.stroke();
            }
            for (let ty = z.minTy + 1; ty <= z.maxTy; ty++) {
                const ly = Math.round((ty * TILE_SIZE - renderer.camY) * s + h / 2);
                ctx.beginPath(); ctx.moveTo(sx, ly); ctx.lineTo(sx + sw, ly); ctx.stroke();
            }

            // Viền nét đứt vàng đánh dấu vùng đã lưu
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = isFocused ? '#ffeaa7' : 'rgba(247, 213, 71, 0.85)';
            ctx.lineWidth = isFocused ? 2 : 1.5;
            ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
            ctx.setLineDash([]);
            ctx.restore();

            this.drawBracket(ctx, sx, sy, sw, sh, 2);
        }

        // 2. Vẽ vùng đang kéo (active) hoặc đang chờ nhấn chuột phải lần 2 để xác nhận (pendingConfirm)
        if (!this.active && !this.pendingConfirm) {
            ctx.restore();
            return;
        }
        const b = this.getBounds();
        if (!b) {
            ctx.restore();
            return;
        }

        const sx = Math.round((b.minTx * TILE_SIZE - renderer.camX) * s + w / 2);
        const sy = Math.round((b.minTy * TILE_SIZE - renderer.camY) * s + h / 2);
        const sw = Math.round(b.w * TILE_SIZE * s);
        const sh = Math.round(b.h * TILE_SIZE * s);

        ctx.save();
        ctx.fillStyle = this.pendingConfirm ? 'rgba(116, 235, 160, 0.18)' : 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = this.pendingConfirm ? 'rgba(116, 235, 160, 0.45)' : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1;
        for (let tx = b.minTx + 1; tx <= b.maxTx; tx++) {
            const lx = Math.round((tx * TILE_SIZE - renderer.camX) * s + w / 2);
            ctx.beginPath(); ctx.moveTo(lx, sy); ctx.lineTo(lx, sy + sh); ctx.stroke();
        }
        for (let ty = b.minTy + 1; ty <= b.maxTy; ty++) {
            const ly = Math.round((ty * TILE_SIZE - renderer.camY) * s + h / 2);
            ctx.beginPath(); ctx.moveTo(sx, ly); ctx.lineTo(sx + sw, ly); ctx.stroke();
        }
        ctx.restore();

        this.drawBracket(ctx, sx, sy, sw, sh, 3);
        ctx.restore();
    }
};

window.AreaBuild = AreaBuild;
