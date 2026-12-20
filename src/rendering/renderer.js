/**
 * Island Adventure - Core Canvas Renderer, Asset Loader & Camera
 * (Extended by terrain_renderer.js, world_object_renderer.js, entity_renderer.js, lighting_weather.js)
 */

class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.ctx.imageSmoothingEnabled = false;

        this.lightCanvas = document.createElement('canvas');
        this.lightCtx = this.lightCanvas.getContext('2d');

        this.minimapCanvas = document.createElement('canvas');
        this.minimapCanvas.width = 110;
        this.minimapCanvas.height = 110;
        this.minimapCtx = this.minimapCanvas.getContext('2d');
        this._minimapCacheKey = '';
        this._minimapCacheData = null;
        this._minimapLastDraw = 0;

        this.camX = 0;
        this.camY = 0;
        this.camAngle = 0;
        this.targetCamAngle = 0;
        this.scale = 2.5;
        this._cameraFocus = null;
        this._restoreScale = null;
        this.shakeTime = 0;
        this.shakeIntensity = 0;

        this.images = {};
        this._pendingItemSrcs = new Set();
        this.assetsLoaded = false;
        this.totalAssets = 0;
        this.loadedAssets = 0;

        this.animTime = 0;
        this._seedPanelCreated = false;
    }

    async loadAssets(onProgress) {
        const assetList = [
            { key: 'tileset', src: 'assets/Tileset/Tiled.png' },
            { key: 'animTiles', src: 'assets/Tiled/Tiled_animation_32px.png' }
        ];

        const dirs = ['Down', 'Up', 'Left', 'Right'];

        // ==========================================
        // 1. TẢI ASSET CHO PLAYER (Character 1 & 2)
        // ==========================================
        for (let c = 1; c <= 2; c++) {
            const dir = `assets/Characters/Player/Character_${c}/`;
            
            dirs.forEach(d => {
                const lowerD = d.toLowerCase();
                assetList.push({ key: `player_${c}_idle_${lowerD}`, src: `${dir}Idle_${d}.png` });
                assetList.push({ key: `player_${c}_walk_${lowerD}`, src: `${dir}Walk_${d}.png` });
                assetList.push({ key: `player_${c}_pickup_${lowerD}`, src: `${dir}Pickup_${d}.png` });
            });
            
            // Các trạng thái không phân biệt hướng (hoặc chưa có 4 hướng) của Player
            assetList.push({ key: `player_${c}_lift`, src: `${dir}Lift.png` });
            assetList.push({ key: `player_${c}_shield`, src: `${dir}Shield.png` });
            assetList.push({ key: `player_${c}_hurt`, src: `${dir}Hurt.png` });
            assetList.push({ key: `player_${c}_dead`, src: `${dir}Dead.png` });
        }

        // ==========================================
        // 2. TẢI ASSET CHO QUÁI VẬT (Dùng Tên)
        // ==========================================
        // Danh sách cấu hình cho từng loại quái vật
        // dir: Thư mục chứa (Passive, Neutral, Hostile)
        // type: Tên định danh (trùng với creatureType trong entities.js)
        // hasAttack: Có animation tấn công hay không
        const mobConfigs = [
            // Passive
            { type: 'rabbit', dir: 'Passive', hasAttack: false },
            { type: 'fox', dir: 'Passive', hasAttack: false },
            { type: 'crab', dir: 'Passive', hasAttack: false },
            
            // Neutral
            { type: 'boar', dir: 'Neutral', hasAttack: true },
            { type: 'buffalo', dir: 'Neutral', hasAttack: true },
            
            // Hostile
            { type: 'slime', dir: 'Hostile', hasAttack: true },
            { type: 'goblin', dir: 'Hostile', hasAttack: true },
            
            // Boss (dùng chung thư mục Hostile nhưng tên riêng)
            { type: 'boss_goblin', dir: 'Hostile', hasAttack: true }
        ];

        mobConfigs.forEach(mob => {
            const dir = `assets/Characters/Mobs/${mob.dir}/${mob.type}/`;
            
            dirs.forEach(d => {
                const lowerD = d.toLowerCase();
                
                // Tải ảnh cho 4 trạng thái cơ bản
                assetList.push({ key: `${mob.type}_idle_${lowerD}`, src: `${dir}Idle_${d}.png` });
                assetList.push({ key: `${mob.type}_walk_${lowerD}`, src: `${dir}Walk_${d}.png` });
                assetList.push({ key: `${mob.type}_hurt_${lowerD}`, src: `${dir}Hurt_${d}.png` });
                assetList.push({ key: `${mob.type}_dead_${lowerD}`, src: `${dir}Dead_${d}.png` });
                
                // Tải ảnh Attack (nếu có)
                if (mob.hasAttack == true) {
                    assetList.push({ key: `${mob.type}_attack_${lowerD}`, src: `${dir}Attack_${d}.png` });
                }
            });
        });

        // ==========================================
        // 3. TIẾN HÀNH TẢI ẢNH
        // ==========================================
        this.totalAssets = assetList.length;
        this.loadedAssets = 0;

        const loadPromises = assetList.map(item => {
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    this.images[item.key] = img;
                    this.loadedAssets++;
                    if (onProgress) onProgress(this.loadedAssets / this.totalAssets);
                    resolve();
                };
                img.onerror = () => {
                    console.warn("Failed to load asset:", item.src);
                    this.loadedAssets++;
                    if (onProgress) onProgress(this.loadedAssets / this.totalAssets);
                    resolve();
                };
                img.src = item.src;
            });
        });

        await Promise.all(loadPromises);

        // Tải trước sprite thanh máu (assets/UI/LifeBars) - dùng cho HUD & thanh máu quái
        if (typeof LifeBars !== 'undefined') {
            await LifeBars.preload();
        }

        // Tải trước font pixel (assets/UI/Fonts)
        if (typeof PixelFonts !== 'undefined') {
            await PixelFonts.loadAll();
        }

        this.assetsLoaded = true;
    }

    resize(w, h) {
        this.canvas.width = w;
        this.canvas.height = h;
        this.lightCanvas.width = w;
        this.lightCanvas.height = h;
        this.ctx.imageSmoothingEnabled = false;
        this.lightCtx.imageSmoothingEnabled = false;
    }

    shake(duration = 0.2, intensity = 5) {
        this.shakeTime = Math.max(this.shakeTime, duration);
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    }

    getEntityDir4(entity) {
        if (!entity) return 'down';
        if (entity.dir4 === 'down' || entity.dir4 === 'up' ||
            entity.dir4 === 'left' || entity.dir4 === 'right') {
            return entity.dir4;
        }
        return 'down';
    }

    /** Xoay góc nhìn theo từng nấc 90° giống low top-down: Q = +1 (90° ngược chiều kim đồng hồ của camera), E = -1 (90° cùng chiều). */
    rotateCamera(stepDir) {
        this.targetCamAngle += stepDir * (Math.PI / 2);
    }

    /** Áp dụng phép xoay camera: dùng ma trận nguyên chính xác ở các bội số 90° để tránh sai số float gây hở viền tile. */
    applyExactRotation(ctx, angle) {
        if (!angle) return;
        const quarter = Math.PI / 2;
        const nearest = Math.round(angle / quarter);
        if (Math.abs(angle - nearest * quarter) < 1e-4) {
            const q = ((nearest % 4) + 4) % 4;
            if (q === 0) return;
            if (q === 1) ctx.transform(0, 1, -1, 0, 0, 0);
            else if (q === 2) ctx.transform(-1, 0, 0, -1, 0, 0);
            else ctx.transform(0, -1, 1, 0, 0, 0);
        } else {
            ctx.rotate(angle);
        }
    }

    /** Trả về hệ trục 4 hướng màn hình (quy đổi ra bước ô world) ứng với góc 90° gần nhất. */
    getViewBasis() {
        const quad = ((Math.round((this.camAngle || 0) / (Math.PI / 2)) % 4) + 4) % 4;
        const snapAngle = quad * (Math.PI / 2);
        const rx = [1, 0, -1, 0][quad];
        const ry = [0, -1, 0, 1][quad];
        const dx = [0, 1, 0, -1][quad];
        const dy = [1, 0, -1, 0][quad];
        return {
            quad,
            snapAngle,
            rx, ry,         // phải màn hình
            lx: -rx, ly: -ry, // trái màn hình
            dx, dy,         // xuống màn hình (hướng về phía camera)
            ux: -dx, uy: -dy  // lên màn hình (ra xa camera)
        };
    }

    worldToScreen(wx, wy, w = this.canvas.width, h = this.canvas.height) {
        const dx = wx - this.camX;
        const dy = wy - this.camY;
        const cos = Math.cos(this.camAngle);
        const sin = Math.sin(this.camAngle);
        const rx = dx * cos - dy * sin;
        const ry = dx * sin + dy * cos;
        return {
            x: w / 2 + rx * this.scale,
            y: h / 2 + ry * this.scale
        };
    }

    screenToWorld(sx, sy, w = this.canvas.width, h = this.canvas.height) {
        const rx = (sx - w / 2) / Math.max(0.01, this.scale);
        const ry = (sy - h / 2) / Math.max(0.01, this.scale);
        const cos = Math.cos(-this.camAngle);
        const sin = Math.sin(-this.camAngle);
        return {
            x: this.camX + rx * cos - ry * sin,
            y: this.camY + rx * sin + ry * cos
        };
    }

    /**
     * Chuyển tọa độ chuột trên màn hình sang tọa độ world có bù độ nâng 2.5D của địa hình cao (z >= 2),
     * giúp trỏ/nhặt/đập vật thể trên núi khớp đúng vị trí hiển thị.
     */
    screenToWorldElevated(sx, sy, world, player) {
        const raw = this.screenToWorld(sx, sy);
        if (!world || typeof world.getTileZ !== 'function') return raw;

        const basis = this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 };

        let playerZ = 1;
        if (player) {
            if (typeof player.visualZ === 'number' && Number.isFinite(player.visualZ)) {
                playerZ = Math.max(1, Math.round(player.visualZ));
            } else {
                playerZ = Math.max(1, world.getTileZ(Math.floor(player.x / TILE_SIZE), Math.floor((player.y + 8) / TILE_SIZE)));
            }
        }
        const pElev = Math.max(0, playerZ - 1);
        const px = raw.x - basis.ux * pElev * TILE_SIZE;
        const py = raw.y - basis.uy * pElev * TILE_SIZE;
        if (world.getTileZ(Math.floor(px / TILE_SIZE), Math.floor(py / TILE_SIZE)) === playerZ) {
            return { x: px, y: py };
        }

        for (let z = 9; z >= 1; z--) {
            const elev = z - 1;
            const wx = raw.x - basis.ux * elev * TILE_SIZE;
            const wy = raw.y - basis.uy * elev * TILE_SIZE;
            if (world.getTileZ(Math.floor(wx / TILE_SIZE), Math.floor(wy / TILE_SIZE)) === z) {
                return { x: wx, y: wy };
            }
        }

        return { x: px, y: py };
    }

    getScreenDepth(wx, wy) {
        return (wx - this.camX) * Math.sin(this.camAngle) + (wy - this.camY) * Math.cos(this.camAngle);
    }

    getScreenDir4(worldDir4) {
        const dirs = ['right', 'down', 'left', 'up'];
        const idx = dirs.indexOf(worldDir4 || 'down');
        if (idx === -1) return 'down';
        const steps = Math.round(this.camAngle / (Math.PI / 2));
        return dirs[((idx + steps) % 4 + 4) % 4];
    }

    /** Bật chế độ focus camera mượt (dùng cho màn hình chia đôi khi Knapping). */
    setCameraFocus(worldX, worldY, targetScale = 4.4, screenAnchorX = 0.78, screenAnchorY = 0.52) {
        if (!this._cameraFocus) {
            this._restoreScale = this.scale;
        }
        this._cameraFocus = { worldX, worldY, targetScale, screenAnchorX, screenAnchorY };
    }

    clearCameraFocus() {
        this._cameraFocus = null;
    }

    updateCamera(targetX, targetY, dt) {
        const safeDt = Math.max(0, Math.min(0.1, dt || 0));
        const lerp = 1 - Math.exp(-8.5 * safeDt);
        const rotLerp = 1 - Math.exp(-12 * safeDt);

        if (this.camAngle !== this.targetCamAngle) {
            this.camAngle += (this.targetCamAngle - this.camAngle) * rotLerp;
            if (Math.abs(this.targetCamAngle - this.camAngle) < 0.0005) {
                this.camAngle = this.targetCamAngle;
            }
        }

        if (this._cameraFocus) {
            const f = this._cameraFocus;
            this.scale += (f.targetScale - this.scale) * lerp;
            const offsetScreenX = (f.screenAnchorX - 0.5) * (this.canvas.width / Math.max(0.5, this.scale));
            const offsetScreenY = (f.screenAnchorY - 0.5) * (this.canvas.height / Math.max(0.5, this.scale));
            const cos = Math.cos(-this.camAngle);
            const sin = Math.sin(-this.camAngle);
            const offsetWorldX = offsetScreenX * cos - offsetScreenY * sin;
            const offsetWorldY = offsetScreenX * sin + offsetScreenY * cos;
            const desiredX = f.worldX - offsetWorldX;
            const desiredY = f.worldY - offsetWorldY;
            this.camX += (desiredX - this.camX) * lerp;
            this.camY += (desiredY - this.camY) * lerp;
        } else {
            this.camX += (targetX - this.camX) * lerp;
            this.camY += (targetY - this.camY) * lerp;
            if (this._restoreScale !== null) {
                this.scale += (this._restoreScale - this.scale) * lerp;
                if (Math.abs(this.scale - this._restoreScale) < 0.01) {
                    this.scale = this._restoreScale;
                    this._restoreScale = null;
                }
            }
        }

        if (this.shakeTime > 0) {
            this.shakeTime = Math.max(0, this.shakeTime - safeDt);
            if (this.shakeTime === 0) this.shakeIntensity = 0;
        }

        this.animTime += safeDt;
    }

    render(game, dt) {
        this.ensureSeedPanel(game);

        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        ctx.fillStyle = '#1e3852';
        ctx.fillRect(0, 0, w, h);

        let shakeOffsetX = 0;
        let shakeOffsetY = 0;
        if (this.shakeTime > 0) {
            shakeOffsetX = (Math.random() - 0.5) * this.shakeIntensity * 2;
            shakeOffsetY = (Math.random() - 0.5) * this.shakeIntensity * 2;
        }

        ctx.save();
        ctx.translate(Math.floor(w / 2 + shakeOffsetX), Math.floor(h / 2 + shakeOffsetY));
        this.applyExactRotation(ctx, this.camAngle);
        ctx.scale(this.scale, this.scale);
        ctx.translate(-Math.floor(this.camX), -Math.floor(this.camY));

        this.renderTerrain(ctx, game);
        this.renderPlacedFloors(ctx, game);
        if (this.renderCloudShadows) this.renderCloudShadows(ctx, game, w, h, dt);
        if (game.waterInteraction && game.waterInteraction.renderSurface) {
            game.waterInteraction.renderSurface(ctx, this);
        }
        this.renderDepthObjects(ctx, game);
        if (game.waterInteraction && game.waterInteraction.renderDroplets) {
            game.waterInteraction.renderDroplets(ctx, this);
        }
        this.renderProjectiles(ctx, game);
        if (this.renderAimPreview) this.renderAimPreview(ctx, game);
        game.particles.forEach(p => p.draw(ctx));
        const ftBasis = this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 };
        game.floatingTexts.forEach(ft => {
            const elevOff = this.getElevationPixelOffset
                ? this.getElevationPixelOffset(game.world, Math.floor(ft.x / TILE_SIZE), Math.floor(ft.y / TILE_SIZE), ftBasis)
                : { ox: 0, oy: 0 };
            const hasElev = elevOff.ox !== 0 || elevOff.oy !== 0;
            if (this.camAngle || hasElev) {
                ctx.save();
                if (hasElev) ctx.translate(elevOff.ox, elevOff.oy);
                if (this.camAngle) {
                    ctx.translate(ft.x, ft.y);
                    ctx.rotate(-this.camAngle);
                    ctx.translate(-ft.x, -ft.y);
                }
                ft.draw(ctx);
                ctx.restore();
            } else {
                ft.draw(ctx);
            }
        });

        ctx.restore();

        this.renderLighting(ctx, game, w, h);

        if (this.renderWeather) {
            this.renderWeather(ctx, game, w, h, dt);
        } else if (game.weather === 'rain') {
            this.renderRain(ctx, w, h, dt);
        }
        if (this.renderTemperatureOverlay) {
            this.renderTemperatureOverlay(ctx, game, w, h);
        }

        // Khung chọn ô đang trỏ (vẽ sau lighting để luôn sáng rõ)
        this.renderTileCursor(ctx, game, w, h);
        if (typeof AreaBuild !== 'undefined' && (AreaBuild.active || AreaBuild.pendingConfirm || (AreaBuild.savedZones && AreaBuild.savedZones.length > 0))) {
            AreaBuild.renderOverlay(ctx, this, w, h, game);
        }

        if (game.uiPack && game.uiPack.settings && game.uiPack.settings.fps) {
            this.renderFps(ctx, w, h, dt);
        }
    }

    /**
     * Khung ngoặc 4 góc quanh ô đang hover.
     * Màu theo trạng thái: xám = thường, lục = khai thác được,
     * xanh = đào được, vàng = quặng cần cuốc cao hơn, đỏ = không làm được.
     */
    renderTileCursor(ctx, game, w, h) {
        // Khi giữ Shift -> cursor chuyển thành khung 4 góc (tile_select_cursor.png) bao quanh bất kỳ tile ground nào
        if (typeof AreaBuild !== 'undefined' && AreaBuild.isShiftHeld(game) && !AreaBuild.active && !AreaBuild.pendingConfirm
            && !(typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen)
            && game && game.world && game.mouse && Number.isFinite(game.mouse.worldX)) {
            const tx = Math.floor(game.mouse.worldX / TILE_SIZE);
            const ty = Math.floor(game.mouse.worldY / TILE_SIZE);
            const sel = game.player?.getSelectedItem?.();
            const allowWater = sel && sel.id === 'floor_wood';
            if (allowWater || AreaBuild.isGroundTile(game.world, tx, ty)) {
                const s = this.scale;
                const sz = Math.round(TILE_SIZE * s);
                const basis = this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 };
                const elevOff = this.getElevationPixelOffset
                    ? this.getElevationPixelOffset(game.world, tx, ty, basis)
                    : { ox: 0, oy: 0 };
                const center = this.worldToScreen((tx + 0.5) * TILE_SIZE + elevOff.ox, (ty + 0.5) * TILE_SIZE + elevOff.oy, w, h);
                ctx.save();
                ctx.translate(Math.round(center.x), Math.round(center.y));
                if (this.camAngle) ctx.rotate(this.camAngle);
                AreaBuild.drawBracket(ctx, -Math.round(sz / 2), -Math.round(sz / 2), sz, sz, 2);
                ctx.restore();
                return;
            }
        }

        const hv = game && game.hover;
        // Chỉ hiện khung chọn quanh hitbox của thực thể khi dụng cụ đang cầm
        // thật sự khai thác được nó. Không vẽ khung cho ô đất/rương/vật thể
        // sai công cụ để tránh gợi ý mục tiêu không thể khai thác.
        if (!hv || (!hv.obj && !hv.droppedItem) || !hv.canHarvest) return;

        const mouse = game.mouse || {};
        if (mouse.x < 0 || mouse.y < 0 || mouse.x > w || mouse.y > h) return;

        const s = this.scale;
        // Ưu tiên khung theo ĐÚNG vùng của vật thể / vật phẩm đặt dưới đất,
        // nếu không có vật thể thì khung theo ô.
        const box = hv.box || {
            x: hv.tx * TILE_SIZE,
            y: hv.ty * TILE_SIZE,
            w: TILE_SIZE,
            h: TILE_SIZE
        };
        const sizeW = Math.max(8, Math.round(box.w * s));
        const sizeH = Math.max(8, Math.round(box.h * s));
        const pivot = hv.droppedItem
            ? { x: hv.droppedItem.x, y: hv.droppedItem.y }
            : ((hv.obj && this.getObjectGroundPivot)
                ? this.getObjectGroundPivot(hv.obj)
                : { x: box.x + box.w * 0.5, y: box.y + box.h * 0.5 });
        const basis = this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 };
        const objTx = hv.droppedItem ? Math.floor(hv.droppedItem.x / TILE_SIZE) : (hv.obj ? hv.obj.wx : hv.tx);
        const objTy = hv.droppedItem ? Math.floor(hv.droppedItem.y / TILE_SIZE) : (hv.obj ? hv.obj.wy : hv.ty);
        const elevOff = this.getElevationPixelOffset
            ? this.getElevationPixelOffset(game.world, objTx, objTy, basis)
            : { ox: 0, oy: 0 };
        const pivotScr = this.worldToScreen(pivot.x + elevOff.ox, pivot.y + elevOff.oy, w, h);
        const sx = Math.round(pivotScr.x + (box.x - pivot.x) * s);
        const sy = Math.round(pivotScr.y + (box.y - pivot.y) * s);

        const alpha = hv.inRange ? 0.95 : 0.45;

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = alpha;
        if (typeof AreaBuild !== 'undefined' && AreaBuild.drawBracket) {
            AreaBuild.drawBracket(ctx, sx, sy, sizeW, sizeH, 2);
        }
        ctx.restore();
    }

    /** Bộ đếm FPS (bật trong Cài đặt). */
    renderFps(ctx, w, h, dt) {
        const fps = 1 / Math.max(0.0001, dt || 0.016);
        this._fpsSmooth = this._fpsSmooth ? this._fpsSmooth + (fps - this._fpsSmooth) * 0.1 : fps;
        const text = `${Math.round(this._fpsSmooth)} FPS`;

        ctx.save();
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'right';
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(20, 24, 46, 0.78)';
        ctx.fillRect(w - tw - 20, h - 32, tw + 14, 18);
        ctx.fillStyle = '#f5ffe8';
        ctx.fillText(text, w - 13, h - 19);
        ctx.restore();
    }

    /** World-space viewport used by object/particle culling. Padding keeps
     * tall trees and large sprites from popping at the screen edge. */
    getWorldRenderBounds(padding = 64) {
        const halfW = this.canvas.width / Math.max(0.01, this.scale) * 0.5;
        const halfH = this.canvas.height / Math.max(0.01, this.scale) * 0.5;
        const absCos = Math.abs(Math.cos(this.camAngle));
        const absSin = Math.abs(Math.sin(this.camAngle));
        const rotHalfW = halfW * absCos + halfH * absSin;
        const rotHalfH = halfW * absSin + halfH * absCos;
        return {
            left: this.camX - rotHalfW - padding,
            right: this.camX + rotHalfW + padding,
            top: this.camY - rotHalfH - padding,
            bottom: this.camY + rotHalfH + padding
        };
    }

    isWorldBoxVisible(box, bounds = this.getWorldRenderBounds()) {
        if (!box) return false;
        return box.x + box.w >= bounds.left && box.x <= bounds.right
            && box.y + box.h >= bounds.top && box.y <= bounds.bottom;
    }
}

window.Renderer = Renderer;
