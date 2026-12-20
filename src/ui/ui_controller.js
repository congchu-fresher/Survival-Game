/**
 * Island Adventure - Main DOM UI Controller (Layout, Events, HUD Sync)
 * (Extended by settings_ui.js, title_ui.js, hud_status.js, inventory_craft_ui.js)
 */

const UI_STAT_BAR_STYLE = {
    hp:      { color: 'red',    variant: 0, scale: 3, flat: true, fallback: '#e64539' },
    stamina: { color: 'green',  variant: 0, scale: 3, flat: true, fallback: '#63ab3f' },
    hunger:  { color: 'orange', variant: 0, scale: 3, flat: true, fallback: '#f0b541' },
    exp:     { color: 'blue',   variant: 2, scale: 2, flat: true, fallback: '#0095e9' }
};


class UIPackController {
    constructor(game) {
        this.game = game;
        this.bgCanvas = null;
        this.bgCtx = null;
        this.statusEl = null;
        this.hotbarEl = null;
        this.modalEl = null;
        this.charModalEl = null;
        this.bossEl = null;
        this.bossCanvas = null;
        this.bossNameEl = null;
        this._barCtx = {};
        this._barAnim = {};
        this._bossAnim = null;
        this._statusEls = {};
        this._statusLast = 0;
        this.selectedSlotRef = null; // { zone: 'bag' | 'hotbar', index: number }
        this.selectedCharId = (game && game.player && game.player.charId) ? game.player.charId : 1;
        this.rafId = null;
        this.lastBgTime = performance.now();
        this.bgScroll = 0;

        this.settings = this.loadSettings();
        this.settingsEl = null;

        this.buildDOM();
        this.hideLegacyUI();
        this.bindSettings();
        this.applySettings();
        this.initCustomCursor();
        this.bindEvents();
        this.startBackgroundLoop();
    }

    initCustomCursor() {
        // Con trỏ pixel + con trỏ theo ngữ cảnh được quản lý trong src/ui_theme.js
        if (typeof UITheme !== 'undefined') UITheme.init();
    }

    ensureBaseStyles() {
        // Styles đã được tách sang styles/ui_pack.css (nạp trong index.html).
        // Tự động chèn thẻ <link> nếu trang test/debug chưa khai báo.
        if (typeof document === 'undefined') return;
        if (document.getElementById('uiPackStylesLink') || document.querySelector('link[href*="ui_pack.css"]')) return;
        const link = document.createElement('link');
        link.id = 'uiPackStylesLink';
        link.rel = 'stylesheet';
        link.href = 'styles/ui_pack.css';
        document.head.appendChild(link);
    }

    hideLegacyUI() {
        if (typeof document === 'undefined') return;

        const titleScreen = document.getElementById('titleScreen');
        if (titleScreen) {
            Array.from(titleScreen.children).forEach((child) => {
                if (child.id !== 'titleBgCanvas' && !child.classList.contains('title-menu-box')) {
                    child.style.display = 'none';
                }
            });
        }

        const legacyCraft = document.getElementById('craftingModal');
        if (legacyCraft) {
            legacyCraft.style.display = 'none';
        }

        // Ẩn thanh nút cũ góc trên nếu nằm trùng vùng Status Bar bên trái.
        // Quét DOM khá nặng nên chỉ chạy 1 lần (UI legacy là tĩnh).
        if (this._legacyScanned) return;
        this._legacyScanned = true;

        document.querySelectorAll('button, div, nav').forEach((el) => {
            if (
                el.id &&
                (el.id.startsWith('ui') || el.id === 'titleScreen' || el.id === 'world-seed-panel')
            ) {
                return;
            }
            const txt = (el.textContent || '').trim();
            if (
                el.children.length <= 8 &&
                (txt.includes('Craft [B]') || txt.includes('Map [M]') || txt.includes('Menu [Esc]'))
            ) {
                const rect = el.getBoundingClientRect();
                if (rect.top < 90 && rect.left < 650 && rect.width > 120 && rect.height < 80) {
                    el.style.display = 'none';
                }
            }
        });
    }

    setTitleVisible(visible) {
        const titleScreen = document.getElementById('titleScreen');
        if (!titleScreen) return;
        if (visible) {
            titleScreen.classList.remove('ui-title-hidden');
            titleScreen.style.display = 'flex';
            titleScreen.style.pointerEvents = 'auto';
        } else {
            titleScreen.classList.add('ui-title-hidden');
            titleScreen.style.display = 'none';
            titleScreen.style.pointerEvents = 'none';
            if (this.charModalEl) this.charModalEl.style.display = 'none';
        }
    }

    buildDOM() {
        if (typeof document === 'undefined') return;
        this.ensureBaseStyles();

        let titleScreen = document.getElementById('titleScreen');
        if (!titleScreen) {
            titleScreen = document.createElement('div');
            titleScreen.id = 'titleScreen';
            document.body.appendChild(titleScreen);
        }

        if (!document.getElementById('titleBgCanvas')) {
            const bgCanvas = document.createElement('canvas');
            bgCanvas.id = 'titleBgCanvas';
            titleScreen.insertBefore(bgCanvas, titleScreen.firstChild);
        }
        this.bgCanvas = document.getElementById('titleBgCanvas');
        this.bgCtx = this.bgCanvas ? this.bgCanvas.getContext('2d') : null;

        let menuBox = titleScreen.querySelector('.title-menu-box');
        if (!menuBox) {
            menuBox = document.createElement('div');
            menuBox.className = 'title-menu-box';
            titleScreen.appendChild(menuBox);
        }
        menuBox.innerHTML = `
            <canvas id="uiTitleLogo" class="ui-pixel-canvas" width="300" height="30"
                    style="margin:0 auto 10px; display:block;"></canvas>
            <button id="uiBtnNewGame" type="button" class="ui-menu-btn ui-menu-btn--primary">CHƠI MỚI</button>
            <button id="uiBtnContinue" type="button" class="ui-menu-btn ui-craft-btn" style="display:none;">TIẾP TỤC</button>
            <button id="uiBtnLoadGame" type="button" class="ui-menu-btn ui-menu-btn--info">TẢI BẢN LƯU</button>
            <button id="uiBtnTitleSettings" type="button" class="ui-menu-btn">CÀI ĐẶT</button>
            <button id="uiBtnCredits" type="button" class="ui-menu-btn">THÔNG TIN</button>
            <button id="uiBtnExit" type="button" class="ui-menu-btn ui-menu-btn--danger">THOÁT</button>
        `;
        this.drawTitleLogo();

        if (!document.getElementById('uiPauseModal')) {
    const pauseModal = document.createElement('div');
    pauseModal.id = 'uiPauseModal';
    pauseModal.style.cssText = 'position:fixed;inset:0;z-index:45;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.68);font-family:"Courier New",monospace;';
    pauseModal.innerHTML = `
        <div class="title-menu-box" style="width:300px;">
            <h2 class="title-logo" style="font-size:20px;">TẠM DỪNG</h2>
            <button id="uiBtnResume" type="button" class="ui-menu-btn ui-menu-btn--primary">TIẾP TỤC CHƠI</button>
            <button id="uiBtnPauseSave" type="button" class="ui-menu-btn ui-craft-btn">LƯU GAME</button>
            <button id="uiBtnPauseLoad" type="button" class="ui-menu-btn ui-menu-btn--info">TẢI BẢN LƯU</button>
            <button id="uiBtnPauseSettings" type="button" class="ui-menu-btn">CÀI ĐẶT</button>
            <button id="uiBtnBackToTitle" type="button" class="ui-menu-btn ui-menu-btn--danger">VỀ MENU CHÍNH</button>
        </div>
    `;
    document.body.appendChild(pauseModal);
}

if (!document.getElementById('uiGameOverModal')) {
    const deadModal = document.createElement('div');
    deadModal.id = 'uiGameOverModal';
    deadModal.style.cssText = 'position:fixed;inset:0;z-index:48;display:none;align-items:center;justify-content:center;background:rgba(20,0,0,0.75);font-family:monospace;';
    deadModal.innerHTML = `
        <div class="title-menu-box" style="width:310px;">
            <h2 class="title-logo" style="font-size:22px;color:#ff6b6b;">BẠN ĐÃ GỤC NGÃ</h2>
            <button id="uiBtnDeathRestart" type="button" class="ui-menu-btn ui-menu-btn--primary">HỒI SINH / CHƠI LẠI</button>
            <button id="uiBtnDeathTitle" type="button" class="ui-menu-btn ui-menu-btn--danger">VỀ MÀN HÌNH CHÍNH</button>
        </div>
    `;
    document.body.appendChild(deadModal);
}

        this.charModalEl = null;

        if (!document.getElementById('uiStatusBar')) {
            const status = document.createElement('div');
            status.id = 'uiStatusBar';
            status.innerHTML = `
                <div class="ui-status-header">
                    <span class="ui-status-level">
                        <span class="ui-stat-icon is-star-sm"></span>
                        <canvas id="uiStatusLv" class="ui-pixel-canvas" width="44" height="14"></canvas>
                    </span>
                    <button id="uiBtnSettings" type="button" class="ui-mini-bag-btn" title="Cài đặt (Esc)"><span class="ui-icon ui-icon-gear"></span></button>
                    <button id="uiBtnOpenBag" type="button" class="ui-mini-bag-btn" title="Mở Túi đồ & Chế tạo (B)"><span class="ui-icon ui-icon-bag"></span></button>
                </div>
                <div class="ui-stat-row" id="uiRowHp">
                    <span class="ui-stat-icon is-heart"></span>
                    <canvas id="uiBarHp" class="ui-stat-canvas" width="142" height="18"></canvas>
                    <canvas id="uiTextHp" class="ui-pixel-canvas" width="56" height="14"></canvas>
                </div>
                <div class="ui-stat-row" id="uiRowStamina">
                    <span class="ui-stat-icon is-stamina"></span>
                    <canvas id="uiBarStamina" class="ui-stat-canvas" width="142" height="18"></canvas>
                    <canvas id="uiTextStamina" class="ui-pixel-canvas" width="56" height="14"></canvas>
                </div>
                <div class="ui-stat-row" id="uiRowHunger">
                    <span class="ui-stat-icon is-food"></span>
                    <canvas id="uiBarHunger" class="ui-stat-canvas" width="142" height="18"></canvas>
                    <canvas id="uiTextHunger" class="ui-pixel-canvas" width="56" height="14"></canvas>
                </div>
                <div class="ui-stat-row is-xp">
                    <span class="ui-stat-icon is-star-sm"></span>
                    <canvas id="uiBarExp" class="ui-stat-canvas" width="172" height="8"></canvas>
                    <canvas id="uiTextExp" class="ui-pixel-canvas" width="44" height="12"></canvas>
                </div>
                <div class="ui-stat-row is-time">
                    <canvas id="uiBarTime" class="ui-stat-canvas" width="160" height="14"></canvas>
                    <span id="uiTextTime" class="ui-stat-val">BAN NGÀY</span>
                </div>
                <div class="ui-stat-row is-temp" id="uiRowTemp" style="justify-content:space-between;gap:6px;margin-top:2px;padding:2px 4px;background:rgba(12,16,32,0.72);border:1px solid rgba(120,145,185,0.28);border-radius:3px;font-size:10px;line-height:1.2;">
                    <span id="uiTempBody" style="font-weight:700;color:#a3e635;">🌡 37.0°C</span>
                    <span id="uiTempEnv" style="color:#b8c7e0;">24°C</span>
                    <span id="uiTempState" style="font-weight:700;color:#a3e635;">ỔN ĐỊNH</span>
                </div>
                <div class="ui-stat-row is-temp-meta" id="uiRowTempMeta" style="justify-content:space-between;gap:4px;font-size:9px;color:#93a8c7;padding:0 3px;">
                    <span id="uiTempWeather">NẮNG</span>
                    <span id="uiTempFlags"></span>
                </div>
            `;
            document.body.appendChild(status);
        }
        this.statusEl = document.getElementById('uiStatusBar');

        if (!document.getElementById('uiBossBar')) {
            const bossBar = document.createElement('div');
            bossBar.id = 'uiBossBar';
            bossBar.innerHTML = `
                <div class="ui-boss-name" id="uiBossName">👑 THE ISLAND CHIEFTAIN</div>
                <canvas id="uiBossCanvas" width="420" height="18"></canvas>
            `;
            document.body.appendChild(bossBar);
        }
        this.bossEl = document.getElementById('uiBossBar');
        this.bossCanvas = document.getElementById('uiBossCanvas');
        this.bossNameEl = document.getElementById('uiBossName');

        // Sprite thanh thời gian (bộ timeline của pack UI)
        if (!this._clockImg) {
            this._clockImg = new Image();
            this._clockImg.src = 'assets/UI/Misc/Clock_16x16.png';
        }

        // ---------- Modal Cài đặt ----------
        if (!document.getElementById('uiSettingsModal')) {
            const settingsModal = document.createElement('div');
            settingsModal.id = 'uiSettingsModal';
            settingsModal.innerHTML = `
                <div class="ui-panel-window">
                    <div class="ui-panel-header">
                        <span class="ui-panel-title">CÀI ĐẶT</span>
                        <button id="uiCloseSettings" type="button" class="ui-close-btn">ĐÓNG [ESC]</button>
                    </div>
                    <div class="ui-settings-body">
                        <div class="ui-settings-group">ÂM THANH</div>
                        <label class="ui-setting-row"><span>Hiệu ứng (SFX)</span><input id="uiSetSfx" type="range" min="0" max="100" step="1"></label>
                        <label class="ui-setting-row"><span>Nhạc nền</span><input id="uiSetMusic" type="range" min="0" max="100" step="1"></label>
                        <label class="ui-setting-row"><span>Tắt tiếng</span><input id="uiSetMute" type="checkbox"></label>
                        <div class="ui-settings-group">HIỂN THỊ</div>
                        <label class="ui-setting-row"><span>Ẩn HUD</span><input id="uiSetHideHud" type="checkbox"></label>
                        <label class="ui-setting-row"><span>Hiện FPS</span><input id="uiSetFps" type="checkbox"></label>
                        <div class="ui-setting-row"><span>Toàn màn hình</span><button id="uiSetFullscreen" type="button" class="ui-craft-btn">BẬT</button></div>
                        <div class="ui-settings-group">TRÒ CHƠI</div>
                        <div class="ui-setting-row"><span>Xoá dữ liệu lưu</span><button id="uiSetReset" type="button" class="ui-close-btn">XOÁ</button></div>
                        <div class="ui-setting-row"><span>Về màn hình chính</span><button id="uiSetBackTitle" type="button" class="ui-menu-btn">VỀ MENU</button></div>
                        <div class="ui-settings-group">PHÍM TẮT</div>
                        <div class="ui-keys">
                            WASD / phím mũi tên: di chuyển &middot; Chuột trái (giữ): đánh / đào / đặt<br>
                            Chuột phải hoặc C: giơ khiên &middot; Space: hành động &middot; E: tương tác<br>
                            Q: vứt đồ &middot; 1-8: chọn ô nhanh &middot; B / I: túi đồ &middot; M: bản đồ<br>
                            Esc: tạm dừng / đóng &middot; F: toàn màn hình &middot; Cuộn chuột: zoom
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(settingsModal);
        }
        this.settingsEl = document.getElementById('uiSettingsModal');
        this._barCtx = {};
        this._barAnim = {};
        this._bossAnim = null;
        this._statusLast = 0;
        if (typeof LifeBars !== 'undefined') LifeBars.preload();

        if (!document.getElementById('uiHotbar')) {
            const hotbar = document.createElement('div');
            hotbar.id = 'uiHotbar';
            document.body.appendChild(hotbar);
        }
        this.hotbarEl = document.getElementById('uiHotbar');

        if (!document.getElementById('uiInventoryCraftModal')) {
            const modal = document.createElement('div');
            modal.id = 'uiInventoryCraftModal';
            modal.innerHTML = `
                <div class="ui-panel-window">
                    <div class="ui-panel-header">
                        <span class="ui-panel-title">TÚI ĐỒ & CHẾ TẠO (B / I)</span>
                        <button id="uiCloseBagCraft" type="button" class="ui-close-btn">ĐÓNG [ESC]</button>
                    </div>
                    <div class="ui-panel-body">
                        <div class="ui-craft-box">
                            <div class="ui-section-label">CHẾ TẠO</div>
                            <div id="uiCraftList" class="ui-recipe-list"></div>
                        </div>
                        <div class="ui-bag-box">
                            <div class="ui-section-label">TÚI ĐỒ (Click 2 ô để đổi chỗ | Shift+Click chuyển nhanh)</div>
                            <div id="uiBagGrid" class="ui-bag-grid"></div>
                            <div class="ui-section-label" style="margin-top:4px;">THANH CÔNG CỤ NHANH (1–8)</div>
                            <div id="uiModalHotbarGrid" class="ui-modal-hotbar-grid"></div>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }
        this.modalEl = document.getElementById('uiInventoryCraftModal');
    }

    bindEvents() {

        const resumeGame = () => {
    if (!this.game) return;
    this.game.resetInputState?.();
    this.game.state = 'PLAYING';
    this.syncHUD(this.game);
};

const returnToTitle = () => {
    if (!this.game) return;
    this.game.resetInputState?.();
    this.closeModal();
    this.game.state = 'TITLE';
    this.syncHUD(this.game);
};

document.getElementById('uiBtnResume')?.addEventListener('click', resumeGame);
document.getElementById('uiBtnPauseSettings')?.addEventListener('click', () => this.openSettings());
document.getElementById('uiBtnPauseRestart')?.addEventListener('click', () => this.startNewGameAction());
document.getElementById('uiBtnBackToTitle')?.addEventListener('click', returnToTitle);

document.getElementById('uiBtnDeathRestart')?.addEventListener('click', () => this.startNewGameAction());
document.getElementById('uiBtnDeathTitle')?.addEventListener('click', returnToTitle);

// Cập nhật phím ESC trong listener keydown của UIPackController:
window.addEventListener('keydown', (e) => {
    if (!this.game) return;
    const tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.code === 'Escape') {
        if (this.isSettingsOpen()) {
            e.preventDefault();
            e.stopPropagation();
            this.closeSettings();
            return;
        }
        if (this.isModalOpen()) {
            e.preventDefault();
            e.stopPropagation();
            this.game.resetInputState?.();
            this.closeModal();
            return;
        }
        if (this.game.state === 'PLAYING') {
            e.preventDefault();
            e.stopPropagation();
            this.game.resetInputState?.();
            this.game.state = 'PAUSED';
            this.syncHUD(this.game);
            return;
        }
        if (this.game.state === 'PAUSED') {
            e.preventDefault();
            e.stopPropagation();
            resumeGame();
            return;
        }
    }
}, true);

        const btnNew = document.getElementById('uiBtnNewGame');
        if (btnNew) {
            btnNew.addEventListener('click', (e) => {
                e.stopPropagation();
                this.startNewGameAction();
            });
        }

        const btnContinue = document.getElementById('uiBtnContinue');
        if (btnContinue) {
            btnContinue.addEventListener('click', (e) => {
                e.stopPropagation();
                this.continueGameAction();
            });
        }

        const btnLoadGame = document.getElementById('uiBtnLoadGame');
        if (btnLoadGame) {
            btnLoadGame.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof MenuSaveUI !== 'undefined') MenuSaveUI.openSaveSlots('load', this.game);
            });
        }

        const btnTitleSettings = document.getElementById('uiBtnTitleSettings');
        if (btnTitleSettings) {
            btnTitleSettings.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof MenuSaveUI !== 'undefined') MenuSaveUI.openSettings(this.game);
                else this.openSettings();
            });
        }

        const btnCredits = document.getElementById('uiBtnCredits');
        if (btnCredits) {
            btnCredits.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof MenuSaveUI !== 'undefined') MenuSaveUI.openCredits();
            });
        }

        const btnExit = document.getElementById('uiBtnExit');
        if (btnExit) {
            btnExit.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (typeof MenuSaveUI !== 'undefined') {
                    const yes = await MenuSaveUI.showConfirm({
                        title: 'EXIT GAME',
                        message: 'Bạn có muốn thoát trò chơi không?',
                        confirmLabel: 'THOÁT',
                        danger: true
                    });
                    if (yes) window.close();
                }
            });
        }

        const btnPauseSave = document.getElementById('uiBtnPauseSave');
        if (btnPauseSave) {
            btnPauseSave.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof MenuSaveUI !== 'undefined') MenuSaveUI.openSaveSlots('save', this.game);
            });
        }

        const btnPauseLoad = document.getElementById('uiBtnPauseLoad');
        if (btnPauseLoad) {
            btnPauseLoad.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof MenuSaveUI !== 'undefined') MenuSaveUI.openSaveSlots('load', this.game);
            });
        }

        const btnOpenBag = document.getElementById('uiBtnOpenBag');
        if (btnOpenBag) {
            btnOpenBag.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleModal();
            });
        }

        const btnClose = document.getElementById('uiCloseBagCraft');
        if (btnClose) {
            btnClose.addEventListener('click', () => this.closeModal());
        }

        if (this.modalEl) {
            this.modalEl.addEventListener('click', (e) => {
                if (e.target === this.modalEl) {
                    this.closeModal();
                }
            });
        }

        // Phím tắt mở/đóng Túi đồ & Chế tạo (B / I / ESC)
        window.addEventListener('keydown', (e) => {
            if (!this.game) return;
            const tag = document.activeElement ? document.activeElement.tagName : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;

            if (this.game.state === 'PLAYING') {
                if (e.code === 'KeyB' || e.code === 'KeyI') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.toggleModal();
                } else if (e.code === 'Escape' && this.isModalOpen()) {
                    e.preventDefault();
                    e.stopPropagation();
                    this.closeModal();
                }
            }
        }, true);
    }

    syncHUD(game) {
        if (!game) return;
        this.hideLegacyUI();

        const pauseModal = document.getElementById('uiPauseModal');
if (pauseModal) {
    pauseModal.style.display = (game.state === 'PAUSED' && !this.isSettingsOpen()) ? 'flex' : 'none';
}

const isDead = Boolean(game.player && game.player.state === 'dead') || game.state === 'GAME_OVER';
const deadModal = document.getElementById('uiGameOverModal');
if (deadModal) {
    deadModal.style.display = isDead ? 'flex' : 'none';
}

        const shouldShowTitle = game.state === 'TITLE' || game.state === 'CHARACTER_SELECT';
        this.setTitleVisible(shouldShowTitle);

        const seedPanel = document.getElementById('world-seed-panel');
        if (seedPanel) {
            seedPanel.style.display = game.state === 'PLAYING' ? 'flex' : 'none';
        }

        if (typeof SaveSlotManager !== 'undefined' && !this._checkedIdbContinue) {
            this._checkedIdbContinue = true;
            SaveSlotManager.getLatestSlot().then((latest) => {
                const btnContinue = document.getElementById('uiBtnContinue');
                if (btnContinue) btnContinue.style.display = latest ? 'block' : 'none';
            });
        }

        const isPlaying = game.state === 'PLAYING' || game.state === 'PAUSED';
        if (this.statusEl) this.statusEl.style.display = isPlaying ? 'flex' : 'none';
        if (this.hotbarEl) this.hotbarEl.style.display = isPlaying ? 'flex' : 'none';
        if (this.bossEl) this.bossEl.style.display = 'none';
        if (!isPlaying && this.modalEl) {
            this.modalEl.style.display = 'none';
        }

        if (!isPlaying || !game.player) {
            // reset animation để lần vào game sau không bị "nhảy" từ giá trị cũ
            this._barAnim = {};
            this._bossAnim = null;
            this._statusLast = 0;
            return;
        }

        this.renderStatusBar(game);
        this.renderHotbar(game);
        if (typeof UITheme !== 'undefined') UITheme.updateCanvasCursor(game);
        if (this.isModalOpen()) {
            this.renderInventory();
            
            this.renderCraft();
        }
    }
}

window.UI_STAT_BAR_STYLE = UI_STAT_BAR_STYLE;
window.UIPackController = UIPackController;
