/**
 * Island Adventure - Survival Realism Simulation Engine
 * -----------------------------------------------------
 * Handles:
 *  1. Organic Material Drying (ground bundles vs. Drying Rack efficiency, weather/temp/humidity/sun)
 *  2. Fuel Flammability & Moisture Calculations
 *  3. Campfire Lit/Unlit State, Fuel Burning, Heat Output & Extinguishing
 *  4. Fire-Starting Skill (fire_starting) & Ignition Probability (5% base)
 */

const SurvivalRealism = {
    _acc: 0,

    getConfig() {
        return typeof SURVIVAL_CONFIG !== 'undefined' ? SURVIVAL_CONFIG : null;
    },

    getDryingProfileForItem(itemId) {
        const cfg = this.getConfig();
        if (!cfg || !itemId) return null;
        for (const key of Object.keys(cfg.dryingProfiles)) {
            const p = cfg.dryingProfiles[key];
            if (p.freshItemId === itemId) return p;
        }
        return null;
    },

    getFuelProperties(itemId) {
        const cfg = this.getConfig();
        if (!cfg || !itemId) return null;
        return cfg.fuelProperties[itemId] || null;
    },

    /** Computes effective fuel stats accounting for moisture [0..100]. */
    calcEffectiveFuel(itemId, moistureOverride = null) {
        const fp = this.getFuelProperties(itemId);
        if (!fp) return null;
        const def = typeof ITEMS !== 'undefined' ? ITEMS[itemId] : null;
        const moisture = moistureOverride !== null
            ? Math.max(0, Math.min(100, moistureOverride))
            : (def && typeof def.moisture === 'number' ? def.moisture : 15);
        const mFrac = moisture / 100;
        const penalty = Math.max(0.10, 1 - mFrac * fp.moistureSensitivity * 0.85);
        return {
            flammability: fp.flammability * penalty,
            ignitionSuitability: fp.ignitionSuitability * penalty,
            burnDuration: Math.max(2, fp.burnDuration * (0.55 + 0.45 * penalty)),
            heatOutput: fp.heatOutput * (0.60 + 0.40 * penalty),
            moisture
        };
    },

    /** Computes environmental drying speed multiplier at world position (wxPx, wyPx). */
    calcEnvDryingMultiplier(game, wxPx, wyPx, isRack = false) {
        const ts = game?.temperatureSystem;
        if (!ts) return 1.0;

        const wId = ts.weatherId || 'sunny';
        const isRaining = wId === 'drizzle' || wId === 'rain' || wId === 'heavy_rain'
            || wId === 'storm' || wId === 'hailstorm' || wId === 'blizzard' || wId === 'acid_rain';

        const zEval = ts.evaluateThermalZones ? ts.evaluateThermalZones(wxPx, wyPx, null) : { shelter: 0, dryingRate: 0 };
        const sheltered = zEval.shelter >= 0.25;

        // Rain strongly halts/reverses ground drying; racks shed moisture slightly better
        if (isRaining && !sheltered) {
            return isRack ? -0.15 : -0.35;
        }

        const temp = ts.ambientTemp ?? 23;
        const hum = ts.humidity ?? 0.5;
        const sun = ts.sunIntensity ?? 0.5;

        const tempMult = Math.max(0.25, Math.min(2.0, (temp + 5) / 25));
        const humMult = Math.max(0.30, 1.35 - hum * 0.85);
        const sunMult = 0.70 + sun * 0.65;
        const fireBonus = 1 + (zEval.dryingRate || 0) * 3.0;

        return tempMult * humMult * sunMult * fireBonus;
    },

    /** Periodic simulation update called from Game.update(dt) (~2 Hz). */
    update(game, dt) {
        const cfg = this.getConfig();
        if (!cfg || !game?.world) return;

        this._acc += Math.max(0, Math.min(0.1, dt || 0));
        const step = cfg.sim.updateInterval || 0.5;
        if (this._acc < step) return;
        const simDt = this._acc;
        this._acc = 0;

        this._updateGroundDrying(game, simDt);
        this._updateWorldStations(game, simDt);
        this._updateVineRegrowth(game, simDt);
        this._updateBerryRegrowth(game, simDt);
        if (typeof ToolMaintenance !== 'undefined' && game.temperatureSystem && game.player) {
            ToolMaintenance.applyWetnessDecay(game.player, game.temperatureSystem.wetness || 0, simDt);
        }
        if (typeof ShelterSystem !== 'undefined' && ShelterSystem.updateEnvironmentalWear) {
            ShelterSystem.updateEnvironmentalWear(game, simDt);
        }
    },

    /** Updates regrowth timers for harvested bottom cliff vine segments. */
    _updateVineRegrowth(game, dt) {
        const world = game?.world;
        const vCfg = this.getConfig()?.vine;
        if (!world || !world.vineStates || world.vineStates.size === 0 || !vCfg) return;

        const ts = game.temperatureSystem;
        const wId = ts ? (ts.weatherId || 'sunny') : 'sunny';
        const ambientTemp = ts && typeof ts.ambientTemp === 'number' ? ts.ambientTemp : 22;
        const blockedWeathers = vCfg.blockedWeathers || ['blizzard'];
        const envSuitable = !blockedWeathers.includes(wId) && ambientTemp >= (vCfg.minRegrowthTemp ?? 2);
        if (!envSuitable) return; // Tạm dừng tái sinh khi thời tiết quá khắc nghiệt

        const toRestore = [];
        for (const [key, st] of world.vineStates.entries()) {
            if (!st || (st.harvestedCount || 0) <= 0) continue;
            // Kiểm tra ô chân vách nơi đốt dưới cùng sẽ mọc lại có bị vật thể rắn chiếm chỗ không
            const landX = st.wx + (st.dx || 0);
            const landY = st.wy + (st.dy || 1);
            const blockingObj = world.getObjectAt ? world.getObjectAt(landX, landY) : null;
            if (blockingObj && blockingObj.solid) continue; // Trì hoãn nếu bị cản

            st.regrowthTimer = Math.max(0, (st.regrowthTimer || 0) - dt);
            if (st.regrowthTimer <= 0) {
                st.harvestedCount = 0;
                st.regrowthTimer = 0;
                toRestore.push(key);
            }
        }
        for (let i = 0; i < toRestore.length; i++) {
            world.vineStates.delete(toRestore[i]);
        }
    },

    /** Returns internal Berry Bush state ('Ripe' | 'Harvested' | 'Regrowing') without touching visuals. */
    getBerryBushState(world, wx, wy) {
        if (!world || !world.berryStates) return 'Ripe';
        const st = world.berryStates.get(world.getTileKey(wx, wy));
        return st && st.state ? st.state : 'Ripe';
    },

    /** Harvests a Ripe Berry Bush into inventory and transitions state: Ripe -> Harvested -> Regrowing -> Ripe. */
    harvestBerryBush(game, obj) {
        if (!game || !game.world || !obj || obj.type !== 'berry_bush') return false;
        const world = game.world;
        if (!world.berryStates) world.berryStates = new Map();
        const key = world.getTileKey(obj.wx, obj.wy);
        const curState = this.getBerryBushState(world, obj.wx, obj.wy);

        if (curState !== 'Ripe') {
            game.addFloatingText?.(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE - 10, 'Quả chưa mọc lại', '#cbd5e1', 11);
            return true;
        }

        const cfg = this.getConfig()?.berryBush || { itemId: 'berry', minYield: 2, maxYield: 3, harvestedCooldownSec: 5, regrowDurationSec: 75 };
        const minY = Math.max(1, cfg.minYield || 2);
        const maxY = Math.max(minY, cfg.maxYield || 3);
        const yieldCount = minY + Math.floor(Math.random() * (maxY - minY + 1));

        if (game.inventoryManager && typeof game.inventoryManager.canAddWeight === 'function') {
            const fit = game.inventoryManager.canAddWeight(cfg.itemId, yieldCount);
            if (fit.maxFit <= 0) {
                game.addFloatingText?.(game.player.x, game.player.y - 18, 'Quá tải! Không thể thu hoạch thêm', '#f87171', 11);
                return true;
            }
        }

        const leftover = game.inventoryManager.addItem(cfg.itemId, yieldCount);
        const picked = yieldCount - leftover;
        if (leftover > 0 && world.dropItem) {
            world.dropItem(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE + 8, cfg.itemId, leftover, 0.25, 0, 0, { placed: true });
        }

        world.berryStates.set(key, {
            state: 'Harvested',
            harvestedTimer: cfg.harvestedCooldownSec || 5,
            regrowTimer: cfg.regrowDurationSec || 75
        });

        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        if (game.player && game.player.triggerPickupAnim) game.player.triggerPickupAnim();
        const itemName = ITEMS[cfg.itemId]?.name || 'Quả mọng';
        game.addFloatingText?.(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE - 10, `+${picked} ${itemName}`, '#7bed9f', 11);
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        return true;
    },

    /** Periodic tick transitioning Berry Bush states: Harvested -> Regrowing -> Ripe. */
    _updateBerryRegrowth(game, dt) {
        const world = game?.world;
        if (!world || !world.berryStates || world.berryStates.size === 0) return;

        const readyKeys = [];
        for (const [key, st] of world.berryStates.entries()) {
            if (!st || st.state === 'Ripe') {
                readyKeys.push(key);
                continue;
            }
            if (st.state === 'Harvested') {
                st.harvestedTimer = Math.max(0, (st.harvestedTimer || 0) - dt);
                if (st.harvestedTimer <= 0) {
                    st.state = 'Regrowing';
                }
            } else if (st.state === 'Regrowing') {
                st.regrowTimer = Math.max(0, (st.regrowTimer || 0) - dt);
                if (st.regrowTimer <= 0) {
                    st.state = 'Ripe';
                    readyKeys.push(key);
                }
            }
        }
        for (let i = 0; i < readyKeys.length; i++) {
            world.berryStates.delete(readyKeys[i]);
        }
    },

    /** Updates drying progress of organic items placed on the ground (droppedItems). */
    _updateGroundDrying(game, dt) {
        const list = game.world.droppedItems;
        if (!Array.isArray(list) || !list.length) return;

        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (!item || !item.id) continue;
            const prof = this.getDryingProfileForItem(item.id);
            if (!prof) continue;

            const envMult = this.calcEnvDryingMultiplier(game, item.x, item.y, false);
            const rate = (prof.groundEfficiency / Math.max(1, prof.baseDuration)) * envMult;
            item.dryProgress = Math.max(0, Math.min(1, (item.dryProgress || 0) + rate * dt));

            if (item.dryProgress >= 1) {
                item.id = prof.dryItemId;
                item.dryProgress = 1;
                item.moisture = 8;
            }
        }
    },

    /** Updates active Drying Racks and Lit Campfires in loaded chunks. */
    _updateWorldStations(game, dt) {
        const world = game.world;
        const cfg = this.getConfig();
        if (!world.activeChunks) return;

        for (const chunkKey of world.activeChunks) {
            const chunk = world.chunks.get(chunkKey);
            if (!chunk || !Array.isArray(chunk.objects)) continue;

            for (let i = 0; i < chunk.objects.length; i++) {
                const obj = chunk.objects[i];
                if (!obj) continue;

                // 1. Drying Rack slot updates
                if (obj.type === 'drying_rack' && Array.isArray(obj.dryingSlots)) {
                    const wxPx = obj.wx * TILE_SIZE + 8;
                    const wyPx = obj.wy * TILE_SIZE + 8;
                    const envMult = this.calcEnvDryingMultiplier(game, wxPx, wyPx, true);
                    const rackEff = obj.dryingEfficiency || 1.0;
                    let changed = false;

                    for (let s = 0; s < obj.dryingSlots.length; s++) {
                        const slot = obj.dryingSlots[s];
                        const curId = slot ? (slot.itemId || slot.id) : null;
                        if (!slot || !curId || slot.done) continue;
                        const prof = this.getDryingProfileForItem(curId);
                        if (!prof) continue;

                        const rate = (prof.dryingRackEfficiency * rackEff / Math.max(1, prof.baseDuration)) * envMult;
                        slot.progress = Math.max(0, Math.min(1, (slot.progress || 0) + rate * dt));
                        if (slot.progress >= 1) {
                            slot.itemId = prof.dryItemId;
                            slot.id = prof.dryItemId;
                            slot.progress = 1;
                            slot.done = true;
                            changed = true;
                        }
                    }
                    if (changed) this.syncObjectToModifiedTile(world, obj);
                }

                // 2. Campfire fuel burning & extinguishing
                if (obj.type === 'campfire' && obj.lit) {
                    const burnRate = (cfg.campfire.baseBurnRatePerSec || 0.85) * (obj.burnRateMult || 1.0);
                    obj.fuel = Math.max(0, (obj.fuel || 0) - burnRate * dt);
                    const low = cfg.campfire.lowFuelThreshold || 22;
                    obj.lightRadius = obj.fuel > low ? 165 : Math.max(70, 70 + (obj.fuel / low) * 95);

                    if (obj.fuel <= 0) {
                        obj.lit = false;
                        obj.fuel = 0;
                        obj.lightRadius = 0;
                        obj.heatOutput = 0;
                        this.syncObjectToModifiedTile(world, obj);
                        game.addFloatingText?.(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE - 10, 'Lửa trại đã tắt', '#95a5a6', 10);
                    }
                }
            }
        }
    },

    /** Persists dynamic station fields (campfire lit/fuel, dryingSlots, stumpLog) into world.modifiedTiles. */
    syncObjectToModifiedTile(world, obj) {
        if (!world || !obj || obj.wx === undefined || obj.wy === undefined) return;
        const key = world.getTileKey(obj.wx, obj.wy);
        const mod = world.modifiedTiles.get(key) || {
            placeCategory: obj.type,
            tileId: obj.tileId || 0,
            solid: !!obj.solid
        };
        if (obj.type === 'campfire') {
            mod.lit = Boolean(obj.lit);
            mod.fuel = obj.fuel || 0;
            mod.heatOutput = obj.heatOutput || 1.0;
            mod.lightRadius = obj.lit ? (obj.lightRadius || 165) : 0;
            mod.unlitTileId = obj.unlitTileId || 245;
        } else if (obj.type === 'drying_rack') {
            mod.dryingSlots = Array.isArray(obj.dryingSlots) ? obj.dryingSlots.map(s => (s ? { ...s } : null)) : [];
            mod.dryingEfficiency = obj.dryingEfficiency || 1.0;
        } else if (obj.type === 'tree_stump') {
            mod.transformedType = 'tree_stump';
            mod.tileId = obj.tileId || 1071;
            mod.stumpLog = obj.stumpLog ? { ...obj.stumpLog } : null;
        }
        world.modifiedTiles.set(key, mod);
    },

    // ================== FIRE-STARTING SKILL & IGNITION ==================
    ensureFireSkill(player) {
        if (!player) return { xp: 0, level: 1 };
        if (!player.skills) player.skills = {};
        const key = this.getConfig()?.fireIgnition?.skillId || 'fire_starting';
        const raw = player.skills[key];
        if (typeof raw === 'number') {
            player.skills[key] = { xp: Math.max(0, raw), level: this.calcFireLevel(raw) };
        } else if (!raw || typeof raw !== 'object') {
            player.skills[key] = { xp: 0, level: 1 };
        } else {
            raw.xp = Number.isFinite(raw.xp) ? Math.max(0, raw.xp) : 0;
            raw.level = this.calcFireLevel(raw.xp);
        }
        return player.skills[key];
    },

    calcFireLevel(xp) {
        const th = this.getConfig()?.fireIgnition?.levelThresholds || [0, 25, 70, 140, 240, 380];
        let lvl = 1;
        for (let i = 0; i < th.length; i++) {
            if (xp >= th[i]) lvl = i + 1;
            else break;
        }
        return lvl;
    },

    getFireSkillInfo(player) {
        const fi = this.getConfig()?.fireIgnition;
        const data = this.ensureFireSkill(player);
        const th = fi?.levelThresholds || [0];
        const names = fi?.stageNames || ['Tập Sự'];
        const bonuses = fi?.levelBonuses || [0];
        const lvl = data.level;
        const stageName = names[Math.min(names.length - 1, lvl - 1)];
        return {
            level: lvl,
            xp: data.xp,
            stageName,
            label: stageName,
            curFloor: th[lvl - 1] || 0,
            nextCeil: th[lvl] ?? th[lvl - 1] ?? 0,
            nextXp: th[lvl] ?? null,
            skillBonus: bonuses[Math.min(bonuses.length - 1, lvl - 1)] || 0
        };
    },

    /**
     * Calculates realistic ignition success probability.
     * Beginner starts at 5% base, scaled by skill, material suitability, moisture, and weather/shelter.
     */
    calcIgnitionChance(player, matId, game, campfireObj = null) {
        const fi = this.getConfig()?.fireIgnition;
        if (!fi) return 0.05;

        const skill = this.getFireSkillInfo(player);
        const effFuel = this.calcEffectiveFuel(matId);
        if (!effFuel) return 0;

        // Base 5% for Lv.1 with ideal dry tinder; lower if poor/wet material
        const matFactor = Math.max(0.15, effFuel.ignitionSuitability);
        let chance = (fi.baseSuccessChance + skill.skillBonus) * matFactor;

        // Environmental weather & shelter modifier
        const ts = game?.temperatureSystem;
        if (ts) {
            const wId = ts.weatherId || 'sunny';
            const wxPx = campfireObj ? (campfireObj.wx * TILE_SIZE + 8) : (player?.x || 0);
            const wyPx = campfireObj ? (campfireObj.wy * TILE_SIZE + 8) : (player?.y || 0);
            const zEval = ts.evaluateThermalZones ? ts.evaluateThermalZones(wxPx, wyPx, null) : { shelter: 0 };
            const sheltered = zEval.shelter >= 0.25;

            if ((wId === 'rain' || wId === 'heavy_rain' || wId === 'storm' || wId === 'hailstorm' || wId === 'blizzard' || wId === 'acid_rain') && !sheltered) {
                chance *= 0.35;
            } else if ((wId === 'drizzle' || wId === 'fog') && !sheltered) {
                chance *= 0.65;
            } else if ((wId === 'wind' || wId === 'sandstorm') && !sheltered) {
                chance *= 0.72;
            } else if (sheltered) {
                chance *= 1.15;
            }
        }

        return Math.max(fi.minChance, Math.min(fi.maxChance, chance));
    },

    /** Perform one ignition attempt on an UNLIT campfire using selected dry material + 2 stones. */
    attemptCampfireIgnition(campfireObj, matId, game, opts = null) {
        const fi = this.getConfig()?.fireIgnition;
        const cCfg = this.getConfig()?.campfire;
        if (!fi || !cCfg || !campfireObj || campfireObj.lit || !game?.player || !game?.inventoryManager) {
            return { ok: false, reason: 'Lửa trại không hợp lệ.' };
        }

        const inv = game.inventoryManager;
        const preConsumed = Boolean(opts && opts.preConsumed);
        const effCheck = this.calcEffectiveFuel(matId);
        const isFlammable = Boolean(fi.acceptedIgnitionMaterials.includes(matId) || (effCheck && effCheck.flammability >= 0.45));
        if (!isFlammable) {
            return { ok: false, reason: 'Vật liệu này không dễ cháy (hãy kéo Lá khô, Cỏ khô, Vỏ cây hoặc Củi khô vào giữa vòng đá).' };
        }
        if (!preConsumed && inv.getItemCount(matId) < 1) {
            return { ok: false, reason: `Không đủ ${ITEMS[matId]?.name || matId}.` };
        }
        if (inv.getItemCount('stone') < fi.requiredStoneCount) {
            return { ok: false, reason: `Cần ${fi.requiredStoneCount} viên Đá để đánh lửa.` };
        }

        const extraBonus = (opts && typeof opts.chanceBonus === 'number') ? opts.chanceBonus : 0;
        const chance = Math.max(fi.minChance, Math.min(fi.maxChance, this.calcIgnitionChance(game.player, matId, game, campfireObj) + extraBonus));
        const roll = Math.random();

        if (roll <= chance) {
            // Success: consume 1 ignition material (unless already placed in pit), activate EXISTING campfire entity, award fire_starting XP!
            if (!preConsumed) inv.removeItem(matId, 1);
            const eff = this.calcEffectiveFuel(matId);
            const extraFuel = (opts && typeof opts.extraFuelSec === 'number') ? opts.extraFuelSec : 0;
            campfireObj.lit = true;
            campfireObj.fuel = Math.min(cCfg.maxFuel, cCfg.initialLitFuel + (eff ? eff.burnDuration : 12) + extraFuel);
            campfireObj.heatOutput = eff ? Math.max(0.85, eff.heatOutput) : 1.0;
            campfireObj.lightRadius = 165;
            this.syncObjectToModifiedTile(game.world, campfireObj);

            // Award fire_starting XP ONLY on successful ignition
            const sk = this.ensureFireSkill(game.player);
            const prevLvl = sk.level;
            sk.xp += fi.xpPerSuccess;
            sk.level = this.calcFireLevel(sk.xp);

            if (typeof soundEngine !== 'undefined' && soundEngine.playCraft) soundEngine.playCraft();
            game.addFloatingText?.(campfireObj.wx * TILE_SIZE + 8, campfireObj.wy * TILE_SIZE - 14, `🔥 Đánh lửa thành công! (+${fi.xpPerSuccess} KN)`, '#ffd166', 12);
            if (sk.level > prevLvl) {
                const info = this.getFireSkillInfo(game.player);
                if (typeof soundEngine !== 'undefined' && soundEngine.playLevelUp) soundEngine.playLevelUp();
                game.addFloatingText?.(game.player.x, game.player.y - 28, `Kỹ năng Đánh Lửa Lv.${info.level} (${info.stageName})!`, '#7bed9f', 12);
            }
            game.uiPack?.renderHotbar(game);
            game.refreshModalGrids?.();
            return {
                ok: true,
                success: true,
                chance,
                xpGain: fi.xpPerSuccess,
                leveledUp: sk.level > prevLvl,
                level: sk.level
            };
        }

        // Failure: NO XP awarded, campfire stays unlit, allow retry
        if (typeof soundEngine !== 'undefined' && soundEngine.playHit) soundEngine.playHit();
        return { ok: true, success: false, chance };
    },

    /** Adds compatible fuel to an already-lit campfire using material fuelProperties. */
    addFuelToCampfire(campfireObj, itemId, game) {
        const cCfg = this.getConfig()?.campfire;
        if (!cCfg || !campfireObj || !campfireObj.lit || !game?.inventoryManager) return { ok: false, reason: 'Lửa trại chưa cháy.' };
        const eff = this.calcEffectiveFuel(itemId);
        if (!eff || eff.flammability < 0.25) return { ok: false, reason: 'Vật liệu này quá ẩm hoặc không cháy được.' };
        if (game.inventoryManager.getItemCount(itemId) < 1) return { ok: false, reason: 'Không đủ nhiên liệu.' };

        game.inventoryManager.removeItem(itemId, 1);
        campfireObj.fuel = Math.min(cCfg.maxFuel, (campfireObj.fuel || 0) + eff.burnDuration);
        campfireObj.heatOutput = Math.max(0.5, Math.min(1.5, ((campfireObj.heatOutput || 1.0) + eff.heatOutput) * 0.5));
        campfireObj.lightRadius = 165;
        this.syncObjectToModifiedTile(game.world, campfireObj);

        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        game.addFloatingText?.(campfireObj.wx * TILE_SIZE + 8, campfireObj.wy * TILE_SIZE - 12, `+${Math.round(eff.burnDuration)}s nhiên liệu`, '#ffb74d', 11);
        game.uiPack?.renderHotbar(game);
        game.refreshModalGrids?.();
        return { ok: true, burnGain: Math.round(eff.burnDuration) };
    }
};

window.SurvivalRealism = SurvivalRealism;
