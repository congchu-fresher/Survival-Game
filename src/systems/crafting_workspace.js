/**
 * Island Adventure - Interactive Crafting Workspace Engine (Session, Reservations, Validation & Quality)
 * Decoupled from DOM/Canvas rendering; manages crafting sessions, atomic inventory transactions,
 * anchor/rotation validation, undo/redo, quality evaluation, and save/load persistence.
 */

const CraftingWorkspace = {
    session: null,
    _uidSeq: 1,

    getConfig() {
        return typeof WORKSPACE_CONFIG !== 'undefined' ? WORKSPACE_CONFIG : null;
    },

    getRecipe(recipeId) {
        return (typeof WORKSPACE_RECIPES !== 'undefined' && recipeId) ? (WORKSPACE_RECIPES[recipeId] || null) : null;
    },

    hasActiveSession() {
        return Boolean(this.session && (
            this.session.status === 'created' ||
            this.session.status === 'in_progress' ||
            this.session.status === 'step_completed' ||
            this.session.status === 'ready_to_finish'
        ));
    },

    /** Start a new crafting session (or resume existing matching session). */
    startSession(recipeId, game, targetZone = null) {
        const recipe = this.getRecipe(recipeId);
        if (!recipe || !game) return null;

        // If an unfinished session for the same recipe & tile already exists, resume it safely
        if (this.hasActiveSession() && this.session.recipeId === recipeId) {
            const sameTile = !recipe.requiresTile || (
                targetZone && this.session.targetZone &&
                this.session.targetZone.minTx === targetZone.minTx &&
                this.session.targetZone.minTy === targetZone.minTy
            );
            if (sameTile) {
                this._reconcileReservations(game);
                return this.session;
            }
        }

        // Release any previous uncommitted session safely before starting a new one
        if (this.hasActiveSession()) {
            this.cancelSession(game, true);
        }

        this.session = {
            id: `ws_${Date.now()}_${this._uidSeq++}`,
            recipeId: recipe.id,
            targetZone: targetZone ? {
                id: targetZone.id,
                minTx: targetZone.minTx,
                maxTx: targetZone.maxTx,
                minTy: targetZone.minTy,
                maxTy: targetZone.maxTy,
                w: targetZone.w,
                h: targetZone.h
            } : null,
            stageIndex: 0,
            placed: [],             // [{ uid, stageIndex, slotId, itemId, wx, wy, wz, rotation, locked }]
            reserved: {},           // { itemId: count } for uncommitted placements
            consumed: {},           // { itemId: count } already committed in earlier stages
            undoStack: [],
            redoStack: [],
            selectedUid: null,
            status: 'in_progress',
            qualityReport: null
        };

        return this.session;
    },

    /** Returns available inventory count minus uncommitted workspace reservations. */
    getAvailableCount(itemId, game) {
        const inv = game?.inventoryManager;
        if (!inv || !itemId) return 0;
        const total = inv.getItemCount(itemId);
        const reserved = (this.session && this.session.reserved[itemId]) ? this.session.reserved[itemId] : 0;
        return Math.max(0, total - reserved);
    },

    getReservedCount(itemId) {
        return (this.session && this.session.reserved[itemId]) ? this.session.reserved[itemId] : 0;
    },

    /** Re-validates reservations against real inventory (e.g. after resuming or loading a save). */
    _reconcileReservations(game) {
        if (!this.session) return;
        this.session.reserved = {};
        const keep = [];
        for (const comp of this.session.placed) {
            if (comp.locked) {
                keep.push(comp);
                continue;
            }
            if (this.getAvailableCount(comp.itemId, game) >= 1) {
                this.session.reserved[comp.itemId] = (this.session.reserved[comp.itemId] || 0) + 1;
                keep.push(comp);
            }
        }
        this.session.placed = keep;
    },

    getCurrentStage() {
        if (!this.session) return null;
        const recipe = this.getRecipe(this.session.recipeId);
        if (!recipe || !Array.isArray(recipe.stages)) return null;
        return recipe.stages[this.session.stageIndex] || null;
    },

    /** Collect unique material IDs relevant to this recipe (plus any held in inventory that match). */
    getRecipeMaterialIds(recipe) {
        const set = new Set();
        if (!recipe || !Array.isArray(recipe.stages)) return [];
        for (const st of recipe.stages) {
            for (const sl of (st.slots || [])) {
                for (const id of (sl.accepts || [])) set.add(id);
            }
        }
        return Array.from(set);
    },

    /** Shortest angular distance in degrees [0..180]. */
    angleDiffDeg(a, b) {
        let d = ((a - b) % 360 + 540) % 360 - 180;
        return Math.abs(d);
    },

    /** Finds the best matching unoccupied anchor slot in the current stage for (itemId, wx, wy). */
    findSnapSlot(itemId, wx, wy, ignoreUid = null) {
        const stage = this.getCurrentStage();
        if (!stage || !this.session) return null;
        const snapR = this.getConfig()?.interaction?.snapRadius || 0.24;

        let best = null;
        let bestDist = Infinity;
        for (const sl of stage.slots) {
            if (!sl.accepts || !sl.accepts.includes(itemId)) continue;
            const occupied = this.session.placed.some(p =>
                p.stageIndex === this.session.stageIndex && p.slotId === sl.id && p.uid !== ignoreUid
            );
            if (occupied) continue;
            const d = Math.hypot(wx - sl.wx, wy - sl.wy);
            const limit = Math.max(snapR, sl.posTol || 0.22);
            if (d <= limit && d < bestDist) {
                bestDist = d;
                best = sl;
            }
        }
        return best;
    },

    _pushUndo() {
        if (!this.session) return;
        const snap = this.session.placed.map(p => ({ ...p }));
        this.session.undoStack.push(snap);
        if (this.session.undoStack.length > 25) this.session.undoStack.shift();
        this.session.redoStack.length = 0;
    },

    /** Place a material from inventory onto the workspace (reserves, does NOT consume). */
    placeComponent(itemId, wx, wy, game) {
        if (!this.session || !game) return { ok: false, reason: 'Không có phiên chế tạo.' };
        const stage = this.getCurrentStage();
        if (!stage) return { ok: false, reason: 'Đã hoàn thành các bước.' };

        if (this.getAvailableCount(itemId, game) < 1) {
            return { ok: false, reason: 'Không đủ vật liệu trong túi đồ.' };
        }

        // Check if this item is accepted by any slot in the current stage
        const acceptedInStage = stage.slots.some(sl => sl.accepts && sl.accepts.includes(itemId));
        if (!acceptedInStage) {
            return { ok: false, reason: 'Vật liệu này không dùng ở bước hiện tại.' };
        }

        // Snap to nearby matching anchor if close enough
        const snap = this.findSnapSlot(itemId, wx, wy);
        const clampedX = Math.max(-0.85, Math.min(0.85, snap ? snap.wx : wx));
        const clampedY = Math.max(-0.75, Math.min(0.75, snap ? snap.wy : wy));
        const wz = snap ? (snap.wz || 0) : 0.1;

        this._pushUndo();
        const comp = {
            uid: `c_${this._uidSeq++}`,
            stageIndex: this.session.stageIndex,
            slotId: snap ? snap.id : null,
            itemId,
            wx: clampedX,
            wy: clampedY,
            wz,
            rotation: 0,
            locked: false,
            animT: 0
        };
        this.session.placed.push(comp);
        this.session.reserved[itemId] = (this.session.reserved[itemId] || 0) + 1;
        this.session.selectedUid = comp.uid;
        return { ok: true, component: comp, snapped: Boolean(snap) };
    },

    /** Move an existing uncommitted component on the workspace. */
    moveComponent(uid, wx, wy) {
        if (!this.session) return false;
        const comp = this.session.placed.find(p => p.uid === uid && !p.locked);
        if (!comp) return false;

        const snap = this.findSnapSlot(comp.itemId, wx, wy, uid);
        comp.wx = Math.max(-0.85, Math.min(0.85, snap ? snap.wx : wx));
        comp.wy = Math.max(-0.75, Math.min(0.75, snap ? snap.wy : wy));
        comp.wz = snap ? (snap.wz || 0) : 0.1;
        comp.slotId = snap ? snap.id : null;
        return true;
    },

    rotateSelected(deltaDeg) {
        if (!this.session || !this.session.selectedUid) return false;
        const comp = this.session.placed.find(p => p.uid === this.session.selectedUid && !p.locked);
        if (!comp) return false;
        this._pushUndo();
        comp.rotation = ((comp.rotation + deltaDeg) % 360 + 360) % 360;
        return true;
    },

    removeSelected() {
        if (!this.session || !this.session.selectedUid) return false;
        const idx = this.session.placed.findIndex(p => p.uid === this.session.selectedUid && !p.locked);
        if (idx === -1) return false;
        this._pushUndo();
        const removed = this.session.placed.splice(idx, 1)[0];
        if (removed && this.session.reserved[removed.itemId]) {
            this.session.reserved[removed.itemId] = Math.max(0, this.session.reserved[removed.itemId] - 1);
        }
        this.session.selectedUid = null;
        return true;
    },

    undo(game) {
        if (!this.session || !this.session.undoStack.length) return false;
        this.session.redoStack.push(this.session.placed.map(p => ({ ...p })));
        this.session.placed = this.session.undoStack.pop();
        this.session.selectedUid = null;
        this._reconcileReservations(game);
        return true;
    },

    redo(game) {
        if (!this.session || !this.session.redoStack.length) return false;
        this.session.undoStack.push(this.session.placed.map(p => ({ ...p })));
        this.session.placed = this.session.redoStack.pop();
        this.session.selectedUid = null;
        this._reconcileReservations(game);
        return true;
    },

    /** Validates all anchor slots in the current stage (item compatibility, position & rotation tolerance). */
    validateCurrentStage() {
        const stage = this.getCurrentStage();
        if (!stage || !this.session) return { valid: false, issues: ['Không có bước hợp lệ'], slotStatus: {} };

        const issues = [];
        const slotStatus = {};
        const stagePlaced = this.session.placed.filter(p => p.stageIndex === this.session.stageIndex);

        for (const sl of stage.slots) {
            const comp = stagePlaced.find(p => p.slotId === sl.id)
                || stagePlaced.find(p => sl.accepts.includes(p.itemId) && Math.hypot(p.wx - sl.wx, p.wy - sl.wy) <= (sl.posTol || 0.22));

            if (!comp) {
                slotStatus[sl.id] = { ok: false, reason: 'missing' };
                issues.push(`Thiếu: ${sl.label}`);
                continue;
            }
            const dist = Math.hypot(comp.wx - sl.wx, comp.wy - sl.wy);
            if (dist > (sl.posTol || 0.24)) {
                slotStatus[sl.id] = { ok: false, reason: 'position' };
                issues.push(`Đặt lệch vị trí: ${sl.label}`);
                continue;
            }
            const rotTol = typeof sl.rotTol === 'number' ? sl.rotTol : 25;
            const rotErr = this.angleDiffDeg(comp.rotation || 0, sl.targetRot || 0);
            if (rotTol < 180 && rotErr > rotTol) {
                slotStatus[sl.id] = { ok: false, reason: 'rotation', targetRot: sl.targetRot };
                issues.push(`Xoay sai góc: ${sl.label} (cần ~${sl.targetRot}°, nhấn Q/E/R)`);
                continue;
            }
            slotStatus[sl.id] = { ok: true, dist, rotErr, comp };
        }

        return { valid: issues.length === 0, issues, slotStatus };
    },

    /** Atomically commits the current stage: consumes reserved stage items once, locks components, advances stage. */
    commitCurrentStage(game) {
        if (!this.session || !game?.inventoryManager) return { ok: false, reason: 'Lỗi phiên.' };
        const val = this.validateCurrentStage();
        if (!val.valid) return { ok: false, reason: val.issues[0] || 'Chưa hoàn thành bước hiện tại.' };

        const stagePlaced = this.session.placed.filter(p => p.stageIndex === this.session.stageIndex && !p.locked);
        const toConsume = {};
        for (const c of stagePlaced) {
            toConsume[c.itemId] = (toConsume[c.itemId] || 0) + 1;
        }

        // Verify inventory has every required item before removing any (atomic transaction)
        const inv = game.inventoryManager;
        for (const [itemId, qty] of Object.entries(toConsume)) {
            if (inv.getItemCount(itemId) < qty) {
                return { ok: false, reason: `Thiếu vật liệu trong túi: ${ITEMS[itemId]?.name || itemId}` };
            }
        }

        // Remove items with safe rollback
        const removedLog = [];
        for (const [itemId, qty] of Object.entries(toConsume)) {
            if (!inv.removeItem(itemId, qty)) {
                for (const r of removedLog) inv.addItem(r.id, r.qty, { ignoreWeight: true });
                return { ok: false, reason: 'Giao dịch túi đồ thất bại, đã hoàn tác.' };
            }
            removedLog.push({ id: itemId, qty });
        }

        // Commit state: lock components, clear their reservations, record consumed
        for (const c of stagePlaced) {
            c.locked = true;
            if (this.session.reserved[c.itemId]) {
                this.session.reserved[c.itemId] = Math.max(0, this.session.reserved[c.itemId] - 1);
            }
            this.session.consumed[c.itemId] = (this.session.consumed[c.itemId] || 0) + 1;
        }
        this.session.undoStack.length = 0;
        this.session.redoStack.length = 0;
        this.session.selectedUid = null;

        const recipe = this.getRecipe(this.session.recipeId);
        if (this.session.stageIndex + 1 < recipe.stages.length) {
            this.session.stageIndex++;
            this.session.status = 'step_completed';
            game.uiPack?.renderHotbar(game);
            game.refreshModalGrids?.();
            return { ok: true, finished: false };
        }

        // Final stage committed -> finalize product!
        this.session.status = 'ready_to_finish';
        return this.finishSession(game);
    },

    /** Configurable quality evaluation (Material 40% + Alignment/Interaction 30% + Skill 20% + Environment 10%). */
    evaluateQuality(game) {
        const cfg = this.getConfig();
        const recipe = this.session ? this.getRecipe(this.session.recipeId) : null;
        if (!cfg || !recipe || !this.session) {
            return { score: 0.65, tier: { id: 'common', label: 'Thường', color: '#dfe6e9', durabilityMult: 1, powerMult: 1 } };
        }

        const w = cfg.qualityWeights;
        const placed = this.session.placed;

        // 1. Material quality (40%)
        let matSum = 0;
        for (const p of placed) {
            matSum += (cfg.materialQuality[p.itemId] ?? 0.70);
        }
        const matScore = placed.length > 0 ? (matSum / placed.length) : 0.70;

        // 2. Placement & rotation alignment quality (30%)
        let alignSum = 0, alignCount = 0;
        for (const st of recipe.stages) {
            for (const sl of st.slots) {
                const comp = placed.find(p => p.slotId === sl.id);
                if (!comp) continue;
                const dNorm = Math.max(0, 1 - Math.hypot(comp.wx - sl.wx, comp.wy - sl.wy) / Math.max(0.05, sl.posTol || 0.24));
                const rNorm = (sl.rotTol >= 180)
                    ? 1.0
                    : Math.max(0, 1 - this.angleDiffDeg(comp.rotation || 0, sl.targetRot || 0) / Math.max(1, sl.rotTol || 25));
                alignSum += (dNorm * 0.55 + rNorm * 0.45);
                alignCount++;
            }
        }
        const interScore = alignCount > 0 ? (alignSum / alignCount) : 0.8;

        // 3. Character crafting skill (20%)
        let skillScore = 0.45;
        if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.getMastery) {
            skillScore = 0.35 + RockCraftingUI.getMastery(game) * 0.65;
        }

        // 4. Environmental conditions (10%) - sheltered / comfortable temperature gives bonus
        let envScore = 0.75;
        if (game?.temperatureSystem) {
            const ts = game.temperatureSystem;
            if (ts.tempState === 'normal') envScore = 0.90;
            else if (ts.tempState === 'cold' || ts.tempState === 'hot') envScore = 0.65;
            else envScore = 0.45;
            if (ts.shelterFactor > 0.2) envScore = Math.min(1.0, envScore + 0.10);
        }

        const score = Math.max(0, Math.min(1,
            matScore * w.material +
            interScore * w.interaction +
            skillScore * w.skill +
            envScore * w.environment
        ));

        let tier = cfg.qualityTiers[0];
        for (const t of cfg.qualityTiers) {
            if (score >= t.minScore) tier = t;
        }
        return { score, tier, breakdown: { matScore, interScore, skillScore, envScore } };
    },

    /** Spawns final world structure or inventory item with quality attributes. */
    finishSession(game) {
        if (!this.session || !game) return { ok: false, reason: 'Không có phiên.' };
        const recipe = this.getRecipe(this.session.recipeId);
        if (!recipe) return { ok: false, reason: 'Công thức không tồn tại.' };

        const quality = this.evaluateQuality(game);
        this.session.qualityReport = quality;

        if (recipe.result.kind === 'structure') {
            const zone = this.session.targetZone;
            if (!zone || !game.world) return { ok: false, reason: 'Thiếu tọa độ ô xây dựng.' };
            const itemDef = ITEMS[recipe.result.itemId];
            if (!itemDef) return { ok: false, reason: 'Không tìm thấy định nghĩa công trình.' };

            // Re-validate tile occupancy before spawning
            const existing = game.world.getObjectAt ? game.world.getObjectAt(zone.minTx, zone.minTy) : null;
            if (existing && existing.solid) {
                return { ok: false, reason: 'Ô mục tiêu hiện đang bị vật cản chiếm chỗ!' };
            }

            const usedMaterials = (this.session.placed || []).map(p => p.itemId).filter(Boolean);
            const placed = game.world.placeTile(zone.minTx, zone.minTy, itemDef, {
                quality: quality.tier.id,
                qualityLabel: quality.tier.label,
                qualityScore: Math.round(quality.score * 100),
                qualityTier: quality.tier,
                dryingEfficiency: quality.tier.powerMult || 1.0,
                spanW: zone.w || 1,
                spanH: zone.h || 1,
                usedMaterials
            });
            if (!placed) {
                return { ok: false, reason: 'Không thể đặt công trình tại ô đã chọn.' };
            }
            if (typeof AreaBuild !== 'undefined' && zone.id) {
                AreaBuild.removeZone(zone.id);
            }
            game.addFloatingText?.(
                zone.minTx * TILE_SIZE + 8,
                zone.minTy * TILE_SIZE - 8,
                `Đã xây ${recipe.name} [${quality.tier.label}]!`,
                quality.tier.color, 12
            );
        } else {
            const outId = recipe.result.itemId;
            const outCount = recipe.result.count || 1;
            const outDef = ITEMS[outId];
            const leftover = game.inventoryManager.addItem(outId, outCount);

            // Apply quality & multi-part component durability to the newly created tool
            if (outDef && typeof outDef.durability === 'number') {
                const allSlots = [...(game.player.hotbar || []), ...(game.player.inventory || [])];
                const newest = allSlots.find(s => s && s.id === outId && typeof s.quality === 'undefined');
                if (newest) {
                    const usedMats = (this.session.placed || []).map(p => p.itemId).filter(Boolean);
                    if (typeof ToolMaintenance !== 'undefined' && ToolMaintenance.isMaintainableTool(newest)) {
                        ToolMaintenance.initToolFromWorkspace(newest, usedMats, quality);
                    } else {
                        const scaledDur = Math.max(10, Math.round(outDef.durability * quality.tier.durabilityMult));
                        newest.durability = scaledDur;
                        newest.maxDurability = scaledDur;
                        newest.quality = quality.tier.id;
                        newest.qualityLabel = quality.tier.label;
                    }
                }
            }

            if (leftover > 0 && game.world && game.player) {
                game.world.dropItem(game.player.x, game.player.y, outId, leftover, 0.3, 0, 0, { placed: true });
            }
            game.addFloatingText?.(
                game.player.x, game.player.y - 24,
                `Chế tạo ${recipe.name} [${quality.tier.label}]!`,
                quality.tier.color, 12
            );
        }

        if (typeof soundEngine !== 'undefined' && soundEngine.playCraft) soundEngine.playCraft();
        this.session.status = 'completed';
        const completedReport = quality;
        this.session = null;
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        return { ok: true, finished: true, quality: completedReport };
    },

    /** Cancels session safely: releases all uncommitted reservations without losing any items. */
    cancelSession(game, silent = false) {
        if (!this.session) return;
        this.session.reserved = {};
        this.session.status = 'cancelled';
        this.session = null;
        if (!silent && game) {
            game.uiPack?.renderHotbar(game);
            game.refreshModalGrids?.();
        }
    },

    /** Pause/close workspace while keeping unfinished session alive to resume later. */
    suspendSession() {
        if (this.session && this.session.status !== 'completed') {
            this.session.status = 'in_progress';
        }
    },

    serializeSession() {
        if (!this.hasActiveSession()) return null;
        return {
            id: this.session.id,
            recipeId: this.session.recipeId,
            targetZone: this.session.targetZone,
            stageIndex: this.session.stageIndex,
            placed: this.session.placed.map(p => ({ ...p })),
            consumed: { ...this.session.consumed },
            status: 'in_progress'
        };
    },

    deserializeSession(data, game) {
        if (!data || !data.recipeId || !this.getRecipe(data.recipeId)) {
            this.session = null;
            return;
        }
        this.session = {
            id: data.id || `ws_restored_${Date.now()}`,
            recipeId: data.recipeId,
            targetZone: data.targetZone || null,
            stageIndex: Math.max(0, data.stageIndex || 0),
            placed: Array.isArray(data.placed) ? data.placed.map(p => ({ ...p })) : [],
            reserved: {},
            consumed: data.consumed || {},
            undoStack: [],
            redoStack: [],
            selectedUid: null,
            status: 'in_progress',
            qualityReport: null
        };
        if (game) this._reconcileReservations(game);
    }
};

window.CraftingWorkspace = CraftingWorkspace;
