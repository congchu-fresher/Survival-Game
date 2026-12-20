// ============================================================================
// SURVIVAL STATIONS UI (Drying Rack, Tree Stump Woodworking, Fire Ignition,
// Lit Campfire Fuel & Cooking)
// ============================================================================

const SurvivalStationsUI = {
    isOpen: false,
    mode: null, // 'drying_rack' | 'tree_stump' | 'fire_ignition' | 'lit_campfire'
    targetObj: null,
    game: null,
    overlay: null,
    selectedTinderId: null,
    lastFeedback: '',
    lastFeedbackColor: '#f5d47a',
    sparkTimer: 0,
    _keyHandler: null,
    _refreshTimer: null,

    _ensureOverlay() {
        if (this.overlay) return this.overlay;
        const el = document.createElement('div');
        el.id = 'survival-station-overlay';
        el.style.cssText = [
            'position:fixed;inset:0;z-index:1600;',
            'background:rgba(8,12,22,0.68);',
            'display:none;align-items:center;justify-content:center;',
            'font-family:"Courier New",monospace;color:#f2efe6;'
        ].join('');
        el.addEventListener('mousedown', (e) => {
            if (e.target === el) this.close();
        });
        document.body.appendChild(el);
        this.overlay = el;
        return el;
    },

    _bindKeys() {
        if (this._keyHandler) return;
        this._keyHandler = (e) => {
            if (!this.isOpen) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                this.close();
            } else if (e.code === 'Space') {
                e.preventDefault();
                e.stopPropagation();
                if (this.mode === 'fire_ignition') {
                    this._doIgnitionStrike();
                } else if (this.mode === 'tree_stump') {
                    this._doStumpPrimaryAction();
                }
            }
        };
        window.addEventListener('keydown', this._keyHandler, true);
    },

    _unbindKeys() {
        if (this._keyHandler) {
            window.removeEventListener('keydown', this._keyHandler, true);
            this._keyHandler = null;
        }
    },

    _openCommon(mode, obj, game) {
        this.mode = mode;
        this.targetObj = obj;
        this.game = game;
        this.isOpen = true;
        this.lastFeedback = '';
        this.sparkTimer = 0;

        // Clear movement keys so player does not keep walking
        if (game && game.keys) {
            Object.keys(game.keys).forEach(k => { game.keys[k] = false; });
        }

        const ov = this._ensureOverlay();
        ov.style.display = 'flex';
        this._bindKeys();
        this.render();

        if (this._refreshTimer) clearInterval(this._refreshTimer);
        this._refreshTimer = setInterval(() => {
            if (!this.isOpen) return;
            if (this.mode === 'drying_rack' || this.mode === 'lit_campfire') {
                if (this.mode === 'lit_campfire' && this.targetObj && this.targetObj.lit !== true) {
                    this.openFireIgnition(this.targetObj, this.game);
                    return;
                }
                this.render();
            }
        }, 500);
    },

    close() {
        // Nếu đóng UI nhóm lửa khi chưa cháy, hoàn trả nguyên liệu đang đặt trong vòng đá về túi
        if (this.mode === 'fire_ignition' && Array.isArray(this.pitMaterials) && this.pitMaterials.length > 0 && this.game?.inventoryManager) {
            for (let i = 0; i < this.pitMaterials.length; i++) {
                this.game.inventoryManager.addItem(this.pitMaterials[i], 1, { ignoreWeight: true });
            }
            this.pitMaterials = [];
            this.game.uiPack?.renderHotbar(this.game);
            this.game.refreshModalGrids?.();
        }
        if (this.mode === 'tree_stump' && typeof StumpPhysicsUI !== 'undefined') {
            StumpPhysicsUI.cleanupAndCollectAll(this);
        }
        this.isOpen = false;
        this.mode = null;
        this.targetObj = null;
        this._unbindKeys();
        if (this._refreshTimer) {
            clearInterval(this._refreshTimer);
            this._refreshTimer = null;
        }
        if (this.overlay) this.overlay.style.display = 'none';
    },

    openDryingRack(obj, game) {
        if (!obj || !game) return;
        const cap = SURVIVAL_CONFIG?.dryingRack?.capacity || 4;
        if (!Array.isArray(obj.dryingSlots)) obj.dryingSlots = new Array(cap).fill(null);
        this._openCommon('drying_rack', obj, game);
    },

    openTreeStump(obj, game) {
        if (!obj || !game) return;
        this._openCommon('tree_stump', obj, game);
    },

    openFireIgnition(obj, game) {
        if (!obj || !game) return;
        this.pitMaterials = [];
        this._draggingIgnItem = null;
        this._openCommon('fire_ignition', obj, game);
    },

    openLitCampfire(obj, game) {
        if (!obj || !game) return;
        this._openCommon('lit_campfire', obj, game);
    },

    openToolMaintenance(zone, index, game) {
        if (!game || !game.player) return;
        const arr = zone === 'hotbar' ? game.player.hotbar : game.player.inventory;
        const slot = arr && arr[index];
        if (!slot || typeof ToolMaintenance === 'undefined' || !ToolMaintenance.isMaintainableTool(slot)) return;
        ToolMaintenance.ensureToolParts(slot);
        this._maintRef = { zone, index };
        this._openCommon('tool_maintenance', slot, game);
    },

    openShelter(obj, game) {
        if (!obj || !game || typeof ShelterSystem === 'undefined') return;
        ShelterSystem.recomputeProtection(obj);
        this._openCommon('shelter', obj, game);
    },

    _hasWoodworkingTool(inv) {
        if (!inv) return null;
        const candidates = ['diamond_axe', 'gold_axe', 'iron_axe', 'stone_axe', 'wooden_axe', 'stone_knife', 'sharp_stone'];
        for (const id of candidates) {
            if (inv.getItemCount(id) > 0) return ITEMS[id];
        }
        return null;
    },

    _giveOrDrop(itemId, count) {
        const game = this.game;
        if (!game || !itemId || count <= 0) return;
        const leftover = game.inventoryManager.addItem(itemId, count);
        if (leftover > 0 && game.world && game.world.dropItem) {
            const x = this.targetObj ? this.targetObj.wx * TILE_SIZE + 8 : game.player.x;
            const y = this.targetObj ? this.targetObj.wy * TILE_SIZE + 8 : game.player.y;
            game.world.dropItem(x, y, itemId, leftover, 0.25, 0, 0, { placed: true });
        }
        if (typeof InventoryUI !== 'undefined' && InventoryUI.render) InventoryUI.render();
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
    },

    // --- DRYING RACK ACTIONS ---
    _hangOnRack(itemId) {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game) return;
        const emptyIdx = obj.dryingSlots.findIndex(s => !s);
        if (emptyIdx < 0) {
            this.lastFeedback = 'Giàn phơi đã đầy (4/4 ô)!';
            this.lastFeedbackColor = '#f59e0b';
            this.render();
            return;
        }
        if (!game.inventoryManager.removeItem(itemId, 1)) {
            this.lastFeedback = 'Không đủ nguyên liệu tươi trong túi!';
            this.lastFeedbackColor = '#ef4444';
            this.render();
            return;
        }
        const def = ITEMS[itemId];
        obj.dryingSlots[emptyIdx] = {
            id: itemId,
            itemId,
            progress: 0,
            moisture: def?.moisture ?? 85,
            done: false
        };
        SurvivalRealism.syncObjectToModifiedTile(game.world, obj);
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        if (typeof InventoryUI !== 'undefined' && InventoryUI.render) InventoryUI.render();
        this.lastFeedback = `Đã treo ${def?.name || itemId} lên giàn phơi.`;
        this.lastFeedbackColor = '#4ade80';
        this.render();
    },

    _takeFromRack(slotIdx) {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game || !obj.dryingSlots[slotIdx]) return;
        const slot = obj.dryingSlots[slotIdx];
        const outId = slot.itemId || slot.id;
        obj.dryingSlots[slotIdx] = null;
        this._giveOrDrop(outId, 1);
        SurvivalRealism.syncObjectToModifiedTile(game.world, obj);
        this.lastFeedback = `Đã thu hồi ${ITEMS[outId]?.name || outId}.`;
        this.lastFeedbackColor = '#93c5fd';
        this.render();
    },

    // --- TREE STUMP WOODWORKING ACTIONS ---
    _placeLogOnStump(itemId) {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game || obj.stumpLog) return;
        if (!game.inventoryManager.removeItem(itemId, 1)) {
            this.lastFeedback = 'Không có khúc gỗ phù hợp trong túi!';
            this.lastFeedbackColor = '#ef4444';
            this.render();
            return;
        }
        const tier = (typeof StumpPhysicsUI !== 'undefined' && StumpPhysicsUI.getWoodTier(itemId)) || 'whole';
        obj.stumpLog = {
            itemId,
            tier,
            state: ITEMS[itemId]?.processingState || (itemId === 'wood' ? 'raw' : 'debarked'),
            strikes: 0,
            maxStrikes: 0,
            splitHits: 0,
            splitMax: 2,
            activeProcessId: null
        };
        SurvivalRealism.syncObjectToModifiedTile(game.world, obj);
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        this.lastFeedback = `Đã đặt ${ITEMS[itemId]?.name || itemId} lên gốc cây. Bấm vào khúc gỗ (hoặc SPACE) để chẻ!`;
        this.lastFeedbackColor = '#4ade80';
        this.render();
    },

    /** Đặt trực tiếp mảnh gỗ vừa chẻ từ dưới đất lên lại mặt gốc cây (không trừ từ túi đồ). */
    _placeDirectLogOnStump(itemId) {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game || obj.stumpLog) return;
        const tier = (typeof StumpPhysicsUI !== 'undefined' && StumpPhysicsUI.getWoodTier(itemId)) || 'half';
        obj.stumpLog = {
            itemId,
            tier,
            state: ITEMS[itemId]?.processingState || 'split',
            strikes: 0,
            maxStrikes: 0,
            splitHits: 0,
            splitMax: 2,
            activeProcessId: null
        };
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        SurvivalRealism.syncObjectToModifiedTile(game.world, obj);
        this.lastFeedback = `Đã đặt lại ${ITEMS[itemId]?.name || itemId} lên gốc để chẻ nhỏ hơn!`;
        this.lastFeedbackColor = '#facc15';
        this.render();
    },

    _retrieveLogFromStump() {
        const obj = this.targetObj;
        if (!obj || !obj.stumpLog) return;
        const outId = obj.stumpLog.itemId || (obj.stumpLog.state === 'debarked' ? 'debarked_log' : 'wood');
        obj.stumpLog = null;
        this._giveOrDrop(outId, 1);
        SurvivalRealism.syncObjectToModifiedTile(this.game.world, obj);
        this.lastFeedback = `Đã lấy lại ${ITEMS[outId]?.name || outId}.`;
        this.lastFeedbackColor = '#93c5fd';
        this.render();
    },

    _doStumpPrimaryAction() {
        const obj = this.targetObj;
        if (!obj || !obj.stumpLog) return;
        if (obj.stumpLog.splitHalves) {
            this._collectSplitHalves();
            return;
        }
        this._splitLogOnStump();
    },

    /** Chẻ khúc gỗ đặt trên gốc cây thành 2 khúc nhỏ hơn (hiển thị 2 mảnh Stump_HalfLog.png). */
    _splitLogOnStump() {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game || !obj.stumpLog || obj.stumpLog.splitHalves) return;
        const log = obj.stumpLog;
        const inv = game.inventoryManager;

        // Kiểm tra công cụ chẻ (ưu tiên rìu; cho phép dao/đá sắc nhưng cần thêm nhát)
        let hasAxe = false;
        let hasBlade = false;
        const allSlots = [...(game.player?.hotbar || []), ...(game.player?.inventory || [])];
        for (const s of allSlots) {
            if (!s || !s.id || s.isBroken) continue;
            const d = ITEMS[s.id];
            if (!d) continue;
            if (d.toolType === 'axe') hasAxe = true;
            if (d.toolType === 'knife' || s.id === 'sharp_stone' || d.type === ITEM_TYPES.WEAPON) hasBlade = true;
        }
        if (!hasAxe && !hasBlade) {
            this.lastFeedback = 'Cần có Rìu (hoặc Dao/Đá Sắc) trong túi để chẻ gỗ!';
            this.lastFeedbackColor = '#ef4444';
            this.render();
            return;
        }

        const needed = hasAxe ? 2 : 3;
        log.splitMax = needed;
        log.splitHits = (log.splitHits || 0) + 1;
        this.sparkTimer = 1;
        if (typeof soundEngine !== 'undefined' && soundEngine.playChop) soundEngine.playChop();

        if (log.splitHits >= needed) {
            const parentTier = log.tier || (log.itemId === 'firewood' ? 'half' : 'whole');
            obj.stumpLog = null;
            SurvivalRealism.syncObjectToModifiedTile(game.world, obj);
            if (typeof StumpPhysicsUI !== 'undefined') {
                StumpPhysicsUI.spawnSplitPieces(parentTier);
            } else {
                const outId = parentTier === 'half' ? 'stick' : 'firewood';
                this._giveOrDrop(outId, 2);
            }
            const outLabel = parentTier === 'half' ? '2 Que Gỗ' : '2 Củi Chẻ (kéo lên gốc để chẻ nhỏ hơn!)';
            this.lastFeedback = `Chẻ đôi thành ${outLabel}`;
            this.lastFeedbackColor = '#4ade80';
        } else {
            if (typeof StumpPhysicsUI !== 'undefined') StumpPhysicsUI.triggerHitEffect();
            this.lastFeedback = `Bổ nhát ${log.splitHits}/${needed}... Tiếp tục chẻ [SPACE]!`;
            this.lastFeedbackColor = '#f5d47a';
        }
        this.render();
    },

    /** Thu hồi 2 khúc gỗ nhỏ đã chẻ đôi trên gốc cây vào túi đồ. */
    _collectSplitHalves() {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game || !obj.stumpLog || !obj.stumpLog.splitHalves) return;
        const outId = obj.stumpLog.outputId || 'firewood';
        const outCnt = obj.stumpLog.outputCount || 2;
        obj.stumpLog = null;
        this._giveOrDrop(outId, outCnt);
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        SurvivalRealism.syncObjectToModifiedTile(game.world, obj);
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        this.lastFeedback = `Đã nhặt ${outCnt} ${ITEMS[outId]?.name || outId}!`;
        this.lastFeedbackColor = '#4ade80';
        this.render();
    },

    _runStumpProcess(processId) {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game || typeof MaterialProcessingEngine === 'undefined') return;
        this.sparkTimer = 1;
        const res = MaterialProcessingEngine.performStumpStrike(game, obj, processId);
        if (!res.ok) {
            this.lastFeedback = res.reason || 'Không thể gia công.';
            this.lastFeedbackColor = '#ef4444';
        } else {
            this.lastFeedback = res.message;
            this.lastFeedbackColor = res.completed ? '#4ade80' : '#f5d47a';
        }
        this.render();
    },

    // --- FIRE IGNITION ACTIONS (DRAG INTO CAMPFIRE.PNG STONE RING) ---
    _getFlammableTrayIds() {
        const fp = SURVIVAL_CONFIG?.fuelProperties || {};
        return Object.keys(fp).filter(id => {
            const eff = SurvivalRealism.calcEffectiveFuel(id);
            return eff && eff.flammability >= 0.45;
        });
    },

    _addMaterialToPit(itemId) {
        const game = this.game;
        if (!game || !itemId) return;
        if (!Array.isArray(this.pitMaterials)) this.pitMaterials = [];
        if (this.pitMaterials.length >= 3) {
            this.lastFeedback = 'Vòng đá đã đầy mồi lửa (tối đa 3 vật liệu). Hãy đập đá đánh lửa!';
            this.lastFeedbackColor = '#f59e0b';
            this.render();
            return;
        }
        const eff = SurvivalRealism.calcEffectiveFuel(itemId);
        if (!eff || eff.flammability < 0.45) {
            this.lastFeedback = 'Vật liệu này quá ẩm hoặc không dễ cháy để nhóm lửa!';
            this.lastFeedbackColor = '#ef4444';
            this.render();
            return;
        }
        if (!game.inventoryManager.removeItem(itemId, 1)) {
            this.lastFeedback = `Không đủ ${ITEMS[itemId]?.name || itemId} trong túi!`;
            this.lastFeedbackColor = '#ef4444';
            this.render();
            return;
        }
        this.pitMaterials.push(itemId);
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        this.lastFeedback = `Đã đặt ${ITEMS[itemId]?.name || itemId} vào giữa vòng đá!`;
        this.lastFeedbackColor = '#4ade80';
        this.render();
    },

    _removeMaterialFromPit(pitIdx) {
        if (!Array.isArray(this.pitMaterials) || pitIdx < 0 || pitIdx >= this.pitMaterials.length) return;
        const removedId = this.pitMaterials.splice(pitIdx, 1)[0];
        if (removedId && this.game?.inventoryManager) {
            this.game.inventoryManager.addItem(removedId, 1, { ignoreWeight: true });
            this.game.uiPack?.renderHotbar(this.game);
            this.game.refreshModalGrids?.();
        }
        this.lastFeedback = `Đã lấy lại ${ITEMS[removedId]?.name || removedId} ra khỏi vòng đá.`;
        this.lastFeedbackColor = '#93c5fd';
        this.render();
    },

    _getBestPitTinder() {
        if (!Array.isArray(this.pitMaterials) || this.pitMaterials.length === 0) return null;
        let bestId = this.pitMaterials[0];
        let bestSuit = -1;
        for (let i = 0; i < this.pitMaterials.length; i++) {
            const id = this.pitMaterials[i];
            const eff = SurvivalRealism.calcEffectiveFuel(id);
            const suit = eff ? eff.ignitionSuitability : 0;
            if (suit > bestSuit) {
                bestSuit = suit;
                bestId = id;
            }
        }
        return bestId;
    },

    _doIgnitionStrike() {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game) return;
        const bestId = this._getBestPitTinder();
        if (!bestId) {
            this.lastFeedback = 'Hãy kéo lá khô, cỏ khô hoặc vật liệu dễ cháy vào chính giữa vòng đá trước!';
            this.lastFeedbackColor = '#f59e0b';
            this.render();
            return;
        }

        // Vật liệu bổ sung trong vòng đá giúp tăng thêm chút tỉ lệ bắt lửa và thời gian cháy ban đầu
        let extraFuelSec = 0;
        let usedBest = false;
        let extraCount = 0;
        for (let i = 0; i < this.pitMaterials.length; i++) {
            const id = this.pitMaterials[i];
            if (!usedBest && id === bestId) { usedBest = true; continue; }
            const eff = SurvivalRealism.calcEffectiveFuel(id);
            if (eff) {
                extraFuelSec += eff.burnDuration;
                extraCount++;
            }
        }
        const chanceBonus = Math.min(0.06, extraCount * 0.03);

        this.sparkTimer = 1;
        const res = SurvivalRealism.attemptCampfireIgnition(obj, bestId, game, {
            preConsumed: true,
            extraFuelSec,
            chanceBonus
        });
        if (!res.ok) {
            this.lastFeedback = res.reason || 'Không thể đánh lửa.';
            this.lastFeedbackColor = '#ef4444';
            this.render();
            return;
        }
        if (typeof soundEngine !== 'undefined' && soundEngine.playMine) soundEngine.playMine();

        if (res.success) {
            this.pitMaterials = [];
            const pct = Math.round(res.chance * 100);
            const lvlMsg = res.leveledUp ? ` Lên cấp Nhóm Lửa Lv.${res.level}!` : '';
            this.lastFeedback = `Đánh lửa THÀNH CÔNG (${pct}%)! +${res.xpGain} XP Nhóm Lửa.${lvlMsg}`;
            this.lastFeedbackColor = '#4ade80';
            if (typeof game.addFloatingText === 'function') {
                game.addFloatingText(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE - 10, `Nhóm lửa thành công! +${res.xpGain} XP`, '#fbbf24', 12);
            }
            if (typeof InventoryUI !== 'undefined' && InventoryUI.render) InventoryUI.render();
            // Chuyển sang giao diện bếp đang cháy
            this.mode = 'lit_campfire';
            this.render();
        } else {
            const pct = Math.round(res.chance * 100);
            this.lastFeedback = `Tia lửa chưa bắt cháy (Tỉ lệ: ${pct}%). Thử đánh lửa lại [Space]!`;
            this.lastFeedbackColor = '#f59e0b';
            this.render();
        }
    },

    // --- LIT CAMPFIRE ACTIONS ---
    _addFuel(itemId) {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game) return;
        const res = SurvivalRealism.addFuelToCampfire(obj, itemId, game);
        if (!res.ok) {
            this.lastFeedback = res.reason;
            this.lastFeedbackColor = '#ef4444';
        } else {
            this.lastFeedback = `Đã thêm ${ITEMS[itemId]?.name || itemId}: +${res.burnGain}s nhiên liệu.`;
            this.lastFeedbackColor = '#4ade80';
            if (typeof InventoryUI !== 'undefined' && InventoryUI.render) InventoryUI.render();
        }
        this.render();
    },

    _cookRawMeat() {
        const game = this.game;
        if (!game) return;
        if (!game.inventoryManager.removeItem('raw_meat', 1)) {
            this.lastFeedback = 'Không có Thịt Sống trong túi!';
            this.lastFeedbackColor = '#ef4444';
            this.render();
            return;
        }
        this._giveOrDrop('cooked_meat', 1);
        this.lastFeedback = 'Đã nướng 1 Thịt Chín!';
        this.lastFeedbackColor = '#4ade80';
        this.render();
    },

    // --- RENDER ---
    render() {
        if (!this.isOpen || !this.overlay) return;
        if (this.mode === 'fire_ignition') {
            this.overlay.innerHTML = this._renderFireIgnitionHtml();
            this._populateFireIgnitionIcons();
            this._wireButtons();
            return;
        }
        if (this.mode === 'tree_stump' && typeof StumpPhysicsUI !== 'undefined') {
            this.overlay.innerHTML = StumpPhysicsUI.renderHtml(this);
            StumpPhysicsUI.mount(this);
            this._wireButtons();
            return;
        }
        let bodyHtml = '';
        if (this.mode === 'drying_rack') bodyHtml = this._renderDryingRackHtml();
        else if (this.mode === 'tree_stump') bodyHtml = this._renderTreeStumpHtml();
        else if (this.mode === 'lit_campfire') bodyHtml = this._renderLitCampfireHtml();
        else if (this.mode === 'tool_maintenance') bodyHtml = this._renderToolMaintenanceHtml();
        else if (this.mode === 'shelter') bodyHtml = this._renderShelterHtml();

        this.overlay.innerHTML = `
            <div style="width:min(640px,94vw);background:#151b2c;border:2px solid #d4af37;border-radius:10px;box-shadow:0 16px 40px rgba(0,0,0,0.65);overflow:hidden;">
                ${bodyHtml}
            </div>
        `;
        this._wireButtons();
    },

    _renderDryingRackHtml() {
        const obj = this.targetObj;
        const game = this.game;
        const inv = game.inventoryManager;
        const eff = obj.dryingEfficiency || 1.0;
        const envMult = SurvivalRealism.calcEnvDryingMultiplier(game, obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE + 8, true);
        const dryableIds = (typeof MaterialProcessingEngine !== 'undefined')
            ? MaterialProcessingEngine.getDryableItemIds()
            : ['grass_bundle', 'fresh_leaves', 'mountain_vine', 'wood', 'debarked_log'];
        const isRainingPause = envMult < 0;
        const hangBtnsHtml = dryableIds.map(id => {
            const cnt = inv.getItemCount(id);
            const name = ITEMS[id]?.name || id;
            return `<button data-act="rack-hang" data-item="${id}" ${cnt <= 0 ? 'disabled' : ''} style="flex:1 1 30%;padding:8px;background:${cnt > 0 ? '#166534' : '#1e293b'};color:#fff;border:1px solid #22c55e;border-radius:6px;cursor:pointer;font-family:inherit;font-size:12px;opacity:${cnt > 0 ? 1 : 0.45};">
                + ${name} (${cnt})
            </button>`;
        }).join('');

        const slotsHtml = obj.dryingSlots.map((slot, idx) => {
            if (!slot) {
                return `<div style="background:#1e263d;border:1px dashed #475569;border-radius:8px;padding:12px;text-align:center;">
                    <div style="color:#64748b;font-size:12px;">Ô phơi #${idx + 1}</div>
                    <div style="color:#475569;font-size:11px;margin-top:6px;">Trống</div>
                </div>`;
            }
            const pct = Math.round((slot.done ? 1 : (slot.progress || 0)) * 100);
            const itemName = ITEMS[slot.itemId || slot.id]?.name || (slot.itemId || slot.id);
            const color = slot.done ? '#facc15' : (pct >= 50 ? '#a3e635' : '#4ade80');
            return `<div style="background:#1e263d;border:1px solid ${slot.done ? '#eab308' : '#334155'};border-radius:8px;padding:10px;text-align:center;">
                <div style="font-weight:bold;font-size:13px;color:${color};">${itemName}</div>
                <div style="font-size:11px;color:#cbd5e1;margin:4px 0;">${slot.done ? 'Đã khô hoàn toàn!' : `Đang phơi: ${pct}%`}</div>
                <div style="height:6px;background:#0f172a;border-radius:3px;overflow:hidden;margin-bottom:8px;">
                    <div style="height:100%;width:${pct}%;background:${color};"></div>
                </div>
                <button data-act="rack-take" data-idx="${idx}" style="width:100%;padding:5px;background:#334155;color:#f8fafc;border:1px solid #64748b;border-radius:4px;cursor:pointer;font-family:inherit;font-size:12px;">Thu hồi</button>
            </div>`;
        }).join('');

        return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#0f1524;border-bottom:1px solid #334155;">
                <div>
                    <div style="font-size:16px;font-weight:bold;color:#facc15;">GIÀN PHƠI NGUYÊN LIỆU</div>
                    <div style="font-size:12px;color:${isRainingPause ? '#f87171' : '#94a3b8'};">${isRainingPause ? '🌧 Mưa trực tiếp — Tạm dừng phơi & tăng ẩm!' : `Hiệu suất giàn: ${Math.round(eff * 100)}% • Thời tiết: x${envMult.toFixed(2)}`}</div>
                </div>
                <button data-act="close" style="background:#334155;color:#fff;border:none;border-radius:4px;padding:6px 10px;cursor:pointer;font-family:inherit;">Đóng [ESC]</button>
            </div>
            <div style="padding:16px;">
                <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px;">${slotsHtml}</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">${hangBtnsHtml}</div>
                ${this.lastFeedback ? `<div style="margin-top:12px;font-size:12px;color:${this.lastFeedbackColor};">${this.lastFeedback}</div>` : ''}
            </div>
        `;
    },

    _renderTreeStumpHtml() {
        const obj = this.targetObj;
        const inv = this.game.inventoryManager;
        const log = obj.stumpLog;
        const placeables = ['wood', 'debarked_log', 'dry_wood', 'firewood', 'plank'];

        // Khung ảnh Gốc Cây Pixel Art (trái) + Khúc Gỗ đứng hoặc 2 nửa đã chẻ
        let logOverlayHtml = '';
        if (!log) {
            logOverlayHtml = `
                <div id="stump-dropzone" style="position:absolute;left:50%;top:18%;transform:translateX(-50%);width:130px;height:86px;border:2px dashed rgba(250,204,21,0.55);border-radius:10px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11px;color:#fde68a;background:rgba(15,23,42,0.32);padding:6px;box-sizing:border-box;">
                    Kéo hoặc bấm gỗ để đặt lên gốc
                </div>
            `;
        } else if (log.splitHalves) {
            logOverlayHtml = `
                <button data-act="stump-collect-halves" title="Bấm để nhặt 2 khúc gỗ nhỏ" style="position:absolute;left:50%;top:8%;transform:translateX(-50%);width:140px;height:120px;background:transparent;border:none;cursor:pointer;display:flex;align-items:flex-end;justify-content:center;gap:14px;padding:0;">
                    <img src="assets/UI_Pack/Stump_HalfLog.png" alt="Nửa gỗ trái" style="width:52px;height:104px;image-rendering:pixelated;transform:rotate(-14deg) translateY(4px);filter:drop-shadow(0 4px 4px rgba(0,0,0,0.65));" />
                    <img src="assets/UI_Pack/Stump_HalfLog.png" alt="Nửa gỗ phải" style="width:52px;height:104px;image-rendering:pixelated;transform:scaleX(-1) rotate(-14deg) translateY(4px);filter:drop-shadow(0 4px 4px rgba(0,0,0,0.65));" />
                </button>
            `;
        } else {
            const shakeStyle = this.sparkTimer > 0 ? 'transform:translateX(-50%) rotate(4deg);' : 'transform:translateX(-50%);';
            logOverlayHtml = `
                <button data-act="stump-split" title="Bấm để chẻ đôi khúc gỗ [SPACE]" style="position:absolute;left:50%;top:4%;${shakeStyle}width:116px;height:116px;background:transparent;border:none;cursor:pointer;padding:0;transition:transform 0.08s;">
                    <img src="assets/UI_Pack/Stump_Log.png" alt="Khúc gỗ" style="width:112px;height:112px;image-rendering:pixelated;filter:drop-shadow(0 5px 5px rgba(0,0,0,0.65));" />
                </button>
            `;
        }

        // Cột phải: Kho gỗ có thể kéo thả / bấm đặt + nút Chẻ đôi & Sơ chế
        let rightHtml = '';
        if (!log) {
            const woodCards = placeables.map(id => {
                const cnt = inv.getItemCount(id);
                const def = ITEMS[id];
                const iconHtml = typeof getItemIconHTML === 'function' ? getItemIconHTML(def) : '';
                return `
                    <button data-act="stump-place" data-item="${id}" class="stump-drag-wood" draggable="${cnt > 0 ? 'true' : 'false'}" ${cnt <= 0 ? 'disabled' : ''} style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:#1a2236;color:#f8fafc;border:2px solid ${cnt > 0 ? '#f59e0b' : '#334155'};border-radius:6px;cursor:${cnt > 0 ? 'grab' : 'not-allowed'};font-family:inherit;text-align:left;opacity:${cnt > 0 ? 1 : 0.42};">
                        <div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;background:#0f172a;border:1px solid #334155;">${iconHtml}</div>
                        <div style="flex:1;min-width:0;">
                            <div style="font-size:12px;font-weight:bold;color:#fde68a;">${def?.name || id}</div>
                            <div style="font-size:10px;color:#94a3b8;">Trong túi: x${cnt} • Kéo hoặc bấm</div>
                        </div>
                    </button>
                `;
            }).join('');
            rightHtml = `
                <div style="font-size:12px;font-weight:bold;color:#fde68a;margin-bottom:8px;">CHỌN GỖ ĐỂ ĐẶT LÊN GỐC CÂY:</div>
                <div style="display:flex;flex-direction:column;gap:6px;">${woodCards}</div>
            `;
        } else if (log.splitHalves) {
            const outName = ITEMS[log.outputId || 'firewood']?.name || 'Củi Chẻ';
            rightHtml = `
                <div style="background:#14261c;border:2px solid #22c55e;border-radius:8px;padding:12px;margin-bottom:10px;">
                    <div style="font-size:14px;font-weight:bold;color:#4ade80;margin-bottom:4px;">Đã Chẻ Đôi Thành Công!</div>
                    <div style="font-size:12px;color:#cbd5e1;">Thu được <b>${log.outputCount || 2} × ${outName}</b></div>
                </div>
                <button data-act="stump-collect-halves" style="width:100%;padding:11px;background:#15803d;color:#fff;border:2px solid #4ade80;border-radius:6px;cursor:pointer;font-family:inherit;font-size:13px;font-weight:bold;">
                    Nhặt ${log.outputCount || 2} ${outName} [SPACE]
                </button>
            `;
        } else {
            const splitHits = log.splitHits || 0;
            const splitMax = log.splitMax || 2;
            const splitPct = Math.min(100, Math.round((splitHits / splitMax) * 100));
            const outPreview = ITEMS[log.itemId === 'firewood' ? 'stick' : 'firewood']?.name || 'Củi Chẻ';
            const procs = typeof MaterialProcessingEngine !== 'undefined'
                ? MaterialProcessingEngine.getProcessesForStation('tree_stump', log.itemId)
                : [];
            const procBtns = procs.map(p => {
                const check = MaterialProcessingEngine.findMatchingTool(inv, p.requiredTools);
                const outTxt = (p.outputs || []).map(o => `${ITEMS[o.id]?.name || o.id}×${o.count}`).join(' + ');
                return `<button data-act="stump-proc" data-proc="${p.id}" style="padding:7px 9px;background:${check.ok ? '#1e293b' : '#111827'};color:#e2e8f0;border:1px solid ${check.ok ? '#475569' : '#7f1d1d'};border-radius:5px;cursor:pointer;font-family:inherit;text-align:left;opacity:${check.ok ? 1 : 0.6};">
                    <div style="font-size:11px;font-weight:bold;">${p.name}</div>
                    <div style="font-size:10px;color:#94a3b8;">→ ${outTxt}</div>
                </button>`;
            }).join('');

            rightHtml = `
                <div style="background:#1a2236;border:1px solid #475569;border-radius:7px;padding:10px;margin-bottom:10px;">
                    <div style="font-size:13px;font-weight:bold;color:#fbbf24;">Đang đặt: ${ITEMS[log.itemId]?.name || log.itemId}</div>
                    <div style="font-size:11px;color:#94a3b8;margin:3px 0 6px;">Tiến độ chẻ đôi: ${splitHits} / ${splitMax} nhát</div>
                    <div style="height:8px;background:#0f172a;border-radius:4px;overflow:hidden;">
                        <div style="height:100%;width:${splitPct}%;background:#f59e0b;"></div>
                    </div>
                </div>
                <button data-act="stump-split" style="width:100%;padding:11px;background:#b45309;color:#fff;border:2px solid #facc15;border-radius:6px;cursor:pointer;font-family:inherit;font-size:13px;font-weight:bold;margin-bottom:8px;">
                    🪓 Chẻ Đôi Thành 2 ${outPreview} [SPACE]
                </button>
                ${procs.length ? `<div style="font-size:11px;color:#93c5fd;margin:6px 0 4px;">Công đoạn gia công khác:</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">${procBtns}</div>` : ''}
                <button data-act="stump-take" style="width:100%;padding:7px;background:#334155;color:#fff;border:1px solid #64748b;border-radius:6px;cursor:pointer;font-family:inherit;font-size:11px;">
                    Lấy lại ${ITEMS[log.itemId]?.name || log.itemId} vào túi
                </button>
            `;
        }

        return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#0f1524;border-bottom:2px solid #334155;">
                <div>
                    <div style="font-size:15px;font-weight:bold;color:#facc15;">GỐC CÂY – CHẺ & SƠ CHẾ GỖ</div>
                    <div style="font-size:11px;color:#94a3b8;">Đặt gỗ lên gốc cây rồi bấm vào khúc gỗ (hoặc SPACE) để chẻ đôi thành 2 khúc nhỏ</div>
                </div>
                <button data-act="close" style="background:#334155;color:#fff;border:none;border-radius:4px;padding:6px 10px;cursor:pointer;font-family:inherit;">Đóng [ESC]</button>
            </div>
            <div style="display:grid;grid-template-columns:250px 1fr;gap:14px;padding:14px;align-items:start;">
                <div style="position:relative;width:240px;height:240px;margin:0 auto;background:#0f172a;border:2px solid #334155;border-radius:8px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;">
                    <img src="assets/UI_Pack/Tree_Stump.png" alt="Gốc cây" style="width:200px;height:200px;image-rendering:pixelated;pointer-events:none;margin-bottom:4px;" />
                    ${logOverlayHtml}
                </div>
                <div>
                    ${rightHtml}
                    ${this.lastFeedback ? `<div style="margin-top:10px;font-size:12px;color:${this.lastFeedbackColor};">${this.lastFeedback}</div>` : ''}
                </div>
            </div>
        `;
    },

    _renderFireIgnitionHtml() {
        const obj = this.targetObj;
        const game = this.game;
        const inv = game.inventoryManager;
        const cfg = SURVIVAL_CONFIG.fireIgnition;
        const skill = SurvivalRealism.getFireSkillInfo(game.player);
        const stoneCount = inv.getItemCount('stone');
        const hasStones = stoneCount >= cfg.requiredStoneCount;
        const pit = Array.isArray(this.pitMaterials) ? this.pitMaterials : [];
        const bestId = this._getBestPitTinder();
        const extraBonus = Math.min(0.06, Math.max(0, pit.length - 1) * 0.03);
        const chance = bestId
            ? Math.min(cfg.maxChance, SurvivalRealism.calcIgnitionChance(game.player, bestId, game, obj) + extraBonus)
            : cfg.baseSuccessChance;
        const chancePct = Math.round(chance * 100);
        const canStrike = Boolean(hasStones && bestId);

        const pitIconsHtml = pit.map((id, idx) => `
            <div data-act="ign-pit-remove" data-idx="${idx}" data-pit-item="${id}" title="${ITEMS[id]?.name || id} (Click để lấy lại)" style="width:48px;height:48px;display:flex;align-items:center;justify-content:center;cursor:pointer;filter:drop-shadow(0 3px 4px rgba(0,0,0,0.75));transition:transform 0.1s;"></div>
        `).join('');

        return `
            <div style="display:flex;align-items:center;justify-content:center;gap:36px;max-width:96vw;padding:12px;">
                <!-- TRÁI: Đống đá lửa trại phóng to (không khung, không chữ rườm rà giống Knapping UI) -->
                <div style="display:flex;flex-direction:column;align-items:center;gap:12px;">
                    <div style="position:relative;width:min(440px,48vw);height:min(440px,48vw);display:flex;align-items:center;justify-content:center;">
                        <img src="assets/UI_Pack/Campfire.png" alt="Campfire" draggable="false" style="width:100%;height:100%;image-rendering:pixelated;pointer-events:none;user-select:none;filter:drop-shadow(0 16px 28px rgba(0,0,0,0.65));" />
                        <div id="ign-pit-dropzone" style="position:absolute;left:50%;top:49%;transform:translate(-50%,-50%);width:48%;height:30%;border-radius:50%;display:flex;align-items:center;justify-content:center;gap:6px;transition:background 0.15s,box-shadow 0.15s;">
                            ${pitIconsHtml}
                        </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:10px;">
                        <button data-act="ign-strike" ${canStrike ? '' : 'disabled'} style="padding:10px 22px;background:${canStrike ? 'linear-gradient(90deg,#ea580c,#d97706)' : 'rgba(15,23,42,0.8)'};color:#fff;border:2px solid ${canStrike ? '#fbbf24' : '#475569'};border-radius:8px;cursor:${canStrike ? 'pointer' : 'not-allowed'};font-family:inherit;font-size:14px;font-weight:bold;opacity:${canStrike ? 1 : 0.5};box-shadow:0 6px 18px rgba(0,0,0,0.5);">
                            ⚡ Đánh Lửa ${bestId ? `(${chancePct}%)` : ''} [SPACE]
                        </button>
                    </div>
                    ${this.lastFeedback ? `<div style="padding:5px 12px;background:rgba(15,23,42,0.88);border:1px solid #334155;border-radius:6px;font-size:12px;color:${this.lastFeedbackColor};text-align:center;">${this.lastFeedback}</div>` : ''}
                </div>

                <!-- PHẢI: Túi đồ & Hotbar để kéo thả trực tiếp nguyên liệu vào giữa vòng đá -->
                <div style="width:276px;background:rgba(16,22,38,0.94);border:2px solid #d4af37;border-radius:10px;padding:12px;box-shadow:0 12px 32px rgba(0,0,0,0.65);">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid #334155;">
                        <div style="font-size:12px;color:#facc15;font-weight:bold;">
                            🎒 TÚI ĐỒ <span style="font-weight:normal;color:${hasStones ? '#4ade80' : '#f87171'};margin-left:6px;">🪨 ${stoneCount}/${cfg.requiredStoneCount}</span>
                            <span style="font-weight:normal;color:#94a3b8;margin-left:4px;">Lv.${skill.level}</span>
                        </div>
                        <button data-act="close" style="background:#334155;color:#fff;border:none;border-radius:4px;padding:3px 8px;cursor:pointer;font-family:inherit;font-size:11px;">✕</button>
                    </div>
                    <div id="ign-bag-grid" class="ui-bag-grid" style="max-height:230px;margin-bottom:10px;"></div>
                    <div style="font-size:11px;color:#63c5ea;margin-bottom:5px;">Hotbar</div>
                    <div id="ign-hotbar-grid" class="ui-modal-hotbar-grid" style="padding-top:0;border-top:none;"></div>
                </div>
            </div>
        `;
    },

    /** Render icon vật phẩm thực tế vào lòng vòng đá và lưới Túi đồ/Hotbar bên phải. */
    _populateFireIgnitionIcons() {
        if (!this.overlay || !this.game?.player) return;
        const p = this.game.player;
        const flammableSet = new Set(this._getFlammableTrayIds());

        // 1. Icon các vật liệu đang đặt trong lòng vòng đá
        this.overlay.querySelectorAll('[data-pit-item]').forEach(el => {
            const id = el.getAttribute('data-pit-item');
            const def = ITEMS[id];
            if (typeof createItemIconElement === 'function' && def) {
                const icon = createItemIconElement(def, 'ui-slot-icon');
                if (icon) {
                    icon.style.width = '44px';
                    icon.style.height = '44px';
                    icon.style.imageRendering = 'pixelated';
                    el.appendChild(icon);
                }
            }
            if (!el.firstChild) {
                el.textContent = def?.name || id;
                el.style.fontSize = '10px';
                el.style.color = '#fde68a';
            }
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(el.getAttribute('data-idx'), 10);
                this._removeMaterialFromPit(idx);
            });
        });

        // 2. Hàm tạo slot kéo thả từ Bag / Hotbar
        const buildSlot = (slotData) => {
            const cell = document.createElement('div');
            cell.className = 'ui-slot';
            cell.style.position = 'relative';
            if (slotData && slotData.id && slotData.count > 0) {
                const def = ITEMS[slotData.id];
                const canBurn = flammableSet.has(slotData.id);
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
                cell.style.opacity = canBurn ? '1' : '0.38';
                cell.style.cursor = canBurn ? 'grab' : 'default';
                cell.title = def ? `${def.name} (${slotData.count})${canBurn ? ' — Kéo vào giữa vòng đá' : ' — Không cháy được'}` : slotData.id;
                if (canBurn) {
                    cell.classList.add('ign-drag-item');
                    cell.setAttribute('draggable', 'true');
                    cell.setAttribute('data-item', slotData.id);
                }
            }
            return cell;
        };

        const bagGrid = this.overlay.querySelector('#ign-bag-grid');
        if (bagGrid) {
            const bag = Array.isArray(p.inventory) ? p.inventory : [];
            const len = Math.max(16, bag.length);
            for (let i = 0; i < len; i++) bagGrid.appendChild(buildSlot(bag[i]));
        }
        const hbGrid = this.overlay.querySelector('#ign-hotbar-grid');
        if (hbGrid) {
            const hb = Array.isArray(p.hotbar) ? p.hotbar : [];
            for (let i = 0; i < 8; i++) hbGrid.appendChild(buildSlot(hb[i]));
        }
    },

    _renderLitCampfireHtml() {
        const obj = this.targetObj;
        const inv = this.game.inventoryManager;
        const cfCfg = SURVIVAL_CONFIG.campfire;
        const fuel = Math.round(obj.fuel || 0);
        const pct = Math.min(100, Math.round((fuel / cfCfg.maxFuel) * 100));
        const low = fuel < cfCfg.lowFuelThreshold;
        const meatCnt = inv.getItemCount('raw_meat');

        const fuelIds = Object.keys(SURVIVAL_CONFIG.fuelProperties).filter(id => {
            const p = SURVIVAL_CONFIG.fuelProperties[id];
            return p && p.burnDuration > 0 && inv.getItemCount(id) > 0;
        });

        const fuelHtml = fuelIds.length === 0
            ? '<div style="font-size:12px;color:#64748b;padding:8px;">Không có nhiên liệu phù hợp trong túi.</div>'
            : fuelIds.map(id => {
                const eff = SurvivalRealism.calcEffectiveFuel(id);
                const cnt = inv.getItemCount(id);
                const fCat = (SURVIVAL_CONFIG.fuelProperties[id]?.fuelCategory || 'fuel').toUpperCase();
                return `<button data-act="cf-fuel" data-item="${id}" style="padding:8px 10px;background:#1e263d;color:#f8fafc;border:1px solid #475569;border-radius:6px;cursor:pointer;font-family:inherit;text-align:left;">
                    <div style="font-size:12px;font-weight:bold;color:#fde68a;">${ITEMS[id]?.name || id} (×${cnt}) <span style="font-size:10px;color:#38bdf8;">[${fCat}]</span></div>
                    <div style="font-size:11px;color:#94a3b8;">+${Math.round(eff.burnDuration)}s • Nhiệt: ${Math.round(eff.heatOutput * 100)}% • Ẩm: ${eff.moisture}%</div>
                </button>`;
            }).join('');

        return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#0f1524;border-bottom:1px solid #334155;">
                <div>
                    <div style="font-size:16px;font-weight:bold;color:#fb923c;">🔥 BẾP LỬA ĐANG CHÁY</div>
                    <div style="font-size:12px;color:${low ? '#f87171' : '#94a3b8'};">${low ? 'Cảnh báo: Sắp hết củi!' : 'Đang tỏa nhiệt & chiếu sáng'}</div>
                </div>
                <button data-act="close" style="background:#334155;color:#fff;border:none;border-radius:4px;padding:6px 10px;cursor:pointer;font-family:inherit;">Đóng [ESC]</button>
            </div>
            <div style="padding:16px;">
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                    <span>Nhiên liệu còn lại</span>
                    <span>${fuel} / ${cfCfg.maxFuel}s (${pct}%)</span>
                </div>
                <div style="height:10px;background:#0f172a;border-radius:5px;overflow:hidden;margin-bottom:14px;">
                    <div style="height:100%;width:${pct}%;background:${low ? '#ef4444' : 'linear-gradient(90deg,#ea580c,#facc15)'};"></div>
                </div>

                <div style="font-size:12px;color:#cbd5e1;margin-bottom:6px;">Thêm nhiên liệu (mỗi loại có thời gian cháy & nhiệt lượng riêng):</div>
                <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:14px;max-height:170px;overflow-y:auto;">${fuelHtml}</div>

                <button data-act="cf-cook" ${meatCnt <= 0 ? 'disabled' : ''} style="width:100%;padding:10px;background:${meatCnt > 0 ? '#991b1b' : '#1e293b'};color:#fff;border:1px solid #f87171;border-radius:6px;cursor:pointer;font-family:inherit;opacity:${meatCnt > 0 ? 1 : 0.45};">
                    🍖 Nướng Thịt Sống → Thịt Chín (Có: ${meatCnt})
                </button>
                ${this.lastFeedback ? `<div style="margin-top:12px;font-size:12px;color:${this.lastFeedbackColor};">${this.lastFeedback}</div>` : ''}
            </div>
        `;
    },

    _renderToolMaintenanceHtml() {
        const ref = this._maintRef;
        const game = this.game;
        if (!ref || !game?.player || typeof ToolMaintenance === 'undefined') return '';
        const arr = ref.zone === 'hotbar' ? game.player.hotbar : game.player.inventory;
        const slot = arr && arr[ref.index];
        if (!slot) {
            return `<div style="padding:20px;text-align:center;">
                <div style="color:#94a3b8;margin-bottom:12px;">Công cụ đã được tháo rời.</div>
                <button data-act="close" style="padding:8px 16px;background:#334155;color:#fff;border:none;border-radius:6px;cursor:pointer;font-family:inherit;">Đóng [ESC]</button>
            </div>`;
        }

        const summary = ToolMaintenance.ensureToolParts(slot);
        const def = ITEMS[slot.id];
        const bp = ToolMaintenance.getBlueprint(slot.id) || [];
        const inv = game.inventoryManager;
        const effPct = Math.round((summary.efficiencyMult || 0) * 100);

        const partsHtml = bp.map(b => {
            const p = slot.parts[b.key];
            if (!p) return '';
            const pState = ToolMaintenance.getPartState(p);
            const pct = p.maxDurability > 0 ? Math.round((p.durability / p.maxDurability) * 100) : 0;
            const capPct = Math.round((p.maxRepairRatio ?? 1.0) * 100);
            const matName = ITEMS[p.materialId]?.name || p.materialId;

            // Nút bảo trì (chỉ cho bộ phận chưa Broken & dưới ngưỡng bảo trì)
            const maintBtns = (!p.isBroken && pct < capPct)
                ? (b.maintainWith || []).map(mid => {
                    const cnt = inv.getItemCount(mid);
                    return `<button data-act="tm-maintain" data-part="${b.key}" data-item="${mid}" ${cnt <= 0 ? 'disabled' : ''} style="padding:5px 8px;background:${cnt > 0 ? '#1e3a5f' : '#1e293b'};color:#e2e8f0;border:1px solid #38bdf8;border-radius:4px;cursor:pointer;font-family:inherit;font-size:11px;opacity:${cnt > 0 ? 1 : 0.4};">
                        Bảo trì (${ITEMS[mid]?.name || mid}: ${cnt})
                    </button>`;
                }).join('')
                : '';

            // Nút thay thế bộ phận (cho phép thay bộ phận hỏng hoặc nâng cấp vật liệu tốt hơn)
            const replaceBtns = (b.accepts || []).map(rid => {
                const cnt = inv.getItemCount(rid);
                return `<button data-act="tm-replace" data-part="${b.key}" data-item="${rid}" ${cnt <= 0 ? 'disabled' : ''} style="padding:5px 8px;background:${cnt > 0 ? '#166534' : '#1e293b'};color:#f8fafc;border:1px solid #22c55e;border-radius:4px;cursor:pointer;font-family:inherit;font-size:11px;opacity:${cnt > 0 ? 1 : 0.4};">
                    Thay: ${ITEMS[rid]?.name || rid} (${cnt})
                </button>`;
            }).join('');

            return `
                <div style="background:#1a2236;border:1px solid ${p.isBroken ? '#ef4444' : '#334155'};border-radius:8px;padding:10px;margin-bottom:8px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                        <div style="font-size:13px;font-weight:bold;color:#f8fafc;">
                            ${p.label} <span style="font-size:11px;color:#94a3b8;">(${matName}${p.essential ? '' : ' • Phụ'})</span>
                        </div>
                        <div style="font-size:12px;font-weight:bold;color:${pState.color};">
                            ${pState.label} • ${Math.round(p.durability)}/${p.maxDurability} (${pct}%)
                        </div>
                    </div>
                    <div style="height:6px;background:#0f172a;border-radius:3px;overflow:hidden;margin-bottom:6px;">
                        <div style="height:100%;width:${pct}%;background:${pState.color};"></div>
                    </div>
                    <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">
                        Giới hạn bảo trì: ${capPct}% • ${p.isBroken ? '<span style="color:#f87171;">Đã hỏng hoàn toàn — cần thay bộ phận mới!</span>' : 'Có thể bảo trì hoặc thay mới'}
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${maintBtns}${replaceBtns}
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#0f1524;border-bottom:1px solid #334155;">
                <div>
                    <div style="font-size:16px;font-weight:bold;color:${summary.state.color};">🔧 BẢO TRÌ & SỬA CHỮA: ${def?.name || slot.id}</div>
                    <div style="font-size:12px;color:#94a3b8;">
                        Tình trạng: <b style="color:${summary.state.color};">${summary.state.label}</b> • Hiệu suất: <b>${effPct}%</b> • Số lần sửa: ${slot.repairCount || 0}
                    </div>
                </div>
                <button data-act="close" style="background:#334155;color:#fff;border:none;border-radius:4px;padding:6px 10px;cursor:pointer;font-family:inherit;">Đóng [ESC]</button>
            </div>
            <div style="padding:14px;max-height:70vh;overflow-y:auto;">
                ${partsHtml}
                ${bp.length > 1 ? `
                    <button data-act="tm-disassemble" style="width:100%;margin-top:6px;padding:9px;background:#7f1d1d;color:#fecaca;border:1px solid #ef4444;border-radius:6px;cursor:pointer;font-family:inherit;font-size:12px;font-weight:bold;">
                        ⚙ Tháo Rời Công Cụ (Thu hồi các bộ phận còn nguyên vẹn vào túi)
                    </button>
                ` : ''}
                ${this.lastFeedback ? `<div style="margin-top:10px;font-size:12px;color:${this.lastFeedbackColor};">${this.lastFeedback}</div>` : ''}
            </div>
        `;
    },

    _renderShelterHtml() {
        const obj = this.targetObj;
        const game = this.game;
        if (!obj || !game || typeof ShelterSystem === 'undefined') return '';
        const bp = ShelterSystem.getBlueprint(obj.shelterId);
        if (!bp) return '';
        const prot = ShelterSystem.recomputeProtection(obj);
        const inv = game.inventoryManager;

        const partsHtml = bp.parts.map(b => {
            const p = obj.parts && obj.parts[b.key];
            if (!p) return '';
            const pct = p.maxDurability > 0 ? Math.round((p.durability / p.maxDurability) * 100) : 0;
            const color = p.isBroken ? '#ef4444' : (pct >= 70 ? '#4ade80' : (pct >= 35 ? '#facc15' : '#fb923c'));
            const matName = ITEMS[p.materialId]?.name || p.materialId;

            const btns = b.accepts.map(mid => {
                const cnt = inv.getItemCount(mid);
                const isUpgradeMat = mid !== p.materialId;
                const lbl = isUpgradeMat ? `Đổi sang: ${ITEMS[mid]?.name || mid}` : `Sửa: ${ITEMS[mid]?.name || mid}`;
                return `<button data-act="sh-part" data-part="${b.key}" data-item="${mid}" ${cnt <= 0 ? 'disabled' : ''} style="padding:5px 8px;background:${cnt > 0 ? (isUpgradeMat ? '#166534' : '#1e3a5f') : '#1e293b'};color:#f8fafc;border:1px solid ${isUpgradeMat ? '#22c55e' : '#38bdf8'};border-radius:4px;cursor:pointer;font-family:inherit;font-size:11px;opacity:${cnt > 0 ? 1 : 0.42};">
                    ${lbl} (${cnt})
                </button>`;
            }).join('');

            return `
                <div style="background:#1a2236;border:1px solid ${p.isBroken ? '#ef4444' : '#334155'};border-radius:8px;padding:10px;margin-bottom:8px;">
                    <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                        <span><b>${p.label}</b> <span style="color:#94a3b8;">(${matName})</span></span>
                        <span style="color:${color};font-weight:bold;">${Math.round(p.durability)}/${p.maxDurability} (${pct}%)</span>
                    </div>
                    <div style="height:6px;background:#0f172a;border-radius:3px;overflow:hidden;margin-bottom:6px;">
                        <div style="height:100%;width:${pct}%;background:${color};"></div>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">${btns}</div>
                </div>
            `;
        }).join('');

        let upgradeHtml = '';
        if (bp.upgradeTo) {
            const nextBp = ShelterSystem.getBlueprint(bp.upgradeTo);
            const reqs = bp.upgradeInputs || [];
            const canUp = reqs.every(r => inv.getItemCount(r.id) >= r.count);
            const reqTxt = reqs.map(r => {
                const has = inv.getItemCount(r.id);
                const ok = has >= r.count;
                return `<span style="color:${ok ? '#4ade80' : '#f87171'};">${ITEMS[r.id]?.name || r.id} (${has}/${r.count})</span>`;
            }).join(' • ');
            upgradeHtml = `
                <div style="margin-top:10px;padding:10px;background:#0f172a;border:1px solid #d4af37;border-radius:8px;">
                    <div style="font-size:13px;font-weight:bold;color:#facc15;margin-bottom:4px;">⬆ Nâng cấp lên ${nextBp?.name || bp.upgradeTo} (Tận dụng cấu trúc cũ)</div>
                    <div style="font-size:11px;margin-bottom:8px;">Cần thêm: ${reqTxt}</div>
                    <button data-act="sh-upgrade" ${canUp ? '' : 'disabled'} style="width:100%;padding:9px;background:${canUp ? '#15803d' : '#1e293b'};color:#fff;border:1px solid #22c55e;border-radius:6px;cursor:pointer;font-family:inherit;font-weight:bold;opacity:${canUp ? 1 : 0.45};">
                        Nâng Cấp Tại Chỗ
                    </button>
                </div>
            `;
        }

        return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#0f1524;border-bottom:1px solid #334155;">
                <div>
                    <div style="font-size:16px;font-weight:bold;color:#facc15;">🏠 ${bp.name}</div>
                    <div style="font-size:12px;color:#94a3b8;">
                        🌧 Chống mưa: <b style="color:#38bdf8;">${Math.round(prot.rain * 100)}%</b> •
                        💨 Chắn gió: <b style="color:#a3e635;">${Math.round(prot.wind * 100)}%</b> •
                        🌡 Ổn định nhiệt: <b style="color:#fbbf24;">${Math.round(prot.temp * 100)}%</b>
                    </div>
                </div>
                <button data-act="close" style="background:#334155;color:#fff;border:none;border-radius:4px;padding:6px 10px;cursor:pointer;font-family:inherit;">Đóng [ESC]</button>
            </div>
            <div style="padding:14px;max-height:72vh;overflow-y:auto;">
                ${partsHtml}
                ${upgradeHtml}
                ${this.lastFeedback ? `<div style="margin-top:10px;font-size:12px;color:${this.lastFeedbackColor};">${this.lastFeedback}</div>` : ''}
            </div>
        `;
    },

    _wireButtons() {
        if (!this.overlay) return;
        this.overlay.querySelectorAll('button[data-act]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const act = btn.getAttribute('data-act');
                const item = btn.getAttribute('data-item');
                const proc = btn.getAttribute('data-proc');
                const partKey = btn.getAttribute('data-part');
                const idx = parseInt(btn.getAttribute('data-idx'), 10);
                if (act === 'close') this.close();
                else if (act === 'rack-hang') this._hangOnRack(item);
                else if (act === 'rack-take') this._takeFromRack(idx);
                else if (act === 'stump-place') this._placeLogOnStump(item);
                else if (act === 'stump-split') this._splitLogOnStump();
                else if (act === 'stump-collect-ground' && typeof StumpPhysicsUI !== 'undefined') StumpPhysicsUI.collectAllGroundPieces(this);
                else if (act === 'stump-collect-halves') this._collectSplitHalves();
                else if (act === 'stump-proc') this._runStumpProcess(proc);
                else if (act === 'stump-take') this._retrieveLogFromStump();
                else if (act === 'ign-pit-remove') this._removeMaterialFromPit(idx);
                else if (act === 'ign-strike') this._doIgnitionStrike();
                else if (act === 'cf-fuel') this._addFuel(item);
                else if (act === 'cf-cook') this._cookRawMeat();
                else if (act === 'tm-maintain' && this._maintRef) {
                    const arr = this._maintRef.zone === 'hotbar' ? this.game.player.hotbar : this.game.player.inventory;
                    const res = ToolMaintenance.maintainPart(this.game, arr[this._maintRef.index], partKey, item);
                    this.lastFeedback = res.ok ? res.message : res.reason;
                    this.lastFeedbackColor = res.ok ? '#4ade80' : '#ef4444';
                    this.render();
                } else if (act === 'tm-replace' && this._maintRef) {
                    const arr = this._maintRef.zone === 'hotbar' ? this.game.player.hotbar : this.game.player.inventory;
                    const res = ToolMaintenance.replacePart(this.game, arr[this._maintRef.index], partKey, item);
                    this.lastFeedback = res.ok ? res.message : res.reason;
                    this.lastFeedbackColor = res.ok ? '#4ade80' : '#ef4444';
                    this.render();
                } else if (act === 'tm-disassemble' && this._maintRef) {
                    const res = ToolMaintenance.disassembleTool(this.game, this._maintRef.zone, this._maintRef.index);
                    this.lastFeedback = res.ok ? res.message : res.reason;
                    this.lastFeedbackColor = res.ok ? '#facc15' : '#ef4444';
                    this.render();
                } else if (act === 'sh-part' && this.targetObj) {
                    const res = ShelterSystem.replaceOrRepairPart(this.game, this.targetObj, partKey, item);
                    this.lastFeedback = res.ok ? res.message : res.reason;
                    this.lastFeedbackColor = res.ok ? '#4ade80' : '#ef4444';
                    this.render();
                } else if (act === 'sh-upgrade' && this.targetObj) {
                    const res = ShelterSystem.upgradeShelter(this.game, this.targetObj);
                    this.lastFeedback = res.ok ? res.message : res.reason;
                    this.lastFeedbackColor = res.ok ? '#4ade80' : '#ef4444';
                    this.render();
                }
            });
        });

        // Gắn sự kiện kéo-thả gỗ đặt trực tiếp lên mặt gốc cây (Tree_Stump.png)
        if (this.mode === 'tree_stump') {
            this.overlay.querySelectorAll('.stump-drag-wood[draggable="true"]').forEach(el => {
                el.addEventListener('dragstart', (e) => {
                    const itemId = el.getAttribute('data-item');
                    this._draggingStumpItem = itemId;
                    if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', itemId || '');
                    }
                });
                el.addEventListener('dragend', () => { this._draggingStumpItem = null; });
            });
            const dropZone = this.overlay.querySelector('#stump-dropzone');
            if (dropZone) {
                dropZone.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    dropZone.style.background = 'rgba(250, 204, 21, 0.25)';
                });
                dropZone.addEventListener('dragleave', () => {
                    dropZone.style.background = 'rgba(15, 23, 42, 0.32)';
                });
                dropZone.addEventListener('drop', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    dropZone.style.background = 'rgba(15, 23, 42, 0.32)';
                    const itemId = this._draggingStumpItem || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
                    this._draggingStumpItem = null;
                    if (itemId) this._placeLogOnStump(itemId);
                });
            }
        }

        // Gắn sự kiện kéo-thả vật liệu dễ cháy trực tiếp vào chính giữa vòng đá Campfire.png
        if (this.mode === 'fire_ignition') {
            this.overlay.querySelectorAll('.ign-drag-item[draggable="true"]').forEach(el => {
                el.addEventListener('dragstart', (e) => {
                    const itemId = el.getAttribute('data-item');
                    this._draggingIgnItem = itemId;
                    if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', itemId || '');
                    }
                });
                el.addEventListener('dragend', () => {
                    this._draggingIgnItem = null;
                });
            });
            const pitZone = this.overlay.querySelector('#ign-pit-dropzone');
            if (pitZone) {
                pitZone.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                    pitZone.style.background = 'rgba(251, 146, 60, 0.28)';
                    pitZone.style.boxShadow = '0 0 24px rgba(250, 204, 21, 0.55) inset';
                });
                pitZone.addEventListener('dragleave', () => {
                    pitZone.style.background = 'transparent';
                    pitZone.style.boxShadow = 'none';
                });
                pitZone.addEventListener('drop', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    pitZone.style.background = 'transparent';
                    pitZone.style.boxShadow = 'none';
                    const itemId = this._draggingIgnItem || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
                    this._draggingIgnItem = null;
                    if (itemId) this._addMaterialToPit(itemId);
                });
            }
        }
    }
};

window.SurvivalStationsUI = SurvivalStationsUI;
