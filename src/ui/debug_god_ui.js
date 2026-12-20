// ============================================================================
// DEBUG GOD MODE ("THÁNH VẬT") – SANDBOX TESTING SUITE
// Only loaded in debug.html (does NOT touch normal index.html gameplay).
// Toggle panel with [F9] or floating crown button.
// ============================================================================

const DebugGodMode = {
    enabled: true,
    panelOpen: true,
    activeTab: 'god', // 'god' | 'items' | 'world'
    speedMult: 2.0,
    unbreakableTools: true,
    oneHitHarvest: true,
    searchQuery: '',
    panelEl: null,
    toggleBtnEl: null,
    _baseSpeed: null,
    _origHarvest: null,
    _tickId: null,

    init() {
        if (this._tickId) return;
        this._createUI();
        this._hookShortcuts();
        this._hookOneHit();

        // Loop ~10 Hz to keep God Mode stats & hooks active once window.game starts
        this._tickId = setInterval(() => this._tick(), 100);
    },

    _getGame() {
        if (typeof game !== 'undefined' && game) return game;
        return typeof window !== 'undefined' ? (window.game || null) : null;
    },

    _hookShortcuts() {
        window.addEventListener('keydown', (e) => {
            if (e.code === 'F9') {
                e.preventDefault();
                this.panelOpen = !this.panelOpen;
                this._syncVisibility();
            }
        });
    },

    _hookOneHit() {
        if (typeof Player !== 'undefined' && Player.prototype && !this._origHarvest) {
            const self = this;
            this._origHarvest = Player.prototype.harvestObject;
            Player.prototype.harvestObject = function (obj, game) {
                if (self.enabled && self.oneHitHarvest && obj && obj.type !== 'berry_bush' && obj.type !== 'tree_stump') {
                    obj.hp = 0.01;
                }
                return self._origHarvest.call(this, obj, game);
            };
        }
    },

    _tick() {
        const game = this._getGame();
        if (!game || !game.player) return;
        const p = game.player;

        if (this._baseSpeed === null && typeof p.speed === 'number' && p.speed > 0) {
            this._baseSpeed = p.speed;
        }

        if (this.enabled) {
            // Bất tử & vô hạn chỉ số
            p.maxHp = 9999;
            p.hp = 9999;
            p.maxStamina = 9999;
            p.stamina = 9999;
            p.hunger = 100;
            p.carryCapacityBonus = 9970; // Tổng sức chịu tải = 10,000 kg
            p.speed = (this._baseSpeed || 100) * this.speedMult;

            // Khóa thân nhiệt lý tưởng 37.0°C & không bị ướt
            if (game.temperatureSystem) {
                game.temperatureSystem.bodyTemp = 37.0;
                game.temperatureSystem.wetness = 0;
            }

            // Công cụ bất hoại (nếu bật)
            if (this.unbreakableTools) {
                const slots = [...(p.hotbar || []), ...(p.inventory || [])];
                for (let i = 0; i < slots.length; i++) {
                    const s = slots[i];
                    if (!s || !s.id) continue;
                    const def = ITEMS[s.id];
                    if (!def || typeof def.durability !== 'number') continue;
                    if (s.parts) {
                        let dirty = false;
                        for (const part of Object.values(s.parts)) {
                            if (part.durability < part.maxDurability) {
                                part.durability = part.maxDurability;
                                part.isBroken = false;
                                dirty = true;
                            }
                        }
                        if (dirty && typeof ToolMaintenance !== 'undefined') ToolMaintenance.syncDerivedStats(s);
                    } else if (s.durability < def.durability) {
                        s.durability = def.durability;
                        s.isBroken = false;
                    }
                }
            }
        } else {
            // Khôi phục tốc độ & sức chịu tải bình thường khi tắt God Mode
            if (this._baseSpeed) p.speed = this._baseSpeed;
            if (p.carryCapacityBonus === 9970) p.carryCapacityBonus = 0;
            if (p.maxHp === 9999) { p.maxHp = 100; p.hp = Math.min(100, p.hp); }
            if (p.maxStamina === 9999) { p.maxStamina = 100; p.stamina = Math.min(100, p.stamina); }
        }
    },

    _createUI() {
        // Floating toggle button
        const btn = document.createElement('button');
        btn.id = 'debugGodToggleBtn';
        btn.textContent = '👑 THÁNH VẬT [F9]';
        btn.style.cssText = [
            'position:fixed;right:12px;bottom:12px;z-index:2500;',
            'padding:7px 12px;background:linear-gradient(90deg,#b45309,#d97706);',
            'color:#fff;border:2px solid #fde047;border-radius:8px;',
            'font-family:"Courier New",monospace;font-size:12px;font-weight:bold;',
            'cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.5);'
        ].join('');
        btn.addEventListener('click', () => {
            this.panelOpen = !this.panelOpen;
            this._syncVisibility();
        });
        document.body.appendChild(btn);
        this.toggleBtnEl = btn;

        // Main collapsible sandbox panel
        const panel = document.createElement('div');
        panel.id = 'debugGodPanel';
        panel.style.cssText = [
            'position:fixed;right:12px;bottom:52px;width:330px;max-height:76vh;',
            'z-index:2500;background:rgba(13,18,32,0.94);color:#f8fafc;',
            'border:2px solid #facc15;border-radius:10px;',
            'font-family:"Courier New",monospace;font-size:12px;',
            'box-shadow:0 12px 32px rgba(0,0,0,0.7);display:flex;flex-direction:column;overflow:hidden;'
        ].join('');
        // Stop clicks/wheel from reaching game canvas
        ['mousedown', 'click', 'wheel'].forEach(evt => {
            panel.addEventListener(evt, (e) => e.stopPropagation());
        });
        document.body.appendChild(panel);
        this.panelEl = panel;
        this._renderPanel();
        this._syncVisibility();
    },

    _syncVisibility() {
        if (this.panelEl) this.panelEl.style.display = this.panelOpen ? 'flex' : 'none';
    },

    _notify(msg, color = '#fde047') {
        const game = this._getGame();
        if (game && game.player && typeof game.addFloatingText === 'function') {
            game.addFloatingText(game.player.x, game.player.y - 26, msg, color, 11);
        }
    },

    _giveItem(id, count = 1) {
        const game = this._getGame();
        if (!game || !game.inventoryManager) return;
        game.inventoryManager.addItem(id, count, { ignoreWeight: true });
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        this._notify(`+${count} ${ITEMS[id]?.name || id}`, '#4ade80');
    },

    _giveKit(entries, label) {
        const game = this._getGame();
        if (!game || !game.inventoryManager) return;
        for (const [id, count] of entries) {
            if (ITEMS[id]) game.inventoryManager.addItem(id, count, { ignoreWeight: true });
        }
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        this._notify(`Đã nhận ${label}!`, '#facc15');
    },

    _damageHeldToolForTest() {
        const game = this._getGame();
        if (!game?.player) return;
        const held = game.player.getSelectedItem?.();
        if (!held || typeof ToolMaintenance === 'undefined' || !ToolMaintenance.isMaintainableTool(held)) {
            this._notify('Hãy cầm 1 công cụ/vũ khí trên tay!', '#f87171');
            return;
        }
        const prevUnbreakable = this.unbreakableTools;
        this.unbreakableTools = false;
        ToolMaintenance.applyWear(held, 55, 'improper', 1.4, game);
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        this._notify(`Đã làm mòn/hỏng ${ITEMS[held.id]?.name || held.id} (đã tắt Bất hoại để test)`, '#fb923c');
        if (prevUnbreakable) this._renderPanel();
    },

    _setSkills(maxOut) {
        const game = this._getGame();
        if (!game?.player) return;
        const p = game.player;
        if (!p.skills) p.skills = {};
        if (maxOut) {
            p.level = 50;
            p.skills.fire_starting = { xp: 500, level: 6 };
            p.skills.throwing = { xp: 5000, level: 8 };
            p.skills.knapping = { xp: 500, level: 5 };
            this._notify('Đã MAX toàn bộ kỹ năng & Lv.50!', '#4ade80');
        } else {
            p.level = 1;
            p.skills.fire_starting = { xp: 0, level: 1 };
            p.skills.throwing = { xp: 0, level: 1 };
            p.skills.knapping = { xp: 0, level: 1 };
            this._notify('Đã Reset kỹ năng về Lv.1!', '#93c5fd');
        }
    },

    _fastForwardSim(seconds = 60) {
        const game = this._getGame();
        if (!game || typeof SurvivalRealism === 'undefined') return;
        // Run 60 simulated seconds in 1s chunks for drying racks, ground drying, vines, berries
        for (let i = 0; i < seconds; i++) {
            SurvivalRealism._updateGroundDrying(game, 1);
            SurvivalRealism._updateWorldStations(game, 1);
            SurvivalRealism._updateVineRegrowth(game, 1);
            SurvivalRealism._updateBerryRegrowth(game, 1);
        }
        this._notify(`⏩ Đã tua nhanh +${seconds}s (phơi khô, quả mọng, dây leo)!`, '#38bdf8');
    },

    _spawnNearPlayer(kind) {
        const game = this._getGame();
        if (!game?.world || !game?.player) return;
        const wx = Math.floor(game.player.x / TILE_SIZE) + 1;
        const wy = Math.floor((game.player.y + 8) / TILE_SIZE);
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const chunk = game.world.getChunk(cx, cy);
        if (!chunk) return;

        if (kind === 'tree_stump') {
            game.world.removeObjectAt(wx, wy);
            chunk.objects.push({ type: 'tree_stump', wx, wy, tileId: 1071, solid: true, hitbox: OBJECT_PROPERTIES.tree_stump?.hitbox || null, stumpLog: null });
            chunk._objDirty = true;
            SurvivalRealism?.syncObjectToModifiedTile?.(game.world, chunk.objects[chunk.objects.length - 1]);
        } else if (kind === 'berry_bush') {
            game.world.removeObjectAt(wx, wy);
            chunk.objects.push({ type: 'berry_bush', wx, wy, solid: false, hitbox: OBJECT_PROPERTIES.berry_bush?.hitbox || null });
            chunk._objDirty = true;
        } else if (ITEMS[kind]) {
            game.world.placeTile(wx, wy, ITEMS[kind], { spanW: kind === 'shelter_hut' ? 3 : 2, spanH: 2 });
        }
        this._notify(`Đã triệu hồi ${kind} bên phải nhân vật!`, '#4ade80');
    },

    _renderPanel() {
        if (!this.panelEl) return;
        const tabBtn = (id, label) => `
            <button data-tab="${id}" style="flex:1;padding:7px 4px;background:${this.activeTab === id ? '#d97706' : '#1e293b'};color:#fff;border:none;border-bottom:2px solid ${this.activeTab === id ? '#fde047' : 'transparent'};cursor:pointer;font-family:inherit;font-size:11px;font-weight:bold;">
                ${label}
            </button>`;

        let body = '';
        if (this.activeTab === 'god') {
            body = `
                <div style="display:flex;flex-direction:column;gap:8px;">
                    <label style="display:flex;justify-content:space-between;align-items:center;background:#1e263d;padding:7px 10px;border-radius:6px;cursor:pointer;">
                        <span>👑 Chế độ Thánh Vật (Bất tử + 10,000kg)</span>
                        <input type="checkbox" data-opt="enabled" ${this.enabled ? 'checked' : ''} />
                    </label>
                    <label style="display:flex;justify-content:space-between;align-items:center;background:#1e263d;padding:7px 10px;border-radius:6px;cursor:pointer;">
                        <span>⚡ 1-Hit Khai thác (Cây/Đá/Quặng)</span>
                        <input type="checkbox" data-opt="oneHitHarvest" ${this.oneHitHarvest ? 'checked' : ''} />
                    </label>
                    <label style="display:flex;justify-content:space-between;align-items:center;background:#1e263d;padding:7px 10px;border-radius:6px;cursor:pointer;">
                        <span>🛡 Công cụ bất hoại (Full độ bền)</span>
                        <input type="checkbox" data-opt="unbreakableTools" ${this.unbreakableTools ? 'checked' : ''} />
                    </label>

                    <div style="background:#1e263d;padding:7px 10px;border-radius:6px;">
                        <div style="margin-bottom:5px;color:#cbd5e1;">🏃 Tốc độ di chuyển: <b style="color:#facc15;">${this.speedMult}x</b></div>
                        <div style="display:flex;gap:6px;">
                            ${[1, 2, 3, 5].map(s => `<button data-act="speed" data-val="${s}" style="flex:1;padding:4px;background:${this.speedMult === s ? '#d97706' : '#334155'};color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;">${s}x</button>`).join('')}
                        </div>
                    </div>

                    <div style="display:flex;gap:6px;">
                        <button data-act="skills-max" style="flex:1;padding:7px;background:#15803d;color:#fff;border:1px solid #22c55e;border-radius:6px;cursor:pointer;font-family:inherit;font-size:11px;">⬆ MAX Kỹ Năng</button>
                        <button data-act="skills-reset" style="flex:1;padding:7px;background:#334155;color:#fff;border:1px solid #64748b;border-radius:6px;cursor:pointer;font-family:inherit;font-size:11px;">↺ Reset Lv.1</button>
                    </div>
                    <button data-act="dmg-tool" style="width:100%;padding:7px;background:#7f1d1d;color:#fecaca;border:1px solid #ef4444;border-radius:6px;cursor:pointer;font-family:inherit;font-size:11px;">🔧 Làm mòn/hỏng công cụ đang cầm (Test sửa)</button>
                </div>
            `;
        } else if (this.activeTab === 'items') {
            const q = (this.searchQuery || '').toLowerCase();
            const itemKeys = typeof ITEMS !== 'undefined'
                ? Object.keys(ITEMS).filter(id => !q || id.toLowerCase().includes(q) || (ITEMS[id].name || '').toLowerCase().includes(q))
                : [];
            const listHtml = itemKeys.map(id => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px;background:#1a2236;border-radius:4px;margin-bottom:4px;">
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px;" title="${ITEMS[id].name} (${id})">${ITEMS[id].name}</span>
                    <div style="display:flex;gap:4px;">
                        <button data-act="give" data-item="${id}" data-cnt="1" style="padding:2px 6px;background:#1e3a5f;color:#fff;border:1px solid #38bdf8;border-radius:3px;cursor:pointer;font-family:inherit;font-size:10px;">+1</button>
                        <button data-act="give" data-item="${id}" data-cnt="10" style="padding:2px 6px;background:#166534;color:#fff;border:1px solid #22c55e;border-radius:3px;cursor:pointer;font-family:inherit;font-size:10px;">+10</button>
                    </div>
                </div>
            `).join('');

            body = `
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px;">
                    <button data-act="kit-basic" style="padding:6px;background:#1e3a5f;color:#fff;border:1px solid #38bdf8;border-radius:5px;cursor:pointer;font-family:inherit;font-size:10px;">🎁 Bộ Sinh Tồn</button>
                    <button data-act="kit-parts" style="padding:6px;background:#78350f;color:#fff;border:1px solid #f59e0b;border-radius:5px;cursor:pointer;font-family:inherit;font-size:10px;">🔨 Bộ Bán TP</button>
                    <button data-act="kit-shelter" style="padding:6px;background:#14532d;color:#fff;border:1px solid #22c55e;border-radius:5px;cursor:pointer;font-family:inherit;font-size:10px;">🏠 Bộ Nơi Trú Ẩn</button>
                    <button data-act="kit-tools" style="padding:6px;background:#4c1d95;color:#fff;border:1px solid #a78bfa;border-radius:5px;cursor:pointer;font-family:inherit;font-size:10px;">⚔ Full Công Cụ</button>
                </div>
                <input id="debugItemSearch" type="text" placeholder="Tìm vật phẩm (vd: stone, wood, berry)..." value="${this.searchQuery}" style="width:100%;box-sizing:border-box;padding:6px 8px;margin-bottom:6px;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:5px;font-family:inherit;font-size:11px;" />
                <div style="max-height:230px;overflow-y:auto;padding-right:2px;">${listHtml}</div>
                <button data-act="clear-bag" style="width:100%;margin-top:6px;padding:6px;background:#7f1d1d;color:#fecaca;border:1px solid #ef4444;border-radius:5px;cursor:pointer;font-family:inherit;font-size:11px;">🗑 Xóa sạch Túi đồ</button>
            `;
        } else {
            body = `
                <div style="display:flex;flex-direction:column;gap:8px;">
                    <div style="background:#1e263d;padding:7px 8px;border-radius:6px;">
                        <div style="color:#cbd5e1;margin-bottom:5px;">☀ Thời gian trong ngày:</div>
                        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
                            <button data-act="time" data-val="0.28" style="padding:5px;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">Sáng</button>
                            <button data-act="time" data-val="0.50" style="padding:5px;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">Trưa</button>
                            <button data-act="time" data-val="0.72" style="padding:5px;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">Chiều</button>
                            <button data-act="time" data-val="0.92" style="padding:5px;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">Đêm</button>
                        </div>
                    </div>

                    <div style="background:#1e263d;padding:7px 8px;border-radius:6px;">
                        <div style="color:#cbd5e1;margin-bottom:5px;">🌦 Thời tiết (Weather Wonders):</div>
                        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;">
                            ${[
                                ['sunny','Nắng'], ['cloudy','Mây'], ['fog','Sương Mù'],
                                ['wind','Gió Lớn'], ['drizzle','Mưa Phùn'], ['rain','Mưa'],
                                ['heavy_rain','Mưa Lớn'], ['storm','Giông Bão'], ['hailstorm','Mưa Đá'],
                                ['sandstorm','Bão Cát'], ['snow','Tuyết'], ['blizzard','Bão Tuyết'],
                                ['acid_rain','Mưa Axit']
                            ].map(([id, lbl]) =>
                                `<button data-act="weather" data-val="${id}" style="padding:5px;background:#334155;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">${lbl}</button>`
                            ).join('')}
                        </div>
                    </div>

                    <button data-act="ff-60" style="width:100%;padding:8px;background:#0369a1;color:#fff;border:1px solid #38bdf8;border-radius:6px;cursor:pointer;font-family:inherit;font-weight:bold;">⏩ Tua nhanh +60s (Phơi / Quả / Dây leo)</button>

                    <div style="background:#1e263d;padding:7px 8px;border-radius:6px;">
                        <div style="color:#cbd5e1;margin-bottom:5px;">🏗 Triệu hồi ngay bên cạnh:</div>
                        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4px;">
                            <button data-act="spawn" data-val="campfire" style="padding:5px;background:#7c2d12;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">🔥 Bếp Chưa Cháy</button>
                            <button data-act="spawn" data-val="drying_rack" style="padding:5px;background:#713f12;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">🪵 Giàn Phơi</button>
                            <button data-act="spawn" data-val="tree_stump" style="padding:5px;background:#5c3a21;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">🪓 Gốc Cây</button>
                            <button data-act="spawn" data-val="berry_bush" style="padding:5px;background:#166534;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">🫐 Bụi Quả Mọng</button>
                            <button data-act="spawn" data-val="shelter_leanto" style="padding:5px;background:#1e3a5f;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">⛺ Lều Nghiêng</button>
                            <button data-act="spawn" data-val="shelter_hut" style="padding:5px;background:#1e3a5f;color:#fff;border:none;border-radius:4px;cursor:pointer;font-family:inherit;font-size:10px;">🏠 Nhà Gỗ Nhỏ</button>
                        </div>
                    </div>
                </div>
            `;
        }

        this.panelEl.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#090d16;border-bottom:1px solid #334155;">
                <span style="font-weight:bold;color:#facc15;">👑 SANDBOX THÁNH VẬT (DEBUG)</span>
                <button data-act="hide" style="background:#334155;color:#fff;border:none;border-radius:4px;padding:2px 7px;cursor:pointer;font-family:inherit;">×</button>
            </div>
            <div style="display:flex;border-bottom:1px solid #334155;">
                ${tabBtn('god', '👑 Thánh Vật')}
                ${tabBtn('items', '🎒 Kho Đồ')}
                ${tabBtn('world', '🌍 Thế Giới')}
            </div>
            <div style="padding:10px;overflow-y:auto;">${body}</div>
        `;

        this._wireEvents();
    },

    _wireEvents() {
        if (!this.panelEl) return;
        this.panelEl.querySelectorAll('button[data-tab]').forEach(b => {
            b.addEventListener('click', () => {
                this.activeTab = b.getAttribute('data-tab');
                this._renderPanel();
            });
        });
        this.panelEl.querySelectorAll('input[data-opt]').forEach(inp => {
            inp.addEventListener('change', () => {
                const opt = inp.getAttribute('data-opt');
                this[opt] = inp.checked;
                this._tick();
            });
        });
        const searchInp = this.panelEl.querySelector('#debugItemSearch');
        if (searchInp) {
            searchInp.addEventListener('input', () => {
                this.searchQuery = searchInp.value;
                this._renderPanel();
                const again = this.panelEl.querySelector('#debugItemSearch');
                if (again) {
                    again.focus();
                    again.selectionStart = again.selectionEnd = again.value.length;
                }
            });
        }
        this.panelEl.querySelectorAll('button[data-act]').forEach(btn => {
            btn.addEventListener('click', () => {
                btn.blur();
                const act = btn.getAttribute('data-act');
                const val = btn.getAttribute('data-val');
                const item = btn.getAttribute('data-item');
                const cnt = parseInt(btn.getAttribute('data-cnt') || '1', 10);
                const game = this._getGame();

                if (act === 'hide') { this.panelOpen = false; this._syncVisibility(); }
                else if (act === 'speed') { this.speedMult = parseFloat(val) || 1; this._tick(); this._renderPanel(); }
                else if (act === 'skills-max') this._setSkills(true);
                else if (act === 'skills-reset') this._setSkills(false);
                else if (act === 'dmg-tool') this._damageHeldToolForTest();
                else if (act === 'give') this._giveItem(item, cnt);
                else if (act === 'kit-basic') this._giveKit([
                    ['wood', 20], ['stick', 20], ['stone', 20], ['grass_bundle', 10], ['dry_grass', 10],
                    ['fresh_leaves', 10], ['dry_leaves', 10], ['mountain_vine', 10], ['bark', 10], ['berry', 10], ['raw_meat', 5]
                ], 'Bộ Sinh Tồn');
                else if (act === 'kit-parts') this._giveKit([
                    ['stone_axe_head', 2], ['finished_axe_head', 2], ['stone_pickaxe_head', 2],
                    ['stone_sword_blade', 2], ['finished_blade', 2], ['stone_spearhead', 2], ['finished_spearhead', 2],
                    ['wooden_handle', 4], ['wooden_shaft', 2], ['wooden_support', 6], ['wooden_crossbar', 4],
                    ['braided_grass', 6], ['braided_vine_cord', 6], ['small_stone', 6]
                ], 'Bộ Bán Thành Phẩm');
                else if (act === 'kit-shelter') this._giveKit([
                    ['wooden_support', 6], ['wooden_crossbar', 4], ['wooden_frame', 6],
                    ['thatch_panel', 8], ['leaf_bundle', 6], ['floor_wood', 6], ['wall_wood', 6], ['braided_vine_cord', 8]
                ], 'Bộ Nơi Trú Ẩn');
                else if (act === 'kit-tools') this._giveKit([
                    ['stone_axe', 1], ['stone_pickaxe', 1], ['stone_knife', 1], ['stone_spear', 1],
                    ['stone_sword', 1], ['wooden_bow', 1], ['iron_axe', 1], ['iron_pickaxe', 1], ['sharp_stone', 1]
                ], 'Bộ Full Công Cụ');
                else if (act === 'clear-bag' && game?.player) {
                    game.player.inventory = new Array(16).fill(null);
                    game.uiPack?.renderHotbar(game);
                    game.refreshModalGrids?.();
                    this._notify('Đã xóa sạch túi đồ!', '#f87171');
                }
                else if (act === 'time' && game) {
                    game.timeOfDay = parseFloat(val);
                    this._notify(`Đã chuyển thời gian (${game.timeOfDay})!`, '#facc15');
                }
                else if (act === 'weather' && game?.temperatureSystem) {
                    if (game.temperatureSystem.setWeather) {
                        game.temperatureSystem.setWeather(val, true);
                    } else {
                        game.temperatureSystem.weatherId = val;
                        game.temperatureSystem.targetWeatherId = val;
                        game.temperatureSystem.weatherIntensity = 1.0;
                    }
                    game.temperatureSystem._syncLegacyGameWeather?.(game);
                    const lbl = game.temperatureSystem.cfg?.weather?.[val]?.label || val;
                    this._notify(`Thời tiết → ${lbl}`, '#38bdf8');
                }
                else if (act === 'ff-60') this._fastForwardSim(60);
                else if (act === 'spawn') this._spawnNearPlayer(val);
            });
        });
    }
};

window.DebugGodMode = DebugGodMode;
window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => DebugGodMode.init(), 350);
});
