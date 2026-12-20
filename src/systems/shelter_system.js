/**
 * Island Adventure - Shelter Construction, Protection, Maintenance & Upgrade System
 * -------------------------------------------------------------------------------
 * Data-driven shelter engine supporting Lean-to, A-Frame, and Small Wooden Hut:
 *  - Component-level durability & environmental wear (rain, wind, humidity)
 *  - Cached environmental protection (rain, wind, temperature stabilization)
 *  - In-place component repair, replacement (e.g. leaf roof -> thatch roof), and tier upgrades
 *  - Full persistence via world.modifiedTiles
 */

const ShelterSystem = {
    getConfig() {
        return typeof SURVIVAL_CONFIG !== 'undefined' ? SURVIVAL_CONFIG.shelters : null;
    },

    getBlueprint(shelterId) {
        const cfg = this.getConfig();
        return (cfg && cfg.blueprints && cfg.blueprints[shelterId]) ? cfg.blueprints[shelterId] : null;
    },

    /** Creates initialized shelter data when built from CraftingWorkspace or restored. */
    createShelterState(shelterId, usedMaterials = [], qualityTier = null, stage = 'finished') {
        const bp = this.getBlueprint(shelterId);
        if (!bp) return null;
        const qualMult = qualityTier?.durabilityMult || 1.0;
        const parts = {};

        for (let i = 0; i < bp.parts.length; i++) {
            const p = bp.parts[i];
            const matId = usedMaterials.find(id => p.accepts.includes(id)) || p.defaultItem;
            const matMult = this.getMaterialResistanceMult(matId);
            const maxD = Math.max(20, Math.round(p.maxDur * qualMult * matMult));
            parts[p.key] = {
                key: p.key,
                label: p.label,
                role: p.role,
                materialId: matId,
                durability: maxD,
                maxDurability: maxD,
                isBroken: false
            };
        }

        const state = {
            shelterId,
            stage,
            parts,
            quality: qualityTier?.id || 'common',
            qualityLabel: qualityTier?.label || 'Thường',
            protection: { rain: 0, wind: 0, temp: 0, overall: 0 }
        };
        this.recomputeProtection(state);
        return state;
    },

    getMaterialResistanceMult(itemId) {
        if (itemId === 'thatch_panel') return 1.25;
        if (itemId === 'braided_vine_cord') return 1.22;
        if (itemId === 'wooden_frame' || itemId === 'wall_wood') return 1.20;
        if (itemId === 'dry_wood' || itemId === 'floor_wood') return 1.15;
        return 1.0;
    },

    /** Recomputes rain/wind/temp protection ONLY when structure changes or durability drops. */
    recomputeProtection(obj) {
        if (!obj || !obj.shelterId) return { rain: 0, wind: 0, temp: 0, overall: 0 };
        const bp = this.getBlueprint(obj.shelterId);
        if (!bp) return { rain: 0, wind: 0, temp: 0, overall: 0 };

        const stageFactor = obj.stage === 'finished' ? 1.0
            : (obj.stage === 'roofing' ? 0.65
                : (obj.stage === 'assembly' ? 0.40 : (obj.stage === 'frame' ? 0.18 : 0.05)));

        const parts = obj.parts || {};
        const ratioOf = (role) => {
            const list = Object.values(parts).filter(p => p.role === role);
            if (list.length === 0) return 1.0;
            let sum = 0;
            for (let i = 0; i < list.length; i++) {
                const p = list[i];
                const r = p.maxDurability > 0 ? Math.max(0, p.durability / p.maxDurability) : 0;
                const matBonus = p.materialId === 'thatch_panel' ? 1.12 : (p.materialId === 'wall_wood' ? 1.10 : 1.0);
                sum += Math.min(1.15, r * matBonus);
            }
            return sum / list.length;
        };

        const roofR = ratioOf('roof');
        const wallR = ratioOf('wall');
        const frameR = Math.min(ratioOf('frame'), ratioOf('binding'));
        const structuralScale = Math.max(0.15, 0.35 + 0.65 * frameR);

        const rain = Math.min(0.98, bp.baseProtection.rain * roofR * structuralScale * stageFactor);
        const wind = Math.min(0.95, bp.baseProtection.wind * wallR * structuralScale * stageFactor);
        const temp = Math.min(0.92, bp.baseProtection.temp * ((roofR + wallR) * 0.5) * structuralScale * stageFactor);
        const overall = Math.min(0.95, (rain * 0.45 + wind * 0.30 + temp * 0.25));

        obj.protection = {
            rain: Math.round(rain * 100) / 100,
            wind: Math.round(wind * 100) / 100,
            temp: Math.round(temp * 100) / 100,
            overall: Math.round(overall * 100) / 100
        };
        return obj.protection;
    },

    /** Periodic environmental wear on loaded shelters during storms/rain/wind (~2 Hz). */
    updateEnvironmentalWear(game, dt) {
        const world = game?.world;
        const ts = game?.temperatureSystem;
        if (!world || !world.activeChunks || !ts) return;

        const wId = ts.weatherId || 'sunny';
        const isStorm = wId === 'heavy_rain' || wId === 'blizzard';
        const isRain = wId === 'rain' || isStorm;
        const isWindy = wId === 'wind' || isStorm || (ts.windSpeed || 0) >= 0.65;
        if (!isRain && !isWindy) return;

        const baseRate = isStorm ? 0.14 : (isRain ? 0.06 : 0.04);

        for (const chunkKey of world.activeChunks) {
            const chunk = world.chunks.get(chunkKey);
            if (!chunk || !Array.isArray(chunk.objects)) continue;
            for (let i = 0; i < chunk.objects.length; i++) {
                const obj = chunk.objects[i];
                if (!obj || obj.type !== 'shelter' || !obj.parts) continue;
                let changed = false;
                for (const p of Object.values(obj.parts)) {
                    if (p.isBroken) continue;
                    let roleFactor = 0.2;
                    if (p.role === 'roof' && isRain) roleFactor = 1.0;
                    else if (p.role === 'binding' && (isRain || isWindy)) roleFactor = 0.75;
                    else if (p.role === 'wall' && isWindy) roleFactor = 0.65;
                    else if (p.role === 'frame' && isStorm) roleFactor = 0.45;
                    else continue;

                    const resist = this.getMaterialResistanceMult(p.materialId);
                    const prevPct = Math.floor((p.durability / p.maxDurability) * 20);
                    p.durability = Math.max(0, p.durability - (baseRate * roleFactor * dt) / resist);
                    p.isBroken = p.durability <= 0;
                    const nextPct = Math.floor((p.durability / p.maxDurability) * 20);
                    if (nextPct !== prevPct || p.isBroken) changed = true;
                }
                if (changed) {
                    this.recomputeProtection(obj);
                    this.syncShelterToModifiedTile(world, obj);
                }
            }
        }
    },

    /** Persists shelter state (shelterId, stage, parts, protection, quality) in world.modifiedTiles. */
    syncShelterToModifiedTile(world, obj) {
        if (!world || !obj || obj.wx === undefined || obj.wy === undefined) return;
        const key = world.getTileKey(obj.wx, obj.wy);
        const mod = world.modifiedTiles.get(key) || {
            placeCategory: 'shelter',
            itemId: obj.shelterId || 'shelter_leanto',
            solid: false
        };
        mod.shelterId = obj.shelterId;
        mod.stage = obj.stage || 'finished';
        mod.parts = obj.parts ? JSON.parse(JSON.stringify(obj.parts)) : null;
        mod.protection = obj.protection ? { ...obj.protection } : null;
        mod.quality = obj.quality || 'common';
        mod.qualityLabel = obj.qualityLabel || 'Thường';
        mod.spanW = obj.spanW || 2;
        mod.spanH = obj.spanH || 2;
        world.modifiedTiles.set(key, mod);
    },

    /** Repairs or replaces a single shelter component without demolishing the shelter. */
    replaceOrRepairPart(game, obj, partKey, materialId) {
        if (!game || !obj || !obj.parts || !obj.parts[partKey]) return { ok: false, reason: 'Cấu kiện không tồn tại.' };
        const bp = this.getBlueprint(obj.shelterId);
        const pDef = bp?.parts.find(b => b.key === partKey);
        if (!pDef || !pDef.accepts.includes(materialId)) return { ok: false, reason: 'Vật liệu không tương thích cấu kiện này.' };
        if (game.inventoryManager.getItemCount(materialId) < 1) {
            return { ok: false, reason: `Thiếu ${ITEMS[materialId]?.name || materialId}.` };
        }

        const p = obj.parts[partKey];
        const isSwap = p.materialId !== materialId || p.isBroken;
        game.inventoryManager.removeItem(materialId, 1);

        const matMult = this.getMaterialResistanceMult(materialId);
        const newMax = Math.max(20, Math.round(pDef.maxDur * matMult));
        p.materialId = materialId;
        p.maxDurability = newMax;
        p.durability = isSwap ? newMax : Math.min(newMax, Math.round(p.durability + newMax * 0.65));
        p.isBroken = false;

        this.recomputeProtection(obj);
        this.syncShelterToModifiedTile(game.world, obj);
        if (typeof soundEngine !== 'undefined' && soundEngine.playCraft) soundEngine.playCraft();
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();

        return {
            ok: true,
            message: `${isSwap ? 'Đã thay/nâng cấp' : 'Đã sửa'} ${p.label} bằng ${ITEMS[materialId]?.name || materialId}!`
        };
    },

    /** Upgrades a shelter in-place (Lean-to -> A-Frame -> Small Wooden Hut), reusing existing structure. */
    upgradeShelter(game, obj) {
        if (!game || !obj || !obj.shelterId) return { ok: false, reason: 'Công trình không hợp lệ.' };
        const bp = this.getBlueprint(obj.shelterId);
        if (!bp || !bp.upgradeTo) return { ok: false, reason: 'Công trình đã đạt cấp tối đa.' };
        const nextBp = this.getBlueprint(bp.upgradeTo);
        if (!nextBp) return { ok: false, reason: 'Không tìm thấy bản thiết kế nâng cấp.' };

        const reqs = bp.upgradeInputs || [];
        for (let i = 0; i < reqs.length; i++) {
            if (game.inventoryManager.getItemCount(reqs[i].id) < reqs[i].count) {
                return { ok: false, reason: `Thiếu ${ITEMS[reqs[i].id]?.name || reqs[i].id} (cần ${reqs[i].count}).` };
            }
        }
        for (let i = 0; i < reqs.length; i++) {
            game.inventoryManager.removeItem(reqs[i].id, reqs[i].count);
        }

        // Reuse existing intact parts where keys overlap, and add new upgraded parts!
        const oldParts = obj.parts || {};
        const newParts = {};
        for (let i = 0; i < nextBp.parts.length; i++) {
            const pDef = nextBp.parts[i];
            if (oldParts[pDef.key] && !oldParts[pDef.key].isBroken) {
                const kept = { ...oldParts[pDef.key] };
                kept.label = pDef.label;
                kept.maxDurability = Math.max(kept.maxDurability, pDef.maxDur);
                kept.durability = Math.min(kept.maxDurability, Math.round(kept.durability + pDef.maxDur * 0.35));
                newParts[pDef.key] = kept;
            } else {
                const matId = pDef.defaultItem;
                const maxD = Math.round(pDef.maxDur * this.getMaterialResistanceMult(matId));
                newParts[pDef.key] = {
                    key: pDef.key,
                    label: pDef.label,
                    role: pDef.role,
                    materialId: matId,
                    durability: maxD,
                    maxDurability: maxD,
                    isBroken: false
                };
            }
        }

        obj.shelterId = nextBp.id;
        obj.stage = 'finished';
        obj.parts = newParts;
        obj.spanW = nextBp.size.w;
        obj.spanH = nextBp.size.h;
        this.recomputeProtection(obj);
        this.syncShelterToModifiedTile(game.world, obj);

        if (typeof soundEngine !== 'undefined' && soundEngine.playLevelUp) soundEngine.playLevelUp();
        game.addFloatingText?.(obj.wx * TILE_SIZE + 16, obj.wy * TILE_SIZE - 8, `Đã nâng cấp lên ${nextBp.name}!`, '#4ade80', 12);
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();

        return { ok: true, message: `Nâng cấp thành công lên ${nextBp.name}!` };
    }
};

window.ShelterSystem = ShelterSystem;
