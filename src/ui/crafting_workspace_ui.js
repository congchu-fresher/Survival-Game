/**
 * Island Adventure - Interactive Angled 2D Crafting Workspace UI
 * Provides Header, Materials Panel, Angled 2D Interactive Canvas, Instruction Panel, and Toolbar.
 */

const CraftingWorkspaceUI = {
    isOpen: false,
    _game: null,
    _overlay: null,
    _canvas: null,
    _ctx: null,
    _rafId: null,
    _keyHandler: null,

    // Drag state (either dragging a new item from Materials Panel or moving a placed component)
    _drag: null, // { kind: 'new'|'move', itemId, uid?, sx, sy, wx, wy }
    _statusMsg: '',
    _statusColor: '#ffeaa7',

    ensureDOM() {
        if (this._overlay) return this._overlay;

        const overlay = document.createElement('div');
        overlay.id = 'craftingWorkspaceOverlay';
        overlay.style.cssText = [
            'position:fixed', 'inset:0', 'z-index:1350',
            'display:none', 'align-items:center', 'justify-content:center',
            'background:rgba(6, 10, 18, 0.76)', 'backdrop-filter:blur(2px)',
            'font-family:monospace', 'user-select:none'
        ].join(';');

        overlay.innerHTML = `
            <div id="cwShell" style="width:min(960px, 95vw);height:min(620px, 90vh);display:flex;flex-direction:column;background:#141c2b;border:2px solid #f7d547;border-radius:8px;box-shadow:0 18px 48px rgba(0,0,0,0.75);color:#ecf0f1;overflow:hidden;">
                <!-- A. Header -->
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;background:#0e1522;border-bottom:1px solid rgba(255,255,255,0.12);">
                    <div style="min-width:0;">
                        <div style="display:flex;align-items:center;gap:8px;">
                            <span id="cwTitle" style="font-size:15px;font-weight:bold;color:#f7d547;">Xưởng Chế Tạo</span>
                            <span id="cwCategory" style="font-size:10px;padding:2px 6px;border-radius:3px;background:rgba(116,185,255,0.16);color:#74b9ff;border:1px solid rgba(116,185,255,0.35);"></span>
                            <span id="cwStageBadge" style="font-size:10px;padding:2px 6px;border-radius:3px;background:rgba(247,213,71,0.15);color:#ffeaa7;"></span>
                        </div>
                        <div id="cwHint" style="font-size:11px;color:#9fb3c8;margin-top:3px;"></div>
                    </div>
                    <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                        <div style="width:120px;">
                            <div style="font-size:9px;color:#9fb3c8;text-align:right;margin-bottom:2px;" id="cwProgressText">0%</div>
                            <div style="height:6px;background:#202b3d;border-radius:3px;overflow:hidden;border:1px solid #35465e;">
                                <div id="cwProgressBar" style="height:100%;width:0%;background:#7bed9f;transition:width 0.2s;"></div>
                            </div>
                        </div>
                        <button id="cwBtnClose" type="button" style="background:#34435a;color:#fff;border:1px solid #536885;border-radius:4px;padding:4px 9px;cursor:pointer;font-family:monospace;font-weight:bold;" title="Tạm đóng (giữ tiến trình)">✕</button>
                    </div>
                </div>

                <!-- Main Body: Materials | Angled 2D Canvas | Instructions -->
                <div style="flex:1;min-height:0;display:flex;gap:0;">
                    <!-- B. Materials Panel -->
                    <div style="width:205px;flex-shrink:0;display:flex;flex-direction:column;background:#101724;border-right:1px solid rgba(255,255,255,0.10);padding:10px;">
                        <div style="font-size:11px;font-weight:bold;color:#f7d547;margin-bottom:6px;">🎒 VẬT LIỆU TÚI ĐỒ</div>
                        <div style="font-size:10px;color:#7f95b0;margin-bottom:8px;">Kéo thả vào bàn làm việc</div>
                        <div id="cwMaterials" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:6px;"></div>
                    </div>

                    <!-- C. Angled 2D Assembly Canvas -->
                    <div id="cwCanvasWrap" style="flex:1;min-width:0;position:relative;background:#0b111c;display:flex;align-items:center;justify-content:center;overflow:hidden;">
                        <canvas id="cwCanvas" width="520" height="430" style="width:100%;height:100%;display:block;cursor:grab;"></canvas>
                        <div id="cwToast" style="position:absolute;bottom:10px;left:50%;transform:translateX(-50%);padding:4px 10px;border-radius:4px;background:rgba(10,14,24,0.88);border:1px solid rgba(255,255,255,0.16);font-size:11px;color:#ffeaa7;pointer-events:none;display:none;"></div>
                    </div>

                    <!-- D. Instruction & Validation Panel -->
                    <div style="width:235px;flex-shrink:0;display:flex;flex-direction:column;background:#101724;border-left:1px solid rgba(255,255,255,0.10);padding:10px;gap:8px;overflow-y:auto;">
                        <div style="font-size:11px;font-weight:bold;color:#74b9ff;" id="cwStageTitle">Hướng dẫn</div>
                        <div id="cwChecklist" style="display:flex;flex-direction:column;gap:5px;font-size:11px;"></div>
                        <div id="cwValidationBox" style="padding:7px 8px;border-radius:5px;font-size:11px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.12);"></div>
                        <div id="cwQualityBox" style="margin-top:auto;padding:8px;border-radius:5px;background:rgba(247,213,71,0.08);border:1px solid rgba(247,213,71,0.28);font-size:11px;"></div>
                    </div>
                </div>

                <!-- E. Toolbar -->
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:#0e1522;border-top:1px solid rgba(255,255,255,0.12);flex-wrap:wrap;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button id="cwRotL" type="button" class="cw-btn">⟲ Q</button>
                        <button id="cwRotR" type="button" class="cw-btn">⟳ E</button>
                        <button id="cwRot90" type="button" class="cw-btn">↻ 90° [R]</button>
                        <button id="cwRemove" type="button" class="cw-btn">🗑 Gỡ [Del]</button>
                        <button id="cwUndo" type="button" class="cw-btn">↶ Hoàn tác</button>
                        <button id="cwRedo" type="button" class="cw-btn">↷ Làm lại</button>
                    </div>
                    <div style="display:flex;gap:8px;">
                        <button id="cwCancel" type="button" class="cw-btn cw-btn-danger">Hủy [Esc]</button>
                        <button id="cwConfirm" type="button" class="cw-btn cw-btn-ok">Xác Nhận Bước [Space]</button>
                    </div>
                </div>
            </div>
        `;

        // Minimal scoped button styling
        const st = document.createElement('style');
        st.textContent = `
            #craftingWorkspaceOverlay .cw-btn {
                background:#223047; color:#ecf0f1; border:1px solid #415678; border-radius:4px;
                padding:5px 9px; font-family:monospace; font-size:11px; font-weight:bold; cursor:pointer;
            }
            #craftingWorkspaceOverlay .cw-btn:hover:not(:disabled) { background:#2e415e; border-color:#74b9ff; }
            #craftingWorkspaceOverlay .cw-btn:disabled { opacity:0.42; cursor:not-allowed; }
            #craftingWorkspaceOverlay .cw-btn-ok { background:#27ae60; border-color:#7bed9f; color:#0a1c12; }
            #craftingWorkspaceOverlay .cw-btn-ok:hover:not(:disabled) { background:#2ecc71; }
            #craftingWorkspaceOverlay .cw-btn-danger { background:#5c242b; border-color:#b84b58; color:#ffcccc; }
            #craftingWorkspaceOverlay .cw-btn-danger:hover { background:#7a2e38; }
        `;
        overlay.appendChild(st);
        document.body.appendChild(overlay);

        this._overlay = overlay;
        this._canvas = overlay.querySelector('#cwCanvas');
        this._ctx = this._canvas.getContext('2d');
        this._bindEvents();
        return overlay;
    },

    _bindEvents() {
        const q = (id) => this._overlay.querySelector(id);
        q('#cwBtnClose').onclick = () => this.close(false); // Suspend & keep session resumable
        q('#cwCancel').onclick = () => this.close(true);    // Full cancel & release reservations
        q('#cwRotL').onclick = () => this._doRotate(-(WORKSPACE_CONFIG?.interaction?.rotateStepDeg || 15));
        q('#cwRotR').onclick = () => this._doRotate(WORKSPACE_CONFIG?.interaction?.rotateStepDeg || 15);
        q('#cwRot90').onclick = () => this._doRotate(90);
        q('#cwRemove').onclick = () => {
            if (CraftingWorkspace.removeSelected()) {
                this._showToast('Đã gỡ chi tiết & trả lại dự trữ.', '#74b9ff');
                this.refreshPanels();
            }
        };
        q('#cwUndo').onclick = () => { if (CraftingWorkspace.undo(this._game)) this.refreshPanels(); };
        q('#cwRedo').onclick = () => { if (CraftingWorkspace.redo(this._game)) this.refreshPanels(); };
        q('#cwConfirm').onclick = () => this._doConfirm();

        // Canvas pointer interactions (select, drag placed components, right-click cancel drag)
        this._canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            if (this._drag) {
                this._drag = null;
                this._showToast('Đã hủy thao tác kéo.', '#9fb3c8');
            }
        });

        this._canvas.addEventListener('mousedown', (e) => {
            if (e.button === 2) {
                if (this._drag) this._drag = null;
                return;
            }
            if (e.button !== 0 || !CraftingWorkspace.session) return;
            const pos = this._getCanvasMouse(e);
            const hit = this._hitTestComponent(pos.sx, pos.sy);
            if (hit) {
                CraftingWorkspace.session.selectedUid = hit.uid;
                if (!hit.locked) {
                    CraftingWorkspace._pushUndo();
                    this._drag = { kind: 'move', uid: hit.uid, itemId: hit.itemId, sx: pos.sx, sy: pos.sy, wx: hit.wx, wy: hit.wy };
                }
                this.refreshPanels();
            } else {
                CraftingWorkspace.session.selectedUid = null;
                this.refreshPanels();
            }
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isOpen || !this._drag) return;
            const pos = this._getCanvasMouse(e);
            const ws = this.screenToWorkspace(pos.sx, pos.sy);
            this._drag.sx = pos.sx;
            this._drag.sy = pos.sy;
            this._drag.wx = ws.wx;
            this._drag.wy = ws.wy;
            if (this._drag.kind === 'move') {
                CraftingWorkspace.moveComponent(this._drag.uid, ws.wx, ws.wy);
                this.refreshPanels();
            }
        });

        window.addEventListener('mouseup', (e) => {
            if (!this.isOpen || !this._drag || e.button !== 0) return;
            const d = this._drag;
            this._drag = null;
            if (d.kind === 'new') {
                const pos = this._getCanvasMouse(e);
                if (pos.inside) {
                    const ws = this.screenToWorkspace(pos.sx, pos.sy);
                    const res = CraftingWorkspace.placeComponent(d.itemId, ws.wx, ws.wy, this._game);
                    if (res.ok) {
                        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
                        this._showToast(res.snapped ? 'Đã khớp vào điểm nối!' : 'Đã đặt lên bàn (kéo vào chấm sáng để khớp).', res.snapped ? '#7bed9f' : '#ffeaa7');
                    } else {
                        this._showToast(res.reason, '#ff7675');
                    }
                    this.refreshPanels();
                }
            } else if (d.kind === 'move') {
                if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
                this.refreshPanels();
            }
        });
    },

    open(recipeId, game, targetZone = null) {
        if (!game || typeof CraftingWorkspace === 'undefined') return false;
        const session = CraftingWorkspace.startSession(recipeId, game, targetZone);
        if (!session) return false;

        this.ensureDOM();
        this._game = game;
        this.isOpen = true;
        this._drag = null;
        this._overlay.style.display = 'flex';
        this._resizeCanvas();

        // Stop player movement immediately when workspace opens
        if (game.player) {
            game.player.vx = 0;
            game.player.vy = 0;
            game.player.isMoving = false;
        }
        game.mouse.left = false;
        game.mouse.right = false;

        this._attachKeys();
        this.refreshPanels();
        this._startLoop();
        return true;
    },

    close(cancelFull = false) {
        if (!this.isOpen) return;
        this.isOpen = false;
        this._drag = null;
        this._detachKeys();
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
        if (this._overlay) this._overlay.style.display = 'none';
        if (cancelFull) {
            CraftingWorkspace.cancelSession(this._game);
        } else {
            CraftingWorkspace.suspendSession();
        }
    },

    _attachKeys() {
        this._detachKeys();
        this._keyHandler = (e) => {
            if (!this.isOpen) return;
            e.stopPropagation();
            if (e.code === 'Escape') {
                e.preventDefault();
                if (this._drag) { this._drag = null; return; }
                this.close(false);
            } else if (e.code === 'KeyQ') {
                e.preventDefault();
                this._doRotate(-(WORKSPACE_CONFIG?.interaction?.rotateStepDeg || 15));
            } else if (e.code === 'KeyE') {
                e.preventDefault();
                this._doRotate(WORKSPACE_CONFIG?.interaction?.rotateStepDeg || 15);
            } else if (e.code === 'KeyR') {
                e.preventDefault();
                this._doRotate(90);
            } else if (e.code === 'Delete' || e.code === 'Backspace') {
                e.preventDefault();
                if (CraftingWorkspace.removeSelected()) this.refreshPanels();
            } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
                e.preventDefault();
                if (CraftingWorkspace.undo(this._game)) this.refreshPanels();
            } else if (e.code === 'Space') {
                e.preventDefault();
                this._doConfirm();
            }
        };
        window.addEventListener('keydown', this._keyHandler, true);
    },

    _detachKeys() {
        if (this._keyHandler) {
            window.removeEventListener('keydown', this._keyHandler, true);
            this._keyHandler = null;
        }
    },

    _doRotate(deg) {
        if (CraftingWorkspace.rotateSelected(deg)) {
            if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
            this.refreshPanels();
        } else {
            this._showToast('Hãy chọn một chi tiết chưa khóa để xoay.', '#9fb3c8');
        }
    },

    _doConfirm() {
        const res = CraftingWorkspace.commitCurrentStage(this._game);
        if (!res.ok) {
            this._showToast(res.reason, '#ff7675');
            return;
        }
        if (res.finished) {
            this.close(false);
        } else {
            if (typeof soundEngine !== 'undefined' && soundEngine.playCraft) soundEngine.playCraft();
            this._showToast('Hoàn thành bước! Chuyển sang bước tiếp theo.', '#7bed9f');
            this.refreshPanels();
        }
    },

    _showToast(msg, color = '#ffeaa7') {
        const el = this._overlay?.querySelector('#cwToast');
        if (!el) return;
        el.textContent = msg;
        el.style.color = color;
        el.style.display = 'block';
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => { if (el) el.style.display = 'none'; }, 2400);
    },

    _resizeCanvas() {
        if (!this._canvas) return;
        const wrap = this._overlay.querySelector('#cwCanvasWrap');
        if (!wrap) return;
        const r = wrap.getBoundingClientRect();
        if (r.width > 40 && r.height > 40) {
            this._canvas.width = Math.round(r.width);
            this._canvas.height = Math.round(r.height);
        }
    },

    _getCanvasMouse(e) {
        const rect = this._canvas.getBoundingClientRect();
        const scaleX = this._canvas.width / Math.max(1, rect.width);
        const scaleY = this._canvas.height / Math.max(1, rect.height);
        const sx = (e.clientX - rect.left) * scaleX;
        const sy = (e.clientY - rect.top) * scaleY;
        const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
        return { sx, sy, inside };
    },

    /** Angled 2D projection: workspace coords (wx, wy, wz) -> canvas screen (x, y). */
    workspaceToScreen(wx, wy, wz = 0) {
        const p = WORKSPACE_CONFIG.projection;
        const cw = this._canvas.width;
        const ch = this._canvas.height;
        const fit = Math.min(cw / 500, ch / 400);
        const cx = cw * 0.5;
        const cy = ch * 0.54;
        const sx = cx + (wx + wy * p.skewX) * p.scaleX * fit;
        const sy = cy + (wy * p.tiltY) * p.scaleY * fit - wz * p.zLiftPx * fit;
        return { x: sx, y: sy, fit };
    },

    /** Exact inverse projection: canvas screen (sx, sy) -> workspace ground plane (wx, wy). */
    screenToWorkspace(sx, sy) {
        const p = WORKSPACE_CONFIG.projection;
        const cw = this._canvas.width;
        const ch = this._canvas.height;
        const fit = Math.min(cw / 500, ch / 400);
        const cx = cw * 0.5;
        const cy = ch * 0.54;
        const wy = (sy - cy) / Math.max(1, p.tiltY * p.scaleY * fit);
        const wx = (sx - cx) / Math.max(1, p.scaleX * fit) - wy * p.skewX;
        return { wx, wy };
    },

    _hitTestComponent(sx, sy) {
        const s = CraftingWorkspace.session;
        if (!s) return null;
        // Reverse depth order so topmost component is selected first
        const sorted = [...s.placed].sort((a, b) => (b.wy + (b.wz || 0) * 0.2) - (a.wy + (a.wz || 0) * 0.2));
        for (const c of sorted) {
            const pt = this.workspaceToScreen(c.wx, c.wy, c.wz || 0);
            if (Math.hypot(sx - pt.x, sy - pt.y) <= 28 * pt.fit) return c;
        }
        return null;
    },

    refreshPanels() {
        const s = CraftingWorkspace.session;
        if (!s || !this._overlay) return;
        const recipe = CraftingWorkspace.getRecipe(s.recipeId);
        const stage = CraftingWorkspace.getCurrentStage();
        if (!recipe || !stage) return;

        const q = (id) => this._overlay.querySelector(id);
        q('#cwTitle').textContent = recipe.name;
        q('#cwCategory').textContent = recipe.category;
        q('#cwStageBadge').textContent = `Bước ${s.stageIndex + 1}/${recipe.stages.length}`;
        q('#cwHint').textContent = stage.instruction;

        const val = CraftingWorkspace.validateCurrentStage();
        const doneSlots = Object.values(val.slotStatus).filter(v => v.ok).length;
        const stageFrac = stage.slots.length > 0 ? doneSlots / stage.slots.length : 1;
        const pct = Math.round(((s.stageIndex + stageFrac) / recipe.stages.length) * 100);
        q('#cwProgressText').textContent = `${pct}%`;
        q('#cwProgressBar').style.width = `${pct}%`;

        // B. Materials panel
        const matWrap = q('#cwMaterials');
        matWrap.innerHTML = '';
        const matIds = CraftingWorkspace.getRecipeMaterialIds(recipe);
        for (const id of matIds) {
            const def = typeof ITEMS !== 'undefined' ? ITEMS[id] : null;
            const avail = CraftingWorkspace.getAvailableCount(id, this._game);
            const resv = CraftingWorkspace.getReservedCount(id);
            const neededNow = stage.slots.some(sl => sl.accepts.includes(id));

            const row = document.createElement('div');
            row.style.cssText = [
                'display:flex', 'align-items:center', 'gap:8px', 'padding:6px 7px', 'border-radius:5px',
                `background:${avail > 0 && neededNow ? 'rgba(46,204,113,0.12)' : 'rgba(255,255,255,0.04)'}`,
                `border:1px solid ${avail > 0 && neededNow ? 'rgba(123,237,159,0.45)' : 'rgba(255,255,255,0.10)'}`,
                `opacity:${avail > 0 ? 1 : 0.48}`,
                `cursor:${avail > 0 ? 'grab' : 'not-allowed'}`
            ].join(';');

            const iconWrap = document.createElement('div');
            iconWrap.style.cssText = 'width:26px;height:26px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:#0c121e;border:1px solid #354761;border-radius:4px;';
            const iconEl = (def && typeof createItemIconElement === 'function') ? createItemIconElement(def) : null;
            if (iconEl) {
                iconEl.style.width = '20px';
                iconEl.style.height = '20px';
                iconWrap.appendChild(iconEl);
            }
            row.appendChild(iconWrap);

            const meta = document.createElement('div');
            meta.style.cssText = 'min-width:0;flex:1;';
            meta.innerHTML = `
                <div style="font-size:11px;font-weight:bold;color:#ecf0f1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${def ? def.name : id}</div>
                <div style="font-size:10px;color:${avail > 0 ? '#7bed9f' : '#ff7675'};">Có: ${avail}${resv > 0 ? ` <span style="color:#f7d547;">(Đặt: ${resv})</span>` : ''}</div>
            `;
            row.appendChild(meta);

            if (avail > 0) {
                row.addEventListener('mousedown', (e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    const pos = this._getCanvasMouse(e);
                    const ws = this.screenToWorkspace(pos.sx, pos.sy);
                    this._drag = { kind: 'new', itemId: id, sx: pos.sx, sy: pos.sy, wx: ws.wx, wy: ws.wy };
                });
            }
            matWrap.appendChild(row);
        }

        // D. Instruction & Validation checklist
        q('#cwStageTitle').textContent = stage.title;
        const list = q('#cwChecklist');
        list.innerHTML = '';
        for (const sl of stage.slots) {
            const st = val.slotStatus[sl.id] || { ok: false, reason: 'missing' };
            const acceptNames = sl.accepts.map(id => ITEMS[id]?.name || id).join(' / ');
            const item = document.createElement('div');
            item.style.cssText = `padding:5px 7px;border-radius:4px;background:rgba(255,255,255,0.04);border-left:3px solid ${st.ok ? '#7bed9f' : (st.reason === 'rotation' ? '#f39c12' : '#ff7675')};`;
            const statusText = st.ok ? '✓ Đạt' : (st.reason === 'rotation' ? `↻ Xoay ~${sl.targetRot}°` : '• Chưa đặt');
            item.innerHTML = `
                <div style="display:flex;justify-content:space-between;font-weight:bold;color:${st.ok ? '#7bed9f' : '#ecf0f1'};">
                    <span>${sl.label}</span><span>${statusText}</span>
                </div>
                <div style="font-size:10px;color:#8fa6c2;margin-top:2px;">Cần: ${acceptNames}</div>
            `;
            list.appendChild(item);
        }

        const vBox = q('#cwValidationBox');
        if (val.valid) {
            vBox.style.borderColor = 'rgba(123,237,159,0.5)';
            vBox.style.color = '#7bed9f';
            vBox.textContent = s.stageIndex + 1 < recipe.stages.length
                ? '✓ Bước này hợp lệ! Nhấn [Space] để xác nhận.'
                : '✓ Đã sẵn sàng hoàn thiện sản phẩm!';
        } else {
            vBox.style.borderColor = 'rgba(255,118,117,0.4)';
            vBox.style.color = '#ff9f9f';
            vBox.textContent = val.issues[0] || 'Cần đặt đủ chi tiết.';
        }

        const qual = CraftingWorkspace.evaluateQuality(this._game);
        q('#cwQualityBox').innerHTML = `
            <div style="font-weight:bold;color:${qual.tier.color};">★ Chất lượng dự kiến: ${qual.tier.label} (${Math.round(qual.score * 100)}%)</div>
            <div style="font-size:10px;color:#9fb3c8;margin-top:3px;">Độ bền ×${qual.tier.durabilityMult.toFixed(2)}</div>
        `;

        // Toolbar buttons
        const isLast = s.stageIndex + 1 >= recipe.stages.length;
        const btnOk = q('#cwConfirm');
        btnOk.textContent = isLast ? 'Hoàn Thành [Space]' : 'Xác Nhận Bước [Space]';
        btnOk.disabled = !val.valid;
        q('#cwUndo').disabled = !s.undoStack.length;
        q('#cwRedo').disabled = !s.redoStack.length;
    },

    _startLoop() {
        const tick = () => {
            if (!this.isOpen) return;
            this._renderCanvas();
            this._rafId = requestAnimationFrame(tick);
        };
        this._rafId = requestAnimationFrame(tick);
    },

    _renderCanvas() {
        const ctx = this._ctx;
        const cw = this._canvas.width;
        const ch = this._canvas.height;
        const s = CraftingWorkspace.session;
        if (!ctx || !s) return;
        const recipe = CraftingWorkspace.getRecipe(s.recipeId);
        const stage = CraftingWorkspace.getCurrentStage();
        if (!recipe || !stage) return;

        ctx.clearRect(0, 0, cw, ch);

        // 1. Angled 2D work surface (workbench for assembly, earth plot for construction)
        const cTL = this.workspaceToScreen(-0.88, -0.78, 0);
        const cTR = this.workspaceToScreen(0.88, -0.78, 0);
        const cBR = this.workspaceToScreen(0.88, 0.78, 0);
        const cBL = this.workspaceToScreen(-0.88, 0.78, 0);
        const thickness = 18 * cTL.fit;

        // Drop shadow
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.moveTo(cBL.x + 6, cBL.y + thickness + 10);
        ctx.lineTo(cBR.x + 10, cBR.y + thickness + 10);
        ctx.lineTo(cTR.x + 10, cTR.y + 12);
        ctx.lineTo(cTL.x + 6, cTL.y + 12);
        ctx.closePath();
        ctx.fill();

        // Front angled edge (gives 2.5D tabletop depth)
        ctx.fillStyle = recipe.workspaceType === 'construction' ? '#3d2f22' : '#4a311e';
        ctx.beginPath();
        ctx.moveTo(cBL.x, cBL.y);
        ctx.lineTo(cBR.x, cBR.y);
        ctx.lineTo(cBR.x, cBR.y + thickness);
        ctx.lineTo(cBL.x, cBL.y + thickness);
        ctx.closePath();
        ctx.fill();

        // Top work surface
        ctx.fillStyle = recipe.workspaceType === 'construction' ? '#5e6b38' : '#7a5233';
        ctx.beginPath();
        ctx.moveTo(cTL.x, cTL.y);
        ctx.lineTo(cTR.x, cTR.y);
        ctx.lineTo(cBR.x, cBR.y);
        ctx.lineTo(cBL.x, cBL.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Subtle angled grid lines on surface
        ctx.strokeStyle = 'rgba(0,0,0,0.14)';
        ctx.lineWidth = 1;
        for (let g = -0.6; g <= 0.61; g += 0.3) {
            const a = this.workspaceToScreen(g, -0.78, 0);
            const b = this.workspaceToScreen(g, 0.78, 0);
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            const c = this.workspaceToScreen(-0.88, g, 0);
            const d = this.workspaceToScreen(0.88, g, 0);
            ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
        }

        // 2. Anchor slots for current stage
        const val = CraftingWorkspace.validateCurrentStage();
        const dragItemId = this._drag ? this._drag.itemId : null;
        for (const sl of stage.slots) {
            const pt = this.workspaceToScreen(sl.wx, sl.wy, sl.wz || 0);
            const st = val.slotStatus[sl.id];
            const isCompat = dragItemId && sl.accepts.includes(dragItemId);
            const r = 20 * pt.fit;

            ctx.save();
            ctx.translate(pt.x, pt.y);
            ctx.setLineDash([4, 3]);
            ctx.strokeStyle = st?.ok ? '#7bed9f' : (isCompat ? '#f7d547' : 'rgba(255,255,255,0.45)');
            ctx.lineWidth = isCompat ? 2.4 : 1.5;
            ctx.beginPath();
            ctx.ellipse(0, 0, r, r * 0.64, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            if (isCompat) {
                ctx.fillStyle = 'rgba(247, 213, 71, 0.16)';
                ctx.fill();
            }

            // Target rotation indicator arrow if rotation matters
            if ((sl.rotTol || 180) < 180 && !st?.ok) {
                const rad = (sl.targetRot || 0) * Math.PI / 180;
                ctx.rotate(rad);
                ctx.strokeStyle = 'rgba(255, 234, 167, 0.75)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(0, 10 * pt.fit);
                ctx.lineTo(0, -14 * pt.fit);
                ctx.stroke();
            }
            ctx.restore();
        }

        // 3. Depth-sorted placed components
        const sorted = [...s.placed].sort((a, b) => (a.wy + (a.wz || 0) * 0.25) - (b.wy + (b.wz || 0) * 0.25));
        for (const comp of sorted) {
            this._drawComponentSprite(ctx, comp, comp.uid === s.selectedUid, false);
        }

        // 4. Ghost preview while dragging a new item from Materials Panel
        if (this._drag && this._drag.kind === 'new') {
            const snap = CraftingWorkspace.findSnapSlot(this._drag.itemId, this._drag.wx, this._drag.wy);
            const ghost = {
                itemId: this._drag.itemId,
                wx: snap ? snap.wx : this._drag.wx,
                wy: snap ? snap.wy : this._drag.wy,
                wz: snap ? (snap.wz || 0) : 0.2,
                rotation: 0,
                slotId: snap ? snap.id : null
            };
            this._drawComponentSprite(ctx, ghost, false, true);
        }
    },

    _drawComponentSprite(ctx, comp, isSelected, isGhost) {
        const groundPt = this.workspaceToScreen(comp.wx, comp.wy, 0);
        const pt = this.workspaceToScreen(comp.wx, comp.wy, comp.wz || 0);
        const fit = pt.fit;

        // Ground shadow
        ctx.save();
        ctx.globalAlpha = isGhost ? 0.25 : 0.36;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.ellipse(groundPt.x, groundPt.y + 6 * fit, 18 * fit, 8 * fit, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(((comp.rotation || 0) * Math.PI) / 180);
        if (isGhost) ctx.globalAlpha = 0.62;

        // Selection ring
        if (isSelected) {
            ctx.strokeStyle = '#74b9ff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, 24 * fit, 0, Math.PI * 2);
            ctx.stroke();
        }

        const def = typeof ITEMS !== 'undefined' ? ITEMS[comp.itemId] : null;
        const sheet = (def && typeof resolveIconSheet === 'function') ? resolveIconSheet(def) : null;
        const img = (sheet && typeof getCachedIconSheetImage === 'function')
            ? getCachedIconSheetImage(sheet.src)
            : (def && typeof getItemIconImage === 'function' ? getItemIconImage(def) : null);

        const sz = Math.round(38 * fit);
        if (sheet && img) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(img, sheet.x * sheet.size, sheet.y * sheet.size, sheet.size, sheet.size, -sz / 2, -sz / 2, sz, sz);
        } else if (img) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        } else {
            ctx.fillStyle = '#bdc3c7';
            ctx.fillRect(-14 * fit, -14 * fit, 28 * fit, 28 * fit);
        }

        // Lock badge for committed stage components
        if (comp.locked) {
            ctx.rotate(-((comp.rotation || 0) * Math.PI) / 180);
            ctx.fillStyle = '#7bed9f';
            ctx.font = `bold ${Math.round(11 * fit)}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText('✓', 14 * fit, -12 * fit);
        }
        ctx.restore();
    }
};

window.CraftingWorkspaceUI = CraftingWorkspaceUI;
