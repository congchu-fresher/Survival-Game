/**
 * Island Adventure - Advanced Nutrition, Malnutrition, Hygiene & Disease System
 * -----------------------------------------------------------------------------
 * Modular architecture inside one cohesive system file:
 *   - NutritionManager     : 6 nutrient groups + 10-day rolling history + gradual malnutrition & recovery
 *   - HygieneManager       : Personal, Shelter & Food hygiene tracking
 *   - DiseaseManager       : Incubation, vague clues, diagnosis, progression & multi-factor recovery
 *   - RecoveryManager      : Sleep/Rest quality & treatment care coordination
 *   - HealthNutritionSystem: Unified facade hooked into Game, Player, Save/Load & HUD (~2 Hz update)
 */

class NutritionManager {
    constructor(cfg) {
        this.cfg = cfg;
        this.reset();
    }

    reset() {
        this.dayProgressSec = 0;
        this.currentDay = this._emptyDayBucket();
        // Compact rolling history of recent days (seed 2 healthy baseline days for fair Stage 1 start)
        this.history = [
            this._baselineDayBucket(),
            this._baselineDayBucket()
        ];
        this.scores = { energy: 82, protein: 80, carbs: 82, fats: 78, vitamins: 80, minerals: 78 };
        this.subVitamins = { vitA: 78, vitB: 78, vitC: 80, vitD: 76, vitE: 76 };
        this.subMinerals = { iron: 78, calcium: 76, zinc: 76, iodine: 74, potassium: 80 };
        this.varietyCount = 3;
        this.overallScore = 80;
        this.malnutritionStage = 'none';
        this.deficiencies = [];
        this.recentFoods = []; // Last 12 eaten food IDs for monotony detection
    }

    _emptyDayBucket() {
        return {
            energy: 0, protein: 0, carbs: 0, fats: 0,
            vitamins: { vitA: 0, vitB: 0, vitC: 0, vitD: 0, vitE: 0 },
            minerals: { iron: 0, calcium: 0, zinc: 0, iodine: 0, potassium: 0 },
            categories: {}
        };
    }

    _baselineDayBucket() {
        return {
            energy: 82, protein: 38, carbs: 46, fats: 25,
            vitamins: { vitA: 12, vitB: 14, vitC: 16, vitD: 10, vitE: 10 },
            minerals: { iron: 14, calcium: 10, zinc: 12, iodine: 6, potassium: 16 },
            categories: { berries: 1, meat: 1, vegetables: 1 }
        };
    }

    /** Records a consumed food item into the current day's intake (scaled by absorption & freshness). */
    recordFoodIntake(itemId, profile, absorptionMult = 1.0, freshnessMult = 1.0) {
        if (!profile) return;
        const mult = Math.max(0.25, Math.min(1.2, absorptionMult * (0.65 + 0.35 * freshnessMult)));
        const d = this.currentDay;

        d.energy += (profile.calories || 0) * mult;
        d.protein += (profile.protein || 0) * mult;
        d.carbs += (profile.carbs || 0) * mult;
        d.fats += (profile.fats || 0) * mult;

        if (profile.vitamins) {
            for (const [k, v] of Object.entries(profile.vitamins)) {
                if (typeof d.vitamins[k] === 'number') d.vitamins[k] += v * mult;
            }
        }
        if (profile.minerals) {
            for (const [k, v] of Object.entries(profile.minerals)) {
                if (typeof d.minerals[k] === 'number') d.minerals[k] += v * mult;
            }
        }
        if (profile.category && profile.category !== 'water' && profile.category !== 'medical') {
            d.categories[profile.category] = (d.categories[profile.category] || 0) + 1;
            this.recentFoods.push(itemId);
            if (this.recentFoods.length > 12) this.recentFoods.shift();
        }
    }

    /** Advances rolling daily window & smoothly updates long-term nutrition scores. */
    update(dt, survivalDays) {
        const dayDur = this.cfg.sim.dayDurationSec || 240;
        const maxWin = this.cfg.sim.historyWindowDays || 10;

        this.dayProgressSec += dt;
        if (this.dayProgressSec >= dayDur) {
            this.dayProgressSec -= dayDur;
            this.history.push(this.currentDay);
            if (this.history.length > maxWin) this.history.shift();
            this.currentDay = this._emptyDayBucket();
        }

        // Compute target rolling scores across history + partial current day
        const dayFrac = Math.min(1, this.dayProgressSec / dayDur);
        const totalDays = Math.max(1, this.history.length + dayFrac);
        const nCfg = this.cfg.nutrients;

        let sumE = this.currentDay.energy;
        let sumP = this.currentDay.protein;
        let sumC = this.currentDay.carbs;
        let sumF = this.currentDay.fats;
        const vSums = { vitA: this.currentDay.vitamins.vitA, vitB: this.currentDay.vitamins.vitB, vitC: this.currentDay.vitamins.vitC, vitD: this.currentDay.vitamins.vitD, vitE: this.currentDay.vitamins.vitE };
        const mSums = { iron: this.currentDay.minerals.iron, calcium: this.currentDay.minerals.calcium, zinc: this.currentDay.minerals.zinc, iodine: this.currentDay.minerals.iodine, potassium: this.currentDay.minerals.potassium };
        const uniqueCats = new Set(Object.keys(this.currentDay.categories || {}));

        for (let i = 0; i < this.history.length; i++) {
            const h = this.history[i];
            sumE += h.energy || 0;
            sumP += h.protein || 0;
            sumC += h.carbs || 0;
            sumF += h.fats || 0;
            if (h.vitamins) {
                for (const k of Object.keys(vSums)) vSums[k] += h.vitamins[k] || 0;
            }
            if (h.minerals) {
                for (const k of Object.keys(mSums)) mSums[k] += h.minerals[k] || 0;
            }
            if (h.categories) {
                for (const cat of Object.keys(h.categories)) uniqueCats.add(cat);
            }
        }

        const clamp100 = (v) => Math.max(0, Math.min(100, v));
        const targetE = clamp100((sumE / totalDays) / nCfg.energy.dailyTarget * 100);
        const targetP = clamp100((sumP / totalDays) / nCfg.protein.dailyTarget * 100);
        const targetC = clamp100((sumC / totalDays) / nCfg.carbs.dailyTarget * 100);
        const targetF = clamp100((sumF / totalDays) / nCfg.fats.dailyTarget * 100);

        // Sub-micronutrients averaged so single-vitamin foods cannot max out the whole vitamin group
        let vitAvg = 0;
        const vitDailyEach = 14;
        for (const k of Object.keys(vSums)) {
            const sc = clamp100((vSums[k] / totalDays) / vitDailyEach * 100);
            this.subVitamins[k] += (sc - this.subVitamins[k]) * Math.min(1, dt * 0.12);
            vitAvg += this.subVitamins[k];
        }
        vitAvg /= 5;

        let minAvg = 0;
        const minDailyEach = 12;
        for (const k of Object.keys(mSums)) {
            const sc = clamp100((mSums[k] / totalDays) / minDailyEach * 100);
            this.subMinerals[k] += (sc - this.subMinerals[k]) * Math.min(1, dt * 0.12);
            minAvg += this.subMinerals[k];
        }
        minAvg /= 5;

        // Smooth gradual convergence (recovery takes sustained good eating; decline is also gradual!)
        const graceMult = survivalDays < this.cfg.sim.graceStage1Days ? 0.25
            : (survivalDays < this.cfg.sim.graceStage2Days ? 0.65 : 1.0);

        const blendScore = (cur, target) => {
            const rate = target > cur ? 0.055 : (0.045 * graceMult);
            return clamp100(cur + (target - cur) * Math.min(1, dt * rate));
        };

        this.scores.energy   = blendScore(this.scores.energy, targetE);
        this.scores.protein  = blendScore(this.scores.protein, targetP);
        this.scores.carbs    = blendScore(this.scores.carbs, targetC);
        this.scores.fats     = blendScore(this.scores.fats, targetF);
        this.scores.vitamins = blendScore(this.scores.vitamins, vitAvg);
        this.scores.minerals = blendScore(this.scores.minerals, minAvg);

        // Diet variety bonus/penalty (monotonous diet caps long-term nutrition)
        this.varietyCount = uniqueCats.size;
        const varietyPenalty = (this.recentFoods.length >= 6 && new Set(this.recentFoods).size <= 1) ? 10 : 0;

        let wSum = 0, wTotal = 0;
        for (const [k, def] of Object.entries(nCfg)) {
            wSum += (this.scores[k] || 0) * def.weight;
            wTotal += def.weight;
        }
        this.overallScore = clamp100((wSum / Math.max(0.01, wTotal)) - varietyPenalty);

        // Determine deficiencies list & malnutrition stage
        this.deficiencies = [];
        const dLevels = this.cfg.deficiencyLevels;
        for (const [k, def] of Object.entries(nCfg)) {
            const val = this.scores[k];
            if (val < dLevels.sufficient.min) {
                const lvl = val < dLevels.deficient.min ? 'severe'
                    : (val < dLevels.slightlyLow.min ? 'deficient' : 'slightlyLow');
                this.deficiencies.push({ id: k, label: def.label, level: lvl, score: Math.round(val) });
            }
        }

        const stages = this.cfg.malnutritionStages;
        if (this.overallScore >= stages.none.minScore) this.malnutritionStage = 'none';
        else if (this.overallScore >= stages.early.minScore) this.malnutritionStage = 'early';
        else if (this.overallScore >= stages.moderate.minScore) this.malnutritionStage = 'moderate';
        else this.malnutritionStage = 'severe';
    }

    getDeficiencyLevel(score) {
        const lv = this.cfg.deficiencyLevels;
        if (score >= lv.sufficient.min) return lv.sufficient;
        if (score >= lv.slightlyLow.min) return lv.slightlyLow;
        if (score >= lv.deficient.min) return lv.deficient;
        return lv.severe;
    }

    serialize() {
        return {
            dayProgressSec: this.dayProgressSec,
            currentDay: this.currentDay,
            history: this.history,
            scores: { ...this.scores },
            subVitamins: { ...this.subVitamins },
            subMinerals: { ...this.subMinerals },
            recentFoods: [...this.recentFoods],
            malnutritionStage: this.malnutritionStage,
            overallScore: this.overallScore
        };
    }

    deserialize(data) {
        if (!data || typeof data !== 'object') return;
        if (typeof data.dayProgressSec === 'number') this.dayProgressSec = data.dayProgressSec;
        if (data.currentDay && typeof data.currentDay === 'object') this.currentDay = data.currentDay;
        if (Array.isArray(data.history)) this.history = data.history.slice(-14);
        if (data.scores) Object.assign(this.scores, data.scores);
        if (data.subVitamins) Object.assign(this.subVitamins, data.subVitamins);
        if (data.subMinerals) Object.assign(this.subMinerals, data.subMinerals);
        if (Array.isArray(data.recentFoods)) this.recentFoods = data.recentFoods.slice(-12);
        if (typeof data.malnutritionStage === 'string') this.malnutritionStage = data.malnutritionStage;
        if (typeof data.overallScore === 'number') this.overallScore = data.overallScore;
    }
}

class HygieneManager {
    constructor(cfg) {
        this.cfg = cfg;
        this.reset();
    }

    reset() {
        this.personal = 92;   // 0..100
        this.shelter = 85;    // 0..100
        this.food = 95;       // 0..100
    }

    update(game, dt) {
        const hCfg = this.cfg.hygiene;
        const ts = game?.temperatureSystem;
        const p = game?.player;

        // 1. Personal hygiene slowly drops with labor, mud/wetness
        let decay = hCfg.personalBaseDecayPerSec;
        if (p && p.isMoving) decay *= 1.25;
        if (ts && ts.wetness >= 0.45) decay *= hCfg.wetMudDecayMult;
        this.personal = Math.max(0, this.personal - decay * dt);

        // 2. Shelter hygiene (derived from shelter protection & dry warmth)
        const targetShelter = (ts && ts.shelterFactor >= 0.25)
            ? (ts.wetness < 0.3 ? 92 : 68)
            : 58;
        this.shelter += (targetShelter - this.shelter) * Math.min(1, dt * 0.08);

        // 3. Food hygiene (scan player inventory for spoiled/raw meat vs safe food)
        if (p) {
            const slots = [...(p.hotbar || []), ...(p.inventory || [])];
            let foodCount = 0;
            let safetySum = 0;
            for (let i = 0; i < slots.length; i++) {
                const s = slots[i];
                if (!s || !s.id) continue;
                const prof = this.cfg.foodProfiles[s.id];
                if (!prof || prof.category === 'water' || prof.category === 'medical') continue;
                foodCount++;
                const spoilage = typeof s.spoilage === 'number' ? s.spoilage : 0;
                safetySum += Math.max(0.1, (prof.foodSafety || 0.85) * (1 - spoilage * 0.7));
            }
            const targetFood = foodCount > 0 ? Math.round((safetySum / foodCount) * 100) : 92;
            this.food += (targetFood - this.food) * Math.min(1, dt * 0.2);
        }
    }

    onCombatDamage() {
        this.personal = Math.max(0, this.personal - (this.cfg.hygiene.combatDecayPerHit || 4.5));
    }

    washPersonal() {
        const before = this.personal;
        this.personal = Math.min(100, this.personal + (this.cfg.hygiene.washRestoreAmount || 38));
        return Math.round(this.personal - before);
    }

    getDiseaseRiskMultiplier() {
        const avg = this.personal * 0.5 + this.shelter * 0.25 + this.food * 0.25;
        const eff = Math.min(avg, this.personal + 15);
        if (eff >= 70) return 0.85;
        if (eff >= 45) return 1.15;
        if (eff >= 25) return 1.65;
        return 2.30;
    }

    serialize() {
        return { personal: this.personal, shelter: this.shelter, food: this.food };
    }

    deserialize(data) {
        if (!data || typeof data !== 'object') return;
        if (typeof data.personal === 'number') this.personal = Math.max(0, Math.min(100, data.personal));
        if (typeof data.shelter === 'number') this.shelter = Math.max(0, Math.min(100, data.shelter));
        if (typeof data.food === 'number') this.food = Math.max(0, Math.min(100, data.food));
    }
}

class DiseaseManager {
    constructor(cfg) {
        this.cfg = cfg;
        this.reset();
    }

    reset() {
        // Map of active diseaseId -> state object (prevents duplicate diseases!)
        this.active = {};
        this.coldWetExposureSec = 0;
        this.openWoundTimer = 0;
        this.bandagedTimer = 0;
    }

    hasDisease(id) {
        return Boolean(this.active[id]);
    }

    getActiveList() {
        return Object.values(this.active);
    }

    /** Exposes the character to a disease; if triggered, enters incubation phase cleanly. */
    tryContract(diseaseId, probability, initialSeverity = 12) {
        const def = this.cfg.diseases[diseaseId];
        if (!def || this.active[diseaseId]) return false;
        if (Math.random() > Math.max(0, Math.min(0.95, probability))) return false;

        this.active[diseaseId] = {
            id: diseaseId,
            type: def.type,
            severity: Math.max(6, Math.min(40, initialSeverity)),
            ageSec: 0,
            incubationSec: def.incubationSec,
            diagnosed: false,
            treatmentBoost: 0,
            treatmentTimer: 0,
            recoveryProgress: 0
        };
        return true;
    }

    applyTreatment(itemId, game) {
        let applied = false;
        if (itemId === 'cloth_bandage') {
            this.bandagedTimer = Math.max(this.bandagedTimer, 180);
            this.openWoundTimer = Math.max(0, this.openWoundTimer - 90);
            const inf = this.active.wound_infection;
            if (inf) {
                inf.treatmentBoost = Math.max(inf.treatmentBoost, 1.35);
                inf.treatmentTimer = Math.max(inf.treatmentTimer, 160);
                applied = true;
            } else {
                applied = true; // Preventive wound care
            }
        } else if (itemId === 'herbal_poultice') {
            for (const st of Object.values(this.active)) {
                const def = this.cfg.diseases[st.id];
                if (def && def.treatments.includes('herbal_poultice')) {
                    st.treatmentBoost = Math.max(st.treatmentBoost, 1.15);
                    st.treatmentTimer = Math.max(st.treatmentTimer, 140);
                    applied = true;
                }
            }
        } else if (itemId === 'clean_water') {
            for (const st of Object.values(this.active)) {
                const def = this.cfg.diseases[st.id];
                if (def && def.treatments.includes('clean_water')) {
                    st.treatmentBoost = Math.max(st.treatmentBoost, 0.75);
                    st.treatmentTimer = Math.max(st.treatmentTimer, 95);
                    applied = true;
                }
            }
        }
        return applied;
    }

    /** Updates incubation, progression, and multi-factor recovery for all active diseases. */
    update(game, dt, nutrition, hygiene, thirst) {
        const ts = game?.temperatureSystem;
        const isColdWet = Boolean(ts && (ts.localTemp <= 11 || ts.bodyTemp <= 36.0) && ts.wetness >= 0.45 && ts.shelterFactor < 0.25);

        // Prolonged cold+wet exposure -> respiratory risk (NEVER from brief rain!)
        if (isColdWet) {
            this.coldWetExposureSec += dt;
            if (this.coldWetExposureSec >= 45 && !this.active.respiratory_illness) {
                const stageCfg = this.cfg.malnutritionStages[nutrition.malnutritionStage] || this.cfg.malnutritionStages.none;
                const chance = 0.008 * dt * stageCfg.diseaseRiskMult * hygiene.getDiseaseRiskMultiplier();
                if (this.tryContract('respiratory_illness', chance, 14)) {
                    this.coldWetExposureSec = 0;
                }
            }
        } else {
            this.coldWetExposureSec = Math.max(0, this.coldWetExposureSec - dt * 1.4);
        }

        // Open untreated wound + poor personal hygiene -> wound infection risk
        if (this.bandagedTimer > 0) this.bandagedTimer = Math.max(0, this.bandagedTimer - dt);
        if (this.openWoundTimer > 0) {
            this.openWoundTimer = Math.max(0, this.openWoundTimer - dt);
            if (this.bandagedTimer <= 0 && hygiene.personal < 60 && !this.active.wound_infection) {
                const hygieneFactor = (60 - hygiene.personal) / 60;
                const chance = 0.012 * dt * hygieneFactor;
                this.tryContract('wound_infection', chance, 16);
            }
        }

        // Step active diseases
        const cured = [];
        const wellNourished = nutrition.overallScore >= 60;
        const wellHydrated = thirst >= 50;
        const shelteredWarm = Boolean(ts && ts.shelterFactor >= 0.25 && ts.bodyTemp >= 36.2);

        for (const [id, st] of Object.entries(this.active)) {
            const def = this.cfg.diseases[id];
            if (!def) { cured.push(id); continue; }

            st.ageSec += dt;
            if (st.treatmentTimer > 0) {
                st.treatmentTimer = Math.max(0, st.treatmentTimer - dt);
                if (st.treatmentTimer <= 0) st.treatmentBoost = 0;
            }

            if (!st.diagnosed && (st.ageSec >= st.incubationSec || st.severity >= 28)) {
                st.diagnosed = true;
                game?.addFloatingText?.(game.player.x, game.player.y - 32, `Triệu chứng rõ: ${def.name}`, '#fb923c', 11);
            }

            // Recovery vs Progression balance
            let recoveryRate = def.baseRecoveryPerSec * (1 + (st.treatmentBoost || 0));
            if (wellNourished) recoveryRate *= 1.25;
            else if (nutrition.overallScore < 40) recoveryRate *= 0.55;
            if (wellHydrated) recoveryRate *= 1.15;
            else if (thirst < 25) recoveryRate *= 0.50;
            if (shelteredWarm) recoveryRate *= 1.20;

            let progRate = def.progressionPerSec;
            if (id === 'wound_infection' && this.bandagedTimer <= 0 && hygiene.personal < 45) {
                progRate *= 1.55;
            }
            if (id === 'respiratory_illness' && isColdWet) {
                progRate *= 1.65;
            }

            // During early phase disease builds mildly; with care/good nutrition recovery overtakes it
            const netDelta = (st.ageSec < st.incubationSec * 0.7)
                ? progRate * 0.55
                : (progRate * 0.65 - recoveryRate);

            st.severity = Math.max(0, Math.min(def.maxSeverity, st.severity + netDelta * dt));
            if (netDelta < 0) {
                st.recoveryProgress = Math.min(100, st.recoveryProgress + Math.abs(netDelta) * 2.2 * dt);
            }

            if (st.severity <= 0.5 && st.ageSec > 10) {
                cured.push(id);
            }
        }

        for (const id of cured) {
            const def = this.cfg.diseases[id];
            delete this.active[id];
            if (def && game?.player) {
                game.addFloatingText?.(game.player.x, game.player.y - 30, `Đã hồi phục: ${def.name}`, '#7bed9f', 11);
            }
        }
    }

    serialize() {
        return {
            active: JSON.parse(JSON.stringify(this.active)),
            coldWetExposureSec: this.coldWetExposureSec,
            openWoundTimer: this.openWoundTimer,
            bandagedTimer: this.bandagedTimer
        };
    }

    deserialize(data) {
        if (!data || typeof data !== 'object') return;
        this.active = {};
        if (data.active && typeof data.active === 'object') {
            for (const [k, v] of Object.entries(data.active)) {
                if (this.cfg.diseases[k] && v && typeof v === 'object') {
                    this.active[k] = { ...v, id: k };
                }
            }
        }
        if (typeof data.coldWetExposureSec === 'number') this.coldWetExposureSec = data.coldWetExposureSec;
        if (typeof data.openWoundTimer === 'number') this.openWoundTimer = data.openWoundTimer;
        if (typeof data.bandagedTimer === 'number') this.bandagedTimer = data.bandagedTimer;
    }
}

class RecoveryManager {
    /** Evaluates sleep/rest quality & applies gradual recovery (never instant full cure of severe illness). */
    performRest(game, healthSys, hasBed = false) {
        if (!game || !game.player || !healthSys) return { ok: false, reason: 'Không thể nghỉ ngơi lúc này.' };
        const ts = game.temperatureSystem;
        const sheltered = Boolean(ts && ts.shelterFactor >= 0.25);
        const warmOk = !ts || (ts.bodyTemp >= 35.8 && ts.bodyTemp <= 38.2);
        const hydrated = healthSys.thirst >= 35;

        let quality = 0.45;
        if (hasBed) quality += 0.25;
        if (sheltered) quality += 0.20;
        if (warmOk) quality += 0.10;
        if (!hydrated) quality -= 0.15;
        quality = Math.max(0.25, Math.min(1.0, quality));

        // Restore stamina & partial HP
        const p = game.player;
        p.stamina = Math.min(p.maxStamina, p.stamina + p.maxStamina * (0.45 + 0.45 * quality));
        const hpGain = Math.round((8 + 18 * quality) * (healthSys.getPlayerModifiers().hpRegenMult || 1));
        if (hpGain > 0) p.hp = Math.min(p.maxHp, p.hp + hpGain);

        // Advance time slightly (2.5 hours in-game) and boost disease recovery
        game.timeOfDay = ((game.timeOfDay || 0.35) + 0.10) % 1.0;
        healthSys.thirst = Math.max(0, healthSys.thirst - 6);
        p.hunger = Math.max(0, p.hunger - 5);

        for (const st of healthSys.diseases.getActiveList()) {
            st.severity = Math.max(2, st.severity - (8 + 14 * quality));
            st.treatmentBoost = Math.max(st.treatmentBoost, 0.65 * quality);
            st.treatmentTimer = Math.max(st.treatmentTimer, 90);
            st.recoveryProgress = Math.min(100, st.recoveryProgress + Math.round(18 * quality));
        }

        const qLabel = quality >= 0.85 ? 'Rất Tốt' : (quality >= 0.60 ? 'Ổn Định' : 'Kém (thiếu nơi trú ẩn/ấm)');
        return { ok: true, quality, qualityLabel: qLabel, hpGain };
    }
}

class HealthNutritionSystem {
    constructor(config = null) {
        this.cfg = config
            || (typeof HEALTH_NUTRITION_CONFIG !== 'undefined' ? HEALTH_NUTRITION_CONFIG : null)
            || (typeof window !== 'undefined' ? window.HEALTH_NUTRITION_CONFIG : null);
        this.nutrition = new NutritionManager(this.cfg);
        this.hygiene = new HygieneManager(this.cfg);
        this.diseases = new DiseaseManager(this.cfg);
        this.recovery = new RecoveryManager();
        this.reset();
    }

    reset() {
        this.thirst = this.cfg ? this.cfg.thirst.max : 100;
        this.maxThirst = this.cfg ? this.cfg.thirst.max : 100;
        this.survivalDays = 0;
        this._acc = 0;
        this._coughAcc = 0;
        this.nutrition.reset();
        this.hygiene.reset();
        this.diseases.reset();
    }

    getSurvivalStage() {
        if (this.survivalDays < this.cfg.sim.graceStage1Days) {
            return { stage: 1, label: 'Giai Đoạn 1: Khởi Đầu', color: '#7bed9f' };
        }
        if (this.survivalDays < this.cfg.sim.graceStage2Days) {
            return { stage: 2, label: 'Giai Đoạn 2: Thích Nghi', color: '#facc15' };
        }
        return { stage: 3, label: 'Giai Đoạn 3: Sinh Tồn Dài Hạn', color: '#fb923c' };
    }

    /** Main fixed-rate simulation step (~2 Hz), called from Game.update(dt). */
    update(game, dt) {
        if (!this.cfg || !game || !game.player || game.player.state === 'dead') return;
        const safeDt = Math.max(0, Math.min(0.1, dt || 0));
        if (safeDt <= 0) return;

        this._acc += safeDt;
        const step = this.cfg.sim.updateInterval || 0.5;
        if (this._acc < step) return;
        const simDt = this._acc;
        this._acc = 0;

        this.survivalDays += simDt / (this.cfg.sim.dayDurationSec || 240);

        // 1. Update Thirst (affected by temperature, fever/diseases & exertion)
        const ts = game.temperatureSystem;
        const mods = this.getPlayerModifiers();
        let thirstDrain = this.cfg.thirst.baseDrainPerSec * (mods.thirstDrainMult || 1);
        if (ts && (ts.tempState === 'hot' || ts.tempState === 'hyperthermia')) {
            thirstDrain *= this.cfg.thirst.heatDrainMult;
        }
        if (game.player.isMoving) thirstDrain *= 1.15;
        this.thirst = Math.max(0, this.thirst - thirstDrain * simDt);

        // 2. Update Nutrition, Hygiene & Diseases
        this.nutrition.update(simDt, this.survivalDays);
        this.hygiene.update(game, simDt);
        this.diseases.update(game, simDt, this.nutrition, this.hygiene, this.thirst);

        // 3. Subtle respiratory cough feedback if diagnosed with respiratory_illness
        if (this.diseases.hasDisease('respiratory_illness')) {
            this._coughAcc += simDt;
            if (this._coughAcc >= 14) {
                this._coughAcc = 0;
                game.addFloatingText?.(game.player.x, game.player.y - 24, '*khụ khụ*', '#cbd5e1', 10);
            }
        }
    }

    /** Called when player eats or uses a consumable/medical item. */
    onConsumeItem(item, def, game) {
        if (!this.cfg || !item) return;
        const id = item.id;

        // Medical treatments
        if (id === 'cloth_bandage' || id === 'herbal_poultice') {
            this.diseases.applyTreatment(id, game);
            game?.addFloatingText?.(
                game.player.x, game.player.y - 24,
                id === 'cloth_bandage' ? 'Đã băng bó & sát khuẩn vết thương' : 'Đã đắp thuốc thảo mộc hỗ trợ hồi phục',
                '#7bed9f', 11
            );
            return;
        }

        const profile = this.cfg.foodProfiles[id];
        if (!profile) return;

        // Hydration
        if (typeof profile.hydration === 'number' && profile.hydration !== 0) {
            this.thirst = Math.max(0, Math.min(this.maxThirst, this.thirst + profile.hydration));
        }
        if (id === 'clean_water') {
            this.diseases.applyTreatment('clean_water', game);
        }

        // Spoilage / Freshness impact on Food Safety
        const spoilage = typeof item.spoilage === 'number' ? Math.max(0, Math.min(1, item.spoilage)) : 0;
        const freshness = 1 - spoilage;
        const effectiveSafety = Math.max(0.05, (profile.foodSafety ?? 0.9) * (1 - spoilage * 0.75));

        // Record nutrition scaled by active disease absorption penalty
        const mods = this.getPlayerModifiers();
        this.nutrition.recordFoodIntake(id, profile, mods.nutrientAbsorptionMult || 1.0, freshness);

        // Foodborne illness risk check for unsafe / raw / spoiled food
        if (effectiveSafety < 0.85) {
            const stageCfg = this.cfg.malnutritionStages[this.nutrition.malnutritionStage] || this.cfg.malnutritionStages.none;
            const risk = (1 - effectiveSafety) * 0.55 * stageCfg.diseaseRiskMult * this.hygiene.getDiseaseRiskMultiplier();
            if (this.diseases.tryContract('foodborne_illness', risk, 16 + Math.round((1 - effectiveSafety) * 20))) {
                game?.addFloatingText?.(game.player.x, game.player.y - 26, 'Bụng hơi khó chịu...', '#facc15', 11);
            }
        }
    }

    /** Emergency drinking of untreated water directly from shoreline/water tile. */
    drinkRawWater(game) {
        this.thirst = Math.min(this.maxThirst, this.thirst + 30);
        const stageCfg = this.cfg.malnutritionStages[this.nutrition.malnutritionStage] || this.cfg.malnutritionStages.none;
        const risk = 0.32 * stageCfg.diseaseRiskMult * this.hygiene.getDiseaseRiskMultiplier();
        const sick = this.diseases.tryContract('waterborne_illness', risk, 14);
        if (game?.player) {
            game.addFloatingText?.(
                game.player.x, game.player.y - 24,
                sick ? '+30 Nước (nước sống, bụng hơi khó chịu...)' : '+30 Nước (chưa đun sôi)',
                sick ? '#facc15' : '#38bdf8', 11
            );
        }
        return { thirst: this.thirst, contracted: sick };
    }

    /** Called when player takes combat or hazard damage. */
    onPlayerDamaged(amount, game) {
        if (!amount || amount <= 0) return;
        this.hygiene.onCombatDamage();
        if (amount >= 5) {
            this.diseases.openWoundTimer = Math.max(this.diseases.openWoundTimer, 95);
        }
    }

    /** Combined gameplay modifiers applied to Player.update (speed, stamina regen, HP regen, thirst). */
    getPlayerModifiers() {
        const mCfg = this.cfg.malnutritionStages[this.nutrition.malnutritionStage] || this.cfg.malnutritionStages.none;
        let speedMult = mCfg.speedMult;
        let staminaRegenMult = mCfg.staminaRegenMult;
        let hpRegenMult = mCfg.hpRegenMult;
        let thirstDrainMult = 1.0;
        let nutrientAbsorptionMult = 1.0;

        // Dehydration effects
        if (this.thirst <= this.cfg.thirst.criticalThreshold) {
            speedMult *= 0.84;
            staminaRegenMult *= 0.50;
            hpRegenMult *= 0.25;
        } else if (this.thirst <= this.cfg.thirst.dehydratedThreshold) {
            speedMult *= 0.93;
            staminaRegenMult *= 0.78;
            hpRegenMult *= 0.70;
        }

        // Active disease effects (scaled smoothly by severity [0..100])
        for (const st of this.diseases.getActiveList()) {
            const def = this.cfg.diseases[st.id];
            if (!def || !def.effects) continue;
            const sevFactor = Math.max(0.25, Math.min(1.0, st.severity / 65));
            const lerp = (a, b) => a + (b - a) * sevFactor;

            speedMult *= lerp(1.0, def.effects.speedMult ?? 1.0);
            staminaRegenMult *= lerp(1.0, def.effects.staminaRegenMult ?? 1.0);
            hpRegenMult *= lerp(1.0, def.effects.hpRegenMult ?? 1.0);
            thirstDrainMult *= lerp(1.0, def.effects.thirstDrainMult ?? 1.0);
            nutrientAbsorptionMult *= lerp(1.0, def.effects.nutrientAbsorptionMult ?? 1.0);
        }

        return {
            speedMult: Math.max(0.55, speedMult),
            staminaRegenMult: Math.max(0.25, staminaRegenMult),
            hpRegenMult: Math.max(0.05, hpRegenMult),
            thirstDrainMult,
            nutrientAbsorptionMult
        };
    }

    /** Short status badge for main HUD without cluttering the screen. */
    getHudSummary() {
        const active = this.diseases.getActiveList();
        if (active.length > 0) {
            const top = active[0];
            const def = this.cfg.diseases[top.id];
            return {
                label: top.diagnosed ? `🤒 ${def.name}` : '🤒 Khó Ở',
                color: '#f87171',
                alert: true
            };
        }
        if (this.thirst <= this.cfg.thirst.criticalThreshold) {
            return { label: '💧 Khát Nặng', color: '#f87171', alert: true };
        }
        if (this.nutrition.malnutritionStage !== 'none') {
            const mCfg = this.cfg.malnutritionStages[this.nutrition.malnutritionStage];
            return { label: `🥗 ${mCfg.label}`, color: mCfg.color, alert: this.nutrition.malnutritionStage !== 'early' };
        }
        return { label: '❤️ Khỏe', color: '#7bed9f', alert: false };
    }

    serialize() {
        return {
            thirst: this.thirst,
            survivalDays: this.survivalDays,
            nutrition: this.nutrition.serialize(),
            hygiene: this.hygiene.serialize(),
            diseases: this.diseases.serialize()
        };
    }

    deserialize(data) {
        if (!data || typeof data !== 'object') return;
        if (typeof data.thirst === 'number') this.thirst = Math.max(0, Math.min(this.maxThirst, data.thirst));
        if (typeof data.survivalDays === 'number') this.survivalDays = Math.max(0, data.survivalDays);
        if (data.nutrition) this.nutrition.deserialize(data.nutrition);
        if (data.hygiene) this.hygiene.deserialize(data.hygiene);
        if (data.diseases) this.diseases.deserialize(data.diseases);
    }
}

window.HealthNutritionSystem = HealthNutritionSystem;
