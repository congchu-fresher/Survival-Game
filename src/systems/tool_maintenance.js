/**
 * Island Adventure - Tool Degradation, Component Durability & Maintenance System
 * -------------------------------------------------------------------------------
 * Manages per-part durability, role-specific condition states (blade/handle/binding),
 * unified wear formula, Broken state without deleting tools, Maintenance, Part Replacement,
 * Disassembly, and Save/Load migration.
 */

const ToolMaintenance = {
    getConfig() {
        return typeof SURVIVAL_CONFIG !== 'undefined' ? SURVIVAL_CONFIG.toolMaintenance : null;
    },

    isMaintainableTool(itemOrId) {
        const id = typeof itemOrId === 'string' ? itemOrId : itemOrId?.id;
        if (!id || typeof ITEMS === 'undefined') return false;
        const def = ITEMS[id];
        if (!def || typeof def.durability !== 'number' || def.durability <= 0) return false;
        return def.type === ITEM_TYPES.TOOL || def.type === ITEM_TYPES.WEAPON || def.type === ITEM_TYPES.SHIELD;
    },

    /** Builds default blueprint for any tool/weapon not explicitly listed in config. */
    getBlueprint(itemId) {
        const cfg = this.getConfig();
        if (cfg && cfg.blueprints && cfg.blueprints[itemId]) {
            return cfg.blueprints[itemId];
        }
        const def = typeof ITEMS !== 'undefined' ? ITEMS[itemId] : null;
        if (!def || typeof def.durability !== 'number') return null;
        const maxD = def.durability;
        if (def.type === ITEM_TYPES.SHIELD) {
            return [
                { key: 'body',   label: 'Mặt Khiên', role: 'blade',  essential: true, defaultItem: 'plank', accepts: ['plank', 'iron_ingot'], maintainWith: ['plank', 'wood'], maxDur: maxD },
                { key: 'handle', label: 'Tay Cầm',   role: 'handle', essential: true, defaultItem: 'stick', accepts: ['wooden_handle', 'stick'], maintainWith: ['bark', 'stick'], maxDur: Math.round(maxD * 0.9) }
            ];
        }
        return [
            { key: 'head',   label: 'Đầu Công Cụ', role: 'blade',  essential: true, defaultItem: itemId,  accepts: [itemId], maintainWith: ['small_stone', 'stone', 'iron_ingot'], maxDur: maxD },
            { key: 'handle', label: 'Cán / Thân',  role: 'handle', essential: true, defaultItem: 'stick', accepts: ['wooden_handle', 'stick'], maintainWith: ['bark', 'stick'], maxDur: Math.round(maxD * 1.05) }
        ];
    },

    /** Quality multiplier for component material (finished/vine cord > basic). */
    getMaterialQualityMult(itemId) {
        const def = typeof ITEMS !== 'undefined' ? ITEMS[itemId] : null;
        if (!def) return 1.0;
        if (def.quality === 'excellent' || def.quality === 'masterwork') return 1.25;
        if (def.quality === 'good' || def.processingState === 'finished') return 1.15;
        if (itemId === 'braided_vine_cord' || itemId === 'dry_wood') return 1.18;
        if (itemId === 'wooden_handle' || itemId === 'wooden_shaft') return 1.10;
        return 1.0;
    },

    /** Ensures itemSlot has per-part durability data & syncs derived overall durability. */
    ensureToolParts(itemSlot) {
        if (!itemSlot || !this.isMaintainableTool(itemSlot)) return null;
        const bp = this.getBlueprint(itemSlot.id);
        if (!bp) return null;
        const def = ITEMS[itemSlot.id];

        if (!itemSlot.parts || typeof itemSlot.parts !== 'object') {
            const legacyRatio = (typeof itemSlot.durability === 'number' && def.durability > 0)
                ? Math.max(0, Math.min(1, itemSlot.durability / (itemSlot.maxDurability || def.durability)))
                : 1.0;
            const qualMult = itemSlot.quality === 'masterwork' ? 1.25
                : (itemSlot.quality === 'excellent' ? 1.15 : (itemSlot.quality === 'good' ? 1.08 : 1.0));
            itemSlot.parts = {};
            for (let i = 0; i < bp.length; i++) {
                const p = bp[i];
                const maxD = Math.max(10, Math.round(p.maxDur * qualMult));
                const curD = Math.round(maxD * legacyRatio);
                itemSlot.parts[p.key] = {
                    key: p.key,
                    label: p.label,
                    role: p.role,
                    essential: p.essential !== false,
                    materialId: p.defaultItem,
                    durability: curD,
                    maxDurability: maxD,
                    maxRepairRatio: 1.0,
                    quality: itemSlot.quality || 'common',
                    isBroken: curD <= 0
                };
            }
            itemSlot.repairCount = itemSlot.repairCount || 0;
        }
        return this.syncDerivedStats(itemSlot);
    },

    /** Initializes a newly assembled tool using actual components placed in CraftingWorkspace. */
    initToolFromWorkspace(itemSlot, usedMaterialIds, qualityReport) {
        if (!itemSlot || !this.isMaintainableTool(itemSlot)) return;
        const bp = this.getBlueprint(itemSlot.id);
        if (!bp) return;
        const tierMult = qualityReport?.tier?.durabilityMult || 1.0;
        itemSlot.parts = {};
        for (let i = 0; i < bp.length; i++) {
            const p = bp[i];
            const matchedMat = (usedMaterialIds || []).find(id => p.accepts && p.accepts.includes(id)) || p.defaultItem;
            const matMult = this.getMaterialQualityMult(matchedMat);
            const maxD = Math.max(10, Math.round(p.maxDur * tierMult * matMult));
            itemSlot.parts[p.key] = {
                key: p.key,
                label: p.label,
                role: p.role,
                essential: p.essential !== false,
                materialId: matchedMat,
                durability: maxD,
                maxDurability: maxD,
                maxRepairRatio: 1.0,
                quality: ITEMS[matchedMat]?.quality || qualityReport?.tier?.id || 'common',
                isBroken: false
            };
        }
        itemSlot.quality = qualityReport?.tier?.id || 'common';
        itemSlot.qualityLabel = qualityReport?.tier?.label || 'Thường';
        itemSlot.repairCount = 0;
        this.syncDerivedStats(itemSlot);
    },

    /** Gets role-specific state object for a part (Sharp/Dull, Good/Cracked, Tight/Loosened, Broken). */
    getPartState(part) {
        const cfg = this.getConfig();
        const table = (cfg && cfg.roleStates && cfg.roleStates[part.role])
            ? cfg.roleStates[part.role]
            : (cfg ? cfg.overallStates : []);
        const ratio = part.maxDurability > 0 ? (part.durability / part.maxDurability) : 0;
        if (part.durability <= 0 || part.isBroken) {
            return table[table.length - 1] || { id: 'broken', label: 'Hỏng', color: '#ef4444' };
        }
        for (let i = 0; i < table.length; i++) {
            if (ratio >= table[i].minRatio) return table[i];
        }
        return table[table.length - 1];
    },

    /** Computes overall tool durability, Broken flag, and efficiency multiplier purely from parts. */
    syncDerivedStats(itemSlot) {
        if (!itemSlot || !itemSlot.parts) return null;
        const cfg = this.getConfig();
        const parts = Object.values(itemSlot.parts);
        let sumCur = 0;
        let sumMax = 0;
        let essentialBroken = false;
        let minRatio = 1.0;
        let secondaryPenalty = 1.0;

        for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            p.durability = Math.max(0, Math.min(p.maxDurability, p.durability));
            p.isBroken = p.durability <= 0;
            const r = p.maxDurability > 0 ? (p.durability / p.maxDurability) : 0;
            sumCur += p.durability;
            sumMax += p.maxDurability;
            if (p.essential) {
                if (p.isBroken) essentialBroken = true;
                if (r < minRatio) minRatio = r;
            } else if (p.isBroken) {
                secondaryPenalty *= 0.72; // Bộ phận phụ (dây quấn phụ) đứt -> giảm hiệu suất
            }
        }

        const overallRatio = essentialBroken ? 0 : (sumMax > 0 ? (sumCur / sumMax) : 0);
        // Overall condition uses weighted blend of average and weakest essential part
        const effectiveRatio = essentialBroken ? 0 : Math.min(overallRatio, minRatio * 0.6 + overallRatio * 0.4);

        const states = cfg ? cfg.overallStates : [{ id: 'excellent', label: 'Tuyệt hảo', minRatio: 0, effMult: 1, color: '#4ade80' }];
        let state = states[states.length - 1];
        if (!essentialBroken) {
            for (let i = 0; i < states.length; i++) {
                if (effectiveRatio >= states[i].minRatio) {
                    state = states[i];
                    break;
                }
            }
        }

        itemSlot.durability = Math.round(sumCur);
        itemSlot.maxDurability = Math.round(sumMax);
        itemSlot.isBroken = essentialBroken;
        itemSlot.conditionId = state.id;
        itemSlot.conditionLabel = state.label;
        itemSlot.efficiencyMult = essentialBroken ? 0 : Math.round(state.effMult * secondaryPenalty * 100) / 100;

        return {
            parts,
            overallRatio,
            effectiveRatio,
            state,
            isBroken: essentialBroken,
            efficiencyMult: itemSlot.efficiencyMult,
            brokenParts: parts.filter(p => p.isBroken),
            needsMaintenance: parts.some(p => !p.isBroken && (p.durability / p.maxDurability) < 0.75)
        };
    },

    /**
     * Unified wear formula:
     *   wearAmount = baseWear * actionMultiplier * materialMultiplier * conditionMultiplier
     * Distributes wear across constituent parts and transitions to Broken without deleting the tool.
     */
    applyWear(itemSlot, baseWear = 1, actionType = 'gather', targetHardness = 1.0, game = null) {
        if (!itemSlot || !this.isMaintainableTool(itemSlot) || baseWear <= 0) return null;
        this.ensureToolParts(itemSlot);
        const cfg = this.getConfig();
        const actCfg = (cfg && cfg.actionWear && cfg.actionWear[actionType])
            ? cfg.actionWear[actionType]
            : { actionMult: 1.0, roles: { blade: 1.0, handle: 0.45, binding: 0.35 } };

        const wasBroken = itemSlot.isBroken;
        const newlyBrokenLabels = [];
        const parts = Object.values(itemSlot.parts);

        for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            if (p.isBroken) continue;
            const roleWeight = actCfg.roles[p.role] ?? 0.5;
            if (roleWeight <= 0) continue;

            const ratio = p.maxDurability > 0 ? (p.durability / p.maxDurability) : 0;
            const conditionMult = ratio < 0.15 ? 1.30 : (ratio < 0.40 ? 1.15 : 1.0);
            const matDef = typeof ITEMS !== 'undefined' ? ITEMS[p.materialId] : null;
            const matResist = matDef && typeof matDef.hardness === 'number' ? Math.max(0.75, 1.35 - matDef.hardness * 0.5) : 1.0;
            const wearAmount = baseWear * actCfg.actionMult * roleWeight * targetHardness * matResist * conditionMult;

            p.durability = Math.max(0, p.durability - wearAmount);
            if (p.durability <= 0) {
                p.durability = 0;
                p.isBroken = true;
                newlyBrokenLabels.push(p.label);
            }
        }

        const summary = this.syncDerivedStats(itemSlot);

        // Chỉ thông báo ngắn khi có bộ phận mới bị hỏng hoặc công cụ ngừng hoạt động (không spam)
        if (newlyBrokenLabels.length > 0 && game) {
            if (typeof soundEngine !== 'undefined' && soundEngine.playBreak) soundEngine.playBreak();
            const def = ITEMS[itemSlot.id];
            const msg = (!wasBroken && summary.isBroken)
                ? `${def?.name || itemSlot.id} hỏng (${newlyBrokenLabels[0]})! Cần sửa/thay bộ phận.`
                : `${newlyBrokenLabels[0]} đã bị hỏng!`;
            game.addFloatingText?.(game.player.x, game.player.y - 24, msg, '#ff7675', 11);
        }

        return summary;
    },

    /** Passive environmental decay for organic bindings when soaked in heavy rain/water. */
    applyWetnessDecay(player, wetness, dt) {
        if (!player || wetness < 0.65 || dt <= 0) return;
        const cfg = this.getConfig();
        const rate = (cfg?.wetBindingDecayPerSec || 0.06) * (wetness - 0.5) * dt;
        const slots = [...(player.hotbar || []), ...(player.inventory || [])];
        for (let i = 0; i < slots.length; i++) {
            const s = slots[i];
            if (!s || !s.parts) continue;
            let touched = false;
            for (const p of Object.values(s.parts)) {
                if (p.role === 'binding' && !p.isBroken && p.durability > p.maxDurability * 0.15) {
                    p.durability = Math.max(p.maxDurability * 0.15, p.durability - rate);
                    touched = true;
                }
            }
            if (touched) this.syncDerivedStats(s);
        }
    },

    /** Maintenance: restores a worn (non-broken) part up to its current maxRepairRatio cap. */
    maintainPart(game, itemSlot, partKey, materialId) {
        if (!game || !itemSlot || !itemSlot.parts || !itemSlot.parts[partKey]) {
            return { ok: false, reason: 'Bộ phận không tồn tại.' };
        }
        const p = itemSlot.parts[partKey];
        if (p.isBroken || p.durability <= 0) {
            return { ok: false, reason: 'Bộ phận đã hỏng hoàn toàn! Phải thay bộ phận mới.' };
        }
        const bp = (this.getBlueprint(itemSlot.id) || []).find(b => b.key === partKey);
        if (!bp || !bp.maintainWith || !bp.maintainWith.includes(materialId)) {
            return { ok: false, reason: 'Vật liệu không phù hợp để bảo trì bộ phận này.' };
        }
        if (game.inventoryManager.getItemCount(materialId) < 1) {
            return { ok: false, reason: `Thiếu ${ITEMS[materialId]?.name || materialId}.` };
        }

        const capRatio = typeof p.maxRepairRatio === 'number' ? p.maxRepairRatio : 1.0;
        const capDur = Math.round(p.maxDurability * capRatio);
        if (p.durability >= capDur - 1) {
            return { ok: false, reason: 'Bộ phận đã đạt giới hạn bảo trì tối đa hiện tại.' };
        }

        game.inventoryManager.removeItem(materialId, 1);
        const cfg = this.getConfig();
        const matBonus = this.getMaterialQualityMult(materialId);
        const restore = Math.round(p.maxDurability * 0.38 * matBonus);
        p.durability = Math.min(capDur, p.durability + restore);
        p.maxRepairRatio = Math.max(cfg?.minRepairCap || 0.65, capRatio - (cfg?.maxRepairCapDecayPerRepair || 0.04));
        itemSlot.repairCount = (itemSlot.repairCount || 0) + 1;

        this.syncDerivedStats(itemSlot);
        if (typeof soundEngine !== 'undefined' && soundEngine.playCraft) soundEngine.playCraft();
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();

        const qualLabel = matBonus >= 1.15 ? 'Bảo trì Tốt' : 'Bảo trì Chuẩn';
        return { ok: true, message: `${qualLabel}: ${p.label} phục hồi lên ${Math.round(p.durability)}/${p.maxDurability} (Giới hạn sau: ${Math.round(p.maxRepairRatio * 100)}%).` };
    },

    /** Replaces a damaged or broken part in-place with a new component (no tool duplication). */
    replacePart(game, itemSlot, partKey, replacementItemId) {
        if (!game || !itemSlot || !itemSlot.parts || !itemSlot.parts[partKey]) {
            return { ok: false, reason: 'Bộ phận không tồn tại.' };
        }
        const bp = (this.getBlueprint(itemSlot.id) || []).find(b => b.key === partKey);
        if (!bp || !bp.accepts || !bp.accepts.includes(replacementItemId)) {
            return { ok: false, reason: 'Bộ phận thay thế không tương thích.' };
        }
        if (game.inventoryManager.getItemCount(replacementItemId) < 1) {
            return { ok: false, reason: `Thiếu ${ITEMS[replacementItemId]?.name || replacementItemId}.` };
        }

        const oldPart = itemSlot.parts[partKey];
        const oldMatId = oldPart.materialId;
        const salvageOld = !oldPart.isBroken && oldPart.role !== 'binding' && (oldPart.durability / oldPart.maxDurability) >= 0.45 && ITEMS[oldMatId];

        game.inventoryManager.removeItem(replacementItemId, 1);

        const matMult = this.getMaterialQualityMult(replacementItemId);
        const newMax = Math.max(10, Math.round(bp.maxDur * matMult));
        itemSlot.parts[partKey] = {
            key: bp.key,
            label: bp.label,
            role: bp.role,
            essential: bp.essential !== false,
            materialId: replacementItemId,
            durability: newMax,
            maxDurability: newMax,
            maxRepairRatio: 1.0,
            quality: ITEMS[replacementItemId]?.quality || (matMult >= 1.15 ? 'good' : 'common'),
            isBroken: false
        };
        itemSlot.repairCount = (itemSlot.repairCount || 0) + 1;
        this.syncDerivedStats(itemSlot);

        let salvageMsg = '';
        if (salvageOld) {
            const left = game.inventoryManager.addItem(oldMatId, 1, { ignoreWeight: true });
            if (left === 0) salvageMsg = ` (Thu hồi lại ${ITEMS[oldMatId].name} cũ)`;
        }

        if (typeof soundEngine !== 'undefined' && soundEngine.playCraft) soundEngine.playCraft();
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();

        return { ok: true, message: `Đã thay ${bp.label} bằng ${ITEMS[replacementItemId]?.name || replacementItemId} (${newMax}/${newMax})!${salvageMsg}` };
    },

    /** Disassembles a tool into its salvageable non-broken parts (zero duplication, accurate weight). */
    disassembleTool(game, zone, index) {
        if (!game || !game.player) return { ok: false, reason: 'Không tìm thấy công cụ.' };
        const arr = zone === 'hotbar' ? game.player.hotbar : game.player.inventory;
        const slot = arr && arr[index];
        if (!slot || !this.isMaintainableTool(slot)) return { ok: false, reason: 'Ô này không phải công cụ có thể tháo rời.' };
        this.ensureToolParts(slot);

        const parts = Object.values(slot.parts);
        if (parts.length <= 1) return { ok: false, reason: 'Công cụ đơn khối không thể tháo rời thêm.' };

        // Remove tool FIRST so weight & inventory count stay exact (never duplicate!)
        arr[index] = null;

        const recovered = [];
        for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            if (p.isBroken || p.durability <= 0) continue;
            // Dây buộc chỉ thu hồi được nếu còn >= 50% độ bền
            if (p.role === 'binding' && (p.durability / p.maxDurability) < 0.50) continue;
            if (!ITEMS[p.materialId]) continue;

            game.inventoryManager.addItem(p.materialId, 1, { ignoreWeight: true });
            recovered.push(ITEMS[p.materialId].name);
        }

        if (typeof soundEngine !== 'undefined' && soundEngine.playBreak) soundEngine.playBreak();
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();

        return {
            ok: true,
            message: recovered.length > 0
                ? `Đã tháo rời công cụ! Thu hồi: ${recovered.join(', ')}.`
                : 'Đã tháo rời công cụ (các bộ phận đều đã quá hỏng để tái sử dụng).'
        };
    },

    /** Migrates older saves cleanly so all existing tools gain component durability data. */
    migratePlayerTools(player) {
        if (!player) return;
        const all = [...(player.hotbar || []), ...(player.inventory || [])];
        for (let i = 0; i < all.length; i++) {
            if (all[i] && this.isMaintainableTool(all[i])) {
                this.ensureToolParts(all[i]);
            }
        }
        if (player.offhandItem && this.isMaintainableTool(player.offhandItem)) {
            this.ensureToolParts(player.offhandItem);
        }
    }
};

window.ToolMaintenance = ToolMaintenance;
