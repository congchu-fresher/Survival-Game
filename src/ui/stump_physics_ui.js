/**
 * Island Adventure - Physics-Based Tree Stump Log-Splitting UI
 * ------------------------------------------------------------
 * Left : Interactive 60 FPS pixel-art Canvas with Tree_Stump.png (200x200),
 *        upright log (Stump_Log.png / Stump_HalfLog.png), wood-chip particles,
 *        and 2D rigid-body falling/bouncing split wood pieces that can be
 *        dragged back onto the stump to split even smaller (whole -> half -> stick)!
 * Right: Player's real Inventory & Hotbar (drag wood onto stump or click to place).
 */

const StumpPhysicsUI = {
    canvas: null,
    ctx: null,
    rafId: null,
    lastTs: 0,
    stationUI: null,

    // Preloaded pixel-art images
    imgs: { stump: null, log: null, half: null, ready: false },

    // Live 2D physics pieces on/falling to the ground
    pieces: [],       // { id, itemId, tier: 'half'|'quarter', x, y, vx, vy, angle, angVel, w, h, grounded, flipped }
    chips: [],        // Wood chip splash particles
    dragPiece: null,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    logShake: 0,
    stumpDropHover: false,

    // Stage geometry (420x420)
    W: 420,
    H: 420,
    STUMP_X: 210,
    STUMP_Y: 382,     // Ground contact Y
    STUMP_TOP_Y: 250, // Flat top surface of Tree_Stump.png

    _ensureImages() {
        if (this.imgs.stump) return;
        const load = (src) => {
            const im = new Image();
            im.src = src;
            return im;
        };
        this.imgs.stump = load('assets/UI_Pack/Tree_Stump.png');
        this.imgs.log   = load('assets/UI_Pack/Stump_Log.png');
        this.imgs.half  = load('assets/UI_Pack/Stump_HalfLog.png');
    },

    /** Returns splittable tier ('whole' | 'half' | null) for an item ID. */
    getWoodTier(itemId) {
        if (itemId === 'wood' || itemId === 'debarked_log' || itemId === 'dry_wood') return 'whole';
        if (itemId === 'firewood') return 'half';
        return null;
    },

    renderHtml(stationUI) {
        const obj = stationUI.targetObj;
        const log = obj?.stumpLog;
        const hasPieces = this.pieces.length > 0;

        let actionLabel = 'Đặt gỗ từ Túi đồ vào gốc cây';
        let canAction = false;
        if (log) {
            const hits = log.splitHits || 0;
            const maxH = log.splitMax || 2;
            const targetName = log.tier === 'half' ? 'Que Gỗ ×2' : 'Củi Chẻ ×2';
            actionLabel = `🪓 Chẻ Đôi → ${targetName} (${hits}/${maxH}) [SPACE]`;
            canAction = true;
        }

        return `
            <div style="display:flex;align-items:center;justify-content:center;gap:28px;max-width:96vw;padding:12px;">
                <!-- TRÁI: Sân khấu Gốc Cây có vật lý 2D rơi / nảy / kéo lại lên gốc -->
                <div style="display:flex;flex-direction:column;align-items:center;gap:10px;">
                    <div id="stump-canvas-wrap" style="position:relative;width:420px;height:420px;display:flex;align-items:center;justify-content:center;">
                        <canvas id="stumpPhysicsCanvas" width="420" height="420" style="width:420px;height:420px;image-rendering:pixelated;cursor:pointer;"></canvas>
                    </div>
                    <div style="display:flex;gap:8px;align-items:center;">
                        <button data-act="stump-split" ${canAction ? '' : 'disabled'} style="padding:8px 16px;background:${canAction ? '#b45309' : 'rgba(30,41,59,0.75)'};color:#fff;border:2px solid ${canAction ? '#facc15' : '#475569'};border-radius:7px;cursor:${canAction ? 'pointer' : 'not-allowed'};font-family:inherit;font-size:12px;font-weight:bold;opacity:${canAction ? 1 : 0.6};">
                            ${actionLabel}
                        </button>
                        ${log ? `<button data-act="stump-take" style="padding:8px 11px;background:#334155;color:#fff;border:1px solid #64748b;border-radius:7px;cursor:pointer;font-family:inherit;font-size:11px;">Lấy lại</button>` : ''}
                        ${hasPieces ? `<button data-act="stump-collect-ground" style="padding:8px 12px;background:#15803d;color:#fff;border:2px solid #4ade80;border-radius:7px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:bold;">Nhặt (${this.pieces.length})</button>` : ''}
                    </div>
                    <div id="stump-feedback-line" style="min-height:18px;padding:3px 10px;background:rgba(15,23,42,0.82);border:1px solid #334155;border-radius:6px;font-size:11px;color:${stationUI.lastFeedbackColor || '#cbd5e1'};text-align:center;">
                        ${stationUI.lastFeedback || 'Kéo gỗ từ túi lên gốc cây • Bấm vào gỗ để chẻ • Kéo mảnh đã chẻ lên gốc để chẻ nhỏ hơn'}
                    </div>
                </div>

                <!-- PHẢI: Túi đồ & Hotbar thực tế của nhân vật -->
                <div style="width:276px;background:rgba(16,22,38,0.94);border:2px solid #d4af37;border-radius:10px;padding:12px;box-shadow:0 12px 32px rgba(0,0,0,0.65);">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid #334155;">
                        <div style="font-size:12px;color:#facc15;font-weight:bold;">🎒 TÚI ĐỒ NHÂN VẬT</div>
                        <button data-act="close" style="background:#334155;color:#fff;border:none;border-radius:4px;padding:3px 8px;cursor:pointer;font-family:inherit;font-size:11px;">✕</button>
                    </div>
                    <div id="stump-bag-grid" class="ui-bag-grid" style="max-height:230px;margin-bottom:10px;"></div>
                    <div style="font-size:11px;color:#63c5ea;margin-bottom:5px;">Hotbar</div>
                    <div id="stump-hotbar-grid" class="ui-modal-hotbar-grid" style="padding-top:0;border-top:none;"></div>
                </div>
            </div>
        `;
    },

    mount(stationUI) {
        this._ensureImages();
        this.stationUI = stationUI;
        this.canvas = stationUI.overlay?.querySelector('#stumpPhysicsCanvas') || null;
        this.ctx = this.canvas ? this.canvas.getContext('2d') : null;

        this._populateInventory(stationUI);
        this._wireCanvasInteractions(stationUI);
        this.startLoop();
    },

    /** Safely returns any uncollected physical pieces on the ground back to player inventory on close. */
    cleanupAndCollectAll(stationUI) {
        this.stopLoop();
        this.dragPiece = null;
        this.chips = [];
        if (this.pieces.length > 0 && stationUI) {
            const counts = {};
            for (const pc of this.pieces) {
                counts[pc.itemId] = (counts[pc.itemId] || 0) + 1;
            }
            this.pieces = [];
            for (const [id, cnt] of Object.entries(counts)) {
                stationUI._giveOrDrop(id, cnt);
            }
            stationUI.game?.uiPack?.renderHotbar?.(stationUI.game);
            stationUI.game?.refreshModalGrids?.();
        }
    },

    collectAllGroundPieces(stationUI) {
        if (this.pieces.length === 0 || !stationUI) return;
        const counts = {};
        for (const pc of this.pieces) {
            counts[pc.itemId] = (counts[pc.itemId] || 0) + 1;
        }
        const total = this.pieces.length;
        this.pieces = [];
        for (const [id, cnt] of Object.entries(counts)) {
            stationUI._giveOrDrop(id, cnt);
        }
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        stationUI.game?.uiPack?.renderHotbar?.(stationUI.game);
        stationUI.game?.refreshModalGrids?.();
        stationUI.lastFeedback = `Đã nhặt ${total} khúc gỗ vào túi đồ!`;
        stationUI.lastFeedbackColor = '#4ade80';
        stationUI.render();
    },

    /** Called by SurvivalStationsUI when a log on the stump completes splitting into 2 physical halves! */
    spawnSplitPieces(parentTier) {
        const isHalf = parentTier === 'half';
        const childItemId = isHalf ? 'stick' : 'firewood';
        const childTier = isHalf ? 'quarter' : 'half';
        const pw = isHalf ? 30 : 44;
        const ph = isHalf ? 62 : 88;
        const startY = this.STUMP_TOP_Y - ph * 0.45;

        // Spawn left & right flying pieces with real 2D ballistic impulse & spin
        for (const dir of [-1, 1]) {
            this.pieces.push({
                id: `${Date.now()}_${Math.random()}`,
                itemId: childItemId,
                tier: childTier,
                x: this.STUMP_X + dir * 16,
                y: startY,
                vx: dir * (95 + Math.random() * 45),
                vy: -(145 + Math.random() * 45),
                angle: dir * 0.15,
                angVel: dir * (3.2 + Math.random() * 1.8),
                w: pw,
                h: ph,
                grounded: false,
                flipped: dir > 0
            });
        }
        this.spawnChips(this.STUMP_X, this.STUMP_TOP_Y - 30, 14);
    },

    spawnChips(x, y, count = 8) {
        for (let i = 0; i < count; i++) {
            const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
            const spd = 70 + Math.random() * 130;
            this.chips.push({
                x, y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 40,
                size: 3 + Math.floor(Math.random() * 4),
                color: i % 2 === 0 ? '#d9a066' : '#8b5a2b',
                life: 0.45 + Math.random() * 0.35
            });
        }
    },

    triggerHitEffect() {
        this.logShake = 0.16;
        this.spawnChips(this.STUMP_X, this.STUMP_TOP_Y - 46, 8);
    },

    _populateInventory(stationUI) {
        const game = stationUI.game;
        if (!stationUI.overlay || !game?.player) return;
        const p = game.player;

        const buildSlot = (slotData) => {
            const cell = document.createElement('div');
            cell.className = 'ui-slot';
            cell.style.position = 'relative';
            if (slotData && slotData.id && slotData.count > 0) {
                const def = ITEMS[slotData.id];
                const canSplit = this.getWoodTier(slotData.id) !== null;
                if (typeof createItemIconElement === 'function' && def) {
                    const icon = createItemIconElement(def, 'ui-slot-icon');
                    if (icon) cell.appendChild(icon);
                }
                if (slotData.count > 1) {
                    const cnt = document.createElement('span');
                    cnt.className = 'ui-slot-count';
                    cnt.textContent = `${slotData.count}`;
                    cell.appendChild(cnt);
                }
                cell.title = def
                    ? `${def.name} (x${slotData.count})${canSplit ? ' — Kéo hoặc bấm để đặt lên gốc cây' : ''}`
                    : slotData.id;

                if (canSplit) {
                    cell.draggable = true;
                    cell.style.cursor = 'grab';
                    cell.style.boxShadow = '0 0 0 1px rgba(250,204,21,0.55) inset';
                    cell.addEventListener('dragstart', (e) => {
                        this._draggingInvItem = slotData.id;
                        if (e.dataTransfer) {
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', slotData.id);
                        }
                    });
                    cell.addEventListener('dragend', () => {
                        this._draggingInvItem = null;
                        this.stumpDropHover = false;
                    });
                    cell.addEventListener('click', (e) => {
                        e.stopPropagation();
                        stationUI._placeLogOnStump(slotData.id);
                    });
                } else {
                    cell.style.opacity = '0.45';
                }
            }
            return cell;
        };

        const bagGrid = stationUI.overlay.querySelector('#stump-bag-grid');
        if (bagGrid) {
            bagGrid.innerHTML = '';
            const bag = Array.isArray(p.inventory) ? p.inventory : [];
            const len = Math.max(16, bag.length);
            for (let i = 0; i < len; i++) bagGrid.appendChild(buildSlot(bag[i]));
        }
        const hbGrid = stationUI.overlay.querySelector('#stump-hotbar-grid');
        if (hbGrid) {
            hbGrid.innerHTML = '';
            const hb = Array.isArray(p.hotbar) ? p.hotbar : [];
            for (let i = 0; i < 8; i++) hbGrid.appendChild(buildSlot(hb[i]));
        }
    },

    _wireCanvasInteractions(stationUI) {
        if (!this.canvas) return;
        const c = this.canvas;

        const getPos = (e) => {
            const rect = c.getBoundingClientRect();
            return {
                x: (e.clientX - rect.left) * (this.W / rect.width),
                y: (e.clientY - rect.top) * (this.H / rect.height)
            };
        };

        // HTML5 Drag & Drop from right-side Player Inventory onto Canvas Stump
        c.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.stumpDropHover = true;
        });
        c.addEventListener('dragleave', () => {
            this.stumpDropHover = false;
        });
        c.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.stumpDropHover = false;
            const itemId = this._draggingInvItem || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
            this._draggingInvItem = null;
            if (itemId && this.getWoodTier(itemId)) {
                stationUI._placeLogOnStump(itemId);
            }
        });

        // Mouse down on canvas: grab ground piece OR chop log standing on stump
        c.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const pos = getPos(e);

            // 1. Check top-most physical ground piece first (so user can grab & drag it back up to stump!)
            for (let i = this.pieces.length - 1; i >= 0; i--) {
                const pc = this.pieces[i];
                const hitR = Math.max(pc.w, pc.h) * 0.55;
                if (Math.hypot(pos.x - pc.x, pos.y - pc.y) <= hitR) {
                    this.dragPiece = pc;
                    this.dragStartX = pos.x;
                    this.dragStartY = pos.y;
                    this.dragMoved = false;
                    pc.vx = 0;
                    pc.vy = 0;
                    pc.angVel = 0;
                    pc.grounded = false;
                    return;
                }
            }

            // 2. Check clicking on the upright log on top of the stump -> chop!
            const log = stationUI.targetObj?.stumpLog;
            if (log) {
                const dx = Math.abs(pos.x - this.STUMP_X);
                const dy = pos.y - (this.STUMP_TOP_Y - 46);
                if (dx <= 62 && Math.abs(dy) <= 68) {
                    stationUI._splitLogOnStump();
                }
            }
        });

        const onMove = (e) => {
            if (!this.dragPiece || !this.canvas) return;
            const pos = getPos(e);
            if (Math.hypot(pos.x - this.dragStartX, pos.y - this.dragStartY) > 6) {
                this.dragMoved = true;
            }
            this.dragPiece.x = Math.max(24, Math.min(this.W - 24, pos.x));
            this.dragPiece.y = Math.max(30, Math.min(this.STUMP_Y - 12, pos.y));
            this.dragPiece.angle *= 0.82; // Straighten upright as user lifts it toward stump
            const overStump = Math.abs(pos.x - this.STUMP_X) <= 72 && pos.y <= this.STUMP_TOP_Y + 35 && pos.y >= this.STUMP_TOP_Y - 120;
            this.stumpDropHover = overStump && !stationUI.targetObj?.stumpLog && this.getWoodTier(this.dragPiece.itemId) !== null;
        };

        const onUp = (e) => {
            if (!this.dragPiece) return;
            const pc = this.dragPiece;
            this.dragPiece = null;
            this.stumpDropHover = false;

            const overStump = Math.abs(pc.x - this.STUMP_X) <= 72 && pc.y <= this.STUMP_TOP_Y + 35 && pc.y >= this.STUMP_TOP_Y - 120;

            // Case A: Dropped a splittable half-log onto empty stump -> place it on stump to split smaller!
            if (this.dragMoved && overStump && !stationUI.targetObj?.stumpLog && this.getWoodTier(pc.itemId)) {
                const idx = this.pieces.indexOf(pc);
                if (idx >= 0) this.pieces.splice(idx, 1);
                stationUI._placeDirectLogOnStump(pc.itemId);
                return;
            }

            // Case B: Quick click (no drag) -> pick up this piece into inventory!
            if (!this.dragMoved) {
                const idx = this.pieces.indexOf(pc);
                if (idx >= 0) this.pieces.splice(idx, 1);
                stationUI._giveOrDrop(pc.itemId, 1);
                if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
                stationUI.game?.uiPack?.renderHotbar?.(stationUI.game);
                stationUI.game?.refreshModalGrids?.();
                stationUI.lastFeedback = `Đã nhặt 1 ${ITEMS[pc.itemId]?.name || pc.itemId}!`;
                stationUI.lastFeedbackColor = '#4ade80';
                stationUI.render();
                return;
            }

            // Case C: Released in mid-air -> let gravity drop & bounce it back to ground
            pc.vy = 20;
            pc.angVel = (Math.random() - 0.5) * 3.0;
        };

        // Bind once on canvas + window cleanup
        if (this._onWinMove) window.removeEventListener('mousemove', this._onWinMove);
        if (this._onWinUp) window.removeEventListener('mouseup', this._onWinUp);
        this._onWinMove = onMove;
        this._onWinUp = onUp;
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    },

    startLoop() {
        if (this.rafId) return;
        this.lastTs = performance.now();
        const tick = (now) => {
            if (!this.stationUI || !this.stationUI.isOpen || this.stationUI.mode !== 'tree_stump') {
                this.stopLoop();
                return;
            }
            const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
            this.lastTs = now;
            this._stepPhysics(dt);
            this._draw();
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    },

    stopLoop() {
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        if (this._onWinMove) { window.removeEventListener('mousemove', this._onWinMove); this._onWinMove = null; }
        if (this._onWinUp) { window.removeEventListener('mouseup', this._onWinUp); this._onWinUp = null; }
    },

    _stepPhysics(dt) {
        if (this.logShake > 0) this.logShake = Math.max(0, this.logShake - dt);

        const gravity = 680;
        for (let i = 0; i < this.pieces.length; i++) {
            const pc = this.pieces[i];
            if (pc === this.dragPiece) continue;
            if (pc.grounded) continue;

            pc.vy += gravity * dt;
            pc.x += pc.vx * dt;
            pc.y += pc.vy * dt;
            pc.angle += pc.angVel * dt;

            // Keep inside canvas walls
            const pad = 26;
            if (pc.x < pad) { pc.x = pad; pc.vx = Math.abs(pc.vx) * 0.45; }
            else if (pc.x > this.W - pad) { pc.x = this.W - pad; pc.vx = -Math.abs(pc.vx) * 0.45; }

            // Ground collision & bounce
            const restY = this.STUMP_Y - 10;
            if (pc.y >= restY) {
                pc.y = restY;
                if (Math.abs(pc.vy) > 65) {
                    pc.vy = -pc.vy * 0.30;
                    pc.vx *= 0.68;
                    pc.angVel *= 0.55;
                } else {
                    pc.vy = 0;
                    pc.vx *= 0.80;
                    pc.angVel = 0;
                    // Settle naturally lying flat (~±1.4 rad)
                    const targetAng = pc.flipped ? 1.42 : -1.42;
                    pc.angle += (targetAng - pc.angle) * Math.min(1, dt * 14);
                    if (Math.abs(pc.vx) < 4 && Math.abs(targetAng - pc.angle) < 0.05) {
                        pc.vx = 0;
                        pc.angle = targetAng;
                        pc.grounded = true;
                    }
                }
            }
        }

        // Step wood chip particles
        for (let i = this.chips.length - 1; i >= 0; i--) {
            const ch = this.chips[i];
            ch.life -= dt;
            if (ch.life <= 0) { this.chips.splice(i, 1); continue; }
            ch.vy += 520 * dt;
            ch.x += ch.vx * dt;
            ch.y += ch.vy * dt;
        }
    },

    _draw() {
        const ctx = this.ctx;
        if (!ctx) return;
        ctx.clearRect(0, 0, this.W, this.H);
        ctx.imageSmoothingEnabled = false;

        // Subtle ground shadow under the stump & fallen wood
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.ellipse(this.STUMP_X, this.STUMP_Y + 4, 155, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 1. Draw Tree_Stump.png (200x200)
        if (this.imgs.stump && this.imgs.stump.complete && this.imgs.stump.naturalWidth > 0) {
            ctx.drawImage(this.imgs.stump, this.STUMP_X - 100, this.STUMP_Y - 196, 200, 200);
        }

        // Drop highlight ring on top of stump when dragging wood over it
        const log = this.stationUI?.targetObj?.stumpLog;
        if (!log && this.stumpDropHover) {
            ctx.save();
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.ellipse(this.STUMP_X, this.STUMP_TOP_Y + 4, 54, 18, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 2. Draw upright log on top of stump (whole Stump_Log.png OR half Stump_HalfLog.png)
        if (log) {
            const isHalf = log.tier === 'half';
            const img = isHalf ? this.imgs.half : this.imgs.log;
            if (img && img.complete && img.naturalWidth > 0) {
                const dw = isHalf ? 48 : 96;
                const dh = 96;
                const shakeX = this.logShake > 0 ? Math.sin(this.logShake * 80) * 5 : 0;
                ctx.save();
                ctx.translate(this.STUMP_X + shakeX, this.STUMP_TOP_Y + 6);
                ctx.drawImage(img, -dw * 0.5, -dh, dw, dh);
                ctx.restore();
            }
        }

        // 3. Draw physical falling / grounded / dragged split wood pieces
        for (let i = 0; i < this.pieces.length; i++) {
            const pc = this.pieces[i];
            const img = this.imgs.half;
            if (!img || !img.complete || !img.naturalWidth) continue;

            // Shadow on ground below each piece
            const distFromGround = Math.max(0, (this.STUMP_Y - 10) - pc.y);
            const shScale = Math.max(0.4, 1 - distFromGround / 280);
            ctx.save();
            ctx.fillStyle = `rgba(0, 0, 0, ${(0.32 * shScale).toFixed(2)})`;
            ctx.beginPath();
            ctx.ellipse(pc.x, this.STUMP_Y + 2, pc.h * 0.35 * shScale, 7 * shScale, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.translate(pc.x, pc.y);
            ctx.rotate(pc.angle);
            if (pc.flipped) ctx.scale(-1, 1);
            if (pc === this.dragPiece) {
                ctx.filter = 'brightness(1.18)';
            }
            ctx.drawImage(img, -pc.w * 0.5, -pc.h * 0.5, pc.w, pc.h);
            ctx.restore();
        }

        // 4. Wood chip particles
        for (let i = 0; i < this.chips.length; i++) {
            const ch = this.chips[i];
            ctx.fillStyle = ch.color;
            ctx.fillRect(Math.round(ch.x), Math.round(ch.y), ch.size, ch.size);
        }
    }
};

window.StumpPhysicsUI = StumpPhysicsUI;
