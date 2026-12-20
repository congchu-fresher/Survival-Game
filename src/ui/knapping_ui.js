/**
 * Island Adventure - Minimalist Tactile Knapping Minigame UI
 * ------------------------------------------------------------------
 * - Không chữ, không số, không nút [X] hay nút phụ.
 * - Bấm [F] vào trạm (tảng đá) -> hiện ảnh tảng đá (IDLE).
 * - Kéo nguyên liệu (đá) từ Hotbar thả vào tảng đá -> hiện sheet 8x8 liền mạch.
 * - Di chuột vào ô mới hiện viền khoanh ô; nhấn giữ chuột mới hiện thanh lực.
 * - Hệ thống lấy cấu hình từ KNAP_STATIONS & KNAP_MATERIALS để mở rộng cho nhiều
 *   loại bàn gọt và nguyên liệu khác nhau về sau.
 */

const KNAP_SKILL = {
    maxLevel: 15,
    xpFactor: 12,
    perfectMin: 0.03,
    perfectMax: 0.18,
    goodPadMin: 0.05,
    goodPadMax: 0.08,
    // Chỉ khi PERFECT mới tăng kinh nghiệm cho mọi hành động gọt
    xp: { PERFECT: 5, GOOD: 0, WEAK: 0, STRONG: 0, ERROR: 0, WIN: 0 }
};

const RockCraftingUI = {
    isOpen: false,
    activeRock: null,
    station: null,
    material: null,
    stationUsed: false,
    stationDepleted: false,
    sourceItemRef: null, // { zone: 'hotbar'|'inventory', index } trỏ tới chính viên đá đang gọt
    selectedRecipeIndex: 0,
    recipeSlotRects: [],
    toolSlotRect: null,
    selectedToolRef: null, // { zone: 'hotbar'|'inventory', index }
    openAnim: 0,
    uiScale: 1.5,

    bounds: { x: 0, y: 0, w: 634, h: 502 },
    gridOffset: { x: 0, y: 0 },
    tileSize: 42, // 8 * 42 = 336px (phóng to 1.5x)

    grid: [],
    globalCracks: 0,
    maxCracks: 3,
    isCharging: false,
    chargePower: 0,
    chargePhase: 0,
    perfectCenter: 0.6,
    hoverCell: { col: -1, row: -1 },

    // 'IDLE' (chỉ hiện tảng đá) | 'PLAYING' | 'WON' | 'SHATTERED'
    state: 'IDLE',
    finishTimer: 0,

    particles: [],
    impacts: [],
    swing: null,
    time: 0,

    // Rung lắc
    shakeTimer: 0,
    shakeDur: 0,
    shakeMag: 0,

    audioCtx: null,
    noiseBuffer: null,

    // Chuột, bàn tay & kéo thả từ Hotbar
    mouse: { x: 0, y: 0 },
    mouseInGrid: false,
    handTip: { x: 0, y: 0 },
    handPose: { lift: 6, angle: 0, jx: 0, jy: 0 },
    stationSprites: {},
    handSprites: {},
    dragState: null,

    // ================== MỞ / ĐÓNG ==================
    open(rock, game) {
        if (typeof isCraftingOpen !== 'undefined') isCraftingOpen = false;
        this.isOpen = true;
        this.activeRock = rock || null;
        this.station = (typeof getKnapStationForObject === 'function' && rock)
            ? (getKnapStationForObject(rock) || KNAP_STATIONS?.rock)
            : (typeof KNAP_STATIONS !== 'undefined' ? KNAP_STATIONS.rock : null);
        this.material = null;
        this.stationUsed = false;
        this.stationDepleted = false;
        this.selectedRecipeIndex = 0;
        this.recipeSlotRects = [];
        this.openAnim = 0;

        this.state = 'IDLE';
        this.grid = [];
        this.globalCracks = 0;
        this.isCharging = false;
        this.chargePower = 0;
        this.particles = [];
        this.impacts = [];
        this.swing = null;
        this.dragState = null;
        this.finishTimer = 0;
        this.shakeTimer = 0;
        this.hoverCell = { col: -1, row: -1 };
        this.mouseInGrid = false;

        this.tileSize = this.station?.tileSize || 42;
        this.getStationSprite(this.station);
        this.rollPerfectZone();

        // Chuyển camera mượt + zoom vào nửa phải màn hình (Player + Rock)
        if (game?.renderer && game.player) {
            const rc = rock && game.getObjectCenter ? game.getObjectCenter(rock) : { x: game.player.x - 16, y: game.player.y };
            const midX = (game.player.x + rc.x) * 0.5;
            const midY = (game.player.y + rc.y) * 0.5;
            if (typeof setEntityDir4 === 'function' && typeof vectorToDir4 === 'function') {
                setEntityDir4(game.player, vectorToDir4(rc.x - game.player.x, rc.y - game.player.y, 'left'));
            }
            game.player.knapAnim = {
                active: true,
                state: 'idle',
                charge: 0,
                strikeProgress: 0,
                dirX: rc.x - game.player.x
            };
            game.renderer.setCameraFocus?.(midX, midY, 4.5, 0.80, 0.52);
        }
    },

    close(game = null) {
        const g = game || (typeof window !== 'undefined' ? window.game : null);
        // Nếu đang gọt dở -> cập nhật knapData trực tiếp trên viên đá nguồn (viên đá không biến mất)
        if (this.state === 'PLAYING' && this.grid && this.grid.length === 8) {
            this.syncSourceItemData(g);
        } else if (this.stationUsed && !this.stationDepleted && (this.state === 'WON' || this.state === 'SHATTERED')) {
            this.depleteStation(g);
        }
        if (g?.renderer) {
            g.renderer.clearCameraFocus?.();
        }
        if (g?.player) {
            g.player.knapAnim = null;
        }
        this.isOpen = false;
        this.activeRock = null;
        this.station = null;
        this.material = null;
        this.stationUsed = false;
        this.isCharging = false;
        this.chargePower = 0;
        this.particles = [];
        this.impacts = [];
        this.swing = null;
        this.dragState = null;
        this.mouseInGrid = false;
        this.hoverCell = { col: -1, row: -1 };
        this.recipeSlotRects = [];
    },

    toggleDebug() {},

    wantsHiddenCursor() {
        return this.isOpen && this.state === 'PLAYING' && (this.mouseInGrid || this.isCharging || !!this.swing);
    },

    /** Biến đổi trạm gọt (vd: rock -> broken_rock tileId 126) sau khi đã dùng 1 lần. */
    depleteStation(game) {
        if (this.stationDepleted) return;
        const st = this.station;
        const rock = this.activeRock;
        if (!st || !st.oneTimeUse || !rock) return;
        this.stationDepleted = true;
        if (game?.world && typeof game.world.transformObject === 'function') {
            game.world.transformObject(rock, st.depletedType || 'broken_rock', st.depletedTileId ?? 126);
        }
    },

    // ================== NGUYÊN LIỆU & KÉO THẢ TỪ HOTBAR ==================
    canAcceptItem(itemId) {
        if (!this.isOpen || this.state !== 'IDLE' || !itemId) return false;
        if (typeof getKnapMaterialForItem === 'function') {
            return Boolean(getKnapMaterialForItem(itemId, this.station));
        }
        return itemId === 'stone';
    },

    startHotbarDrag(slotIndex, item, clientX, clientY) {
        if (!this.canAcceptItem(item?.id)) return false;
        const pt = this._clientToCanvas(clientX, clientY);
        this.dragState = {
            slotIndex,
            itemId: item.id,
            startX: pt.x,
            startY: pt.y,
            x: pt.x,
            y: pt.y,
            moved: false
        };
        return true;
    },

    updateHotbarDrag(clientX, clientY) {
        if (!this.dragState) return;
        const pt = this._clientToCanvas(clientX, clientY);
        this.dragState.x = pt.x;
        this.dragState.y = pt.y;
        if (Math.hypot(pt.x - this.dragState.startX, pt.y - this.dragState.startY) > 6) {
            this.dragState.moved = true;
        }
    },

    endHotbarDrag(clientX, clientY, game) {
        if (!this.dragState) return false;
        const drag = this.dragState;
        this.dragState = null;

        const pt = this._clientToCanvas(clientX, clientY);
        if (!drag.moved) return false; // Click bình thường -> để hotbar chọn ô

        if (this.isPointOnBoulder(pt.x, pt.y)) {
            return this.placeMaterialFromHotbar(drag.slotIndex, game);
        }
        return false;
    },

    _clientToCanvas(clientX, clientY) {
        const canvas = typeof document !== 'undefined' ? document.getElementById('gameCanvas') : null;
        if (!canvas) return { x: clientX, y: clientY };
        const rect = canvas.getBoundingClientRect();
        return {
            x: (clientX - rect.left) * (canvas.width / Math.max(1, rect.width)),
            y: (clientY - rect.top) * (canvas.height / Math.max(1, rect.height))
        };
    },

    isPointOnBoulder(px, py) {
        const { x, y, w, h } = this.bounds;
        return px >= x && px <= x + w && py >= y && py <= y + h;
    },

    /** Đồng bộ tiến trình gõ dở (knapData) trực tiếp lên viên đá trong Hotbar/Túi đồ. */
    syncSourceItemData(game) {
        const p = game?.player;
        if (!p || !this.sourceItemRef || this.state !== 'PLAYING') return;
        const arr = this.sourceItemRef.zone === 'hotbar' ? p.hotbar : p.inventory;
        const it = arr?.[this.sourceItemRef.index];
        if (!it) return;
        it.knapData = {
            materialId: this.material?.id || 'stone',
            recipeIndex: this.selectedRecipeIndex || 0,
            globalCracks: this.globalCracks || 0,
            grid: this.grid.map(row => row.map(c => ({ intact: c.intact, hp: c.hp })))
        };
    },

    /** Xoá viên đá nguồn khi đã gọt xong hoặc bị vỡ vụn. */
    consumeSourceItem(game) {
        const p = game?.player;
        if (!p || !this.sourceItemRef) return;
        const arr = this.sourceItemRef.zone === 'hotbar' ? p.hotbar : p.inventory;
        const idx = this.sourceItemRef.index;
        if (arr && arr[idx]) {
            arr[idx].count -= 1;
            if (arr[idx].count <= 0) arr[idx] = null;
        }
        this.sourceItemRef = null;
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
    },

    placeMaterialFromHotbar(slotIndex, game) {
        if (!this.isOpen || this.state !== 'IDLE' || !game?.player?.hotbar) return false;
        const p = game.player;
        const slot = p.hotbar[slotIndex];
        if (!slot || !slot.id || slot.count <= 0) return false;
        const mat = typeof getKnapMaterialForItem === 'function'
            ? getKnapMaterialForItem(slot.id, this.station)
            : ((slot.id === 'stone' || slot.id === 'knapping_stone') ? { id: 'stone' } : null);
        if (!mat) return false;

        const savedData = slot.knapData ? JSON.parse(JSON.stringify(slot.knapData)) : null;

        // Giữ nguyên viên đá (không làm biến mất): nếu stack > 1 thì tách 1 viên riêng có knapData
        if (slot.count === 1) {
            this.sourceItemRef = { zone: 'hotbar', index: slotIndex };
        } else {
            slot.count -= 1;
            const single = { id: slot.id, count: 1 };
            let targetRef = null;
            const hbEmpty = p.hotbar.findIndex(s => !s || !s.id);
            if (hbEmpty !== -1) {
                p.hotbar[hbEmpty] = single;
                targetRef = { zone: 'hotbar', index: hbEmpty };
            } else if (Array.isArray(p.inventory)) {
                const bagEmpty = p.inventory.findIndex(s => !s || !s.id);
                if (bagEmpty !== -1) {
                    p.inventory[bagEmpty] = single;
                    targetRef = { zone: 'inventory', index: bagEmpty };
                }
            }
            this.sourceItemRef = targetRef;
        }
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();

        this.material = mat;
        this.stationUsed = true;
        this.initGrid();
        if (savedData && Array.isArray(savedData.grid) && savedData.grid.length === 8) {
            this.selectedRecipeIndex = savedData.recipeIndex || 0;
            this.globalCracks = savedData.globalCracks || 0;
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    const sc = savedData.grid[r]?.[c];
                    if (sc && this.grid[r]?.[c]) {
                        this.grid[r][c].intact = Boolean(sc.intact);
                        this.grid[r][c].hp = typeof sc.hp === 'number' ? sc.hp : 100;
                    }
                }
            }
            this.updateExposedTiles();
        }
        this.syncSourceItemData(game);
        this.getHandSprite(mat);
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) {
            soundEngine.playPickup();
        }
        return true;
    },

    // ================== KỸ NĂNG GỌT ==================
    getSkillId() {
        return this.material?.skillId || 'knapping';
    },

    getSkillXp(game) {
        const p = game?.player;
        if (!p) return 0;
        if (!p.skills) p.skills = {};
        return p.skills[this.getSkillId()] || 0;
    },

    getSkillLevelFloat(xp) {
        return Math.min(KNAP_SKILL.maxLevel, Math.sqrt(Math.max(0, xp) / KNAP_SKILL.xpFactor));
    },

    getMastery(game) {
        return this.getSkillLevelFloat(this.getSkillXp(game)) / KNAP_SKILL.maxLevel;
    },

    getPerfectWidth(game) {
        const m = Math.pow(this.getMastery(game), 0.85);
        return KNAP_SKILL.perfectMin + (KNAP_SKILL.perfectMax - KNAP_SKILL.perfectMin) * m;
    },

    getGoodWidth(game) {
        const m = this.getMastery(game);
        const pad = KNAP_SKILL.goodPadMin + (KNAP_SKILL.goodPadMax - KNAP_SKILL.goodPadMin) * m;
        return this.getPerfectWidth(game) + pad * 2;
    },

    addSkillXp(amount, game) {
        const p = game?.player;
        if (!p || amount <= 0) return;
        if (!p.skills) p.skills = {};
        const sid = this.getSkillId();
        const before = Math.floor(this.getSkillLevelFloat(p.skills[sid] || 0));
        p.skills[sid] = (p.skills[sid] || 0) + amount;
        const after = Math.floor(this.getSkillLevelFloat(p.skills[sid]));
        if (after > before && typeof soundEngine !== 'undefined' && soundEngine.playLevelUp) {
            soundEngine.playLevelUp();
        }
    },

    rollPerfectZone() {
        this.perfectCenter = 0.38 + Math.random() * 0.36;
    },

    gradeStrike(power, game) {
        const d = power - this.perfectCenter;
        if (Math.abs(d) <= this.getPerfectWidth(game) / 2) return 'PERFECT';
        if (Math.abs(d) <= this.getGoodWidth(game) / 2) return 'GOOD';
        return d < 0 ? 'WEAK' : 'STRONG';
    },

    // ================== LƯỚI LIỀN MẠCH 8x8 ==================
    initGrid() {
        this.grid = [];
        for (let r = 0; r < 8; r++) {
            const row = [];
            for (let c = 0; c < 8; c++) {
                row.push({
                    intact: true,
                    hp: 100,
                    exposed: false,
                    flash: 0,
                    wobble: 0,
                    crackSeed: (r * 31 + c * 17) % 7,
                    shade: (r * 13 + c * 7) % 5
                });
            }
            this.grid.push(row);
        }
        this.globalCracks = 0;
        this.isCharging = false;
        this.chargePower = 0;
        this.state = 'PLAYING';
        this.particles = [];
        this.impacts = [];
        this.swing = null;
        this.shakeTimer = 0;
        this.finishTimer = 0;
        this.rollPerfectZone();
        this.updateExposedTiles();
    },

    updateExposedTiles() {
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const cell = this.grid[r][c];
                if (!cell.intact) {
                    cell.exposed = false;
                    continue;
                }
                if (c === 0 || c === 7 || r === 0 || r === 7) {
                    cell.exposed = true;
                    continue;
                }
                cell.exposed = dirs.some(([dc, dr]) => !this.grid[r + dr][c + dc].intact);
            }
        }
    },

    isCoreTile(col, row) {
        if (col <= 0 || col >= 7 || row <= 0 || row >= 7) return false;
        return (
            this.grid[row - 1][col].intact &&
            this.grid[row + 1][col].intact &&
            this.grid[row][col - 1].intact &&
            this.grid[row][col + 1].intact
        );
    },

    // ================== ÂM THANH ==================
    ensureAudio() {
        if (!this.audioCtx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            this.audioCtx = new AC();
        }
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
        if (!this.noiseBuffer) {
            const len = Math.floor(this.audioCtx.sampleRate * 0.25);
            const buf = this.audioCtx.createBuffer(1, len, this.audioCtx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            this.noiseBuffer = buf;
        }
        return this.audioCtx;
    },

    playStrikeSound(kind) {
        try {
            const ac = this.ensureAudio();
            const now = ac.currentTime;
            const cfg = {
                PERFECT: { freq: 2700, q: 6, dur: 0.09, vol: 0.5, thump: 0.18 },
                GOOD:    { freq: 1900, q: 4, dur: 0.08, vol: 0.42, thump: 0.22 },
                WEAK:    { freq: 1300, q: 3, dur: 0.05, vol: 0.25, thump: 0.12 },
                STRONG:  { freq: 950,  q: 2, dur: 0.14, vol: 0.55, thump: 0.38 },
                ERROR:   { freq: 480,  q: 1.5, dur: 0.2, vol: 0.5, thump: 0.42 }
            }[kind] || { freq: 1800, q: 4, dur: 0.08, vol: 0.4, thump: 0.2 };

            const src = ac.createBufferSource();
            src.buffer = this.noiseBuffer;
            const bp = ac.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(cfg.freq * (0.92 + Math.random() * 0.16), now);
            bp.Q.value = cfg.q;
            const ng = ac.createGain();
            ng.gain.setValueAtTime(cfg.vol, now);
            ng.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);
            src.connect(bp); bp.connect(ng); ng.connect(ac.destination);
            src.start(now);
            src.stop(now + cfg.dur + 0.02);

            const osc = ac.createOscillator();
            const og = ac.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(kind === 'ERROR' ? 110 : 170, now);
            osc.frequency.exponentialRampToValueAtTime(48, now + 0.1);
            og.gain.setValueAtTime(cfg.thump, now);
            og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
            osc.connect(og); og.connect(ac.destination);
            osc.start(now);
            osc.stop(now + 0.13);

            if (kind === 'PERFECT') {
                const ring = ac.createOscillator();
                const rg = ac.createGain();
                ring.type = 'triangle';
                ring.frequency.setValueAtTime(1760, now);
                ring.frequency.exponentialRampToValueAtTime(1560, now + 0.25);
                rg.gain.setValueAtTime(0.09, now);
                rg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
                ring.connect(rg); rg.connect(ac.destination);
                ring.start(now);
                ring.stop(now + 0.26);
            }
        } catch (e) { /* Bỏ qua nếu trình duyệt chặn audio */ }
    },

    // ================== HIỆU ỨNG ==================
    addShake(mag, dur) {
        if (mag >= this.shakeMag * (this.shakeTimer / (this.shakeDur || 1))) {
            this.shakeMag = mag;
            this.shakeDur = dur;
            this.shakeTimer = dur;
        }
    },

    addImpact(col, row, grade) {
        this.impacts.push({
            x: col * this.tileSize + this.tileSize / 2,
            y: row * this.tileSize + this.tileSize / 2,
            life: 0.35, max: 0.35, grade
        });
    },

    shatterRock(game) {
        if (this.state === 'SHATTERED') return;
        this.state = 'SHATTERED';
        this.finishTimer = 0.75;
        this.addShake(14, 0.6);
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (this.grid[r][c].intact) this.spawnParticles(c, r, 4, 1.5);
            }
        }
        this.depleteStation(game);
    },

    // ================== ĐẬP ĐÁ ==================
    addCrack(game) {
        this.globalCracks++;
        this.addShake(9, 0.4);
        if (this.globalCracks >= this.maxCracks) {
            this.shatterRock(game);
        }
    },

    /** Tìm công cụ gọt (knapTool / sharp_stone) hiện có của người chơi. */
    getAvailableKnapTools(game) {
        const p = game?.player;
        if (!p) return [];
        const out = [];
        const scan = (arr, zone) => {
            if (!Array.isArray(arr)) return;
            for (let i = 0; i < arr.length; i++) {
                const it = arr[i];
                if (!it || !it.id) continue;
                const def = typeof ITEMS !== 'undefined' ? ITEMS[it.id] : null;
                if (def && (def.knapTool || def.toolType === 'knife' || it.id === 'sharp_stone')) {
                    out.push({ zone, index: i, item: it, def });
                }
            }
        };
        scan(p.hotbar, 'hotbar');
        scan(p.inventory, 'inventory');
        return out;
    },

    getSelectedKnapTool(game) {
        const p = game?.player;
        if (!p) return null;
        if (this.selectedToolRef) {
            const arr = this.selectedToolRef.zone === 'hotbar' ? p.hotbar : p.inventory;
            const it = arr?.[this.selectedToolRef.index];
            if (it && it.id) {
                const def = typeof ITEMS !== 'undefined' ? ITEMS[it.id] : null;
                if (def && (def.knapTool || def.toolType === 'knife' || it.id === 'sharp_stone')) {
                    return { ...this.selectedToolRef, item: it, def };
                }
            }
        }
        const list = this.getAvailableKnapTools(game);
        if (list.length > 0) {
            this.selectedToolRef = { zone: list[0].zone, index: list[0].index };
            return list[0];
        }
        this.selectedToolRef = null;
        return null;
    },

    cycleKnapTool(game) {
        const list = this.getAvailableKnapTools(game);
        if (list.length === 0) {
            this.selectedToolRef = null;
            return;
        }
        const curIdx = this.selectedToolRef
            ? list.findIndex(t => t.zone === this.selectedToolRef.zone && t.index === this.selectedToolRef.index)
            : -1;
        const next = list[(curIdx + 1) % list.length];
        this.selectedToolRef = { zone: next.zone, index: next.index };
    },

    /** Trừ độ bền của công cụ gọt đang chọn trong ô công cụ. */
    consumeSharpStoneDurability(game, amount = 1) {
        const p = game?.player;
        if (!p || amount <= 0) return;
        const sel = this.getSelectedKnapTool(game);
        if (!sel) return;
        const arr = sel.zone === 'hotbar' ? p.hotbar : p.inventory;
        const it = arr[sel.index];
        if (!it) return;
        const maxDur = sel.def?.durability || 30;
        it.durability = (typeof it.durability === 'number' ? it.durability : maxDur) - amount;
        if (it.durability <= 0) {
            arr[sel.index] = null;
            this.selectedToolRef = null;
            game.addFloatingText?.(p.x, p.y - 20, `${sel.def?.name || 'Công cụ'} bị vỡ!`, '#ff7675', 11);
        }
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
    },

    /** Bắn mảnh đá trên entity thật ở nửa màn hình bên phải + rung nhẹ camera thế giới. */
    spawnWorldRockImpact(game, grade) {
        if (!game) return;
        const isHeavy = grade === 'ERROR' || grade === 'STRONG';
        game.renderer?.shake?.(isHeavy ? 0.18 : 0.11, isHeavy ? 3.2 : 1.8);

        if (!this.activeRock || !Array.isArray(game.particles) || typeof Particle === 'undefined') return;
        const rc = game.getObjectCenter ? game.getObjectCenter(this.activeRock) : { x: this.activeRock.wx * TILE_SIZE + 8, y: this.activeRock.wy * TILE_SIZE + 8 };
        const shades = this.material?.particleShades || ['#959ca6', '#747b84', '#b2b8c2', '#5c626a'];
        const count = grade === 'PERFECT' ? 8 : (isHeavy ? 10 : 5);
        for (let i = 0; i < count; i++) {
            const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.4;
            const spd = 25 + Math.random() * 55;
            const col = (grade === 'PERFECT' && i < 2) ? '#ffd166' : shades[Math.floor(Math.random() * shades.length)];
            game.particles.push(new Particle(
                rc.x + (Math.random() - 0.5) * 6,
                rc.y - 2 + (Math.random() - 0.5) * 4,
                Math.cos(ang) * spd,
                Math.sin(ang) * spd - 15,
                col,
                2,
                0.35 + Math.random() * 0.2
            ));
        }
    },

    strike(col, row, power, game, grade = 'GOOD') {
        if (this.state !== 'PLAYING') return;
        if (col < 0 || col >= 8 || row < 0 || row >= 8) return;
        const target = this.grid[row][col];
        if (!target || !target.intact) return;

        target.flash = 0.18;
        target.wobble = 0.25;

        const core = this.isCoreTile(col, row);
        if (!target.exposed || (power > 0.8 && core)) {
            this.playStrikeSound('ERROR');
            this.addImpact(col, row, 'ERROR');
            this.spawnParticles(col, row, 3, 0.6);
            this.spawnWorldRockImpact(game, 'ERROR');
            this.addSkillXp(KNAP_SKILL.xp.ERROR, game);
            this.addCrack(game);
            this.rollPerfectZone();
            return;
        }

        this.playStrikeSound(grade);
        this.addImpact(col, row, grade);
        this.spawnWorldRockImpact(game, grade);

        // Đá sắc: PERFECT / đánh thường tốn 1 độ bền, đánh quá mạnh tốn 2 độ bền
        this.consumeSharpStoneDurability(game, grade === 'STRONG' ? 2 : 1);

        if (grade === 'PERFECT') {
            this.propagateDamage(col, row, 100, [1, 0, 0]);
            this.spawnSparks(col, row, 10);
            this.addShake(3, 0.14);
        } else if (grade === 'GOOD') {
            this.propagateDamage(col, row, 80, [1, 0.3, 0.12]);
            this.spawnSparks(col, row, 4);
            this.addShake(4, 0.16);
        } else if (grade === 'WEAK') {
            this.propagateDamage(col, row, 35, [1, 0.1, 0]);
            this.spawnParticles(col, row, 2, 0.5);
            this.addShake(1.5, 0.1);
        } else {
            this.propagateDamage(col, row, 100, [1, 0.65, 0.35]);
            this.spawnSparks(col, row, 6);
            this.addShake(7, 0.28);
            const overshoot = power - (this.perfectCenter + this.getGoodWidth(game) / 2);
            if (overshoot > 0.2 && Math.random() < 0.4) {
                this.addSkillXp(KNAP_SKILL.xp.STRONG, game);
                this.addCrack(game);
                this.updateExposedTiles();
                this.rollPerfectZone();
                return;
            }
        }

        this.addSkillXp(KNAP_SKILL.xp[grade] || 0, game);
        this.breakDetachedPieces();
        this.updateExposedTiles();
        this.rollPerfectZone();
        this.syncSourceItemData(game);
        this.checkWin(game);
    },

    /**
     * Tự động làm vỡ các mảng đá thừa đã bị tách rời (không còn liên thông 4 hướng
     * với phần thân chính chứa blueprint). Giúp người chơi chỉ cần gõ tách viền là
     * các phần dư bên ngoài tự rơi ra.
     */
    breakDetachedPieces() {
        const rec = this.getSelectedRecipe();
        const bp = rec?.blueprint || null;
        const visited = Array.from({ length: 8 }, () => new Uint8Array(8));
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        const components = [];

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (!this.grid[r]?.[c]?.intact || visited[r][c]) continue;
                const cells = [];
                let hasBlueprint = false;
                const q = [[c, r]];
                visited[r][c] = 1;
                while (q.length > 0) {
                    const [cc, rr] = q.shift();
                    cells.push([cc, rr]);
                    if (bp && bp[rr][cc] === 1) hasBlueprint = true;
                    for (const [dc, dr] of dirs) {
                        const nc = cc + dc, nr = rr + dr;
                        if (nc >= 0 && nc < 8 && nr >= 0 && nr < 8 && !visited[nr][nc] && this.grid[nr][nc].intact) {
                            visited[nr][nc] = 1;
                            q.push([nc, nr]);
                        }
                    }
                }
                components.push({ cells, hasBlueprint });
            }
        }

        if (components.length <= 1) return;

        // Giữ lại các cụm có chứa ô blueprint (nếu không có blueprint thì giữ cụm lớn nhất)
        const anyHasBp = components.some(comp => comp.hasBlueprint);
        let largest = components[0];
        for (const comp of components) {
            if (comp.cells.length > largest.cells.length) largest = comp;
        }

        let brokeAny = false;
        for (const comp of components) {
            const keep = anyHasBp ? comp.hasBlueprint : (comp === largest);
            if (!keep) {
                for (const [c, r] of comp.cells) {
                    this.grid[r][c].intact = false;
                    this.grid[r][c].exposed = false;
                    this.spawnParticles(c, r, 4, 1.1);
                }
                brokeAny = true;
            }
        }
        if (brokeAny) {
            this.addShake(4, 0.16);
        }
    },

    propagateDamage(col, row, force, mults = [1, 0.5, 0.25]) {
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const nc = col + dc;
                const nr = row + dr;
                if (nc < 0 || nc >= 8 || nr < 0 || nr >= 8) continue;

                const cell = this.grid[nr][nc];
                if (!cell.intact) continue;

                const dist = Math.abs(dc) + Math.abs(dr);
                const mult = mults[Math.min(2, dist)];
                if (mult <= 0) continue;
                cell.hp = Math.max(0, cell.hp - force * mult);
                if (dist > 0) cell.wobble = Math.max(cell.wobble, 0.15 * mult);

                if (cell.hp <= 0) {
                    cell.intact = false;
                    cell.exposed = false;
                    this.spawnParticles(nc, nr);
                    this.addShake(3, 0.12);
                    const bp = this.getSelectedRecipe()?.blueprint;
                    if (bp && bp[nr][nc] === 1) {
                        this.shatterRock(game);
                        return;
                    }
                }
            }
        }
    },

    findMatchingRecipe() {
        if (typeof ROCK_RECIPES === 'undefined') return null;
        const matId = this.material?.id || 'stone';
        for (const recipe of ROCK_RECIPES) {
            if (recipe.material && recipe.material !== matId) continue;
            const bp = recipe.blueprint;
            let match = true;
            for (let r = 0; r < 8 && match; r++) {
                for (let c = 0; c < 8; c++) {
                    if (this.grid[r][c].intact !== (bp[r][c] === 1)) {
                        match = false;
                        break;
                    }
                }
            }
            if (match) return recipe;
        }
        return null;
    },

    checkWin(game) {
        if (this.state !== 'PLAYING') return;
        const recipe = this.findMatchingRecipe();
        if (!recipe) return;

        this.state = 'WON';
        this.isCharging = false;
        this.chargePower = 0;
        this.finishTimer = 0.65;
        this.addSkillXp(KNAP_SKILL.xp.WIN, game);
        this.depleteStation(game);
        this.consumeSourceItem(game);

        if (game?.inventoryManager) {
            const leftover = game.inventoryManager.addItem(recipe.result.id, recipe.result.count);
            if (leftover > 0 && game.world && game.player) {
                game.world.dropItem(game.player.x, game.player.y, recipe.result.id, leftover, 0.5);
            }
            game.addFloatingText?.(game.player.x, game.player.y - 24, `+${recipe.result.count} ${recipe.name}`, '#55efc4', 13);
            game.refreshModalGrids?.();
            game.uiPack?.renderHotbar(game);
        }
        if (typeof soundEngine !== 'undefined' && soundEngine.playCraft) {
            soundEngine.playCraft();
        }
    },

    spawnParticles(col, row, customCount = null, speedMul = 1) {
        const count = customCount || (5 + Math.floor(Math.random() * 4));
        const cx = col * this.tileSize + this.tileSize / 2;
        const cy = row * this.tileSize + this.tileSize / 2;
        const shades = this.material?.particleShades || ['#959ca6', '#747b84', '#b2b8c2', '#5c626a'];

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = (50 + Math.random() * 110) * speedMul;
            this.particles.push({
                x: cx + (Math.random() - 0.5) * 14,
                y: cy + (Math.random() - 0.5) * 14,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 35,
                size: 3 + Math.floor(Math.random() * 3),
                color: shades[Math.floor(Math.random() * shades.length)],
                life: 0.45 + Math.random() * 0.2,
                max: 0.65
            });
        }
        for (let i = 0; i < Math.ceil(count / 2); i++) {
            this.particles.push({
                x: cx + (Math.random() - 0.5) * 18,
                y: cy + (Math.random() - 0.5) * 18,
                vx: (Math.random() - 0.5) * 30,
                vy: -10 - Math.random() * 25,
                size: 6 + Math.floor(Math.random() * 6),
                color: 'rgba(190, 196, 204, 0.35)',
                life: 0.6, max: 0.6, dust: true
            });
        }
    },

    spawnSparks(col, row, count) {
        const cx = col * this.tileSize + this.tileSize / 2;
        const cy = row * this.tileSize + this.tileSize / 2;
        for (let i = 0; i < count; i++) {
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6;
            const speed = 120 + Math.random() * 160;
            this.particles.push({
                x: cx, y: cy,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 2,
                color: Math.random() < 0.5 ? '#fff3b0' : '#ffd166',
                life: 0.18 + Math.random() * 0.12, max: 0.3, spark: true
            });
        }
    },

    // ================== CẬP NHẬT ==================
    update(dt, game) {
        if (!this.isOpen) return;
        this.time += dt;
        this.openAnim = Math.min(1, this.openAnim + dt * 4.5);
        const mastery = this.getMastery(game);

        // Đồng bộ animation nhân vật ở nửa màn hình bên phải
        if (game?.player?.knapAnim) {
            const ka = game.player.knapAnim;
            if (this.swing) {
                ka.state = 'strike';
                ka.strikeProgress = Math.min(1, this.swing.t / Math.max(0.05, this.swing.dur));
            } else if (this.isCharging) {
                ka.state = 'charge';
                ka.charge = this.chargePower;
            } else {
                ka.state = 'idle';
                ka.charge = 0;
                ka.strikeProgress = 0;
            }
        }

        if (this.isCharging && this.state === 'PLAYING') {
            const speed = 1.15 - 0.15 * mastery;
            this.chargePhase += dt * speed;
            const t = this.chargePhase % 2;
            this.chargePower = t <= 1 ? t : 2 - t;
        }

        if (this.shakeTimer > 0) {
            this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        }

        if (this.swing) {
            const s = this.swing;
            s.t += dt;
            if (!s.resolved && s.t >= s.impactAt) {
                s.resolved = true;
                this.strike(s.col, s.row, s.power, game, s.grade);
            }
            if (s.t >= s.dur) this.swing = null;
        }

        for (const row of this.grid) {
            for (const cell of row) {
                if (cell.flash > 0) cell.flash = Math.max(0, cell.flash - dt);
                if (cell.wobble > 0) cell.wobble = Math.max(0, cell.wobble - dt);
            }
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.dust) {
                p.vx *= 0.94; p.vy *= 0.94;
            } else {
                p.vy += (p.spark ? 520 : 260) * dt;
            }
            p.life -= dt;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
        for (let i = this.impacts.length - 1; i >= 0; i--) {
            this.impacts[i].life -= dt;
            if (this.impacts[i].life <= 0) this.impacts.splice(i, 1);
        }

        if (this.state === 'PLAYING') {
            this.updateHand(dt, mastery);
        }

        if ((this.state === 'WON' || this.state === 'SHATTERED') && this.finishTimer > 0) {
            this.finishTimer -= dt;
            if (this.finishTimer <= 0 && !this.swing) {
                this.close(game);
            }
        }
    },

    cellCenterLocal(col, row) {
        return {
            x: col * this.tileSize + this.tileSize / 2 + 4,
            y: row * this.tileSize + this.tileSize / 2 + 4
        };
    },

    updateHand(dt, mastery) {
        const gx = this.bounds.x + this.gridOffset.x;
        const gy = this.bounds.y + this.gridOffset.y;
        let target;
        if (this.swing) {
            target = this.cellCenterLocal(this.swing.col, this.swing.row);
        } else if (this.isCharging && this.hoverCell.col >= 0) {
            target = this.cellCenterLocal(this.hoverCell.col, this.hoverCell.row);
        } else {
            target = { x: this.mouse.x - gx, y: this.mouse.y - gy };
        }
        const k = this.swing ? 1 : 1 - Math.exp(-28 * dt);
        this.handTip.x += (target.x - this.handTip.x) * k;
        this.handTip.y += (target.y - this.handTip.y) * k;

        const idleLift = 8 + Math.sin(this.time * 3.2) * 1.5;
        if (this.swing) {
            const s = this.swing;
            if (s.t < s.impactAt) {
                const e = Math.pow(s.t / s.impactAt, 2);
                this.handPose.lift = s.startLift + (-4 - s.startLift) * e;
                this.handPose.angle = s.startAngle + (-0.18 - s.startAngle) * e;
            } else if (s.t < s.impactAt + 0.05) {
                this.handPose.lift = -4;
                this.handPose.angle = -0.18;
            } else {
                const e = Math.min(1, (s.t - s.impactAt - 0.05) / (s.dur - s.impactAt - 0.05));
                const ee = 1 - Math.pow(1 - e, 3);
                this.handPose.lift = -4 + (idleLift + 4) * ee;
                this.handPose.angle = -0.18 * (1 - ee);
            }
        } else if (this.isCharging) {
            this.handPose.lift = 8 + this.chargePower * 36;
            this.handPose.angle = 0.52 * this.chargePower;
        } else {
            this.handPose.lift += (idleLift - this.handPose.lift) * (1 - Math.exp(-14 * dt));
            this.handPose.angle += (0 - this.handPose.angle) * (1 - Math.exp(-14 * dt));
        }

        if (this.isCharging) {
            const amp = (0.6 + this.chargePower * 2.6) * (1 - 0.65 * mastery);
            this.handPose.jx = (Math.random() - 0.5) * amp * 2;
            this.handPose.jy = (Math.random() - 0.5) * amp * 2;
        } else {
            this.handPose.jx = 0;
            this.handPose.jy = 0;
        }
    },

    // ================== CHUỘT ==================
    handleMouseMove(mouseX, mouseY) {
        if (!this.isOpen) return;
        this.mouse.x = mouseX;
        this.mouse.y = mouseY;

        if (this.state !== 'PLAYING') {
            this.mouseInGrid = false;
            this.hoverCell = { col: -1, row: -1 };
            return;
        }

        const gx = this.bounds.x + this.gridOffset.x;
        const gy = this.bounds.y + this.gridOffset.y;
        const gw = 8 * this.tileSize;
        this.mouseInGrid = mouseX >= gx - 2 && mouseX <= gx + gw + 2 && mouseY >= gy - 2 && mouseY <= gy + gw + 2;

        const col = Math.floor((mouseX - gx) / this.tileSize);
        const row = Math.floor((mouseY - gy) / this.tileSize);
        if (col >= 0 && col < 8 && row >= 0 && row < 8 && this.grid[row]?.[col]?.intact) {
            this.hoverCell = { col, row };
        } else if (!this.isCharging) {
            this.hoverCell = { col: -1, row: -1 };
        }
    },

    getAvailableRecipes() {
        if (typeof ROCK_RECIPES === 'undefined') return [];
        const matId = this.material?.id || this.station?.acceptedMaterials?.[0] || 'stone';
        return ROCK_RECIPES.filter(r => !r.material || r.material === matId);
    },

    getSelectedRecipe() {
        const list = this.getAvailableRecipes();
        return list[this.selectedRecipeIndex] || list[0] || null;
    },

    handleMouseDown(mouseX, mouseY, game) {
        if (!this.isOpen) return false;

        // Click chọn công thức gợi ý ở cột trái
        for (const r of this.recipeSlotRects) {
            if (mouseX >= r.x && mouseX <= r.x + r.w && mouseY >= r.y && mouseY <= r.y + r.h) {
                this.selectedRecipeIndex = r.index;
                if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) {
                    soundEngine.playPickup();
                }
                return true;
            }
        }

        // Click ô chọn công cụ gọt -> đổi qua công cụ gọt tiếp theo trong túi/hotbar
        if (this.toolSlotRect) {
            const t = this.toolSlotRect;
            if (mouseX >= t.x && mouseX <= t.x + t.w && mouseY >= t.y && mouseY <= t.y + t.h) {
                this.cycleKnapTool(game);
                if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) {
                    soundEngine.playPickup();
                }
                return true;
            }
        }

        // Click ngoài tảng đá -> đóng
        if (!this.isPointOnBoulder(mouseX, mouseY)) {
            this.close(game);
            return true;
        }

        if (this.state !== 'PLAYING' || this.swing) return true;

        // Bắt buộc phải có công cụ gọt mới được gõ
        if (!this.getSelectedKnapTool(game)) {
            game?.addFloatingText?.(game.player.x, game.player.y - 22, 'Cần công cụ gọt (Đá Sắc)!', '#ff7675', 11);
            return true;
        }

        const gx = this.bounds.x + this.gridOffset.x;
        const gy = this.bounds.y + this.gridOffset.y;
        const col = Math.floor((mouseX - gx) / this.tileSize);
        const row = Math.floor((mouseY - gy) / this.tileSize);

        if (col >= 0 && col < 8 && row >= 0 && row < 8 && this.grid[row]?.[col]?.intact) {
            this.hoverCell = { col, row };
            this.isCharging = true;
            this.chargePhase = 0;
            this.chargePower = 0;
        }

        return true;
    },

    handleMouseUp(game) {
        if (!this.isOpen || !this.isCharging) return;
        this.isCharging = false;
        const power = this.chargePower;
        this.chargePower = 0;

        const { col, row } = this.hoverCell;
        if (col >= 0 && row >= 0 && this.grid[row]?.[col]?.intact) {
            const grade = this.gradeStrike(power, game);
            this.swing = {
                t: 0, impactAt: 0.07, dur: 0.3, resolved: false,
                col, row, power, grade,
                startLift: this.handPose.lift,
                startAngle: this.handPose.angle
            };
        }
    },

    // ================== SPRITES & VẼ ==================
    getStationSprite(station) {
        const src = station?.image || 'assets/UI/Misc/knap_boulder.png';
        let img = this.stationSprites[src];
        if (!img && typeof Image !== 'undefined') {
            img = new Image();
            img.src = src;
            this.stationSprites[src] = img;
        }
        return (img && img.complete && img.naturalWidth > 0) ? img : null;
    },

    getHandSprite(mat = this.material) {
        const src = mat?.handImage || 'assets/UI/Misc/knap_hand.png';
        let img = this.handSprites[src];
        if (!img && typeof Image !== 'undefined') {
            img = new Image();
            img.src = src;
            this.handSprites[src] = img;
        }
        return (img && img.complete && img.naturalWidth > 0) ? img : null;
    },

    renderHand(ctx, gx, gy) {
        const showHand = this.state === 'PLAYING' && (this.mouseInGrid || this.isCharging || this.swing);
        if (!showHand) return;
        const sprite = this.getHandSprite();
        const S = this.material?.handScale || 1.65;
        const anchor = this.material?.handAnchor || { x: 8, y: 39 };
        const tipX = gx + this.handTip.x + (this.handPose.jx || 0);
        const tipY = gy + this.handTip.y + (this.handPose.jy || 0);
        const lift = this.handPose.lift;

        const sh = Math.max(0, lift);
        const shadowA = Math.max(0.08, 0.42 - sh * 0.006);
        const shadowR = Math.max(7, 17 - sh * 0.14);
        ctx.fillStyle = `rgba(0, 0, 0, ${shadowA})`;
        ctx.beginPath();
        ctx.ellipse(tipX + 10, tipY + 2, shadowR * 1.35, shadowR * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();

        if (sprite) {
            const drawW = Math.round(sprite.naturalWidth * S);
            const drawH = Math.round(sprite.naturalHeight * S);
            const anchorX = Math.round(anchor.x * S);
            const anchorY = Math.round(anchor.y * S);

            ctx.save();
            ctx.translate(Math.round(tipX), Math.round(tipY - lift));
            ctx.rotate(this.handPose.angle);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(sprite, -anchorX, -anchorY, drawW, drawH);
            ctx.restore();
        }

        if (this.swing && this.swing.t < this.swing.impactAt) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.moveTo(tipX + 4 + i * 9, tipY - lift - 26);
                ctx.lineTo(tipX + 4 + i * 9, tipY - lift - 8);
                ctx.stroke();
            }
        }
    },

    /** Thanh lực chỉ hiện khi người chơi nhấn giữ chuột (không có chữ/số). */
    renderPowerBar(ctx, gx, barY, gridW, game) {
        if (!this.isCharging || this.state !== 'PLAYING') return;

        const barH = 20;
        const pw = this.getPerfectWidth(game);
        const gw = this.getGoodWidth(game);
        const center = this.perfectCenter;

        ctx.save();
        ctx.fillStyle = 'rgba(16, 18, 21, 0.9)';
        ctx.fillRect(gx, barY, gridW, barH);

        const grad = ctx.createLinearGradient(gx, 0, gx + gridW, 0);
        grad.addColorStop(0, 'rgba(116, 185, 255, 0.22)');
        grad.addColorStop(0.8, 'rgba(255, 159, 67, 0.22)');
        grad.addColorStop(1, 'rgba(231, 76, 60, 0.4)');
        ctx.fillStyle = grad;
        ctx.fillRect(gx, barY, gridW, barH);

        const gL = Math.max(0, center - gw / 2), gR = Math.min(1, center + gw / 2);
        ctx.fillStyle = 'rgba(243, 156, 18, 0.6)';
        ctx.fillRect(gx + gL * gridW, barY, (gR - gL) * gridW, barH);

        const pL = Math.max(0, center - pw / 2), pR = Math.min(1, center + pw / 2);
        const pulse = 0.78 + Math.sin(this.time * 8) * 0.22;
        ctx.fillStyle = `rgba(46, 204, 113, ${pulse})`;
        const px = gx + pL * gridW;
        const pWpx = Math.max(2, (pR - pL) * gridW);
        ctx.fillRect(px, barY, pWpx, barH);

        const nx = Math.round(gx + this.chargePower * gridW);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(nx - 1, barY - 3, 3, barH + 6);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(gx, barY, gridW, barH);
        ctx.restore();
    },

    renderDraggedItem(ctx) {
        if (!this.dragState || !this.dragState.moved) return;
        const { x, y, itemId } = this.dragState;
        const def = (typeof ITEMS !== 'undefined' && ITEMS[itemId]) ? ITEMS[itemId] : null;
        const img = (typeof getItemIconImage === 'function' && def) ? getItemIconImage(def) : null;

        ctx.save();
        if (img) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(img, x - 14, y - 14, 28, 28);
        } else {
            // Hình viên đá cuội pixel khi item chưa gán icon ảnh ngoài
            ctx.fillStyle = '#050403';
            ctx.fillRect(x - 10, y - 8, 20, 16);
            ctx.fillStyle = '#9a97b9';
            ctx.fillRect(x - 8, y - 6, 16, 12);
            ctx.fillStyle = '#c5c7dd';
            ctx.fillRect(x - 6, y - 5, 7, 4);
            ctx.fillStyle = '#696682';
            ctx.fillRect(x - 8, y + 1, 16, 5);
        }
        ctx.restore();
    },

    /** Tính tiến độ gọt (0..1) so với blueprint đang chọn. */
    getKnapProgress() {
        const rec = this.getSelectedRecipe();
        if (!rec || !rec.blueprint || !this.grid || this.grid.length !== 8) return 0;
        const bp = rec.blueprint;
        let totalToChip = 0;
        let chipped = 0;
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (bp[r][c] === 0) {
                    totalToChip++;
                    if (!this.grid[r][c].intact) chipped++;
                }
            }
        }
        return totalToChip > 0 ? Math.max(0, Math.min(1, chipped / totalToChip)) : 0;
    },

    /** Thanh tiến độ thẳng đứng nhỏ nằm ngay bên trái sheet 8x8. */
    renderVerticalProgressBar(ctx, bx, by, height) {
        if (this.state !== 'PLAYING' && this.state !== 'WON') return;
        const w = 8;
        const prog = this.state === 'WON' ? 1 : this.getKnapProgress();
        const fillH = Math.round(height * prog);

        ctx.save();
        ctx.fillStyle = 'rgba(14, 18, 26, 0.85)';
        ctx.fillRect(bx, by, w, height);

        if (fillH > 0) {
            ctx.fillStyle = prog >= 1 ? '#2ecc71' : '#74b9ff';
            ctx.fillRect(bx + 1, by + height - fillH, w - 2, fillH);
        }

        ctx.strokeStyle = 'rgba(180, 195, 215, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, w, height);
        ctx.restore();
    },

    /** Vẽ ô chọn công cụ gọt ngay dưới cột blueprint bên trái. */
    renderToolSlot(ctx, x, y, size, game) {
        this.toolSlotRect = { x, y, w: size, h: size };
        const sel = this.getSelectedKnapTool(game);

        ctx.save();
        ctx.fillStyle = sel ? 'rgba(46, 204, 113, 0.16)' : 'rgba(18, 22, 30, 0.72)';
        ctx.strokeStyle = sel ? '#7bed9f' : 'rgba(160, 175, 195, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 8);
        ctx.fill();
        ctx.stroke();

        if (sel && sel.def) {
            const s = typeof resolveIconSheet === 'function' ? resolveIconSheet(sel.def) : null;
            if (s) {
                const img = typeof getItemIconImage === 'function'
                    ? (this.stationSprites[s.src] || (() => { const im = new Image(); im.src = s.src; this.stationSprites[s.src] = im; return im; })())
                    : null;
                if (img && img.complete && img.naturalWidth > 0) {
                    const pad = 10;
                    ctx.imageSmoothingEnabled = false;
                    ctx.drawImage(img, s.x * s.size, s.y * s.size, s.size, s.size, x + pad, y + pad, size - pad * 2, size - pad * 2);
                }
            }
            const maxDur = sel.def.durability || 30;
            const curDur = typeof sel.item.durability === 'number' ? sel.item.durability : maxDur;
            const ratio = Math.max(0, Math.min(1, curDur / maxDur));
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(x + 8, y + size - 9, size - 16, 4);
            ctx.fillStyle = ratio > 0.4 ? '#7bed9f' : '#ff7675';
            ctx.fillRect(x + 8, y + size - 9, Math.round((size - 16) * ratio), 4);
        }
        ctx.restore();
    },

    /** Vẽ cột chọn hình gợi ý (mini 8x8 blueprint) bên trái tảng đá. */
    renderRecipeColumn(ctx, colX, startY, cardW, cardH, gap) {
        const recipes = this.getAvailableRecipes();
        this.recipeSlotRects = [];
        recipes.forEach((rec, idx) => {
            const ry = startY + idx * (cardH + gap);
            const isSel = idx === this.selectedRecipeIndex;
            this.recipeSlotRects.push({ x: colX, y: ry, w: cardW, h: cardH, index: idx });

            ctx.save();
            ctx.fillStyle = isSel ? 'rgba(52, 152, 219, 0.28)' : 'rgba(18, 22, 30, 0.72)';
            ctx.strokeStyle = isSel ? '#74b9ff' : 'rgba(160, 175, 195, 0.35)';
            ctx.lineWidth = isSel ? 3 : 2;
            ctx.beginPath();
            ctx.roundRect(colX, ry, cardW, cardH, 8);
            ctx.fill();
            ctx.stroke();

            // Vẽ hình thu nhỏ 8x8 của blueprint ở chính giữa ô
            const bp = rec.blueprint;
            if (bp) {
                const pad = 10;
                const cell = Math.floor(Math.min(cardW - pad * 2, cardH - pad * 2) / 8);
                const ox = Math.floor(colX + (cardW - cell * 8) / 2);
                const oy = Math.floor(ry + (cardH - cell * 8) / 2);
                for (let r = 0; r < 8; r++) {
                    for (let c = 0; c < 8; c++) {
                        if (bp[r][c] === 1) {
                            ctx.fillStyle = isSel ? '#dfe6e9' : '#9aa5b4';
                            ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
                        }
                    }
                }
            }
            ctx.restore();
        });
    },

    /** Vẽ sheet 8x8 liền mạch kèm ô gợi ý hình dạng blueprint; chỉ hiện line khoanh ô khi di chuột. */
    renderSeamlessSheet(ctx, gx, gy) {
        const T = this.tileSize;
        const mat = this.material || (typeof KNAP_MATERIALS !== 'undefined' ? KNAP_MATERIALS.stone : null);
        const shades = mat?.shades || ['#767d89', '#717884', '#7a818d', '#6e7581', '#747b87'];
        const hiEdge = mat?.highlightEdge || 'rgba(255, 255, 255, 0.14)';
        const shEdge = mat?.shadowEdge || 'rgba(0, 0, 0, 0.28)';
        const speck = mat?.speckleColor || 'rgba(0, 0, 0, 0.14)';
        const crackCol = mat?.crackColor || '#1e2124';
        const recipe = this.getSelectedRecipe();
        const bp = recipe?.blueprint || null;

        const isIntact = (c, r) => r >= 0 && r < 8 && c >= 0 && c < 8 && Boolean(this.grid[r]?.[c]?.intact);

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const cell = this.grid[r]?.[c];
                const isTarget = Boolean(bp && bp[r][c] === 1);
                let tx = gx + c * T;
                let ty = gy + r * T;

                if (!cell || !cell.intact) {
                    // Nếu gọt phạm vào ô cần giữ của hình gợi ý -> báo đỏ mờ
                    if (isTarget && this.state === 'PLAYING') {
                        ctx.fillStyle = 'rgba(231, 76, 60, 0.30)';
                        ctx.fillRect(tx + 2, ty + 2, T - 4, T - 4);
                    }
                    continue;
                }

                if (cell.wobble > 0) {
                    const wm = cell.wobble * 12;
                    tx += Math.round((Math.random() - 0.5) * wm);
                    ty += Math.round((Math.random() - 0.5) * wm);
                }

                // Khối liền khít: phủ trọn T x T không khe hở
                ctx.fillStyle = shades[cell.shade];
                ctx.fillRect(tx, ty, T, T);

                // Vân đá tự nhiên nhẹ
                ctx.fillStyle = speck;
                ctx.fillRect(tx + 6 + cell.crackSeed * 2, ty + 7 + cell.shade * 2, 4, 3);
                ctx.fillRect(tx + Math.max(4, T - 14) - cell.crackSeed, ty + Math.max(4, T - 12) - cell.shade, 3, 3);

                // Bo sáng/tối ở cạnh ngoài tiếp xúc không khí
                if (!isIntact(c, r - 1)) {
                    ctx.fillStyle = hiEdge;
                    ctx.fillRect(tx, ty, T, 4);
                }
                if (!isIntact(c - 1, r)) {
                    ctx.fillStyle = hiEdge;
                    ctx.fillRect(tx, ty, 4, T);
                }
                if (!isIntact(c, r + 1)) {
                    ctx.fillStyle = shEdge;
                    ctx.fillRect(tx, ty + T - 4, T, 4);
                }
                if (!isIntact(c + 1, r)) {
                    ctx.fillStyle = shEdge;
                    ctx.fillRect(tx + T - 4, ty, 4, T);
                }

                // Ô vuông gợi ý hình dạng (blueprint hint)
                if (isTarget) {
                    ctx.fillStyle = this.state === 'WON' ? 'rgba(46, 204, 113, 0.28)' : 'rgba(84, 185, 255, 0.24)';
                    ctx.fillRect(tx + 3, ty + 3, T - 6, T - 6);
                }

                // Vết nứt nếu ô đã nhận sát thương
                if (cell.hp < 100) {
                    ctx.strokeStyle = crackCol;
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.moveTo(tx + T * 0.2, ty + T * 0.2);
                    ctx.lineTo(tx + T * 0.5, ty + T * 0.5);
                    if (cell.hp < 70) ctx.lineTo(tx + T * 0.8, ty + T * 0.4);
                    if (cell.hp < 45) {
                        ctx.moveTo(tx + T * 0.5, ty + T * 0.5);
                        ctx.lineTo(tx + T * 0.4, ty + T * 0.82);
                    }
                    ctx.stroke();
                }

                // Chớp trắng lúc va chạm
                if (cell.flash > 0) {
                    ctx.fillStyle = `rgba(255, 255, 255, ${cell.flash * 3})`;
                    ctx.fillRect(tx, ty, T, T);
                }
            }
        }

        // Chỉ vẽ đường line khoanh ô khi chuột đang di vào ô đó
        if (this.state === 'PLAYING' && this.hoverCell.col >= 0 && this.hoverCell.row >= 0) {
            const { col, row } = this.hoverCell;
            if (isIntact(col, row)) {
                const hx = gx + col * T;
                const hy = gy + row * T;
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 224, 130, 0.95)';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.roundRect(hx + 1.5, hy + 1.5, T - 3, T - 3, 6);
                ctx.stroke();
                ctx.restore();
            }
        }
    },

    render(ctx, canvasWidth, canvasHeight, game) {
        if (!this.isOpen) return;

        // Hiệu ứng mở mượt mà (easeOutCubic)
        const ease = 1 - Math.pow(1 - Math.min(1, this.openAnim), 3);

        // Nền tối mờ nhẹ chỉ phủ nửa trái màn hình, để nửa phải hiện rõ Player + Rock
        const splitX = Math.floor(canvasWidth * 0.64);
        ctx.save();
        const bgGrad = ctx.createLinearGradient(0, 0, splitX + 60, 0);
        bgGrad.addColorStop(0, `rgba(10, 14, 22, ${0.58 * ease})`);
        bgGrad.addColorStop(0.82, `rgba(10, 14, 22, ${0.42 * ease})`);
        bgGrad.addColorStop(1, 'rgba(10, 14, 22, 0)');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, splitX + 60, canvasHeight);
        ctx.restore();

        const stationSprite = this.getStationSprite(this.station);
        const rawW = stationSprite ? stationSprite.naturalWidth : 192;
        const rawH = stationSprite ? stationSprite.naturalHeight : 152;
        const baseScale = this.station?.scale || 3.3;

        // Co nhẹ nếu cửa sổ nhỏ để toàn bộ cột chọn + tảng đá nằm gọn trong nửa trái
        const colW = 84;
        const colGap = 16;
        const maxBoulderW = Math.max(260, splitX - colW - colGap - 36);
        const maxBoulderH = Math.max(220, canvasHeight - 130);
        const fitScale = Math.min(baseScale, maxBoulderW / rawW, maxBoulderH / rawH);
        const ratio = fitScale / baseScale;

        const w = Math.round(rawW * fitScale);
        const h = Math.round(rawH * fitScale);
        this.tileSize = Math.max(22, Math.round((this.station?.tileSize || 42) * ratio));

        const totalLeftW = colW + colGap + w;
        const leftStartX = Math.max(18, Math.floor((splitX - totalLeftW) / 2));
        const x = leftStartX + colW + colGap;
        const y = Math.floor((canvasHeight - h) / 2) - 22;
        this.bounds = { x, y, w, h };

        const gridW = 8 * this.tileSize;
        const off = this.station?.sheetOffset || { x: 0, y: -9 };
        this.gridOffset = {
            x: Math.floor((w - gridW) / 2) + Math.round(off.x * ratio),
            y: Math.floor((h - gridW) / 2) + Math.round(off.y * ratio)
        };
        const gx = x + this.gridOffset.x;
        const gy = y + this.gridOffset.y;

        ctx.save();
        // Trượt nhẹ + zoom-in mượt khi mở
        const pivotX = leftStartX + totalLeftW / 2;
        const pivotY = y + h / 2;
        const animScale = 0.88 + 0.12 * ease;
        ctx.globalAlpha = ease;
        ctx.translate(pivotX - (1 - ease) * 40, pivotY);
        ctx.scale(animScale, animScale);
        ctx.translate(-pivotX, -pivotY);

        // Cột chọn blueprint gợi ý ở rìa trái (Rìu / Cúp / Dao) + ô chọn công cụ gọt bên dưới
        const cardH = Math.min(82, Math.floor((h - 90) / 3));
        const colTotalH = cardH * 3 + 10 * 2 + 14 + colW;
        const colStartY = Math.floor(y + (h - colTotalH) / 2);
        this.renderRecipeColumn(ctx, leftStartX, colStartY, colW, cardH, 10);
        this.renderToolSlot(ctx, leftStartX, colStartY + cardH * 3 + 10 * 2 + 14, colW, game);

        // Rung lắc toàn tảng đá khi đập
        if (this.shakeTimer > 0 && this.shakeDur > 0) {
            const k = this.shakeTimer / this.shakeDur;
            const mag = this.shakeMag * k * k;
            ctx.translate(Math.round((Math.random() - 0.5) * mag), Math.round((Math.random() - 0.5) * mag));
        }

        // Bóng mềm dưới tảng đá
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h - 10, w * 0.42, 18, 0, 0, Math.PI * 2);
        ctx.fill();

        // Vẽ tảng đá nền (phóng to 1.5x)
        if (stationSprite) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(stationSprite, x, y, w, h);
        }

        // Vùng sáng nhẹ nếu đang kéo đúng nguyên liệu lơ lửng trên tảng đá
        if (this.state === 'IDLE' && this.dragState?.moved && this.isPointOnBoulder(this.dragState.x, this.dragState.y)) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.beginPath();
            ctx.ellipse(x + w / 2, y + h / 2, w * 0.36, h * 0.36, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Sheet 8x8 liền mạch kèm thanh tiến độ thẳng đứng bên trái
        if (this.state === 'PLAYING' || this.state === 'WON') {
            this.renderVerticalProgressBar(ctx, gx - 14, gy, gridW);
            ctx.save();
            if (this.shakeTimer > 0 && this.shakeDur > 0) {
                const k = this.shakeTimer / this.shakeDur;
                const mag = this.shakeMag * 0.5 * k;
                ctx.translate(Math.round((Math.random() - 0.5) * mag), Math.round((Math.random() - 0.5) * mag));
            }
            this.renderSeamlessSheet(ctx, gx, gy);
            ctx.restore();
        }

        // Vòng va chạm & hạt bắn ra
        for (const im of this.impacts) {
            const k = 1 - im.life / im.max;
            const col = im.grade === 'PERFECT' ? '123, 237, 159'
                : im.grade === 'ERROR' ? '255, 77, 77'
                : im.grade === 'STRONG' ? '255, 159, 67' : '255, 255, 255';
            ctx.strokeStyle = `rgba(${col}, ${1 - k})`;
            ctx.lineWidth = im.grade === 'PERFECT' ? 3 : 2;
            ctx.beginPath();
            ctx.arc(gx + im.x, gy + im.y, 6 + k * (im.grade === 'PERFECT' ? 28 : 18), 0, Math.PI * 2);
            ctx.stroke();
        }

        for (const p of this.particles) {
            ctx.globalAlpha = p.dust ? Math.max(0, p.life / p.max) : 1;
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(gx + p.x), Math.round(gy + p.y), p.size, p.size);
        }
        ctx.globalAlpha = 1;

        // Bàn tay cầm đá
        this.renderHand(ctx, gx, gy);

        // Thanh lực chỉ hiện khi nhấn giữ chuột
        this.renderPowerBar(ctx, gx, y + h + 8, gridW, game);

        ctx.restore();

        // Vật phẩm đang kéo từ Hotbar
        this.renderDraggedItem(ctx);
    }
};

window.KNAP_SKILL = KNAP_SKILL;
window.RockCraftingUI = RockCraftingUI;
