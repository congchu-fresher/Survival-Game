// ============================================================================
// MENU, SAVE SLOT MANAGER, SETTINGS (4 TABS), CREDITS & PIXEL DIALOGS
// Strictly uses project assets from assets/UI/ (TalkBox_*, Popup_Window_*,
// btn_*, Item_Slot, Selected_Slot, Clock_16x16, Load_16x16, PixelFonts).
// Zero emojis, zero external assets/fonts.
// ============================================================================

const MenuSaveUI = {
    overlayEl: null,
    dialogEl: null,
    toastEl: null,
    _toastTimer: null,
    _activeMode: null, // 'save_slots' | 'settings' | 'credits'
    _slotMode: 'load', // 'load' | 'save'
    _settingsTab: 'gameplay', // 'gameplay' | 'graphics' | 'audio' | 'controls'
    _rebindingKey: null,
    _game: null,

    _getGame() {
        return this._game || (typeof window !== 'undefined' ? window.game : null);
    },

    _ensureOverlay() {
        if (this.overlayEl) return this.overlayEl;
        const el = document.createElement('div');
        el.id = 'uiMenuSaveOverlay';
        el.className = 'ui-ms-overlay';
        el.style.display = 'none';
        el.addEventListener('mousedown', (e) => {
            if (e.target === el) this.close();
        });
        document.body.appendChild(el);
        this.overlayEl = el;
        return el;
    },

    _ensureDialog() {
        if (this.dialogEl) return this.dialogEl;
        const el = document.createElement('div');
        el.id = 'uiPixelDialogOverlay';
        el.className = 'ui-ms-overlay ui-ms-overlay--dialog';
        el.style.display = 'none';
        document.body.appendChild(el);
        this.dialogEl = el;
        return el;
    },

    /** Renders crisp ASCII header text using assets/UI/Fonts/Font_gold_big.png via PixelFonts. */
    _paintPixelHeading(canvasEl, text, color = '#f0b541', scale = 1.6) {
        if (!canvasEl || typeof PixelFonts === 'undefined' || !PixelFonts.gold) return;
        const paint = () => {
            if (!PixelFonts.gold.ready) return false;
            const w = Math.ceil(PixelFonts.gold.measure(text, scale)) + 10;
            const h = Math.ceil(PixelFonts.gold.glyphHeight(scale)) + 8;
            canvasEl.width = Math.max(40, w);
            canvasEl.height = Math.max(18, h);
            const ctx = canvasEl.getContext('2d');
            ctx.imageSmoothingEnabled = false;
            ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
            PixelFonts.gold.draw(ctx, text, canvasEl.width / 2, canvasEl.height - 3, {
                scale, color, shadow: '#26141a', align: 'center'
            });
            return true;
        };
        if (!paint()) PixelFonts.gold.load().then(() => paint());
    },

    /** Non-intrusive pixel toast using TalkBox_Green_16x16.png / TalkBox_Brown_16x16.png + Load_16x16.png. */
    showToast(message, type = 'success') {
        if (!this.toastEl) {
            const el = document.createElement('div');
            el.id = 'uiSaveToast';
            el.className = 'ui-ms-toast';
            document.body.appendChild(el);
            this.toastEl = el;
        }
        this.toastEl.className = `ui-ms-toast ${type === 'error' ? 'ui-ms-toast--error' : 'ui-ms-toast--success'} is-visible`;
        this.toastEl.innerHTML = `
            <span class="ui-ms-icon ui-ms-icon--load"></span>
            <span>${message}</span>
        `;
        if (this._toastTimer) clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => {
            if (this.toastEl) this.toastEl.classList.remove('is-visible');
        }, 2800);
    },

    /** Shared Pixel Confirm Dialog (Popup_Window_Dark_16x16.png + btn_red / btn_gold / btn_white). */
    showConfirm({ title = 'CONFIRM', message = '', confirmLabel = 'XÁC NHẬN', cancelLabel = 'HỦY', danger = false }) {
        return new Promise((resolve) => {
            const dlg = this._ensureDialog();
            dlg.style.display = 'flex';
            dlg.innerHTML = `
                <div class="ui-ms-dialog">
                    <canvas class="ui-pixel-canvas ui-ms-heading" data-px-title="${title}"></canvas>
                    <p class="ui-ms-dialog-msg">${message}</p>
                    <div class="ui-ms-dialog-actions">
                        <button id="uiDlgCancel" type="button" class="ui-menu-btn">${cancelLabel}</button>
                        <button id="uiDlgOk" type="button" class="ui-menu-btn ${danger ? 'ui-menu-btn--danger' : 'ui-menu-btn--primary'}">${confirmLabel}</button>
                    </div>
                </div>
            `;
            this._paintPixelHeading(dlg.querySelector('[data-px-title]'), title, danger ? '#ff6b6b' : '#f0b541', 1.4);
            const cleanup = (val) => { dlg.style.display = 'none'; resolve(val); };
            dlg.querySelector('#uiDlgCancel').onclick = () => cleanup(false);
            dlg.querySelector('#uiDlgOk').onclick = () => cleanup(true);
        });
    },

    /** Shared Pixel Prompt Dialog for Rename / New Save Name. */
    showPrompt({ title = 'SAVE NAME', message = '', initialValue = '', confirmLabel = 'LƯU' }) {
        return new Promise((resolve) => {
            const dlg = this._ensureDialog();
            dlg.style.display = 'flex';
            dlg.innerHTML = `
                <div class="ui-ms-dialog">
                    <canvas class="ui-pixel-canvas ui-ms-heading" data-px-title="${title}"></canvas>
                    <p class="ui-ms-dialog-msg">${message}</p>
                    <input id="uiDlgInput" type="text" class="ui-ms-input" maxlength="32" value="${initialValue.replace(/"/g, '&quot;')}" />
                    <div class="ui-ms-dialog-actions">
                        <button id="uiDlgCancel" type="button" class="ui-menu-btn">HỦY</button>
                        <button id="uiDlgOk" type="button" class="ui-menu-btn ui-menu-btn--primary">${confirmLabel}</button>
                    </div>
                </div>
            `;
            this._paintPixelHeading(dlg.querySelector('[data-px-title]'), title, '#f0b541', 1.4);
            const inp = dlg.querySelector('#uiDlgInput');
            setTimeout(() => { inp.focus(); inp.select(); }, 30);
            const cleanup = (val) => { dlg.style.display = 'none'; resolve(val); };
            dlg.querySelector('#uiDlgCancel').onclick = () => cleanup(null);
            dlg.querySelector('#uiDlgOk').onclick = () => cleanup(inp.value.trim() || initialValue);
            inp.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') cleanup(inp.value.trim() || initialValue);
                if (e.key === 'Escape') cleanup(null);
            });
        });
    },

    isOpen() {
        return Boolean(this.overlayEl && this.overlayEl.style.display === 'flex');
    },

    close() {
        this._activeMode = null;
        this._rebindingKey = null;
        if (this.overlayEl) this.overlayEl.style.display = 'none';
    },

    _formatTime(sec) {
        const s = Math.max(0, Math.floor(sec || 0));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const r = s % 60;
        if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
        return `${m}m ${String(r).padStart(2, '0')}s`;
    },

    // ================== SAVE SLOT MANAGER UI ==================
    async openSaveSlots(mode = 'load', game = null) {
        this._game = game || this._getGame();
        this._activeMode = 'save_slots';
        this._slotMode = mode;
        const ov = this._ensureOverlay();
        ov.style.display = 'flex';
        await this._renderSaveSlots();
    },

    async _renderSaveSlots() {
        const ov = this._ensureOverlay();
        const game = this._getGame();
        const isSaveMode = this._slotMode === 'save';
        const slots = (typeof SaveSlotManager !== 'undefined') ? await SaveSlotManager.listSlots() : [];

        const cardsHtml = slots.length === 0
            ? `<div class="ui-ms-empty">Chưa có bản lưu nào. Hãy bắt đầu trò chơi mới hoặc tạo bản lưu!</div>`
            : slots.map(s => {
                const isAuto = s.slotId === AUTOSAVE_SLOT_ID;
                const dateStr = s.savedAt ? new Date(s.savedAt).toLocaleString('vi-VN') : '--';
                const survStr = this._formatTime(s.survivalTimeSec || 0);
                const thumbHtml = s.preview
                    ? `<img src="${s.preview}" alt="Preview" class="ui-ms-thumb-img" />`
                    : `<div class="ui-ms-thumb-empty">NO IMG</div>`;
                return `
                    <div class="ui-ms-slot-card ${isAuto ? 'ui-ms-slot-card--auto' : ''}">
                        <div class="ui-ms-thumb">${thumbHtml}</div>
                        <div class="ui-ms-slot-meta">
                            <div class="ui-ms-slot-title">
                                <span>${s.name}</span>
                                <span class="ui-ms-ver-tag">${isAuto ? 'AUTO' : ''} v${s.version || 2}</span>
                            </div>
                            <div class="ui-ms-slot-sub">
                                <span>${s.worldName || 'Đảo'} ${s.posText || ''}</span>
                                <span class="ui-ms-time-row"><span class="ui-ms-icon ui-ms-icon--clock"></span>${survStr}</span>
                            </div>
                            <div class="ui-ms-slot-date">${dateStr}</div>
                            <div class="ui-ms-slot-btns">
                                <button type="button" class="ui-menu-btn ui-menu-btn--primary ui-ms-sm-btn" data-sact="load" data-id="${s.slotId}">TẢI</button>
                                ${isSaveMode && !isAuto ? `<button type="button" class="ui-menu-btn ui-craft-btn ui-ms-sm-btn" data-sact="overwrite" data-id="${s.slotId}">GHI ĐÈ</button>` : ''}
                                ${!isAuto ? `<button type="button" class="ui-menu-btn ui-ms-sm-btn" data-sact="rename" data-id="${s.slotId}">ĐỔI TÊN</button>` : ''}
                                <button type="button" class="ui-menu-btn ui-menu-btn--info ui-ms-sm-btn" data-sact="dup" data-id="${s.slotId}">NHÂN BẢN</button>
                                <button type="button" class="ui-menu-btn ui-menu-btn--danger ui-ms-sm-btn" data-sact="del" data-id="${s.slotId}">XÓA</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

        ov.innerHTML = `
            <div class="ui-ms-window">
                <div class="ui-ms-header">
                    <canvas class="ui-pixel-canvas ui-ms-heading" data-px-title="${isSaveMode ? 'SAVE GAME' : 'LOAD GAME'}"></canvas>
                    <button id="uiMsCloseBtn" type="button" class="ui-close-btn">ĐÓNG</button>
                </div>
                ${isSaveMode ? `
                    <div class="ui-ms-toolbar">
                        <button id="uiMsCreateSave" type="button" class="ui-menu-btn ui-craft-btn">+ TẠO BẢN LƯU MỚI</button>
                    </div>
                ` : ''}
                <div class="ui-ms-slot-list">${cardsHtml}</div>
            </div>
        `;
        this._paintPixelHeading(ov.querySelector('[data-px-title]'), isSaveMode ? 'SAVE GAME' : 'LOAD GAME', '#f0b541', 1.6);

        ov.querySelector('#uiMsCloseBtn').onclick = () => this.close();

        const createBtn = ov.querySelector('#uiMsCreateSave');
        if (createBtn) {
            createBtn.onclick = async () => {
                const name = await this.showPrompt({
                    title: 'NEW SAVE',
                    message: 'Nhập tên cho bản lưu mới:',
                    initialValue: `Đảo #${game?.world?.seed || 1337}`
                });
                if (!name) return;
                const res = await SaveSlotManager.createNewSlot(game, name);
                this.showToast(res.ok ? `Đã tạo bản lưu: ${res.record.name}` : res.error, res.ok ? 'success' : 'error');
                await this._renderSaveSlots();
            };
        }

        ov.querySelectorAll('[data-sact]').forEach(btn => {
            btn.onclick = async () => {
                const act = btn.getAttribute('data-sact');
                const id = btn.getAttribute('data-id');
                if (act === 'load') {
                    const ok = await game.continueGame(id);
                    if (ok) {
                        this.close();
                        const pauseEl = document.getElementById('uiPauseModal');
                        if (pauseEl) pauseEl.style.display = 'none';
                        this.showToast('Đã tải bản lưu thành công!', 'success');
                    }
                } else if (act === 'overwrite') {
                    const yes = await this.showConfirm({
                        title: 'OVERWRITE',
                        message: 'Bạn có chắc muốn ghi đè tiến trình hiện tại lên bản lưu này?',
                        confirmLabel: 'GHI ĐÈ',
                        danger: true
                    });
                    if (!yes) return;
                    const res = await SaveSlotManager.saveSlot(game, id);
                    this.showToast(res.ok ? `Đã ghi đè: ${res.record.name}` : res.error, res.ok ? 'success' : 'error');
                    await this._renderSaveSlots();
                } else if (act === 'rename') {
                    const cur = slots.find(x => x.slotId === id);
                    const name = await this.showPrompt({
                        title: 'RENAME',
                        message: 'Nhập tên mới cho bản lưu:',
                        initialValue: cur?.name || ''
                    });
                    if (!name) return;
                    await SaveSlotManager.renameSlot(id, name);
                    this.showToast('Đã đổi tên bản lưu.', 'success');
                    await this._renderSaveSlots();
                } else if (act === 'dup') {
                    const res = await SaveSlotManager.duplicateSlot(id);
                    this.showToast(res.ok ? 'Đã nhân bản bản lưu.' : res.error, res.ok ? 'success' : 'error');
                    await this._renderSaveSlots();
                } else if (act === 'del') {
                    const yes = await this.showConfirm({
                        title: 'DELETE SAVE',
                        message: 'Xóa vĩnh viễn bản lưu này? Hành động không thể hoàn tác.',
                        confirmLabel: 'XÓA BỎ',
                        danger: true
                    });
                    if (!yes) return;
                    await SaveSlotManager.deleteSlot(id);
                    this.showToast('Đã xóa bản lưu.', 'success');
                    await this._renderSaveSlots();
                    // Cập nhật lại nút Continue ở Main Menu nếu hết save
                    const latest = await SaveSlotManager.getLatestSlot();
                    const btnCont = document.getElementById('uiBtnContinue');
                    if (btnCont) btnCont.style.display = latest ? 'block' : 'none';
                }
            };
        });
    },

    // ================== 4-TAB SETTINGS MENU ==================
    openSettings(game = null) {
        this._game = game || this._getGame();
        this._activeMode = 'settings';
        this._rebindingKey = null;
        const ov = this._ensureOverlay();
        ov.style.display = 'flex';
        this._renderSettings();
    },

    _renderSettings() {
        const ov = this._ensureOverlay();
        const game = this._getGame();
        const ui = game?.uiPack;
        const s = ui ? ui.settings : {};

        const tabBtn = (id, label) => `
            <button type="button" data-stab="${id}" class="ui-menu-btn ui-ms-tab ${this._settingsTab === id ? 'ui-menu-btn--primary' : ''}">${label}</button>
        `;

        let contentHtml = '';
        if (this._settingsTab === 'gameplay') {
            contentHtml = `
                <div class="ui-ms-row">
                    <span>Tự động lưu (Auto-Save)</span>
                    <input type="checkbox" id="msSetAutoOn" ${s.autosaveEnabled !== false ? 'checked' : ''} />
                </div>
                <div class="ui-ms-row">
                    <span>Chu kỳ tự động lưu</span>
                    <select id="msSetAutoInt" class="ui-ms-select">
                        ${[30, 60, 120, 300].map(sec => `<option value="${sec}" ${(Number(s.autosaveInterval) || 60) === sec ? 'selected' : ''}>${sec} giây</option>`).join('')}
                    </select>
                </div>
                <div class="ui-ms-row">
                    <span>Hiển thị hướng dẫn tương tác</span>
                    <input type="checkbox" id="msSetHints" ${s.showHints !== false ? 'checked' : ''} />
                </div>
                <div class="ui-ms-row">
                    <span>Hiển thị FPS</span>
                    <input type="checkbox" id="msSetFps" ${s.fps ? 'checked' : ''} />
                </div>
                <div class="ui-ms-row">
                    <span>Ẩn giao diện HUD</span>
                    <input type="checkbox" id="msSetHideHud" ${s.hideHud ? 'checked' : ''} />
                </div>
            `;
        } else if (this._settingsTab === 'graphics') {
            const isFs = Boolean(document.fullscreenElement);
            contentHtml = `
                <div class="ui-ms-row">
                    <span>Chế độ màn hình</span>
                    <button type="button" id="msSetFullscreen" class="ui-menu-btn ui-menu-btn--info ui-ms-sm-btn">${isFs ? 'CỬA SỔ' : 'TOÀN MÀN HÌNH'}</button>
                </div>
                <div class="ui-ms-row">
                    <span>Độ phân giải (Resolution)</span>
                    <select id="msSetRes" class="ui-ms-select">
                        ${['auto', '1280x720', '1600x900', '1920x1080'].map(r => `<option value="${r}" ${(s.resolution || 'auto') === r ? 'selected' : ''}>${r === 'auto' ? 'Tự động (Fit)' : r}</option>`).join('')}
                    </select>
                </div>
                <div class="ui-ms-row">
                    <span>Chất lượng Pixel</span>
                    <select id="msSetPixelQ" class="ui-ms-select">
                        <option value="crisp" ${(s.pixelQuality || 'crisp') === 'crisp' ? 'selected' : ''}>Pixel Sắc Nét (Pixelated)</option>
                        <option value="smooth" ${s.pixelQuality === 'smooth' ? 'selected' : ''}>Mềm Mại (Smooth)</option>
                    </select>
                </div>
                <div class="ui-ms-row">
                    <span>Tỉ lệ hiển thị (${(Number(s.screenScale) || 2.5).toFixed(2)}x)</span>
                    <input type="range" id="msSetScale" min="175" max="400" step="25" value="${Math.round((Number(s.screenScale) || 2.5) * 100)}" />
                </div>
            `;
        } else if (this._settingsTab === 'audio') {
            const master = s.master == null ? 1.0 : s.master;
            const music = s.music == null ? 0.3 : s.music;
            const sfx = s.sfx == null ? 0.5 : s.sfx;
            contentHtml = `
                <div class="ui-ms-row">
                    <span>Âm lượng tổng (${Math.round(master * 100)}%)</span>
                    <input type="range" id="msSetMaster" min="0" max="100" value="${Math.round(master * 100)}" />
                </div>
                <div class="ui-ms-row">
                    <span>Nhạc nền (${Math.round(music * 100)}%)</span>
                    <input type="range" id="msSetMusic" min="0" max="100" value="${Math.round(music * 100)}" />
                </div>
                <div class="ui-ms-row">
                    <span>Hiệu ứng SFX (${Math.round(sfx * 100)}%)</span>
                    <input type="range" id="msSetSfx" min="0" max="100" value="${Math.round(sfx * 100)}" />
                </div>
                <div class="ui-ms-row">
                    <span>Tắt toàn bộ âm thanh (Mute)</span>
                    <input type="checkbox" id="msSetMute" ${s.muted ? 'checked' : ''} />
                </div>
            `;
        } else {
            const kb = s.keybindings || {
                move: 'W A S D', interact: 'KeyF', inventory: 'KeyB',
                rotateLeft: 'KeyQ', rotateRight: 'KeyE',
                zoomIn: 'Equal', zoomOut: 'Minus', zoomReset: 'Digit0',
                hotbar: '1-8 / Wheel'
            };
            const rows = [
                ['Di chuyển', kb.move, null],
                ['Đổi ô Hotbar', kb.hotbar, null],
                ['Tương tác / Nhặt', kb.interact, 'interact'],
                ['Túi đồ & Chế tạo', kb.inventory, 'inventory'],
                ['Xoay camera trái', kb.rotateLeft, 'rotateLeft'],
                ['Xoay camera phải', kb.rotateRight, 'rotateRight'],
                ['Phóng to (Zoom In)', kb.zoomIn, 'zoomIn'],
                ['Thu nhỏ (Zoom Out)', kb.zoomOut, 'zoomOut']
            ];
            contentHtml = rows.map(([lbl, code, bindKey]) => `
                <div class="ui-ms-row">
                    <span>${lbl}</span>
                    ${bindKey
                        ? `<button type="button" class="ui-menu-btn ui-ms-sm-btn ${this._rebindingKey === bindKey ? 'ui-menu-btn--primary' : ''}" data-rebind="${bindKey}">${this._rebindingKey === bindKey ? 'NHẤN PHÍM...' : code}</button>`
                        : `<span class="ui-ms-key-static">${code}</span>`
                    }
                </div>
            `).join('') + `
                <div style="margin-top:10px;text-align:right;">
                    <button type="button" id="msRestoreControls" class="ui-menu-btn ui-menu-btn--danger ui-ms-sm-btn">KHÔI PHỤC MẶC ĐỊNH</button>
                </div>
            `;
        }

        ov.innerHTML = `
            <div class="ui-ms-window">
                <div class="ui-ms-header">
                    <canvas class="ui-pixel-canvas ui-ms-heading" data-px-title="SETTINGS"></canvas>
                    <button id="uiMsCloseBtn" type="button" class="ui-close-btn">ĐÓNG</button>
                </div>
                <div class="ui-ms-tabs">
                    ${tabBtn('gameplay', 'GAMEPLAY')}
                    ${tabBtn('graphics', 'ĐỒ HỌA')}
                    ${tabBtn('audio', 'ÂM THANH')}
                    ${tabBtn('controls', 'ĐIỀU KHIỂN')}
                </div>
                <div class="ui-ms-settings-body">${contentHtml}</div>
            </div>
        `;
        this._paintPixelHeading(ov.querySelector('[data-px-title]'), 'SETTINGS', '#f0b541', 1.6);

        ov.querySelector('#uiMsCloseBtn').onclick = () => this.close();
        ov.querySelectorAll('[data-stab]').forEach(btn => {
            btn.onclick = () => {
                this._settingsTab = btn.getAttribute('data-stab');
                this._rebindingKey = null;
                this._renderSettings();
            };
        });

        const applyChange = (key, val, rerender = false) => {
            if (!ui) return;
            ui.settings[key] = val;
            ui.applySettings();
            ui.saveSettings();
            if (rerender) this._renderSettings();
        };

        const bindEl = (id, key, read, rerender = false) => {
            const el = ov.querySelector(`#${id}`);
            if (!el) return;
            el.onchange = () => applyChange(key, read(el), rerender);
            if (el.type === 'range') el.oninput = () => applyChange(key, read(el), false);
        };

        bindEl('msSetAutoOn', 'autosaveEnabled', e => e.checked);
        bindEl('msSetAutoInt', 'autosaveInterval', e => Number(e.value));
        bindEl('msSetHints', 'showHints', e => e.checked);
        bindEl('msSetFps', 'fps', e => e.checked);
        bindEl('msSetHideHud', 'hideHud', e => e.checked);
        bindEl('msSetRes', 'resolution', e => e.value);
        bindEl('msSetPixelQ', 'pixelQuality', e => e.value);
        bindEl('msSetScale', 'screenScale', e => Number(e.value) / 100, true);
        bindEl('msSetMaster', 'master', e => Number(e.value) / 100);
        bindEl('msSetMusic', 'music', e => Number(e.value) / 100);
        bindEl('msSetSfx', 'sfx', e => Number(e.value) / 100);
        bindEl('msSetMute', 'muted', e => e.checked);

        const fsBtn = ov.querySelector('#msSetFullscreen');
        if (fsBtn) {
            fsBtn.onclick = () => {
                if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
                else document.exitFullscreen?.().catch(() => {});
                setTimeout(() => this._renderSettings(), 150);
            };
        }

        ov.querySelectorAll('[data-rebind]').forEach(btn => {
            btn.onclick = () => {
                this._rebindingKey = btn.getAttribute('data-rebind');
                this._renderSettings();
                const capture = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    window.removeEventListener('keydown', capture, true);
                    if (e.code !== 'Escape' && ui) {
                        if (!ui.settings.keybindings) ui.settings.keybindings = {};
                        ui.settings.keybindings[this._rebindingKey] = e.code;
                        ui.applySettings();
                        ui.saveSettings();
                    }
                    this._rebindingKey = null;
                    this._renderSettings();
                };
                window.addEventListener('keydown', capture, true);
            };
        });

        const resetCtrl = ov.querySelector('#msRestoreControls');
        if (resetCtrl && ui) {
            resetCtrl.onclick = () => {
                ui.settings.keybindings = null;
                ui.applySettings();
                ui.saveSettings();
                this.showToast('Đã khôi phục phím mặc định.', 'success');
                this._renderSettings();
            };
        }
    },

    // ================== CREDITS MODAL ==================
    openCredits() {
        this._activeMode = 'credits';
        const ov = this._ensureOverlay();
        ov.style.display = 'flex';
        ov.innerHTML = `
            <div class="ui-ms-window ui-ms-window--credits">
                <div class="ui-ms-header">
                    <canvas class="ui-pixel-canvas ui-ms-heading" data-px-title="CREDITS"></canvas>
                    <button id="uiMsCloseBtn" type="button" class="ui-close-btn">ĐÓNG</button>
                </div>
                <div class="ui-ms-credits-body">
                    <div class="ui-ms-credits-title">ISLAND ADVENTURE</div>
                    <p>Trò chơi sinh tồn thế giới mở 2D Low Top-down xây dựng trên HTML5 Canvas & JavaScript.</p>
                    <p>Hệ thống cốt lõi: Địa hình Simplex Noise, Xoay Camera 90°, Nhiệt Độ & Thời Tiết, Ném Đá & Bắn Cung Parabol, Chế Biến Vật Liệu Chuyên Sâu, Xưởng Lắp Ráp 2D, Bảo Trì Công Cụ & Xây Dựng Nơi Trú Ẩn.</p>
                    <p>Bộ tài nguyên giao diện: Pixel UI Pack (assets/UI).</p>
                </div>
            </div>
        `;
        this._paintPixelHeading(ov.querySelector('[data-px-title]'), 'CREDITS', '#f0b541', 1.6);
        ov.querySelector('#uiMsCloseBtn').onclick = () => this.close();
    }
};

window.MenuSaveUI = MenuSaveUI;
