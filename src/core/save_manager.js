/**
 * Island Adventure - Complete IndexedDB Save, Load, Validation, Multi-Slot & Auto-Save System
 * -------------------------------------------------------------------------------------------
 * Responsibilities:
 *  - SaveStorageIDB: Async IndexedDB persistence (with safe localStorage fallback)
 *  - SaveSerializer: Captures & restores full Player, World, Building, Entity, Crafting & Processing state
 *  - SaveValidator: Schema validation, corruption detection & v1 -> v2 migration
 *  - SaveSlotManager: Multi-slot CRUD (Create, Save, Overwrite, Load, Rename, Duplicate, Delete, AutoSave)
 */

const SAVE_SCHEMA_VERSION = 2;
const SAVE_DB_NAME = 'IslandAdventureSavesDB';
const SAVE_DB_STORE = 'save_slots';
const AUTOSAVE_SLOT_ID = 'autosave';

const SaveStorageIDB = {
    _dbPromise: null,

    _open() {
        if (this._dbPromise) return this._dbPromise;
        this._dbPromise = new Promise((resolve) => {
            if (typeof indexedDB === 'undefined') {
                resolve(null);
                return;
            }
            try {
                const req = indexedDB.open(SAVE_DB_NAME, 1);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(SAVE_DB_STORE)) {
                        db.createObjectStore(SAVE_DB_STORE, { keyPath: 'slotId' });
                    }
                };
                req.onsuccess = (e) => resolve(e.target.result);
                req.onerror = () => resolve(null);
            } catch (err) {
                console.warn('[SaveStorageIDB] IndexedDB unavailable, using fallback:', err);
                resolve(null);
            }
        });
        return this._dbPromise;
    },

    async put(record) {
        const db = await this._open();
        if (db) {
            return new Promise((resolve, reject) => {
                try {
                    const tx = db.transaction(SAVE_DB_STORE, 'readwrite');
                    tx.objectStore(SAVE_DB_STORE).put(record);
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = (e) => reject(e.target.error || new Error('IDB put failed'));
                } catch (err) {
                    reject(err);
                }
            });
        }
        localStorage.setItem(`ia_slot_${record.slotId}`, JSON.stringify(record));
        return true;
    },

    async get(slotId) {
        const db = await this._open();
        if (db) {
            return new Promise((resolve) => {
                try {
                    const tx = db.transaction(SAVE_DB_STORE, 'readonly');
                    const req = tx.objectStore(SAVE_DB_STORE).get(slotId);
                    req.onsuccess = () => resolve(req.result || null);
                    req.onerror = () => resolve(null);
                } catch (err) {
                    resolve(null);
                }
            });
        }
        try {
            const raw = localStorage.getItem(`ia_slot_${slotId}`);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    },

    async getAll() {
        const db = await this._open();
        if (db) {
            return new Promise((resolve) => {
                try {
                    const tx = db.transaction(SAVE_DB_STORE, 'readonly');
                    const req = tx.objectStore(SAVE_DB_STORE).getAll();
                    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
                    req.onerror = () => resolve([]);
                } catch (err) {
                    resolve([]);
                }
            });
        }
        const list = [];
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.startsWith('ia_slot_')) {
                    const rec = JSON.parse(localStorage.getItem(k));
                    if (rec && rec.slotId) list.push(rec);
                }
            }
        } catch (e) { /* ignore */ }
        return list;
    },

    async remove(slotId) {
        const db = await this._open();
        if (db) {
            return new Promise((resolve) => {
                try {
                    const tx = db.transaction(SAVE_DB_STORE, 'readwrite');
                    tx.objectStore(SAVE_DB_STORE).delete(slotId);
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = () => resolve(false);
                } catch (err) {
                    resolve(false);
                }
            });
        }
        try { localStorage.removeItem(`ia_slot_${slotId}`); } catch (e) { /* ignore */ }
        return true;
    }
};

const SaveValidator = {
    validateAndMigrate(record) {
        if (!record || typeof record !== 'object') {
            return { ok: false, error: 'Dữ liệu bản lưu trống hoặc bị hỏng.' };
        }
        // Migrate legacy v1 localStorage format if needed
        if (!record.version || record.version < 2) {
            const p = record.player || record;
            const migrated = {
                slotId: record.slotId || 'legacy_slot',
                name: record.name || 'Bản Lưu Cũ (v1)',
                worldName: `Đảo #${record.seed || 1337}`,
                version: SAVE_SCHEMA_VERSION,
                savedAt: record.savedAt || Date.now(),
                survivalTimeSec: record.survivalTimeSec || 0,
                preview: record.preview || '',
                player: {
                    charId: p.charId || 1,
                    x: Number.isFinite(p.x) ? p.x : 0,
                    y: Number.isFinite(p.y) ? p.y : 0,
                    dir4: p.dir4 || 'down',
                    facing: p.facing || 1,
                    hp: Number.isFinite(p.hp) ? p.hp : 100,
                    maxHp: Number.isFinite(p.maxHp) ? p.maxHp : 100,
                    stamina: Number.isFinite(p.stamina) ? p.stamina : 100,
                    maxStamina: Number.isFinite(p.maxStamina) ? p.maxStamina : 100,
                    hunger: Number.isFinite(p.hunger) ? p.hunger : 100,
                    maxHunger: Number.isFinite(p.maxHunger) ? p.maxHunger : 100,
                    level: p.level || 1,
                    exp: p.exp || 0,
                    expToNext: p.expToNext || 50,
                    skills: p.skills || {},
                    hotbar: Array.isArray(p.hotbar) ? p.hotbar : new Array(8).fill(null),
                    selectedSlot: p.selectedSlot || 0,
                    offhandItem: p.offhandItem || null,
                    clothing: p.clothing || { head: null, body: null },
                    inventory: Array.isArray(p.inventory) ? p.inventory : new Array(16).fill(null),
                    baseCarryCapacity: p.baseCarryCapacity || 30,
                    carryCapacityBonus: p.carryCapacityBonus || 0
                },
                world: {
                    seed: Number.isFinite(record.seed) ? record.seed : 1337,
                    timeOfDay: Number.isFinite(record.timeOfDay) ? record.timeOfDay : 0.35,
                    weather: record.weather || 'clear',
                    weatherTimer: Number.isFinite(record.weatherTimer) ? record.weatherTimer : 60,
                    modifiedTiles: Array.isArray(record.modifiedTiles) ? record.modifiedTiles : [],
                    removedObjects: Array.isArray(record.removedObjects) ? record.removedObjects : [],
                    vineStates: Array.isArray(record.vineStates) ? record.vineStates : [],
                    berryStates: Array.isArray(record.berryStates) ? record.berryStates : [],
                    droppedItems: Array.isArray(record.droppedItems) ? record.droppedItems : [],
                    monsters: []
                },
                temperature: record.temperature || null,
                workspaceSession: record.workspaceSession || null
            };
            return { ok: true, data: migrated };
        }

        if (!record.player || !record.world || !Number.isFinite(record.player.x) || !Number.isFinite(record.player.y)) {
            return { ok: false, error: 'Tệp lưu thiếu dữ liệu nhân vật hoặc thế giới hợp lệ.' };
        }
        if (!Array.isArray(record.player.hotbar) || !Array.isArray(record.player.inventory)) {
            return { ok: false, error: 'Dữ liệu túi đồ trong tệp lưu bị lỗi.' };
        }
        return { ok: true, data: record };
    }
};

const SaveSerializer = {
    capturePreview(canvas) {
        if (!canvas || !canvas.width || !canvas.height) return '';
        try {
            const thumb = document.createElement('canvas');
            thumb.width = 160;
            thumb.height = 100;
            const ctx = thumb.getContext('2d');
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, thumb.width, thumb.height);
            return thumb.toDataURL('image/jpeg', 0.65);
        } catch (e) {
            return '';
        }
    },

    serialize(game, slotId, name) {
        const p = game.player;
        const w = game.world;
        const mods = [];
        if (w && w.modifiedTiles) {
            for (const [key, val] of w.modifiedTiles.entries()) mods.push({ key, val });
        }
        const vines = [];
        if (w && w.vineStates) {
            for (const [key, val] of w.vineStates.entries()) {
                if (val && val.harvestedCount > 0) vines.push({ key, val });
            }
        }
        const berries = [];
        if (w && w.berryStates) {
            for (const [key, val] of w.berryStates.entries()) {
                if (val && val.state !== 'Ripe') berries.push({ key, val });
            }
        }
        const monsters = Array.isArray(game.monsters)
            ? game.monsters
                .filter(m => m && !m.isDead)
                .map(m => ({
                    creatureType: m.creatureType || 'rabbit',
                    x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp,
                    homeX: m.homeX, homeY: m.homeY,
                    state: m.state || 'idle'
                }))
            : [];

        const tx = Math.floor((p.x || 0) / TILE_SIZE);
        const ty = Math.floor((p.y || 0) / TILE_SIZE);

        return {
            slotId,
            name: name || (slotId === AUTOSAVE_SLOT_ID ? 'Tự Động Lưu' : `Bản Lưu ${slotId}`),
            worldName: `Đảo #${w.seed || 1337}`,
            version: SAVE_SCHEMA_VERSION,
            savedAt: Date.now(),
            survivalTimeSec: Math.floor(game.survivalTimeSec || 0),
            posText: `(${tx}, ${ty})`,
            preview: this.capturePreview(game.canvas),
            player: {
                charId: p.charId || 1,
                x: p.x, y: p.y,
                dir4: p.dir4 || 'down',
                facing: p.facing || 1,
                visualZ: p.visualZ,
                hp: p.hp, maxHp: p.maxHp,
                stamina: p.stamina, maxStamina: p.maxStamina,
                hunger: p.hunger, maxHunger: p.maxHunger,
                level: p.level, exp: p.exp, expToNext: p.expToNext,
                skills: JSON.parse(JSON.stringify(p.skills || {})),
                hotbar: JSON.parse(JSON.stringify(p.hotbar || [])),
                selectedSlot: p.selectedSlot || 0,
                offhandItem: p.offhandItem ? JSON.parse(JSON.stringify(p.offhandItem)) : null,
                clothing: JSON.parse(JSON.stringify(p.clothing || { head: null, body: null })),
                inventory: JSON.parse(JSON.stringify(p.inventory || [])),
                baseCarryCapacity: p.baseCarryCapacity || 30,
                carryCapacityBonus: p.carryCapacityBonus || 0
            },
            world: {
                seed: w.seed || 1337,
                timeOfDay: game.timeOfDay || 0.35,
                weather: game.weather || 'clear',
                weatherTimer: game.weatherTimer || 60,
                modifiedTiles: mods,
                removedObjects: w && w.removedObjects ? [...w.removedObjects] : [],
                vineStates: vines,
                berryStates: berries,
                droppedItems: (w && Array.isArray(w.droppedItems))
                    ? w.droppedItems.map(d => ({
                        id: d.id, count: d.count, x: d.x, y: d.y,
                        placed: !!d.placed,
                        dryProgress: typeof d.dryProgress === 'number' ? d.dryProgress : 0,
                        moisture: typeof d.moisture === 'number' ? d.moisture : undefined,
                        durability: typeof d.durability === 'number' ? d.durability : undefined
                    }))
                    : [],
                monsters
            },
            temperature: game.temperatureSystem ? game.temperatureSystem.serialize() : null,
            healthSystem: game.healthSystem ? game.healthSystem.serialize() : null,
            weatherEffects: (game.weatherEffectsEngine && game.weatherEffectsEngine.serialize)
                ? game.weatherEffectsEngine.serialize()
                : (game.renderer?.weatherEngine?.serialize ? game.renderer.weatherEngine.serialize() : null),
            workspaceSession: (typeof CraftingWorkspace !== 'undefined' && CraftingWorkspace.serializeSession)
                ? CraftingWorkspace.serializeSession() : null
        };
    }
};

const SaveSlotManager = {
    _saving: false,

    async migrateLegacyLocalStorageIfNeeded() {
        const existing = await SaveStorageIDB.getAll();
        if (existing.length > 0) return;
        try {
            const raw = localStorage.getItem('island_adventure_save');
            if (!raw) return;
            const legacy = JSON.parse(raw);
            const modsRaw = localStorage.getItem('island_adventure_world_mods');
            const remRaw = localStorage.getItem('island_adventure_removed_objs');
            const vineRaw = localStorage.getItem('island_adventure_vine_states');
            const berryRaw = localStorage.getItem('island_adventure_berry_states');
            legacy.modifiedTiles = modsRaw ? JSON.parse(modsRaw) : [];
            legacy.removedObjects = remRaw ? JSON.parse(remRaw) : [];
            legacy.vineStates = vineRaw ? JSON.parse(vineRaw) : [];
            legacy.berryStates = berryRaw ? JSON.parse(berryRaw) : [];
            legacy.slotId = 'slot_1';
            legacy.name = 'Bản Lưu Cũ';
            const check = SaveValidator.validateAndMigrate(legacy);
            if (check.ok) await SaveStorageIDB.put(check.data);
        } catch (e) {
            console.warn('[SaveSlotManager] Legacy migration skipped:', e);
        }
    },

    async listSlots() {
        await this.migrateLegacyLocalStorageIfNeeded();
        const all = await SaveStorageIDB.getAll();
        return all.sort((a, b) => {
            if (a.slotId === AUTOSAVE_SLOT_ID) return -1;
            if (b.slotId === AUTOSAVE_SLOT_ID) return 1;
            return (b.savedAt || 0) - (a.savedAt || 0);
        });
    },

    async getLatestSlot() {
        const list = await this.listSlots();
        if (!list.length) return null;
        return list.reduce((best, cur) => ((cur.savedAt || 0) > (best.savedAt || 0) ? cur : best), list[0]);
    },

    async saveSlot(game, slotId, customName = null) {
        if (!game || !game.player || !game.world) return { ok: false, error: 'Chưa có thế giới đang chơi.' };
        if (this._saving) return { ok: false, error: 'Đang thực hiện một tiến trình lưu khác.' };
        this._saving = true;
        try {
            const prev = await SaveStorageIDB.get(slotId);
            const finalName = customName || prev?.name || (slotId === AUTOSAVE_SLOT_ID ? 'Tự Động Lưu' : `Bản Lưu ${new Date().toLocaleTimeString('vi-VN')}`);
            const payload = SaveSerializer.serialize(game, slotId, finalName);
            const check = SaveValidator.validateAndMigrate(payload);
            if (!check.ok) return { ok: false, error: check.error };
            await SaveStorageIDB.put(check.data);
            return { ok: true, record: check.data };
        } catch (err) {
            console.error('[SaveSlotManager] Save failed:', err);
            return { ok: false, error: 'Không thể ghi dữ liệu lưu (bộ nhớ trình duyệt đầy hoặc bị chặn).' };
        } finally {
            this._saving = false;
        }
    },

    async createNewSlot(game, name) {
        const slotId = `slot_${Date.now()}`;
        return this.saveSlot(game, slotId, name || `Đảo #${game.world?.seed || 1337}`);
    },

    async renameSlot(slotId, newName) {
        const rec = await SaveStorageIDB.get(slotId);
        if (!rec) return { ok: false, error: 'Không tìm thấy bản lưu.' };
        rec.name = String(newName || '').trim() || rec.name;
        await SaveStorageIDB.put(rec);
        return { ok: true, record: rec };
    },

    async duplicateSlot(slotId) {
        const rec = await SaveStorageIDB.get(slotId);
        if (!rec) return { ok: false, error: 'Không tìm thấy bản lưu.' };
        const copy = JSON.parse(JSON.stringify(rec));
        copy.slotId = `slot_${Date.now()}`;
        copy.name = `${rec.name} (Bản sao)`;
        copy.savedAt = Date.now();
        await SaveStorageIDB.put(copy);
        return { ok: true, record: copy };
    },

    async deleteSlot(slotId) {
        await SaveStorageIDB.remove(slotId);
        return { ok: true };
    },

    async loadSlot(game, slotId) {
        const raw = await SaveStorageIDB.get(slotId);
        const check = SaveValidator.validateAndMigrate(raw);
        if (!check.ok) return { ok: false, error: check.error };

        const data = check.data;
        const pData = data.player;
        const wData = data.world;

        // Reset clean state to prevent any entity/item duplication
        if (typeof RockCraftingUI !== 'undefined') RockCraftingUI.close();
        if (typeof SharpStoneUI !== 'undefined') SharpStoneUI.close?.();
        if (typeof SurvivalStationsUI !== 'undefined') SurvivalStationsUI.close?.();
        if (typeof CraftingWorkspaceUI !== 'undefined') CraftingWorkspaceUI.close?.();

        game.world = new World(wData.seed || 1337);
        game.world.modifiedTiles.clear();
        game.world.removedObjects.clear();
        if (game.world.vineStates) game.world.vineStates.clear();
        if (game.world.berryStates) game.world.berryStates.clear();

        (wData.modifiedTiles || []).forEach(m => { if (m && m.key) game.world.modifiedTiles.set(m.key, m.val); });
        (wData.removedObjects || []).forEach(k => game.world.removedObjects.add(k));
        (wData.vineStates || []).forEach(v => { if (v && v.key && v.val) game.world.vineStates.set(v.key, v.val); });
        (wData.berryStates || []).forEach(b => { if (b && b.key && b.val) game.world.berryStates.set(b.key, b.val); });

        game.world.droppedItems = (wData.droppedItems || [])
            .filter(d => d && d.id && ITEMS[d.id] && d.count > 0)
            .map(d => ({
                id: d.id, count: d.count, x: d.x, y: d.y,
                vx: 0, vy: 0, life: 1, pickupDelay: 0,
                placed: !!d.placed,
                dryProgress: typeof d.dryProgress === 'number' ? d.dryProgress : 0,
                moisture: typeof d.moisture === 'number' ? d.moisture : ITEMS[d.id]?.moisture,
                durability: typeof d.durability === 'number' ? d.durability : undefined
            }));

        game.player = new Player(pData.charId || 1, pData.x || 0, pData.y || 0);
        game.player.dir4 = pData.dir4 || 'down';
        game.player.facing = pData.facing || 1;
        game.player.visualZ = typeof pData.visualZ === 'number' ? pData.visualZ : null;
        game.player.hp = pData.hp;
        game.player.maxHp = pData.maxHp || 100;
        game.player.stamina = pData.stamina;
        game.player.maxStamina = pData.maxStamina || 100;
        game.player.hunger = pData.hunger;
        game.player.maxHunger = pData.maxHunger || 100;
        game.player.level = pData.level || 1;
        game.player.exp = pData.exp || 0;
        game.player.expToNext = pData.expToNext || 50;
        game.player.skills = pData.skills || {};
        game.player.hotbar = Array.isArray(pData.hotbar) ? pData.hotbar : new Array(8).fill(null);
        game.player.selectedSlot = pData.selectedSlot || 0;
        game.player.offhandItem = pData.offhandItem || null;
        game.player.clothing = pData.clothing || { head: null, body: null };
        game.player.inventory = Array.isArray(pData.inventory) ? pData.inventory : new Array(16).fill(null);
        while (game.player.inventory.length < 16) game.player.inventory.push(null);

        const defCap = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.weight?.baseCarryCapacity) || 30.0;
        game.player.baseCarryCapacity = (typeof pData.baseCarryCapacity === 'number' && pData.baseCarryCapacity > 0)
            ? pData.baseCarryCapacity : defCap;
        game.player.carryCapacityBonus = typeof pData.carryCapacityBonus === 'number' ? pData.carryCapacityBonus : 0;

        if (typeof ProjectileSystem !== 'undefined' && ProjectileSystem.ensureThrowingSkill) {
            ProjectileSystem.ensureThrowingSkill(game.player);
        }
        if (typeof SurvivalRealism !== 'undefined' && SurvivalRealism.ensureFireSkill) {
            SurvivalRealism.ensureFireSkill(game.player);
        }
        if (typeof ToolMaintenance !== 'undefined' && ToolMaintenance.migratePlayerTools) {
            ToolMaintenance.migratePlayerTools(game.player);
        }

        game.inventoryManager = new InventoryManager(game.player, game.world);
        game.timeOfDay = typeof wData.timeOfDay === 'number' ? wData.timeOfDay : 0.35;
        game.weather = wData.weather || 'clear';
        game.weatherTimer = typeof wData.weatherTimer === 'number' ? wData.weatherTimer : 60;
        game.survivalTimeSec = data.survivalTimeSec || 0;

        if (game.temperatureSystem && data.temperature) {
            game.temperatureSystem.deserialize(data.temperature);
        }
        if (game.healthSystem) {
            game.healthSystem.reset();
            if (data.healthSystem) game.healthSystem.deserialize(data.healthSystem);
        }
        const weatherEng = game.weatherEffectsEngine || game.renderer?.weatherEngine;
        if (weatherEng) {
            if (data.weatherEffects && weatherEng.deserialize) {
                weatherEng.deserialize(data.weatherEffects);
            } else if (game.temperatureSystem && weatherEng.snapToWeather) {
                weatherEng.snapToWeather(game.temperatureSystem.weatherId, game.temperatureSystem.weatherIntensity);
            }
        }
        if (typeof CraftingWorkspace !== 'undefined' && CraftingWorkspace.deserializeSession && data.workspaceSession) {
            CraftingWorkspace.deserializeSession(data.workspaceSession, game);
        }

        // Restore live monsters cleanly without duplicates
        game.monsters = [];
        game.syncedMonsterRefs = new WeakSet();
        game.particles = [];
        game.floatingTexts = [];
        if (game.waterInteraction && game.waterInteraction.reset) {
            game.waterInteraction.reset();
        }
        if (Array.isArray(wData.monsters)) {
            wData.monsters.forEach(m => {
                if (!m || !m.creatureType) return;
                const inst = new Monster(m.creatureType, m.x, m.y);
                if (typeof m.hp === 'number') inst.hp = m.hp;
                if (typeof m.maxHp === 'number') inst.maxHp = m.maxHp;
                if (typeof m.homeX === 'number') inst.homeX = m.homeX;
                if (typeof m.homeY === 'number') inst.homeY = m.homeY;
                if (m.state) inst.state = m.state;
                game.monsters.push(inst);
            });
        }

        game.activeSaveSlotId = data.slotId;
        game.renderer.camX = game.player.x;
        game.renderer.camY = game.player.y;
        game.world.update(game.player.x, game.player.y, 0.016, game);
        game.uiPack?.renderHotbar(game);
        game.uiPack?.syncHUD(game);
        return { ok: true, record: data };
    }
};

window.SAVE_SCHEMA_VERSION = SAVE_SCHEMA_VERSION;
window.AUTOSAVE_SLOT_ID = AUTOSAVE_SLOT_ID;
window.SaveStorageIDB = SaveStorageIDB;
window.SaveValidator = SaveValidator;
window.SaveSerializer = SaveSerializer;
window.SaveSlotManager = SaveSlotManager;

extendClass(Game, class {
    async saveGame(slotId = null, name = null, silent = false) {
        const targetSlot = slotId || AUTOSAVE_SLOT_ID;
        const res = await SaveSlotManager.saveSlot(this, targetSlot, name);
        if (!silent && typeof MenuSaveUI !== 'undefined' && MenuSaveUI.showToast) {
            if (res.ok) {
                MenuSaveUI.showToast(targetSlot === AUTOSAVE_SLOT_ID ? 'Đã tự động lưu' : `Đã lưu: ${res.record.name}`, 'success');
            } else {
                MenuSaveUI.showToast(res.error || 'Lưu game thất bại!', 'error');
            }
        }
        return res;
    }

    async loadGame(slotId = null) {
        let target = slotId;
        if (!target) {
            const latest = await SaveSlotManager.getLatestSlot();
            if (!latest) return { ok: false, error: 'Không có bản lưu nào.' };
            target = latest.slotId;
        }
        const res = await SaveSlotManager.loadSlot(this, target);
        if (!res.ok && typeof MenuSaveUI !== 'undefined' && MenuSaveUI.showToast) {
            MenuSaveUI.showToast(res.error || 'Không thể tải bản lưu!', 'error');
        }
        return res;
    }
});
