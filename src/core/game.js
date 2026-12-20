/**
 * Island Adventure - Main Game Loop, Lifecycle & World/Monster Sync
 * (Extended by input.js, player_actions.js, modals_map.js, save_manager.js)
 */

class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.renderer = new Renderer(this.canvas);
        this.world = new World(1337);
        this.player = new Player(1, 0, 0);
        this.inventoryManager = new InventoryManager(this.player, this.world);
        this.temperatureSystem = (typeof TemperatureSystem !== 'undefined') ? new TemperatureSystem() : null;

        this.state = 'TITLE';
        this.timeOfDay = 0.35;
        this.weather = 'clear';
        this.weatherTimer = 60.0;

        this.monsters = [];
        this.syncedMonsterRefs = new WeakSet();
        this.particles = [];
        this.floatingTexts = [];
        this.waterInteraction = (typeof WaterInteractionSystem !== 'undefined') ? new WaterInteractionSystem() : null;
        this.healthSystem = (typeof HealthNutritionSystem !== 'undefined') ? new HealthNutritionSystem() : null;

        this.keys = {};
        this.mouse = {
            x: 0, y: 0, worldX: 0, worldY: 0,
            left: false, right: false, downX: 0, downY: 0
        };

        // Tham chiếu modal DOM
        this.craftingModal = document.getElementById('craftingModal');
        this.chestModal = document.getElementById('chestModal');
        this.pauseModal = document.getElementById('pauseModal');
        this.charSelectModal = document.getElementById('charSelectModal');
        this.gameOverModal = document.getElementById('gameOverModal');
        this.worldMapModal = document.getElementById('worldMapModal');

        this.lastTime = performance.now();
        this.saveTimer = 60.0;
        this.survivalTimeSec = 0;
        this.activeSaveSlotId = null;
        this.selectedModalSlot = null;
        this.debugHitbox = false;
        this.profilerEnabled = new URLSearchParams(window.location.search).has('profile');
        this.profiler = { frames: 0, spikes: 0, maxFrame: 0, maxUpdate: 0, maxRender: 0, lastLog: 0 };

        // Ô / vật thể đang được trỏ tới (dùng cho khung hover + tương tác ngữ cảnh)
        this.hover = null;
        this.hoveredBigRock = null;
        this._holdTimer = 0;

        this.initInput();
        this.initWindow();
        this.uiPack = new UIPackController(this);
    }

    async start() {
        this.state = 'LOADING';
        const loadingBar = document.getElementById('loadingProgress');
        const loadingText = document.getElementById('loadingText');

        await this.renderer.loadAssets((progress) => {
            if (loadingBar) loadingBar.style.width = `${Math.floor(progress * 100)}%`;
            if (loadingText) loadingText.textContent = `Đang tải tài nguyên đảo... ${Math.floor(progress * 100)}%`;
        });

        const loadingOverlay = document.getElementById('loadingOverlay');
        if (loadingOverlay) loadingOverlay.style.display = 'none';

        const latestSave = (typeof SaveSlotManager !== 'undefined') ? await SaveSlotManager.getLatestSlot() : null;
        const hasSave = Boolean(latestSave || localStorage.getItem('island_adventure_save'));
        if (hasSave) {
            const btn = document.getElementById('btnContinue');
            if (btn) btn.style.display = 'inline-block';
            const uiBtn = document.getElementById('uiBtnContinue');
            if (uiBtn) uiBtn.style.display = 'block';
        }

        this.state = 'TITLE';
        const title = document.getElementById('titleScreen');
        if (title) title.style.display = 'flex';

        requestAnimationFrame((t) => this.loop(t));
    }

    resetInputState() {
        if (this.keys) {
            for (const k of Object.keys(this.keys)) delete this.keys[k];
        }
        if (this.mouse) {
            this.mouse.left = false;
            this.mouse.right = false;
        }
        if (this.player) {
            this.player.vx = 0;
            this.player.vy = 0;
            this.player.isMoving = false;
            this.player.shieldRaised = false;
        }
    }

    /** Kiểm tra một object trên bản đồ có phải là bàn gọt hay không */
    isBigRockObject(obj) {
        if (typeof getKnapStationForObject === 'function') {
            return Boolean(getKnapStationForObject(obj));
        }
        return Boolean(obj && obj.type === 'rock');
    }

    /** Lấy tọa độ tâm thế giới của object */
    getObjectCenter(obj) {
        if (this.world && this.world.getObjectBox) {
            const box = this.world.getObjectBox(obj);
            return { x: box.x + box.w / 2, y: box.y + box.h / 2, box };
        }
        const x = (obj.wx !== undefined ? obj.wx * TILE_SIZE + TILE_SIZE / 2 : obj.x) || 0;
        const y = (obj.wy !== undefined ? obj.wy * TILE_SIZE + TILE_SIZE / 2 : obj.y) || 0;
        return { x, y, box: { x: x - 16, y: y - 16, w: 32, h: 32 } };
    }

    async newGame(charId = 1) {
        this.world = new World(Math.floor(Math.random() * 99999));
        this.player = new Player(charId, 0, 0);
        this.inventoryManager = new InventoryManager(this.player, this.world);
        if (this.temperatureSystem) this.temperatureSystem.reset();
        this.monsters = [];
        this.syncedMonsterRefs = new WeakSet();
        this.particles = [];
        this.floatingTexts = [];
        if (this.waterInteraction && this.waterInteraction.reset) this.waterInteraction.reset();
        if (this.healthSystem && this.healthSystem.reset) this.healthSystem.reset();
        this.timeOfDay = 0.35;
        this.survivalTimeSec = 0;
        this.activeSaveSlotId = null;
        if (typeof RockCraftingUI !== 'undefined') RockCraftingUI.close();

        this.findSafeSpawn();

        const title = document.getElementById('titleScreen');
        if (title) title.style.display = 'none';
        if (this.charSelectModal) this.charSelectModal.style.display = 'none';
        if (this.gameOverModal) this.gameOverModal.style.display = 'none';

        this.state = 'PLAYING';
        this.uiPack?.setTitleVisible(false);
        this.uiPack?.syncHUD(this);
        soundEngine.init();
        soundEngine.startMusic('day');
        this.saveGame(AUTOSAVE_SLOT_ID, 'Tự Động Lưu', true);
    }

    async continueGame(slotId = null) {
        const res = await this.loadGame(slotId);
        if (!res || !res.ok) return false;
        if (this.player.x === 0 && this.player.y === 0) {
            this.findSafeSpawn();
        }
        if (typeof RockCraftingUI !== 'undefined') RockCraftingUI.close();
        const title = document.getElementById('titleScreen');
        if (title) title.style.display = 'none';
        this.uiPack?.setTitleVisible?.(false);
        this.state = 'PLAYING';
        this.uiPack?.syncHUD?.(this);
        soundEngine.init();
        soundEngine.startMusic(this.timeOfDay > 0.75 || this.timeOfDay < 0.2 ? 'night' : 'day');
        return true;
    }

    findSafeSpawn() {
        for (let cy = -1; cy <= 1; cy++) {
            for (let cx = -1; cx <= 1; cx++) this.world.getChunk(cx, cy);
        }

        for (let r = 1; r < 35; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    const elev = this.world.generator.getElevation(dx, dy);
                    if (elev > 0.15 && elev < 0.6) {
                        const obj = this.world.getObjectAt(dx, dy);
                        if (!obj && !this.world.isSolid(dx, dy)) {
                            this.player.x = dx * TILE_SIZE + 8;
                            this.player.y = dy * TILE_SIZE + 8;
                            for (let sy = -1; sy <= 1; sy++) {
                                for (let sx = -1; sx <= 1; sx++) {
                                    this.world.removeObjectAt(dx + sx, dy + sy);
                                }
                            }
                            return;
                        }
                    }
                }
            }
        }

        this.player.x = 24;
        this.player.y = 24;
        for (let sy = -1; sy <= 1; sy++) {
            for (let sx = -1; sx <= 1; sx++) {
                this.world.removeObjectAt(Math.floor(24 / TILE_SIZE) + sx, Math.floor(24 / TILE_SIZE) + sy);
            }
        }
    }

    initWindow() {
        const resize = () => this.renderer.resize(window.innerWidth, window.innerHeight);
        window.addEventListener('resize', resize);
        resize();
    }

    addFloatingText(x, y, text, color, size) {
        this.floatingTexts.push(new FloatingText(x, y, text, color, size));
    }

    shakeScreen(duration, intensity) {
        this.renderer.shake(duration, intensity);
    }

    toggleCrafting() {
        if (this.uiPack) this.uiPack.toggleModal();
    }

    togglePause() {
        if (this.state === 'PLAYING') {
            this.state = 'PAUSED';
            if (this.pauseModal) this.pauseModal.style.display = 'flex';
        } else if (this.state === 'PAUSED') {
            this.state = 'PLAYING';
            if (this.pauseModal) this.pauseModal.style.display = 'none';
        }
    }

    /** Khung nhỏ giữa mép trên màn hình: tên tile mà chuột đang trỏ vào. */
    updateTileInfo() {
        const el = this._tileInfoEl || (this._tileInfoEl = document.getElementById('tileInfo'));
        if (!el) return;
        const m = this.mouse;
        const visible = this.state === 'PLAYING' && this.world && m && m.moved
            && Number.isFinite(m.worldX) && Number.isFinite(m.worldY)
            && m.x >= 0 && m.y >= 0 && m.x <= this.canvas.width && m.y <= this.canvas.height;
        if (!visible) {
            if (this._tileInfoKey !== null) { el.style.display = 'none'; this._tileInfoKey = null; }
            return;
        }
        const tx = Math.floor(m.worldX / TILE_SIZE);
        const ty = Math.floor(m.worldY / TILE_SIZE);
        const info = this.world.describeTileAt(tx, ty);
        if (!info) {
            if (this._tileInfoKey !== null) { el.style.display = 'none'; this._tileInfoKey = null; }
            return;
        }
        const key = `${info.name}|${tx}|${ty}|${info.z}`;
        if (key === this._tileInfoKey) return;
        this._tileInfoKey = key;
        el.querySelector('.tile-info-name').textContent = info.name;
        el.querySelector('.tile-info-pos').textContent = `(${tx}, ${ty})`;
        el.style.display = 'flex';
    }

    /** Vẽ gợi ý [F] khi trỏ vào Đá lớn và vẽ bàn gọt đá tách biệt */
    renderRockCraftingOverlay() {
        if (this.state !== 'PLAYING' || typeof RockCraftingUI === 'undefined') return;
        const ctx = this.renderer.ctx || this.canvas.getContext('2d');
        if (!ctx) return;

        // Vẽ gợi ý tương tác khi trỏ chuột vào đá lớn trong tầm
        if (this.hoveredBigRock && !RockCraftingUI.isOpen) {
            const { x: worldX, box } = this.getObjectCenter(this.hoveredBigRock);
            const rBasis = this.renderer.getViewBasis ? this.renderer.getViewBasis() : { ux: 0, uy: -1 };
            const rElevOff = this.renderer.getElevationPixelOffset
                ? this.renderer.getElevationPixelOffset(this.world, this.hoveredBigRock.wx, this.hoveredBigRock.wy, rBasis)
                : { ox: 0, oy: 0 };
            const baseScr = this.renderer.worldToScreen
                ? this.renderer.worldToScreen(worldX + rElevOff.ox, box.y + box.h + rElevOff.oy, this.canvas.width, this.canvas.height)
                : {
                    x: (worldX + rElevOff.ox - this.renderer.camX) * this.renderer.scale + this.canvas.width / 2,
                    y: (box.y + box.h + rElevOff.oy - this.renderer.camY) * this.renderer.scale + this.canvas.height / 2
                };
            const screenX = baseScr.x;
            const screenY = baseScr.y - box.h * this.renderer.scale - 12;

            ctx.save();
            ctx.font = 'bold 13px sans-serif';
            const label = 'F';
            const textW = ctx.measureText(label).width;

            ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
            ctx.fillRect(screenX - textW / 2 - 8, screenY - 16, textW + 16, 22);

            ctx.fillStyle = '#ffd166';
            ctx.textAlign = 'center';
            ctx.fillText(label, screenX, screenY);
            ctx.restore();
        }

        // Vẽ cửa sổ gọt đá lớn
        if (RockCraftingUI.isOpen) {
            RockCraftingUI.render(ctx, this.canvas.width, this.canvas.height, this);
        }
        if (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen) {
            SharpStoneUI.render(ctx, this.canvas.width, this.canvas.height, this);
        }
    }

    update(dt) {
        if (this.state !== 'PLAYING') return;

        this.survivalTimeSec = (this.survivalTimeSec || 0) + dt;
        this.timeOfDay = (this.timeOfDay + dt * 0.003) % 1.0;

        this.updateHoverTarget();

        // Tự đóng cửa sổ gọt đá nếu nhân vật bỏ đi xa hoặc viên đá không còn tồn tại
        if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen && RockCraftingUI.activeRock) {
            const rock = RockCraftingUI.activeRock;
            const stillExists = (rock.wx !== undefined && rock.wy !== undefined)
                ? this.world.getObjectAt(rock.wx, rock.wy) === rock
                : (rock.hp === undefined || rock.hp > 0);
            const { x: rx, y: ry } = this.getObjectCenter(rock);
            const dist = Math.hypot(this.player.x - rx, this.player.y - ry);

            if (!stillExists || dist > 110) {
                RockCraftingUI.close(this);
            } else {
                RockCraftingUI.update(dt, this);
            }
        }

        if (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen) {
            SharpStoneUI.update(dt, this);
        }
        if (typeof ProjectileSystem !== 'undefined') {
            ProjectileSystem.updateAim(this, dt);
        }
        // Chuột trái GIỮ = lặp lại hành động (đào / chặt / đặt / đánh) theo cooldown (không chạy khi đang ngắm ném/bắn)
        const rockUIOpen = (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen);
        const isChargingThrow = (typeof ProjectileSystem !== 'undefined' && ProjectileSystem.isAiming());
        if (this.mouse.left && !rockUIOpen && !isChargingThrow && this.player && this.player.state !== 'dead') {
            this._holdTimer += dt;
            if (this._holdTimer >= 0.1) {
                this._holdTimer = 0;
                this.handleActionClick({ repeat: true });
            }
        } else {
            this._holdTimer = 0;
        }

        if (this.temperatureSystem) {
            this.temperatureSystem.update(this, dt);
        } else {
            this.weatherTimer -= dt;
            if (this.weatherTimer <= 0) {
                this.weather = (this.weather === 'clear') ? 'rain' : 'clear';
                this.weatherTimer = this.weather === 'rain' ? 45.0 : 120.0;
            }
        }

        if (typeof SurvivalRealism !== 'undefined' && SurvivalRealism.update) {
            SurvivalRealism.update(this, dt);
        }

        const isNight = (this.timeOfDay > 0.75 || this.timeOfDay < 0.2);
        const boss = this.monsters.find(m => m.charId === 9);
        const nearBoss = boss && !boss.isDead && Math.hypot(this.player.x - boss.x, this.player.y - boss.y) < 320;

        if (nearBoss) soundEngine.startMusic('boss');
        else if (isNight) soundEngine.startMusic('night');
        else soundEngine.startMusic('day');

        this.player.update(this.mouse, this, dt);

        if (this.player && this.player.state === 'dead' && this.state === 'PLAYING') {
            this.state = 'GAME_OVER';
            this.resetInputState();
            if (typeof RockCraftingUI !== 'undefined') RockCraftingUI.close();
            this.uiPack?.syncHUD(this);
        }

        this.world.update(this.player.x, this.player.y, dt, this);
        this.syncMonsters();

        for (let i = this.monsters.length - 1; i >= 0; i--) {
            const m = this.monsters[i];
            m.update(this.player, this, dt);
            if (m.isDead && m.deathTimer > 1.2) this.monsters.splice(i, 1);
        }

        if (this.waterInteraction) {
            this.waterInteraction.update(this, dt);
        }
        if (this.healthSystem) {
            this.healthSystem.update(this, dt);
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            this.particles[i].update(dt);
            if (this.particles[i].life <= 0) this.particles.splice(i, 1);
        }

        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            this.floatingTexts[i].update(dt);
            if (this.floatingTexts[i].life <= 0) this.floatingTexts.splice(i, 1);
        }

        // Camera bám theo đúng vị trí hiển thị của nhân vật (tính cả độ cao visualZ khi leo dây leo / đứng trên núi)
        const pZ = (typeof this.player.visualZ === 'number' && Number.isFinite(this.player.visualZ))
            ? this.player.visualZ
            : (this.world && this.world.getTileZ
                ? Math.max(1, this.world.getTileZ(Math.floor(this.player.x / TILE_SIZE), Math.floor((this.player.y + 8) / TILE_SIZE)))
                : 1);
        const pElev = Math.max(0, pZ - 1);
        const camBasis = this.renderer.getViewBasis ? this.renderer.getViewBasis() : { ux: 0, uy: -1 };
        const camTargetX = this.player.x + camBasis.ux * pElev * TILE_SIZE;
        const camTargetY = this.player.y + camBasis.uy * pElev * TILE_SIZE;
        this.renderer.updateCamera(camTargetX, camTargetY, dt);

        const autoEnabled = this.uiPack?.settings?.autosaveEnabled !== false;
        const autoInterval = Math.max(15, Number(this.uiPack?.settings?.autosaveInterval) || 60);
        if (autoEnabled) {
            this.saveTimer -= dt;
            if (this.saveTimer <= 0) {
                this.saveTimer = autoInterval;
                this.saveGame(AUTOSAVE_SLOT_ID, 'Tự Động Lưu', false);
            }
        }
        this.uiPack?.syncHUD(this);
    }

    syncMonsters() {
        const maxDistance = CHUNK_SIZE * TILE_SIZE * 5;
        const px = this.player.x;
        const py = this.player.y;
        this.monsters = this.monsters.filter(monster =>
            monster.charId === 9 || Math.hypot(monster.x - px, monster.y - py) <= maxDistance
        );

        for (const chunkKey of this.world.activeChunks) {
            const chunk = this.world.chunks.get(chunkKey);
            if (!chunk || !chunk.entities) continue;

            chunk.entities.forEach(ent => {
                if (this.monsters.length < 40 && !this.syncedMonsterRefs.has(ent)) {
                    const monster = new Monster(ent.creatureType, ent.x, ent.y);
                    if (ent.homeX !== undefined && ent.homeY !== undefined) {
                        monster.homeX = ent.homeX;
                        monster.homeY = ent.homeY;
                    }
                    monster.spawnRef = ent;
                    this.monsters.push(monster);
                    this.syncedMonsterRefs.add(ent);
                }
            });
            chunk.entities = [];
        }
    }

    loop(currentTime) {
        const profiling = this.profilerEnabled;
        const frameStart = profiling ? performance.now() : 0;
        let dt = (currentTime - this.lastTime) / 1000;
        this.lastTime = currentTime;
        if (dt > 0.1) dt = 0.1;

        const updateStart = profiling ? performance.now() : 0;
        this.update(dt);
        const updateMs = profiling ? performance.now() - updateStart : 0;
        const streaming = this.world.lastStreamingStats;
        const renderStart = profiling ? performance.now() : 0;
        const renderDt = (this.state === 'PLAYING') ? dt : 0;
        this.renderer.render(this, renderDt);
        this.renderRockCraftingOverlay();
        const renderMs = profiling ? performance.now() - renderStart : 0;

        if (profiling) {
            const frameMs = performance.now() - frameStart;
            const p = this.profiler;
            p.frames++;
            p.maxFrame = Math.max(p.maxFrame, frameMs);
            p.maxUpdate = Math.max(p.maxUpdate, updateMs);
            p.maxRender = Math.max(p.maxRender, renderMs);
            if (frameMs > 33.3) p.spikes++;
            const now = performance.now();
            if (now - p.lastLog > 1000) {
                console.info('[Profiler]', {
                    frameMs: Number(frameMs.toFixed(2)),
                    updateMs: Number(updateMs.toFixed(2)),
                    renderMs: Number(renderMs.toFixed(2)),
                    spikes: p.spikes,
                    streaming
                });
                p.lastLog = now;
            }
        }

        this.updateTileInfo();

        requestAnimationFrame((t) => this.loop(t));
    }
}

window.Game = Game;
