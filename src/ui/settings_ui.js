/**
 * Island Adventure - Audio, Display & Save Settings Modal (UIPackController mixin)
 */

extendClass(UIPackController, class {
    /* ==================================================================
     *  CÀI ĐẶT (âm thanh / hiển thị / toàn màn hình / xoá lưu)
     * ================================================================== */

    loadSettings() {
        const defaults = {
            master: 1.0, sfx: 0.5, music: 0.3, muted: false,
            hideHud: false, fps: false, showHints: true,
            autosaveEnabled: true, autosaveInterval: 60,
            resolution: 'auto', pixelQuality: 'crisp', screenScale: 2.5,
            keybindings: null
        };
        try {
            const raw = localStorage.getItem('island_adventure_settings');
            if (!raw) return defaults;
            return Object.assign(defaults, JSON.parse(raw) || {});
        } catch (e) {
            return defaults;
        }
    }

    saveSettings() {
        try {
            localStorage.setItem('island_adventure_settings', JSON.stringify(this.settings));
        } catch (e) { /* bỏ qua */ }
    }

    applySettings() {
        const s = this.settings || {};
        const master = s.master == null ? 1.0 : s.master;
        if (typeof soundEngine !== 'undefined') {
            if (typeof soundEngine.setVolumes === 'function') soundEngine.setVolumes((s.sfx ?? 0.5) * master, (s.music ?? 0.3) * master);
            if (typeof soundEngine.setMuted === 'function') soundEngine.setMuted(Boolean(s.muted));
        }
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('ui-hide-hud', Boolean(s.hideHud));
        }
        if (this.game && this.game.canvas) {
            this.game.canvas.style.imageRendering = (s.pixelQuality === 'smooth') ? 'auto' : 'pixelated';
        }
        if (this.game && this.game.renderer && typeof s.screenScale === 'number') {
            this.game.renderer.scale = Math.max(1.75, Math.min(4.0, s.screenScale));
        }
        if (s.keybindings && typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.inputBindings) {
            if (s.keybindings.zoomIn) SURVIVAL_CONFIG.inputBindings.zoomInKeys = [s.keybindings.zoomIn, 'NumpadAdd'];
            if (s.keybindings.zoomOut) SURVIVAL_CONFIG.inputBindings.zoomOutKeys = [s.keybindings.zoomOut, 'NumpadSubtract'];
        }
    }

    syncSettingsInputs() {
        const s = this.settings || {};
        const el = (id) => document.getElementById(id);
        const sfx = el('uiSetSfx');
        const music = el('uiSetMusic');
        const mute = el('uiSetMute');
        const hide = el('uiSetHideHud');
        const fps = el('uiSetFps');
        if (sfx) sfx.value = String(Math.round((s.sfx == null ? 0.5 : s.sfx) * 100));
        if (music) music.value = String(Math.round((s.music == null ? 0.3 : s.music) * 100));
        if (mute) mute.checked = Boolean(s.muted);
        if (hide) hide.checked = Boolean(s.hideHud);
        if (fps) fps.checked = Boolean(s.fps);
        this.syncFullscreenLabel();
    }

    syncFullscreenLabel() {
        const btn = document.getElementById('uiSetFullscreen');
        if (!btn) return;
        const on = typeof document !== 'undefined' && document.fullscreenElement;
        btn.textContent = on ? 'TẮT' : 'BẬT';
    }

    isSettingsOpen() {
        return Boolean(this.settingsEl && this.settingsEl.style.display === 'flex');
    }

    openSettings() {
        if (typeof MenuSaveUI !== 'undefined' && MenuSaveUI.openSettings) {
            if (this.game && this.game.state === 'PLAYING') {
                this._settingsResume = true;
                this.game.resetInputState?.();
                this.game.state = 'PAUSED';
                this.syncHUD(this.game);
            }
            MenuSaveUI.openSettings(this.game);
            return;
        }
        if (!this.settingsEl) return;
        // Tạm dừng game khi đang chơi để chỉnh cài đặt an toàn
        if (this.game && this.game.state === 'PLAYING') {
            this._settingsResume = true;
            this.game.resetInputState?.();
            this.game.state = 'PAUSED';
            this.syncHUD(this.game);
        }
        this.syncSettingsInputs();
        this.settingsEl.style.display = 'flex';
    }

    closeSettings() {
        if (!this.settingsEl) return;
        this.settingsEl.style.display = 'none';
        if (this._settingsResume && this.game && this.game.state === 'PAUSED') {
            this._settingsResume = false;
            this.game.state = 'PLAYING';
            this.syncHUD(this.game);
        }
        this._settingsResume = false;
    }

    async returnToTitle() {
        if (!this.game) return;
        this.game.resetInputState?.();
        if (this.game.player && this.game.world && (this.game.state === 'PLAYING' || this.game.state === 'PAUSED')) {
            await this.game.saveGame?.(AUTOSAVE_SLOT_ID, 'Tự Động Lưu', false);
        }
        this.closeSettings();
        this.closeModal();
        if (typeof MenuSaveUI !== 'undefined') MenuSaveUI.close();
        this._checkedIdbContinue = false;
        this.game.state = 'TITLE';
        this.syncHUD(this.game);
    }

    bindSettings() {
        const el = (id) => document.getElementById(id);
        this.settingsEl = el('uiSettingsModal');
        if (!this.settingsEl) return;

        el('uiBtnSettings')?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.isSettingsOpen()) this.closeSettings();
            else this.openSettings();
        });
        el('uiCloseSettings')?.addEventListener('click', () => this.closeSettings());

        const bind = (id, key, read) => {
            const input = el(id);
            if (!input) return;
            input.addEventListener('input', () => {
                this.settings[key] = read(input);
                this.applySettings();
                this.saveSettings();
            });
            input.addEventListener('change', () => {
                this.settings[key] = read(input);
                this.applySettings();
                this.saveSettings();
            });
        };
        bind('uiSetSfx', 'sfx', (i) => Number(i.value) / 100);
        bind('uiSetMusic', 'music', (i) => Number(i.value) / 100);
        bind('uiSetMute', 'muted', (i) => i.checked);
        bind('uiSetHideHud', 'hideHud', (i) => i.checked);
        bind('uiSetFps', 'fps', (i) => i.checked);

        el('uiSetFullscreen')?.addEventListener('click', () => {
            if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen?.().catch(() => {});
            } else {
                document.exitFullscreen?.().catch(() => {});
            }
            setTimeout(() => this.syncFullscreenLabel(), 120);
        });

        el('uiSetReset')?.addEventListener('click', () => {
            if (!window.confirm('Xoá toàn bộ dữ liệu lưu của đảo này?')) return;
            try { localStorage.removeItem('island_adventure_save'); } catch (e) { /* bỏ qua */ }
            if (this.game) this.game.addFloatingText(this.game.player.x, this.game.player.y - 24, 'Save cleared', '#ffcc66');
            const btnContinue = document.getElementById('uiBtnContinue');
            if (btnContinue) btnContinue.style.display = 'none';
        });

        el('uiSetBackTitle')?.addEventListener('click', () => this.returnToTitle());

        document.addEventListener('fullscreenchange', () => this.syncFullscreenLabel());
    }
});
