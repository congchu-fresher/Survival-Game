/**
 * Island Adventure - Advanced Material Processing Engine
 * ------------------------------------------------------
 * Shared, data-driven engine for Wood, Stone, Vine, Grass & Leaf processing.
 * Works across Tree Stump, Drying Rack, Campfire, Ground, and Crafting Workspace
 * without hardcoding per-material logic inside UI components.
 */

const MaterialProcessingEngine = {
    getConfig() {
        return typeof SURVIVAL_CONFIG !== 'undefined' ? SURVIVAL_CONFIG : null;
    },

    /** Returns unified physical properties & processing metadata for any itemId. */
    getMaterialProfile(itemId) {
        const def = typeof ITEMS !== 'undefined' ? ITEMS[itemId] : null;
        if (!def) return null;
        const fp = (typeof SurvivalRealism !== 'undefined' && SurvivalRealism.calcEffectiveFuel)
            ? SurvivalRealism.calcEffectiveFuel(itemId)
            : null;
        const dryProf = (typeof SurvivalRealism !== 'undefined' && SurvivalRealism.getDryingProfileForItem)
            ? SurvivalRealism.getDryingProfileForItem(itemId)
            : null;

        return {
            id: itemId,
            name: def.name || itemId,
            weight: typeof getItemWeight === 'function' ? getItemWeight(itemId) : (def.weight || 0.4),
            moisture: typeof def.moisture === 'number' ? def.moisture : null,
            hardness: typeof def.hardness === 'number' ? def.hardness : null,
            flexibility: typeof def.flexibility === 'number' ? def.flexibility : null,
            sharpness: typeof def.sharpness === 'number' ? def.sharpness : null,
            fractureResistance: typeof def.fractureResistance === 'number' ? def.fractureResistance : null,
            flammability: fp ? fp.flammability : (typeof def.flammability === 'number' ? def.flammability : null),
            fuelCategory: def.fuelCategory || (this.getConfig()?.fuelProperties?.[itemId]?.fuelCategory || null),
            processingState: def.processingState || def.condition || 'raw',
            craftStage: def.craftStage || 'raw_material',
            canDry: Boolean(dryProf),
            driesInto: dryProf ? dryProf.dryItemId : null,
            durability: typeof def.durability === 'number' ? def.durability : null
        };
    },

    /** Human-readable Vietnamese label for processingState. */
    getStateLabel(state) {
        const map = {
            raw: 'Thô',
            fresh: 'Tươi',
            dried: 'Đã phơi khô',
            dry: 'Khô',
            debarked: 'Đã bóc vỏ',
            split: 'Đã chẻ',
            shaped: 'Đã gia công',
            knapped: 'Đã ghè (Bán TP)',
            finished: 'Đã hoàn thiện',
            processed: 'Đã sơ chế'
        };
        return map[state] || state || 'Thô';
    },

    /** Returns all configured processes for a given station ('tree_stump' | 'workspace') and optional input itemId. */
    getProcessesForStation(stationType, inputItemId = null) {
        const list = this.getConfig()?.materialProcesses || [];
        return list.filter(p => {
            if (p.station !== stationType) return false;
            if (inputItemId && !p.accepts.includes(inputItemId)) return false;
            return true;
        });
    },

    /** Checks if player owns a required tool category or explicit tool ID. */
    findMatchingTool(inv, requiredTools) {
        if (!requiredTools || requiredTools.length === 0) return { ok: true, tool: null };
        if (!inv) return { ok: false, tool: null };
        for (let i = 0; i < requiredTools.length; i++) {
            const req = requiredTools[i];
            if (ITEMS[req] && inv.getItemCount(req) > 0) {
                return { ok: true, tool: ITEMS[req] };
            }
            // Match by toolType (e.g. 'axe', 'knife', 'pickaxe')
            for (const id of Object.keys(ITEMS)) {
                const def = ITEMS[id];
                if (def && def.toolType === req && def.craftStage !== 'knapped_component' && inv.getItemCount(id) > 0) {
                    return { ok: true, tool: def };
                }
            }
        }
        return { ok: false, tool: null };
    },

    /** Returns all dryable item IDs configured in SURVIVAL_CONFIG.dryingProfiles. */
    getDryableItemIds() {
        const profiles = this.getConfig()?.dryingProfiles || {};
        const ids = [];
        for (const key of Object.keys(profiles)) {
            const p = profiles[key];
            if (p && p.freshItemId && !ids.includes(p.freshItemId)) ids.push(p.freshItemId);
        }
        return ids;
    },

    /**
     * Executes one interactive processing strike on a Tree Stump log/wood piece.
     * Tracks progress on obj.stumpLog and outputs products cleanly into Dynamic Inventory.
     */
    performStumpStrike(game, obj, processId) {
        if (!game || !obj || !obj.stumpLog) return { ok: false, reason: 'Chưa đặt gỗ lên gốc cây.' };
        const proc = (this.getConfig()?.materialProcesses || []).find(p => p.id === processId && p.station === 'tree_stump');
        if (!proc) return { ok: false, reason: 'Công đoạn không hợp lệ.' };

        const curId = obj.stumpLog.itemId;
        if (!proc.accepts.includes(curId)) {
            return { ok: false, reason: 'Khúc gỗ hiện tại không phù hợp công đoạn này.' };
        }

        const toolCheck = this.findMatchingTool(game.inventoryManager, proc.requiredTools);
        if (!toolCheck.ok) {
            return { ok: false, reason: proc.toolHint || 'Thiếu công cụ phù hợp trong túi!' };
        }

        // Reset strike counter if switching process mid-way
        if (obj.stumpLog.activeProcessId !== processId) {
            obj.stumpLog.activeProcessId = processId;
            obj.stumpLog.strikes = 0;
        }

        // Moisture & wood hardness influence required strikes
        const prof = this.getMaterialProfile(curId);
        const moisturePenalty = (prof && prof.moisture >= 50 && proc.dryBonus) ? 1 : 0;
        const maxStrikes = Math.max(1, (proc.strikes || 2) + moisturePenalty);
        obj.stumpLog.maxStrikes = maxStrikes;
        obj.stumpLog.strikes = (obj.stumpLog.strikes || 0) + 1;

        if (typeof soundEngine !== 'undefined' && soundEngine.playChop) soundEngine.playChop();

        if (obj.stumpLog.strikes >= maxStrikes) {
            // Complete process!
            const outputs = proc.outputs || [];
            const givenSummary = [];
            for (let i = 0; i < outputs.length; i++) {
                const out = outputs[i];
                const leftover = game.inventoryManager.addItem(out.id, out.count);
                if (leftover > 0 && game.world && game.world.dropItem) {
                    game.world.dropItem(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE + 8, out.id, leftover, 0.25, 0, 0, { placed: true });
                }
                givenSummary.push(`${ITEMS[out.id]?.name || out.id} ×${out.count}`);
            }

            if (proc.transformOnStumpTo) {
                obj.stumpLog = {
                    itemId: proc.transformOnStumpTo,
                    state: proc.nextStumpState || 'debarked',
                    strikes: 0,
                    maxStrikes: 0,
                    activeProcessId: null
                };
            } else {
                obj.stumpLog = null;
            }

            if (typeof SurvivalRealism !== 'undefined') {
                SurvivalRealism.syncObjectToModifiedTile(game.world, obj);
            }
            game.uiPack?.renderHotbar(game);
            game.refreshModalGrids?.();

            return {
                ok: true,
                completed: true,
                message: `${proc.name} hoàn tất! Thu được: ${givenSummary.join(', ')}.`
            };
        }

        if (typeof SurvivalRealism !== 'undefined') {
            SurvivalRealism.syncObjectToModifiedTile(game.world, obj);
        }
        return {
            ok: true,
            completed: false,
            strikes: obj.stumpLog.strikes,
            maxStrikes,
            message: `${proc.name}... (${obj.stumpLog.strikes}/${maxStrikes})`
        };
    }
};

window.MaterialProcessingEngine = MaterialProcessingEngine;
