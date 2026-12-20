/**
 * Island Adventure - Minecraft-Inspired 4-Tab Inventory Hub ([B])
 * ---------------------------------------------------------------
 * Unified pixel-art character management center built strictly with assets/UI/:
 *   - Popup_Window_Dark_16x16.png, TalkBox_16x16.png, TalkBox_Gray_16x16.png
 *   - Item_Slot.png, Selected_Slot.png, equipment_Icons_16x16.png
 *   - Generated/buttons/btn_{gold,blue,green,red}[_press].png
 *   - Icons/Menu_icons_16x16.png, Heart_Drop_Star_16x16.png, Status_icons_16x16.png
 *   - Fonts/Font_gold_big.png via PixelFonts
 *
 * 4 Unified Tabs:
 *   1. Inventory  (Character + Equipment + Auto-expanding Bag Grid + Hotbar + Weight + DnD)
 *   2. Crafting   (Categories + Recipe List + Details + Interactive Crafting Workspace bridge)
 *   3. Nutrition  (6 Nutrient Groups + Hydration + 10-Day History + Food Safety Inspector)
 *   4. Health     (Vitals + Hygiene + Active Disease Cards + Treatments + Rest/Wash)
 */

const MinecraftInventoryUI = {
    isOpen: false,
    activeTab: 'inventory', // 'inventory' | 'crafting' | 'nutrition' | 'health'
    selectedSlot: null,     // { zone: 'bag'|'hotbar', index: number }
    dragSource: null,
    craftCategory: 'All',
    selectedRecipeId: null,
    selectedFoodId: null,
    overlayEl: null,
    tooltipEl: null,
    _refreshTimer: null,
    _stylesInjected: false,

    _injectStyles() {
        if (this._stylesInjected || typeof document === 'undefined') return;
        this._stylesInjected = true;

        const style = document.createElement('style');
        style.id = 'mcInventoryStyles';
        style.textContent = `
            #mcInvOverlay {
                display: none;
                position: fixed;
                inset: 0;
                z-index: 2300;
                background: rgba(8, 11, 22, 0.72);
                align-items: center;
                justify-content: center;
                font-family: "Courier New", monospace;
                color: #e6ecf5;
                user-select: none;
                image-rendering: pixelated;
            }
            #mcInvWindow {
                width: min(880px, 95vw);
                height: min(600px, 90vh);
                display: flex;
                flex-direction: column;
                background: #1a2136;
                border-style: solid;
                border-width: 14px;
                border-image-source: url("assets/UI/Containers/Popup_Window_Dark_16x16.png");
                border-image-slice: 5 fill;
                border-image-repeat: stretch;
                box-shadow: 0 18px 44px rgba(0, 0, 0, 0.78);
                box-sizing: border-box;
                padding: 6px 10px 10px 10px;
                overflow: hidden;
            }
            .mc-inv-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                padding-bottom: 6px;
                border-bottom: 2px solid #303c5c;
            }
            .mc-inv-tabs {
                display: flex;
                gap: 6px;
                flex-wrap: wrap;
                padding: 8px 0;
                border-bottom: 2px solid #2b3654;
            }
            .mc-tab-btn, .mc-px-btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                padding: 6px 12px;
                font-family: "Courier New", monospace;
                font-size: 12px;
                font-weight: bold;
                color: #f8fafc;
                background: transparent;
                border-style: solid;
                border-width: 6px;
                border-image-source: url("assets/UI/Generated/buttons/btn_blue.png");
                border-image-slice: 4 fill;
                border-image-repeat: stretch;
                text-shadow: 1px 1px 0 #14182e;
                cursor: pointer;
                box-sizing: border-box;
            }
            .mc-tab-btn:hover, .mc-px-btn:hover { filter: brightness(1.12); }
            .mc-tab-btn:active, .mc-px-btn:active {
                border-image-source: url("assets/UI/Generated/buttons/btn_blue_press.png");
            }
            .mc-tab-btn.is-active, .mc-px-btn.is-gold {
                border-image-source: url("assets/UI/Generated/buttons/btn_gold.png");
                color: #1c1608;
                text-shadow: 0 1px 0 rgba(255,255,255,0.45);
            }
            .mc-px-btn.is-green {
                border-image-source: url("assets/UI/Generated/buttons/btn_green.png");
                color: #092412;
                text-shadow: 0 1px 0 rgba(255,255,255,0.35);
            }
            .mc-px-btn.is-red {
                border-image-source: url("assets/UI/Generated/buttons/btn_red.png");
                color: #fff5f5;
            }
            .mc-px-btn:disabled {
                opacity: 0.45;
                filter: grayscale(0.7);
                cursor: not-allowed;
            }
            .mc-icon-sprite {
                display: inline-block;
                width: 16px;
                height: 16px;
                image-rendering: pixelated;
                background-repeat: no-repeat;
                flex-shrink: 0;
            }
            .mc-inv-body {
                flex: 1;
                min-height: 0;
                padding-top: 8px;
                overflow: hidden;
                display: flex;
                flex-direction: column;
            }
            .mc-panel {
                background: #121829;
                border: 2px solid #344163;
                padding: 8px;
                box-sizing: border-box;
            }
            .mc-slot {
                position: relative;
                width: 44px;
                height: 44px;
                display: flex;
                align-items: center;
                justify-content: center;
                background-image: url("assets/UI/Containers/Item_Slot.png");
                background-size: 100% 100%;
                image-rendering: pixelated;
                cursor: pointer;
                box-sizing: border-box;
                flex-shrink: 0;
            }
            .mc-slot:hover { filter: brightness(1.16); }
            .mc-slot.is-selected {
                background-image: url("assets/UI/Containers/Selected_Slot.png");
            }
            .mc-slot.is-drag-over {
                outline: 2px solid #facc15;
                outline-offset: -2px;
            }
            .mc-slot-icon {
                width: 28px;
                height: 28px;
                display: flex;
                align-items: center;
                justify-content: center;
                pointer-events: none;
            }
            .mc-slot-icon img {
                width: 26px !important;
                height: 26px !important;
                image-rendering: pixelated;
            }
            .mc-slot-count {
                position: absolute;
                right: 3px;
                bottom: 2px;
                font-size: 10px;
                font-weight: bold;
                color: #fff;
                text-shadow: 1px 1px 0 #000, -1px 0 0 #000;
                pointer-events: none;
            }
            .mc-slot-dur {
                position: absolute;
                left: 5px;
                right: 5px;
                bottom: 3px;
                height: 3px;
                background: #0b1020;
                pointer-events: none;
            }
            .mc-slot-dur > div { height: 100%; }
            .mc-slot-tag {
                position: absolute;
                left: 3px;
                top: 2px;
                font-size: 8px;
                color: #94a3b8;
                text-shadow: 1px 1px 0 #000;
                pointer-events: none;
            }
            .mc-grid-bag {
                display: grid;
                grid-template-columns: repeat(8, 44px);
                gap: 5px;
                max-height: 205px;
                overflow-y: auto;
                padding: 4px;
                background: #0d1220;
                border: 2px solid #283350;
            }
            .mc-grid-hotbar {
                display: grid;
                grid-template-columns: repeat(8, 44px);
                gap: 5px;
                padding: 4px;
                background: #101729;
                border: 2px solid #3b4d78;
            }
            .mc-char-box {
                width: 96px;
                height: 120px;
                background: #0d1322;
                border: 2px solid #354368;
                display: flex;
                align-items: center;
                justify-content: center;
                overflow: hidden;
            }
            .mc-char-sprite {
                width: 32px;
                height: 32px;
                transform: scale(2.6);
                background-repeat: no-repeat;
                background-position: 0 0;
                image-rendering: pixelated;
            }
            #mcInvTooltip {
                display: none;
                position: fixed;
                z-index: 2500;
                max-width: 260px;
                background: #0c1020;
                border: 2px solid #f0b541;
                padding: 7px 9px;
                font-family: "Courier New", monospace;
                font-size: 11px;
                color: #f1f5f9;
                pointer-events: none;
                box-shadow: 0 8px 20px rgba(0,0,0,0.75);
            }
            .mc-bar-track {
                height: 8px;
                background: #0a0f1c;
                border: 1px solid #334155;
                overflow: hidden;
            }
            .mc-bar-fill { height: 100%; }
            .mc-scroll { overflow-y: auto; }
            @media (max-width: 780px) {
                .mc-grid-bag, .mc-grid-hotbar {
                    grid-template-columns: repeat(4, 44px);
                }
            }
        `;
        document.head.appendChild(style);
    },

    init() {
        this._injectStyles();
        if (this.overlayEl) return;

        const ov = document.createElement('div');
        ov.id = 'mcInvOverlay';
        ov.innerHTML = `
            <div id="mcInvWindow" role="dialog" aria-label="Inventory Hub">
                <div class="mc-inv-header">
                    <div style="display:flex;align-items:center;gap:10px;">
                        <canvas id="mcInvTitleCanvas" width="320" height="24" style="image-rendering:pixelated;"></canvas>
                    </div>
                    <button type="button" id="mcInvCloseBtn" class="mc-px-btn is-red">Đóng [B / ESC]</button>
                </div>
                <div class="mc-inv-tabs" id="mcInvTabs"></div>
                <div class="mc-inv-body" id="mcInvBody"></div>
            </div>
        `;

        // Block mouse/wheel events from leaking to the game canvas underneath
        const stopLeak = (e) => e.stopPropagation();
        ov.addEventListener('mousedown', stopLeak);
        ov.addEventListener('mouseup', stopLeak);
        ov.addEventListener('wheel', stopLeak, { passive: true });
        ov.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); });
        ov.addEventListener('click', (e) => {
            if (e.target === ov) this.close();
        });

        document.body.appendChild(ov);
        this.overlayEl = ov;

        const tip = document.createElement('div');
        tip.id = 'mcInvTooltip';
        document.body.appendChild(tip);
        this.tooltipEl = tip;

        const closeBtn = ov.querySelector('#mcInvCloseBtn');
        if (closeBtn) closeBtn.addEventListener('click', () => this.close());
    },

    open(game, tab = null) {
        this.init();
        const g = game || window.game;
        if (!g || !g.player) return;

        // Close other competing panels cleanly
        if (typeof HealthNutritionUI !== 'undefined' && HealthNutritionUI.isOpen) HealthNutritionUI.close();
        if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) RockCraftingUI.close(g);
        if (g.craftingModal && g.craftingModal.style.display === 'flex') g.craftingModal.style.display = 'none';
        if (g.uiPack && g.uiPack.isModalOpen && g.uiPack.isModalOpen()) g.uiPack.closeModal();

        if (tab && ['inventory', 'crafting', 'nutrition', 'health'].includes(tab)) {
            this.activeTab = tab;
        } else {
            this.activeTab = 'inventory'; // Default tab when pressing B
        }

        if (g.inventoryManager) {
            g.inventoryManager.trimExcessTrailingRows?.();
            g.inventoryManager.ensureBagExpansion?.(false);
        }

        this.isOpen = true;
        this.overlayEl.style.display = 'flex';
        this._renderTitle();
        this._renderTabs(g);
        this.renderActiveTab(g);

        if (this._refreshTimer) clearInterval(this._refreshTimer);
        this._refreshTimer = setInterval(() => {
            if (!this.isOpen || !window.game) return;
            if (this.activeTab === 'nutrition' || this.activeTab === 'health') {
                this.renderActiveTab(window.game);
            }
        }, 650);
    },

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.dragSource = null;
        this.hideTooltip();
        if (this.overlayEl) this.overlayEl.style.display = 'none';
        if (this._refreshTimer) {
            clearInterval(this._refreshTimer);
            this._refreshTimer = null;
        }
        if (window.game?.inventoryManager) {
            window.game.inventoryManager.trimExcessTrailingRows?.();
        }
        window.game?.uiPack?.renderHotbar?.(window.game);
    },

    toggle(game, tab = null) {
        if (this.isOpen && (!tab || tab === this.activeTab)) {
            this.close();
        } else {
            this.open(game || window.game, tab);
        }
    },

    setTab(tabId, game) {
        if (!['inventory', 'crafting', 'nutrition', 'health'].includes(tabId)) return;
        this.activeTab = tabId;
        this.hideTooltip();
        const g = game || window.game;
        this._renderTitle();
        this._renderTabs(g);
        this.renderActiveTab(g);
    },

    _renderTitle() {
        const canvas = document.getElementById('mcInvTitleCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const titles = {
            inventory: 'INVENTORY',
            crafting: 'CRAFTING',
            nutrition: 'NUTRITION',
            health: 'HEALTH'
        };
        const text = titles[this.activeTab] || 'INVENTORY';
        if (typeof PixelFonts !== 'undefined' && PixelFonts.big && PixelFonts.big.ready) {
            PixelFonts.big.draw(ctx, text, 2, 20, { scale: 2, color: '#f0b541', shadow: '#14182e' });
        } else {
            ctx.fillStyle = '#f0b541';
            ctx.font = 'bold 16px "Courier New", monospace';
            ctx.fillText(text, 2, 18);
        }
    },

    _renderTabs(game) {
        const host = document.getElementById('mcInvTabs');
        if (!host) return;
        const defs = [
            { id: 'inventory', label: 'Túi Đồ',     sheet: 'assets/UI/Icons/Menu_icons_16x16.png', bgPos: '0px 0px' },
            { id: 'crafting',  label: 'Chế Tạo',    sheet: 'assets/UI/Icons/Menu_icons_16x16.png', bgPos: '-16px 0px' },
            { id: 'nutrition', label: 'Dinh Dưỡng', sheet: 'assets/UI/Icons/Heart_Drop_Star_16x16.png', bgPos: '-16px 0px' },
            { id: 'health',    label: 'Sức Khỏe',   sheet: 'assets/UI/Icons/Heart_Drop_Star_16x16.png', bgPos: '0px 0px' }
        ];
        const hs = game?.healthSystem;
        const hasDisease = hs && hs.diseases.getActiveList().length > 0;
        const hasMalnut = hs && hs.nutrition.malnutritionStage !== 'none';

        host.innerHTML = defs.map(d => {
            const active = this.activeTab === d.id ? 'is-active' : '';
            const badge = (d.id === 'health' && hasDisease)
                ? `<span style="color:#f87171;margin-left:3px;">(!)</span>`
                : ((d.id === 'nutrition' && hasMalnut) ? `<span style="color:#facc15;margin-left:3px;">(!)</span>` : '');
            return `
                <button type="button" class="mc-tab-btn ${active}" data-mctab="${d.id}">
                    <span class="mc-icon-sprite" style="background-image:url('${d.sheet}');background-position:${d.bgPos};"></span>
                    <span>${d.label}${badge}</span>
                </button>
            `;
        }).join('');

        host.querySelectorAll('button[data-mctab]').forEach(btn => {
            btn.addEventListener('click', () => this.setTab(btn.getAttribute('data-mctab'), game));
        });
    },

    renderActiveTab(game) {
        const body = document.getElementById('mcInvBody');
        if (!body || !game || !game.player) return;
        if (this.activeTab === 'inventory') this._renderInventoryTab(body, game);
        else if (this.activeTab === 'crafting') this._renderCraftingTab(body, game);
        else if (this.activeTab === 'nutrition') this._renderNutritionTab(body, game);
        else if (this.activeTab === 'health') this._renderHealthTab(body, game);
    },

    /* =========================================================================
     *  TAB 1: INVENTORY (Minecraft-style Character/Equipment + Bag + Hotbar)
     * ========================================================================= */
    _renderInventoryTab(body, game) {
        const p = game.player;
        const charPath = `assets/Characters/Character_${p.charId || 1}/Idle.png`;
        const wi = game.inventoryManager?.getWeightState
            ? game.inventoryManager.getWeightState()
            : { currentWeight: 0, maxCarryCapacity: 30, ratio: 0, state: { label: 'Bình Thường', color: '#7bed9f' } };
        const wPct = Math.min(100, Math.round((wi.ratio || 0) * 100));
        const wColor = wi.state?.color || '#7bed9f';

        body.innerHTML = `
            <div style="display:grid;grid-template-columns:250px 1fr;gap:10px;flex:1;min-height:0;">
                <!-- LEFT: Character + Equipment + Weight -->
                <div class="mc-panel" style="display:flex;flex-direction:column;gap:8px;overflow-y:auto;">
                    <div style="font-size:11px;font-weight:bold;color:#f0b541;border-bottom:1px solid #2b3654;padding-bottom:4px;">NHÂN VẬT & TRANG BỊ</div>
                    <div style="display:flex;align-items:center;justify-content:center;gap:10px;">
                        <div style="display:flex;flex-direction:column;gap:6px;" id="mcEquipLeft"></div>
                        <div class="mc-char-box">
                            <div class="mc-char-sprite" style="background-image:url('${charPath}');"></div>
                        </div>
                        <div style="display:flex;flex-direction:column;gap:6px;" id="mcEquipRight"></div>
                    </div>

                    <div style="background:#0d1322;border:1px solid #2b3654;padding:6px 8px;">
                        <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px;">
                            <span>Tải Trọng</span>
                            <span style="color:${wColor};font-weight:bold;">${wi.currentWeight.toFixed(1)} / ${wi.maxCarryCapacity.toFixed(0)} kg</span>
                        </div>
                        <div class="mc-bar-track"><div class="mc-bar-fill" style="width:${wPct}%;background:${wColor};"></div></div>
                        <div style="font-size:10px;color:${wColor};margin-top:3px;">${wi.state?.label || 'Ổn định'} • ${p.inventory.length} ô (tự mở rộng)</div>
                    </div>

                    <div id="mcSelectedItemCard" style="background:#0d1322;border:1px solid #2b3654;padding:7px;font-size:11px;flex:1;display:flex;flex-direction:column;justify-content:space-between;"></div>
                </div>

                <!-- RIGHT: Bag Grid + Hotbar -->
                <div class="mc-panel" style="display:flex;flex-direction:column;gap:8px;min-height:0;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:11px;font-weight:bold;color:#93c5fd;">TÚI ĐỒ (Kéo thả • Shift+Click chuyển nhanh • Alt+Click chia đôi)</span>
                    </div>
                    <div class="mc-grid-bag" id="mcBagGrid"></div>
                    <div style="font-size:11px;font-weight:bold;color:#fde047;margin-top:2px;">THANH HOTBAR (Phím 1-8)</div>
                    <div class="mc-grid-hotbar" id="mcHotbarGrid"></div>
                </div>
            </div>
        `;

        // Render Equipment Slots (Head, Body, Main Hand, Off Hand)
        const eqLeft = body.querySelector('#mcEquipLeft');
        const eqRight = body.querySelector('#mcEquipRight');
        const headItem = p.clothing?.head ? { id: p.clothing.head, count: 1 } : null;
        const bodyItem = p.clothing?.body ? { id: p.clothing.body, count: 1 } : null;
        const mainItem = p.hotbar?.[p.selectedSlot] || null;
        const offItem = p.offhandItem || null;

        eqLeft.appendChild(this._createEquipSlot('MŨ', headItem, 'head', game));
        eqLeft.appendChild(this._createEquipSlot('ÁO', bodyItem, 'body', game));
        eqRight.appendChild(this._createEquipSlot('TAY P', mainItem, 'main', game));
        eqRight.appendChild(this._createEquipSlot('TAY T', offItem, 'off', game));

        // Render Bag Slots
        const bagGrid = body.querySelector('#mcBagGrid');
        for (let i = 0; i < p.inventory.length; i++) {
            const item = p.inventory[i] && p.inventory[i].id ? p.inventory[i] : null;
            bagGrid.appendChild(this._createItemSlot('bag', i, item, game));
        }

        // Render Hotbar Slots
        const hbGrid = body.querySelector('#mcHotbarGrid');
        for (let i = 0; i < 8; i++) {
            const item = p.hotbar[i] && p.hotbar[i].id ? p.hotbar[i] : null;
            hbGrid.appendChild(this._createItemSlot('hotbar', i, item, game));
        }

        this._renderSelectedItemCard(body.querySelector('#mcSelectedItemCard'), game);
    },

    _createEquipSlot(tag, item, eqKind, game) {
        const el = document.createElement('div');
        el.className = 'mc-slot';
        const def = item && ITEMS[item.id] ? ITEMS[item.id] : null;
        el.innerHTML = `<span class="mc-slot-tag">${tag}</span>`
            + (def ? `<div class="mc-slot-icon">${getItemIconHTML(def)}</div>` : '');

        if (def) {
            el.addEventListener('mouseenter', (e) => this.showTooltip(e, item, def, game));
            el.addEventListener('mousemove', (e) => this.moveTooltip(e));
            el.addEventListener('mouseleave', () => this.hideTooltip());
            el.addEventListener('click', () => {
                if (eqKind === 'head' || eqKind === 'body') {
                    // Unequip clothing back to inventory
                    const ok = game.inventoryManager?.addItem?.(item.id, 1);
                    if (ok) {
                        game.player.clothing[eqKind] = null;
                        this.renderActiveTab(game);
                    }
                } else if (eqKind === 'off' && game.player.toggleOffhandSlot) {
                    game.player.toggleOffhandSlot(game.player.selectedSlot, game);
                    this.renderActiveTab(game);
                }
            });
        }
        return el;
    },

    _createItemSlot(zone, index, item, game) {
        const el = document.createElement('div');
        const isSel = this.selectedSlot && this.selectedSlot.zone === zone && this.selectedSlot.index === index;
        el.className = 'mc-slot' + (isSel ? ' is-selected' : '');
        const def = item && ITEMS[item.id] ? ITEMS[item.id] : null;

        let html = zone === 'hotbar' ? `<span class="mc-slot-tag">${index + 1}</span>` : '';
        if (def) {
            html += `<div class="mc-slot-icon">${getItemIconHTML(def)}</div>`;
            if ((item.count || 1) > 1) html += `<span class="mc-slot-count">${item.count}</span>`;
            if (typeof def.durability === 'number' && def.durability > 0) {
                const cur = typeof item.durability === 'number' ? item.durability : def.durability;
                const pct = Math.max(0, Math.min(100, (cur / def.durability) * 100));
                const col = pct > 55 ? '#4ade80' : (pct > 25 ? '#facc15' : '#ef4444');
                html += `<div class="mc-slot-dur"><div style="width:${pct}%;background:${col};"></div></div>`;
            }
            el.draggable = true;
            el.addEventListener('mouseenter', (e) => this.showTooltip(e, item, def, game));
            el.addEventListener('mousemove', (e) => this.moveTooltip(e));
            el.addEventListener('mouseleave', () => this.hideTooltip());
        }
        el.innerHTML = html;

        // Drag & Drop
        el.addEventListener('dragstart', (e) => {
            if (!item) { e.preventDefault(); return; }
            this.dragSource = { zone, index };
            this.hideTooltip();
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', `${zone}:${index}`);
        });
        el.addEventListener('dragover', (e) => {
            e.preventDefault();
            el.classList.add('is-drag-over');
        });
        el.addEventListener('dragleave', () => el.classList.remove('is-drag-over'));
        el.addEventListener('drop', (e) => {
            e.preventDefault();
            el.classList.remove('is-drag-over');
            if (!this.dragSource) return;
            this._swapOrMergeSlots(this.dragSource, { zone, index }, game);
            this.dragSource = null;
        });

        // Click / Shift+Click / Alt+Click
        el.addEventListener('click', (e) => {
            if (e.shiftKey && item && game.uiPack?.quickMoveSlot) {
                game.uiPack.quickMoveSlot(zone, index);
                this.selectedSlot = null;
                this.renderActiveTab(game);
                return;
            }
            if (e.altKey && item && (item.count || 1) >= 2 && game.uiPack?.splitSlotStack) {
                game.uiPack.splitSlotStack(zone, index);
                this.selectedSlot = null;
                this.renderActiveTab(game);
                return;
            }
            this.selectedSlot = item ? { zone, index } : null;
            this.renderActiveTab(game);
        });

        return el;
    },

    _swapOrMergeSlots(src, dst, game) {
        if (!src || !dst || (src.zone === dst.zone && src.index === dst.index)) return;
        const p = game.player;
        const sArr = src.zone === 'hotbar' ? p.hotbar : p.inventory;
        const dArr = dst.zone === 'hotbar' ? p.hotbar : p.inventory;
        const sItem = sArr[src.index];
        const dItem = dArr[dst.index];
        if (!sItem || !sItem.id) return;

        // Stack merge if identical stackable item
        const def = ITEMS[sItem.id];
        const maxStack = def?.maxStack || 32;
        if (dItem && dItem.id === sItem.id && maxStack > 1 && typeof sItem.durability !== 'number' && typeof dItem.durability !== 'number') {
            const space = maxStack - (dItem.count || 1);
            if (space > 0) {
                const move = Math.min(space, sItem.count || 1);
                dItem.count = (dItem.count || 1) + move;
                sItem.count = (sItem.count || 1) - move;
                if (sItem.count <= 0) sArr[src.index] = null;
            } else {
                dArr[dst.index] = sItem;
                sArr[src.index] = dItem;
            }
        } else {
            dArr[dst.index] = sItem;
            sArr[src.index] = dItem || null;
        }

        this.selectedSlot = { zone: dst.zone, index: dst.index };
        game.inventoryManager?.ensureBagExpansion?.(false);
        game.uiPack?.renderHotbar?.(game);
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        this.renderActiveTab(game);
    },

    _renderSelectedItemCard(card, game) {
        if (!card) return;
        const sel = this.selectedSlot;
        const p = game.player;
        const arr = sel ? (sel.zone === 'hotbar' ? p.hotbar : p.inventory) : null;
        const item = (sel && arr && arr[sel.index] && arr[sel.index].id) ? arr[sel.index] : null;
        const def = item && ITEMS[item.id] ? ITEMS[item.id] : null;

        if (!item || !def) {
            card.innerHTML = `<div style="color:#64748b;text-align:center;margin:auto;">Chọn một vật phẩm để xem chi tiết, sử dụng hoặc vứt bỏ.</div>`;
            return;
        }

        const isConsumable = def.type === ITEM_TYPES.CONSUMABLE;
        const isClothing = Boolean(typeof TEMPERATURE_CONFIG !== 'undefined' && TEMPERATURE_CONFIG.clothing?.[item.id]);
        const isToolWithParts = Boolean(item.parts && typeof ToolMaintenance !== 'undefined');
        const wt = typeof getItemWeight === 'function' ? (getItemWeight(item.id) * (item.count || 1)).toFixed(2) : '0.00';

        card.innerHTML = `
            <div>
                <div style="font-weight:bold;color:#facc15;font-size:12px;">${def.name} ${item.count > 1 ? `x${item.count}` : ''}</div>
                <div style="font-size:10px;color:#94a3b8;margin:2px 0 4px;">Trọng lượng: ${wt} kg</div>
                <div style="font-size:10px;color:#cbd5e1;line-height:1.35;">${def.description || ''}</div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;">
                ${isConsumable ? `<button type="button" class="mc-px-btn is-green" data-mcact="use" style="flex:1;padding:4px 8px;font-size:11px;">Dùng</button>` : ''}
                ${isClothing ? `<button type="button" class="mc-px-btn is-gold" data-mcact="equip" style="flex:1;padding:4px 8px;font-size:11px;">Mặc</button>` : ''}
                ${isToolWithParts ? `<button type="button" class="mc-px-btn" data-mcact="repair" style="flex:1;padding:4px 8px;font-size:11px;">Bảo Trì</button>` : ''}
                <button type="button" class="mc-px-btn is-red" data-mcact="drop" style="flex:1;padding:4px 8px;font-size:11px;">Vứt 1</button>
            </div>
        `;

        card.querySelectorAll('button[data-mcact]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-mcact');
                if (act === 'use') {
                    game.consumeItem?.(item);
                    if (item.count <= 0) arr[sel.index] = null;
                    this.renderActiveTab(game);
                } else if (act === 'equip') {
                    const cCfg = TEMPERATURE_CONFIG.clothing[item.id];
                    if (cCfg) {
                        const prev = p.clothing[cCfg.slot];
                        p.clothing[cCfg.slot] = item.id;
                        item.count--;
                        if (item.count <= 0) arr[sel.index] = null;
                        if (prev) game.inventoryManager?.addItem?.(prev, 1);
                        this.renderActiveTab(game);
                    }
                } else if (act === 'repair' && typeof SurvivalStationsUI !== 'undefined') {
                    this.close();
                    SurvivalStationsUI.openToolMaintenance(sel.zone, sel.index, game);
                } else if (act === 'drop') {
                    game.world?.dropItem?.(p.x + (p.facing || 1) * 16, p.y, item.id, 1, 1.5, (p.facing || 1) * 60, -25);
                    item.count--;
                    if (item.count <= 0) {
                        arr[sel.index] = null;
                        this.selectedSlot = null;
                    }
                    game.uiPack?.renderHotbar?.(game);
                    this.renderActiveTab(game);
                }
            });
        });
    },

    /* =========================================================================
     *  TAB 2: CRAFTING (Categories + Recipe List + Details + Interactive Workspace)
     * ========================================================================= */
    _renderCraftingTab(body, game) {
        const invMgr = game.inventoryManager;
        const cats = [
            { id: 'All', label: 'Tất Cả' },
            { id: 'Tools', label: 'Công Cụ' },
            { id: 'Combat', label: 'Vũ Khí' },
            { id: 'Building', label: 'Xây Dựng' },
            { id: 'Survival', label: 'Sinh Tồn & Y Tế' }
        ];
        const allRecipes = (typeof RECIPES !== 'undefined' && Array.isArray(RECIPES)) ? RECIPES : [];
        const filtered = this.craftCategory === 'All'
            ? allRecipes
            : allRecipes.filter(r => r.category === this.craftCategory);

        if (!this.selectedRecipeId || !filtered.some(r => r.id === this.selectedRecipeId)) {
            this.selectedRecipeId = filtered[0]?.id || null;
        }
        const activeRecipe = filtered.find(r => r.id === this.selectedRecipeId) || null;

        body.innerHTML = `
            <div style="display:grid;grid-template-columns:150px 1fr 270px;gap:10px;flex:1;min-height:0;">
                <!-- Categories -->
                <div class="mc-panel" style="display:flex;flex-direction:column;gap:5px;overflow-y:auto;">
                    <div style="font-size:11px;font-weight:bold;color:#f0b541;margin-bottom:2px;">DANH MỤC</div>
                    ${cats.map(c => `
                        <button type="button" class="mc-px-btn ${this.craftCategory === c.id ? 'is-gold' : ''}" data-mccat="${c.id}" style="width:100%;justify-content:flex-start;padding:5px 8px;font-size:11px;">
                            ${c.label}
                        </button>
                    `).join('')}
                </div>

                <!-- Recipe List -->
                <div class="mc-panel mc-scroll" id="mcRecipeList" style="display:flex;flex-direction:column;gap:5px;"></div>

                <!-- Recipe Details -->
                <div class="mc-panel" id="mcRecipeDetail" style="display:flex;flex-direction:column;justify-content:space-between;overflow-y:auto;"></div>
            </div>
        `;

        body.querySelectorAll('button[data-mccat]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.craftCategory = btn.getAttribute('data-mccat');
                this.renderActiveTab(game);
            });
        });

        const listEl = body.querySelector('#mcRecipeList');
        filtered.forEach(r => {
            const canMake = invMgr?.canCraft ? invMgr.canCraft(r) : false;
            const hasWs = Boolean(r.workspaceRecipeId && typeof CraftingWorkspaceUI !== 'undefined');
            const outDef = ITEMS[r.output?.id] || null;
            const sel = r.id === this.selectedRecipeId;

            const row = document.createElement('div');
            row.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;background:${sel ? '#1e2c4a' : '#0d1322'};border:2px solid ${sel ? '#f0b541' : '#25314d'};cursor:pointer;`;
            row.innerHTML = `
                <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    <div class="mc-slot" style="width:34px;height:34px;"><div class="mc-slot-icon">${getItemIconHTML(outDef)}</div></div>
                    <div style="min-width:0;">
                        <div style="font-size:11px;font-weight:bold;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.name || outDef?.name || r.id}</div>
                        <div style="font-size:9px;color:${hasWs ? '#60a5fa' : '#94a3b8'};">${hasWs ? 'Xưởng Lắp Ráp 2D' : (r.category || '')}</div>
                    </div>
                </div>
                <span style="font-size:10px;font-weight:bold;color:${canMake ? '#7bed9f' : '#f87171'};white-space:nowrap;">${canMake ? 'Đủ NL' : 'Thiếu'}</span>
            `;
            row.addEventListener('click', () => {
                this.selectedRecipeId = r.id;
                this.renderActiveTab(game);
            });
            listEl.appendChild(row);
        });

        const detEl = body.querySelector('#mcRecipeDetail');
        if (!activeRecipe) {
            detEl.innerHTML = `<div style="color:#64748b;margin:auto;">Không có công thức nào.</div>`;
            return;
        }
        const outDef = ITEMS[activeRecipe.output?.id] || null;
        const canMake = invMgr?.canCraft ? invMgr.canCraft(activeRecipe) : false;
        const hasWs = Boolean(activeRecipe.workspaceRecipeId && typeof CraftingWorkspaceUI !== 'undefined');

        const matsHtml = (activeRecipe.inputs || []).map(inp => {
            const mDef = ITEMS[inp.id];
            const have = invMgr?.getItemCount ? invMgr.getItemCount(inp.id) : 0;
            const ok = have >= inp.count;
            return `
                <div style="display:flex;justify-content:space-between;font-size:11px;padding:3px 5px;background:#0d1322;border:1px solid #25314d;margin-bottom:4px;">
                    <span>${mDef ? mDef.name : inp.id}</span>
                    <span style="color:${ok ? '#7bed9f' : '#f87171'};font-weight:bold;">${have} / ${inp.count}</span>
                </div>
            `;
        }).join('');

        detEl.innerHTML = `
            <div>
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                    <div class="mc-slot" style="width:46px;height:46px;"><div class="mc-slot-icon">${getItemIconHTML(outDef)}</div></div>
                    <div>
                        <div style="font-size:13px;font-weight:bold;color:#facc15;">${activeRecipe.name || outDef?.name}</div>
                        <div style="font-size:10px;color:#94a3b8;">Kết quả: x${activeRecipe.output?.count || 1}</div>
                    </div>
                </div>
                <div style="font-size:10px;color:#cbd5e1;margin-bottom:10px;line-height:1.4;">${outDef?.description || 'Công thức sinh tồn.'}</div>
                <div style="font-size:11px;font-weight:bold;color:#93c5fd;margin-bottom:5px;">NGUYÊN LIỆU YÊU CẦU:</div>
                ${matsHtml}
                ${activeRecipe.requiresCampfire ? `<div style="font-size:10px;color:#fb923c;margin-top:4px;">* Cần đứng gần Lửa Trại đang cháy</div>` : ''}
            </div>
            <button type="button" id="mcDoCraftBtn" class="mc-px-btn ${hasWs ? 'is-gold' : 'is-green'}" ${(canMake || hasWs) ? '' : 'disabled'} style="width:100%;margin-top:10px;">
                ${hasWs ? 'Mở Xưởng Lắp Ráp 2D' : 'Bắt Đầu Chế Tạo'}
            </button>
        `;

        const craftBtn = detEl.querySelector('#mcDoCraftBtn');
        if (craftBtn) {
            craftBtn.addEventListener('click', () => {
                if (hasWs) {
                    this.close();
                    CraftingWorkspaceUI.open(activeRecipe.workspaceRecipeId, game);
                    return;
                }
                if (invMgr?.craft && invMgr.craft(activeRecipe)) {
                    game.uiPack?.renderHotbar?.(game);
                    this.renderActiveTab(game);
                }
            });
        }
    },

    /* =========================================================================
     *  TAB 3: NUTRITION (6 Nutrient Groups + Hydration + History + Food Safety)
     * ========================================================================= */
    _renderNutritionTab(body, game) {
        const hs = game.healthSystem;
        if (!hs) {
            body.innerHTML = `<div class="mc-panel">Hệ thống dinh dưỡng chưa sẵn sàng.</div>`;
            return;
        }
        const cfg = hs.cfg;
        const nut = hs.nutrition;
        const mStage = cfg.malnutritionStages[nut.malnutritionStage] || cfg.malnutritionStages.none;

        const barRow = (label, val, color, badge) => `
            <div style="margin-bottom:7px;">
                <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px;">
                    <span>${label}</span>
                    <span style="color:${color};font-weight:bold;">${Math.round(val)}% — ${badge}</span>
                </div>
                <div class="mc-bar-track"><div class="mc-bar-fill" style="width:${Math.max(0, Math.min(100, val))}%;background:${color};"></div></div>
            </div>
        `;

        const nutrientHtml = Object.entries(cfg.nutrients).map(([k, def]) => {
            const sc = nut.scores[k] || 0;
            const lv = nut.getDeficiencyLevel(sc);
            return barRow(def.label, sc, lv.color, lv.label);
        }).join('') + barRow(
            'Nước / Hydration',
            hs.thirst,
            hs.thirst <= 25 ? '#f87171' : (hs.thirst <= 50 ? '#facc15' : '#38bdf8'),
            hs.thirst <= 25 ? 'Khát Nặng' : (hs.thirst <= 50 ? 'Hơi Khát' : 'Đủ Nước')
        );

        // Recent eaten foods
        const recentHtml = nut.recentFoods.length === 0
            ? `<span style="color:#64748b;">Chưa tiêu thụ thực phẩm nào hôm nay.</span>`
            : nut.recentFoods.slice(-8).map(id => {
                const nm = ITEMS[id]?.name || id;
                return `<span style="padding:2px 6px;background:#1e293b;border:1px solid #334155;font-size:10px;">${nm}</span>`;
            }).join('');

        // Gather edible items currently in player's bag/hotbar for Nutrition Inspector
        const allSlots = [...(game.player.hotbar || []), ...(game.player.inventory || [])];
        const foodIds = [...new Set(allSlots.filter(s => s && s.id && cfg.foodProfiles[s.id]).map(s => s.id))];
        if (!this.selectedFoodId || !cfg.foodProfiles[this.selectedFoodId]) {
            this.selectedFoodId = foodIds[0] || 'berry';
        }
        const fProf = cfg.foodProfiles[this.selectedFoodId];
        const fDef = ITEMS[this.selectedFoodId];

        body.innerHTML = `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:1;min-height:0;">
                <div class="mc-panel mc-scroll">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-size:12px;font-weight:bold;color:#f0b541;">TỔNG QUAN DINH DƯỠNG</span>
                        <span style="font-size:11px;font-weight:bold;color:${mStage.color};">${mStage.label}</span>
                    </div>
                    ${nutrientHtml}
                    <div style="margin-top:8px;padding:6px 8px;background:#0d1322;border:1px solid #283350;font-size:10px;color:#cbd5e1;">
                        ${mStage.description}
                    </div>
                </div>

                <div class="mc-panel mc-scroll" style="display:flex;flex-direction:column;gap:10px;">
                    <div>
                        <div style="font-size:12px;font-weight:bold;color:#93c5fd;margin-bottom:5px;">LỊCH SỬ & XU HƯỚNG (${nut.history.length} NGÀY)</div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px;">
                            <div style="background:#0d1322;padding:6px;border:1px solid #25314d;">Điểm TB: <b style="color:${mStage.color};">${Math.round(nut.overallScore)}/100</b></div>
                            <div style="background:#0d1322;padding:6px;border:1px solid #25314d;">Đa dạng: <b style="color:#7bed9f;">${nut.varietyCount} nhóm</b></div>
                        </div>
                        <div style="font-size:10px;color:#94a3b8;margin-top:6px;">Thực phẩm ăn gần đây:</div>
                        <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">${recentHtml}</div>
                    </div>

                    <div style="border-top:1px solid #2b3654;padding-top:8px;">
                        <div style="font-size:12px;font-weight:bold;color:#fde047;margin-bottom:5px;">PHÂN TÍCH THỰC PHẨM TRONG TÚI</div>
                        <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">
                            ${(foodIds.length ? foodIds : Object.keys(cfg.foodProfiles).slice(0, 5)).map(fid => `
                                <button type="button" class="mc-px-btn ${this.selectedFoodId === fid ? 'is-gold' : ''}" data-mcfood="${fid}" style="padding:3px 7px;font-size:10px;">
                                    ${ITEMS[fid]?.name || fid}
                                </button>
                            `).join('')}
                        </div>
                        ${fProf ? `
                            <div style="background:#0d1322;border:1px solid #283350;padding:8px;font-size:11px;line-height:1.5;">
                                <div style="font-weight:bold;color:#facc15;margin-bottom:4px;">${fDef?.name || this.selectedFoodId} (${fProf.processing})</div>
                                <div>Năng lượng: <b>${fProf.calories}</b> • Đạm: <b>${fProf.protein}</b> • Tinh bột: <b>${fProf.carbs}</b> • Béo: <b>${fProf.fats}</b></div>
                                <div>Nước: <b>${fProf.hydration >= 0 ? '+' : ''}${fProf.hydration}</b> • An toàn: <b style="color:${fProf.foodSafety >= 0.85 ? '#7bed9f' : '#f87171'};">${Math.round(fProf.foodSafety * 100)}%</b></div>
                                ${fProf.foodSafety < 0.7 ? `<div style="color:#f87171;margin-top:4px;font-size:10px;">Cảnh báo: Thực phẩm sống/nguy cơ cao, nên nấu chín tại Lửa Trại!</div>` : ''}
                            </div>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;

        body.querySelectorAll('button[data-mcfood]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.selectedFoodId = btn.getAttribute('data-mcfood');
                this.renderActiveTab(game);
            });
        });
    },

    /* =========================================================================
     *  TAB 4: HEALTH (Vitals + Hygiene + Active Diseases + Treatments + Rest)
     * ========================================================================= */
    _renderHealthTab(body, game) {
        const hs = game.healthSystem;
        const p = game.player;
        if (!hs) {
            body.innerHTML = `<div class="mc-panel">Hệ thống sức khỏe chưa sẵn sàng.</div>`;
            return;
        }
        const cfg = hs.cfg;
        const hyg = hs.hygiene;
        const mods = hs.getPlayerModifiers();
        const sStage = hs.getSurvivalStage();
        const diseases = hs.diseases.getActiveList();
        const nearWater = typeof HealthNutritionUI !== 'undefined' ? HealthNutritionUI._isNearWater(game) : false;
        const nearBed = typeof HealthNutritionUI !== 'undefined' ? HealthNutritionUI._isNearBed(game) : false;

        const barRow = (label, val, max, color, right) => {
            const pct = Math.max(0, Math.min(100, (val / Math.max(1, max)) * 100));
            return `
                <div style="margin-bottom:6px;">
                    <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px;">
                        <span>${label}</span><span style="color:${color};font-weight:bold;">${right}</span>
                    </div>
                    <div class="mc-bar-track"><div class="mc-bar-fill" style="width:${pct}%;background:${color};"></div></div>
                </div>
            `;
        };

        const condHtml = diseases.length === 0
            ? `<div style="padding:10px;background:#0d1a14;border:1px solid #166534;color:#7bed9f;font-size:11px;line-height:1.45;">
                   <b>Trạng thái sức khỏe ổn định.</b><br/>
                   Không phát hiện bệnh lý hoạt động. Giữ ấm, ăn đa dạng và rửa ráy định kỳ để phòng bệnh dài hạn.
               </div>`
            : diseases.map(st => {
                const def = cfg.diseases[st.id];
                const title = st.diagnosed ? def.name : 'Triệu Chứng Đang Ủ Bệnh';
                const desc = st.diagnosed ? def.symptoms.join(' • ') : def.vagueClue;
                return `
                    <div style="padding:8px;background:#221216;border:2px solid #991b1b;margin-bottom:6px;">
                        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:bold;color:#fca5a5;">
                            <span>${title}</span><span>Nặng: ${Math.round(st.severity)}%</span>
                        </div>
                        <div style="font-size:10px;color:#e2e8f0;margin:4px 0;">${desc}</div>
                        <div style="display:flex;justify-content:space-between;font-size:9px;color:#94a3b8;margin-bottom:3px;">
                            <span>Tiến độ hồi phục: ${Math.round(st.recoveryProgress)}%</span>
                            <span>${st.treatmentTimer > 0 ? 'Đang điều trị' : 'Chưa điều trị'}</span>
                        </div>
                        <div class="mc-bar-track"><div class="mc-bar-fill" style="width:${Math.min(100, Math.round(st.severity))}%;background:#ef4444;"></div></div>
                    </div>
                `;
            }).join('');

        // Available medical treatments in player inventory
        const careIds = ['cloth_bandage', 'herbal_poultice', 'clean_water', 'potion_hp'];
        const invMgr = game.inventoryManager;
        const careBtns = careIds.map(id => {
            const cnt = invMgr?.getItemCount ? invMgr.getItemCount(id) : 0;
            const def = ITEMS[id];
            if (!def) return '';
            const useful = cnt > 0 && (
                id === 'clean_water' || id === 'potion_hp'
                || (id === 'cloth_bandage' && (hs.diseases.hasDisease('wound_infection') || hs.diseases.openWoundTimer > 0))
                || (id === 'herbal_poultice' && diseases.length > 0)
            );
            return `
                <button type="button" class="mc-px-btn ${useful ? 'is-green' : ''}" data-mccare="${id}" ${useful ? '' : 'disabled'} style="width:100%;justify-content:space-between;font-size:11px;padding:5px 8px;">
                    <span>${def.name}</span><span>x${cnt}</span>
                </button>
            `;
        }).join('');

        body.innerHTML = `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:1;min-height:0;">
                <div class="mc-panel mc-scroll">
                    <div style="font-size:12px;font-weight:bold;color:#f0b541;margin-bottom:6px;">THỂ TRẠNG & VỆ SINH</div>
                    <div style="font-size:10px;color:${sStage.color};margin-bottom:8px;">Ngày ${hs.survivalDays.toFixed(1)} • ${sStage.label}</div>
                    ${barRow('Máu (HP)', p.hp, p.maxHp, '#ef4444', `${Math.ceil(p.hp)}/${Math.round(p.maxHp)}`)}
                    ${barRow('Thể Lực', p.stamina, p.maxStamina, '#4ade80', `${Math.ceil(p.stamina)}%`)}
                    ${barRow('Vệ Sinh Cá Nhân', hyg.personal, 100, hyg.personal < 45 ? '#fb923c' : '#60a5fa', `${Math.round(hyg.personal)}%`)}
                    ${barRow('Vệ Sinh Nơi Ở', hyg.shelter, 100, '#34d399', `${Math.round(hyg.shelter)}%`)}
                    ${barRow('An Toàn Thực Phẩm', hyg.food, 100, '#a3e635', `${Math.round(hyg.food)}%`)}
                    <div style="margin-top:8px;padding:6px;background:#0d1322;border:1px solid #283350;font-size:10px;color:#cbd5e1;">
                        Hiệu suất: Tốc độ ${(mods.speedMult * 100).toFixed(0)}% • Hồi thể lực ${(mods.staminaRegenMult * 100).toFixed(0)}% • Hồi máu ${(mods.hpRegenMult * 100).toFixed(0)}%
                    </div>
                </div>

                <div class="mc-panel mc-scroll" style="display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
                    <div>
                        <div style="font-size:12px;font-weight:bold;color:#fca5a5;margin-bottom:6px;">BỆNH LÝ & TRIỆU CHỨNG</div>
                        ${condHtml}
                        <div style="font-size:11px;font-weight:bold;color:#93c5fd;margin:8px 0 5px;">ĐIỀU TRỊ & VẬT PHẨM Y TẾ</div>
                        <div style="display:flex;flex-direction:column;gap:5px;">${careBtns}</div>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid #2b3654;padding-top:8px;">
                        <button type="button" class="mc-px-btn is-gold" data-mcenv="rest" style="flex:1;font-size:10px;padding:5px 6px;">${nearBed ? 'Ngủ Giường' : 'Nghỉ Ngơi'}</button>
                        <button type="button" class="mc-px-btn" data-mcenv="wash" ${nearWater ? '' : 'disabled'} style="flex:1;font-size:10px;padding:5px 6px;">Rửa Ráy</button>
                        <button type="button" class="mc-px-btn is-red" data-mcenv="drink" ${nearWater ? '' : 'disabled'} style="flex:1;font-size:10px;padding:5px 6px;">Uống Nước Sông</button>
                    </div>
                </div>
            </div>
        `;

        body.querySelectorAll('button[data-mccare]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-mccare');
                const def = ITEMS[id];
                if (!def || !invMgr?.removeItem) return;
                if (invMgr.removeItem(id, 1)) {
                    if (def.healHp) p.hp = Math.min(p.maxHp, p.hp + def.healHp);
                    hs.onConsumeItem({ id, count: 1 }, def, game);
                    game.uiPack?.renderHotbar?.(game);
                    this.renderActiveTab(game);
                }
            });
        });

        body.querySelectorAll('button[data-mcenv]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-mcenv');
                if (act === 'rest') {
                    const res = hs.recovery.performRest(game, hs, nearBed);
                    if (res.ok) game.addFloatingText?.(p.x, p.y - 26, `Nghỉ ngơi (${res.qualityLabel}) +${res.hpGain} HP`, '#7bed9f', 11);
                } else if (act === 'wash' && nearWater) {
                    const gain = hs.hygiene.washPersonal();
                    game.addFloatingText?.(p.x, p.y - 24, `Vệ sinh cá nhân +${gain}%`, '#38bdf8', 11);
                } else if (act === 'drink' && nearWater) {
                    hs.drinkRawWater(game);
                }
                this.renderActiveTab(game);
            });
        });
    },

    /* =========================================================================
     *  UNIFIED PIXEL TOOLTIP
     * ========================================================================= */
    showTooltip(e, item, def, game) {
        if (!this.tooltipEl || !def) return;
        const wt = typeof getItemWeight === 'function' ? (getItemWeight(item.id) * (item.count || 1)).toFixed(2) : null;
        const prof = game?.healthSystem?.cfg?.foodProfiles?.[item.id];
        let extra = '';
        if (wt !== null) extra += `<div style="color:#94a3b8;">Trọng lượng: ${wt} kg</div>`;
        if (typeof def.durability === 'number') {
            const cur = typeof item.durability === 'number' ? Math.round(item.durability) : def.durability;
            extra += `<div style="color:#7bed9f;">Độ bền: ${cur}/${def.durability}</div>`;
        }
        if (prof) {
            extra += `<div style="color:#fde047;margin-top:3px;">Năng lượng:${prof.calories} • Đạm:${prof.protein} • Nước:${prof.hydration}</div>`;
            if (prof.foodSafety < 0.7) extra += `<div style="color:#f87171;">Nguy cơ ngộ độc nếu ăn sống!</div>`;
        }
        this.tooltipEl.innerHTML = `
            <div style="font-weight:bold;color:#f0b541;margin-bottom:2px;">${def.name}</div>
            <div style="color:#cbd5e1;margin-bottom:4px;">${def.description || ''}</div>
            ${extra}
        `;
        this.tooltipEl.style.display = 'block';
        this.moveTooltip(e);
    },

    moveTooltip(e) {
        if (!this.tooltipEl || this.tooltipEl.style.display !== 'block') return;
        const pad = 14;
        const x = Math.min(window.innerWidth - this.tooltipEl.offsetWidth - 10, e.clientX + pad);
        const y = Math.min(window.innerHeight - this.tooltipEl.offsetHeight - 10, e.clientY + pad);
        this.tooltipEl.style.left = `${Math.max(8, x)}px`;
        this.tooltipEl.style.top = `${Math.max(8, y)}px`;
    },

    hideTooltip() {
        if (this.tooltipEl) this.tooltipEl.style.display = 'none';
    }
};

window.MinecraftInventoryUI = MinecraftInventoryUI;
