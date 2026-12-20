/**
 * Island Adventure - Realistic Hybrid Temperature Simulation System
 * -----------------------------------------------------------------
 * Combines:
 *  1. Dynamic Environmental Temperature (biome, day/night, sun, weather, wind, humidity, altitude)
 *  2. Spatial-Hashed Local Thermal Zones (campfires, torches, furnaces, shelters, water, ice)
 *  3. Prioritized Object Thermal Simulation (thermal mass, conductivity, solar gain, contact exchange, evap cooling)
 *  4. Player Core Body Temperature Heat-Balance Model (updated ~4-5 Hz)
 */

class SpatialThermalGrid {
    constructor(cellSize = 128) {
        this.cellSize = Math.max(32, cellSize);
        this.cells = new Map();
        this._queryResult = [];
        this._queryStamp = 0;
    }

    clear() {
        this.cells.clear();
    }

    _cellKey(cx, cy) {
        return `${cx},${cy}`;
    }

    insert(zone) {
        if (!zone || !zone.active) return;
        const r = zone.radius || 0;
        const minCx = Math.floor((zone.x - r) / this.cellSize);
        const maxCx = Math.floor((zone.x + r) / this.cellSize);
        const minCy = Math.floor((zone.y - r) / this.cellSize);
        const maxCy = Math.floor((zone.y + r) / this.cellSize);

        for (let cy = minCy; cy <= maxCy; cy++) {
            for (let cx = minCx; cx <= maxCx; cx++) {
                const key = this._cellKey(cx, cy);
                let bucket = this.cells.get(key);
                if (!bucket) {
                    bucket = [];
                    this.cells.set(key, bucket);
                }
                bucket.push(zone);
            }
        }
    }

    query(x, y, outArray = null) {
        const res = outArray || this._queryResult;
        res.length = 0;
        this._queryStamp++;
        const stamp = this._queryStamp;
        const cx = Math.floor(x / this.cellSize);
        const cy = Math.floor(y / this.cellSize);
        const bucket = this.cells.get(this._cellKey(cx, cy));
        if (!bucket) return res;

        for (let i = 0; i < bucket.length; i++) {
            const z = bucket[i];
            if (!z.active || z._qStamp === stamp) continue;
            z._qStamp = stamp;
            res.push(z);
        }
        return res;
    }
}

class TemperatureSystem {
    constructor(config = null) {
        this.cfg = config || (typeof TEMPERATURE_CONFIG !== 'undefined' ? TEMPERATURE_CONFIG : null);
        this.grid = new SpatialThermalGrid(this.cfg ? this.cfg.sim.spatialCellSize : 128);

        // Dynamic weather state (synchronized with game.weather)
        this.weatherId = 'sunny';
        this.targetWeatherId = 'sunny';
        this.weatherIntensity = 1.0;
        this.weatherTimer = 85.0;

        // Cached environmental snapshot at player position
        this.ambientTemp = 23.0;
        this.targetAmbientTemp = 23.0;
        this.localTemp = 23.0;
        this.sunIntensity = 0.8;
        this.windSpeed = 1.0;
        this.humidity = 0.5;
        this.shelterFactor = 0.0;
        this.currentBiome = 'PLAINS';

        // Player physiological state
        this.bodyTemp = this.cfg ? this.cfg.player.normalCoreTemp : 37.0;
        this.wetness = 0.0;           // 0..1
        this.inWater = false;
        this.tempState = 'normal';    // normal | cold | hypothermia | hot | hyperthermia
        this.prevTempState = 'normal';
        this.shiverIntensity = 0.0;   // 0..1
        this.sweatIntensity = 0.0;    // 0..1

        // Simulation accumulators (frame-rate independent)
        this._playerAcc = 0;
        this._objectAcc = 0;
        this._zoneSyncAcc = 0;
        this._fxAcc = 0;
        this._sfxCooldown = 0;

        // Active zones & reusable pools
        this.staticZones = [];
        this.dynamicZones = [];
        this._nearbyObjects = [];
        this._queryScratch = [];
    }

    reset() {
        this.weatherId = 'sunny';
        this.targetWeatherId = 'sunny';
        this.weatherIntensity = 1.0;
        this.weatherTimer = 85.0;
        this.ambientTemp = 23.0;
        this.targetAmbientTemp = 23.0;
        this.localTemp = 23.0;
        this.bodyTemp = this.cfg ? this.cfg.player.normalCoreTemp : 37.0;
        this.wetness = 0.0;
        this.inWater = false;
        this.tempState = 'normal';
        this.prevTempState = 'normal';
        this.shiverIntensity = 0.0;
        this.sweatIntensity = 0.0;
        this._playerAcc = 0;
        this._objectAcc = 0;
        this._zoneSyncAcc = 0;
    }

    serialize() {
        return {
            weatherId: this.weatherId,
            targetWeatherId: this.targetWeatherId,
            weatherIntensity: this.weatherIntensity,
            weatherTimer: this.weatherTimer,
            ambientTemp: this.ambientTemp,
            localTemp: this.localTemp,
            bodyTemp: this.bodyTemp,
            wetness: this.wetness,
            tempState: this.tempState
        };
    }

    deserialize(data) {
        if (!data || typeof data !== 'object') return;
        if (typeof data.weatherId === 'string' && this.cfg?.weather?.[data.weatherId]) {
            this.weatherId = data.weatherId;
            this.targetWeatherId = (typeof data.targetWeatherId === 'string' && this.cfg?.weather?.[data.targetWeatherId])
                ? data.targetWeatherId
                : data.weatherId;
        }
        if (typeof data.weatherIntensity === 'number') {
            this.weatherIntensity = Math.max(0, Math.min(1, data.weatherIntensity));
        }
        if (typeof data.weatherTimer === 'number') this.weatherTimer = data.weatherTimer;
        if (typeof data.ambientTemp === 'number') this.ambientTemp = data.ambientTemp;
        if (typeof data.localTemp === 'number') this.localTemp = data.localTemp;
        if (typeof data.bodyTemp === 'number') this.bodyTemp = data.bodyTemp;
        if (typeof data.wetness === 'number') this.wetness = Math.max(0, Math.min(1, data.wetness));
        if (typeof data.tempState === 'string') this.tempState = data.tempState;
    }

    setWeather(weatherId, immediate = false) {
        if (!this.cfg?.weather?.[weatherId]) return false;
        const wDef = this.cfg.weather[weatherId];
        this.targetWeatherId = weatherId;
        this.weatherTimer = wDef.minDuration + Math.random() * (wDef.maxDuration - wDef.minDuration);
        if (immediate) {
            this.weatherId = weatherId;
            this.weatherIntensity = 1.0;
        }
        return true;
    }

    /** Main per-frame update (decoupled from rendering; heavy math runs on fixed intervals). */
    update(game, dt) {
        if (!this.cfg || !game || !game.player || !game.world) return;
        const safeDt = Math.max(0, Math.min(0.1, dt || 0));
        if (safeDt <= 0) return;

        this._updateWeather(game, safeDt);
        this._syncLegacyGameWeather(game);

        this._zoneSyncAcc += safeDt;
        if (this._zoneSyncAcc >= this.cfg.sim.zoneSyncInterval) {
            this._zoneSyncAcc = 0;
            this._rebuildThermalZones(game);
        }

        this._playerAcc += safeDt;
        if (this._playerAcc >= this.cfg.sim.playerUpdateInterval) {
            const stepDt = this._playerAcc;
            this._playerAcc = 0;
            this._updateEnvironmentAtPlayer(game, stepDt);
            this._updatePlayerBodyTemp(game, stepDt);
        }

        this._objectAcc += safeDt;
        if (this._objectAcc >= this.cfg.sim.objectUpdateInterval) {
            const stepDt = this._objectAcc;
            this._objectAcc = 0;
            this._updateNearbyObjects(game, stepDt);
        }

        if (this._sfxCooldown > 0) this._sfxCooldown = Math.max(0, this._sfxCooldown - safeDt);
        this._updateVisualParticles(game, safeDt);
    }

    /** Dynamic weather transitions aware of local temperature (snow/blizzard when cold, rain when warm). */
    _updateWeather(game, dt) {
        const wMap = this.cfg.weather;
        this.weatherTimer -= dt;

        if (this.weatherTimer <= 0) {
            const isColdEnv = this.ambientTemp <= 3.0;
            const isSandyBiome = this.currentBiome === 'BEACH' || this.currentBiome === 'BOSS_ARENA';
            const r = Math.random();
            let next = 'sunny';
            if (isColdEnv) {
                if (r < 0.20) next = 'cloudy';
                else if (r < 0.34) next = 'fog';
                else if (r < 0.58) next = 'snow';
                else if (r < 0.74) next = 'blizzard';
                else if (r < 0.86) next = 'hailstorm';
                else if (r < 0.94) next = 'wind';
                else next = 'sunny';
            } else {
                if (r < 0.28) next = 'sunny';
                else if (r < 0.44) next = 'cloudy';
                else if (r < 0.54) next = 'fog';
                else if (r < 0.64) next = 'wind';
                else if (r < 0.74) next = 'drizzle';
                else if (r < 0.84) next = 'rain';
                else if (r < 0.91) next = 'heavy_rain';
                else if (r < 0.96) next = 'storm';
                else next = isSandyBiome ? 'sandstorm' : 'hailstorm';
            }
            this.targetWeatherId = next;
            const wDef = wMap[next] || wMap.sunny;
            this.weatherTimer = wDef.minDuration + Math.random() * (wDef.maxDuration - wDef.minDuration);
        }

        const rate = this.cfg.sim.weatherTransitionRate;
        if (this.weatherId !== this.targetWeatherId) {
            this.weatherIntensity = Math.max(0, this.weatherIntensity - dt * rate);
            if (this.weatherIntensity <= 0.02) {
                this.weatherId = this.targetWeatherId;
                this.weatherIntensity = 0.02;
            }
        } else if (this.weatherIntensity < 1.0) {
            this.weatherIntensity = Math.min(1.0, this.weatherIntensity + dt * rate);
        }
    }

    /** Keep legacy game.weather string compatible with existing rain/wind checks. */
    _syncLegacyGameWeather(game) {
        if (this.weatherId === 'drizzle' || this.weatherId === 'rain' || this.weatherId === 'heavy_rain'
            || this.weatherId === 'storm' || this.weatherId === 'hailstorm' || this.weatherId === 'acid_rain') {
            game.weather = 'rain';
        } else {
            game.weather = this.weatherId;
        }
    }

    /** Computes sunlight intensity [0..1] from game.timeOfDay (0..1) and current weather. */
    computeSunIntensity(timeOfDay) {
        const t = timeOfDay == null ? 0.35 : timeOfDay;
        // Sunrise ~0.18, solar noon ~0.48, sunset ~0.78
        const raw = Math.max(0, Math.sin(((t - 0.18) / 0.60) * Math.PI));
        const wDef = this.cfg.weather[this.weatherId] || this.cfg.weather.sunny;
        const sunMod = 1 + (wDef.sunFactor - 1) * this.weatherIntensity;
        return Math.max(0, Math.min(1, raw * sunMod));
    }

    /** Computes environmental temperature at any world pixel coordinate (wxPx, wyPx). */
    sampleEnvironmentAt(world, timeOfDay, wxPx, wyPx) {
        const tx = Math.floor(wxPx / TILE_SIZE);
        const ty = Math.floor(wyPx / TILE_SIZE);
        const macro = world.getMacroCoords ? world.getMacroCoords(tx, ty) : { macroX: tx, macroY: ty };
        const biome = world.generator && world.generator.getBiome
            ? world.generator.getBiome(macro.macroX, macro.macroY)
            : 'PLAINS';
        const bCfg = this.cfg.biomes[biome] || this.cfg.biomes.PLAINS;
        const wDef = this.cfg.weather[this.weatherId] || this.cfg.weather.sunny;

        const z = world.getTileZ ? Math.max(1, world.getTileZ(tx, ty)) : 1;
        const altDelta = Math.max(0, z - this.cfg.altitude.baseZ) * this.cfg.altitude.lapseRatePerZ;

        // Diurnal wave: warmest ~0.48 (afternoon), coldest ~0.03 (late night)
        const t = timeOfDay == null ? 0.35 : timeOfDay;
        const diurnal = Math.sin(((t - 0.22) * Math.PI * 2));
        const dayOffset = diurnal * (bCfg.dayVariation * 0.5);

        const sun = this.computeSunIntensity(t);
        const weatherDelta = wDef.tempDelta * this.weatherIntensity;
        const rawTemp = bCfg.baseTemp + dayOffset + altDelta + weatherDelta + sun * 1.5;
        const temp = Math.max(bCfg.minTemp - 14, Math.min(bCfg.maxTemp + 8, rawTemp));

        const windBase = bCfg.windExposure * (1 + Math.max(0, z - 1) * this.cfg.altitude.windBoostPerZ);
        const wind = windBase * (1 + (wDef.windMult - 1) * this.weatherIntensity);
        const humidity = Math.max(0.05, Math.min(1.0, bCfg.humidity + wDef.humidityDelta * this.weatherIntensity));

        return { temp, biome, z, sun, wind, humidity };
    }

    /** Rebuilds spatial hash of local thermal zones from active chunks & player's held heat sources. */
    _rebuildThermalZones(game) {
        this.grid.clear();
        this.staticZones.length = 0;

        const world = game.world;
        const zCfg = this.cfg.zones;

        for (const chunkKey of world.activeChunks) {
            const chunk = world.chunks.get(chunkKey);
            if (!chunk || !Array.isArray(chunk.objects)) continue;

            for (let i = 0; i < chunk.objects.length; i++) {
                const obj = chunk.objects[i];
                if (!obj) continue;
                let tmpl = null;
                let heatScale = 1.0;
                if (obj.type === 'campfire') {
                    if (obj.lit !== true) continue; // Bếp chưa nhóm lửa không tỏa nhiệt
                    tmpl = zCfg.campfire;
                    heatScale = Math.max(0.4, Math.min(1.4, obj.heatOutput || 0.8));
                }
                else if (obj.type === 'torch') tmpl = zCfg.torch;
                else if (obj.type === 'furnace') tmpl = zCfg.furnace;
                else if (obj.type === 'bed') tmpl = zCfg.shelter;
                else if (obj.type === 'shelter') {
                    const bp = (typeof ShelterSystem !== 'undefined') ? ShelterSystem.getBlueprint(obj.shelterId) : null;
                    const prot = obj.protection || (typeof ShelterSystem !== 'undefined' ? ShelterSystem.recomputeProtection(obj) : { rain: 0.5, wind: 0.3, temp: 0.4, overall: 0.45 });
                    const bw = (obj.spanW || 2) * TILE_SIZE;
                    const bh = (obj.spanH || 2) * TILE_SIZE;
                    const zone = {
                        x: obj.wx * TILE_SIZE + bw * 0.5,
                        y: obj.wy * TILE_SIZE + bh * 0.5,
                        radius: bp?.interiorRadius || Math.max(bw, bh) * 0.9,
                        tempDelta: 2.5 * (prot.temp || 0.4),
                        intensity: 1.0,
                        falloffPower: 1.2,
                        dryingRate: 0.04 * (prot.rain || 0.5),
                        shelterProtection: Math.min(0.95, prot.overall || 0.45),
                        active: true
                    };
                    this.staticZones.push(zone);
                    this.grid.insert(zone);
                    continue;
                }

                if (tmpl) {
                    const zone = {
                        x: obj.wx * TILE_SIZE + 8,
                        y: obj.wy * TILE_SIZE + 8,
                        radius: tmpl.radius,
                        tempDelta: tmpl.tempDelta * heatScale,
                        intensity: tmpl.intensity * heatScale,
                        falloffPower: tmpl.falloffPower,
                        dryingRate: (tmpl.dryingRate || 0) * heatScale,
                        shelterProtection: tmpl.shelterProtection || 0,
                        active: obj.active !== false
                    };
                    this.staticZones.push(zone);
                    this.grid.insert(zone);
                }
            }
        }

        // Placed shelters/walls/floors near player provide shelter protection
        if (world.modifiedTiles && world.modifiedTiles.size > 0) {
            const px = game.player.x;
            const py = game.player.y;
            world.modifiedTiles.forEach((mod, key) => {
                if (!mod || (mod.placeCategory !== 'wall' && mod.placeCategory !== 'floor')) return;
                const parts = key.split(',');
                const wx = parseInt(parts[0], 10);
                const wy = parseInt(parts[1], 10);
                const cx = wx * TILE_SIZE + 8;
                const cy = wy * TILE_SIZE + 8;
                if (Math.abs(cx - px) > 320 || Math.abs(cy - py) > 320) return;
                const tmpl = zCfg.shelter;
                const zone = {
                    x: cx, y: cy,
                    radius: mod.placeCategory === 'wall' ? 42 : 24,
                    tempDelta: mod.placeCategory === 'wall' ? 1.0 : 0.4,
                    intensity: 0.4,
                    falloffPower: 1.3,
                    dryingRate: 0.02,
                    shelterProtection: mod.placeCategory === 'wall' ? 0.35 : 0.15,
                    active: true
                };
                this.staticZones.push(zone);
                this.grid.insert(zone);
            });
        }
    }

    /** Evaluates combined overlapping thermal zones + shelter factor at (x, y). */
    evaluateThermalZones(x, y, player = null) {
        const nearby = this.grid.query(x, y, this._queryScratch);
        let tempContrib = 0;
        let dryingRate = 0;
        let shelter = 0;

        for (let i = 0; i < nearby.length; i++) {
            const z = nearby[i];
            const dist = Math.hypot(x - z.x, y - z.y);
            if (dist >= z.radius) continue;
            const norm = 1 - Math.pow(dist / z.radius, z.falloffPower || 1.5);
            tempContrib += z.tempDelta * norm * (z.intensity || 1);
            if (z.dryingRate) dryingRate += z.dryingRate * norm;
            if (z.shelterProtection) shelter = Math.min(0.92, shelter + z.shelterProtection * norm);
        }

        // Dynamic held torch warmth (right hand or left hand)
        if (player) {
            const right = player.getSelectedItem ? player.getSelectedItem() : null;
            const left = player.getOffhandItem ? player.getOffhandItem() : null;
            if ((right && right.id === 'torch') || (left && left.id === 'torch')) {
                const ht = this.cfg.zones.held_torch;
                tempContrib += ht.tempDelta;
                dryingRate += ht.dryingRate;
            }
        }

        return { tempContrib, dryingRate, shelter };
    }

    _updateEnvironmentAtPlayer(game, dt) {
        const p = game.player;
        const sample = this.sampleEnvironmentAt(game.world, game.timeOfDay, p.x, p.y + 8);
        this.currentBiome = sample.biome;
        this.sunIntensity = sample.sun;
        this.windSpeed = sample.wind;
        this.humidity = sample.humidity;
        this.targetAmbientTemp = sample.temp;

        // Gradual environmental temperature smoothing
        const lerp = 1 - Math.exp(-this.cfg.sim.ambientLerpRate * dt);
        this.ambientTemp += (this.targetAmbientTemp - this.ambientTemp) * lerp;

        // Check water immersion / nearby water cooling
        const tx = Math.floor(p.x / TILE_SIZE);
        const ty = Math.floor((p.y + 8) / TILE_SIZE);
        const tileId = game.world.peekTileIdAt ? game.world.peekTileIdAt(tx, ty) : 0;
        this.inWater = Boolean(game.world.isWaterTileId && game.world.isWaterTileId(tileId));

        const zEval = this.evaluateThermalZones(p.x, p.y + 8, p);
        this.shelterFactor = zEval.shelter;
        const waterCool = this.inWater ? this.cfg.zones.water.tempDelta : 0;
        const targetLocal = this.ambientTemp + zEval.tempContrib + waterCool;
        this.localTemp += (targetLocal - this.localTemp) * (1 - Math.exp(-2.2 * dt));
        this._lastZoneDrying = zEval.dryingRate;
    }

    /** Aggregates thermal properties of equipped clothing (head + body). */
    getPlayerClothingStats(player) {
        const res = { insulation: 0, heatResistance: 0, windResistance: 0, waterResistance: 0, wetnessRetention: 0.35 };
        if (!player || !this.cfg.clothing) return res;

        const worn = player.clothing || {};
        const slots = [worn.head, worn.body];
        let count = 0;
        let retSum = 0;
        for (let i = 0; i < slots.length; i++) {
            const item = slots[i];
            if (!item || !item.id) continue;
            const c = this.cfg.clothing[item.id];
            if (!c) continue;
            res.insulation = Math.min(0.88, res.insulation + c.insulation);
            res.heatResistance = Math.max(-0.4, Math.min(0.85, res.heatResistance + c.heatResistance));
            res.windResistance = Math.min(0.88, res.windResistance + c.windResistance);
            res.waterResistance = Math.min(0.90, res.waterResistance + c.waterResistance);
            retSum += c.wetnessRetention;
            count++;
        }
        if (count > 0) res.wetnessRetention = retSum / count;
        return res;
    }

    /** Heat-balance model for player core temperature (~37°C normal). */
    _updatePlayerBodyTemp(game, dt) {
        const p = game.player;
        const pCfg = this.cfg.player;
        const cloth = this.getPlayerClothingStats(p);
        const wDef = this.cfg.weather[this.weatherId] || this.cfg.weather.sunny;

        // 1. Wetness simulation (rain/snow/water immersion vs shelter/fire/sun drying)
        if (this.inWater) {
            this.wetness = Math.min(1.0, this.wetness + 0.55 * dt);
        } else {
            const precipWet = (wDef.wetRate > 0 ? wDef.wetRate * this.weatherIntensity : 0)
                * (1 - this.shelterFactor)
                * (1 - cloth.waterResistance);
            const dryRate = (pCfg.dryRateBase + (this._lastZoneDrying || 0) + this.sunIntensity * 0.03 + Math.max(0, -wDef.wetRate))
                * (1.15 - cloth.wetnessRetention * 0.5);
            this.wetness = Math.max(0, Math.min(1, this.wetness + (precipWet - dryRate) * dt));
        }

        // 2. Effective ambient temperature perceived by player
        const effectiveWind = this.windSpeed * (1 - this.shelterFactor * 0.85) * (1 - cloth.windResistance);
        let ambientDiff = 0;
        if (this.localTemp < pCfg.comfortAmbientLow) {
            // Cold stress mitigated by clothing insulation (reduced when clothing is wet)
            const wetInsulPenalty = 1 - this.wetness * 0.45;
            const effInsulation = cloth.insulation * wetInsulPenalty;
            ambientDiff = (this.localTemp - pCfg.comfortAmbientLow) * (1 - effInsulation * 0.72);
            // Wind chill amplifies cold loss
            ambientDiff -= Math.max(0, effectiveWind - 0.5) * Math.abs(this.localTemp - pCfg.comfortAmbientLow) * pCfg.windChillCoeff;
        } else if (this.localTemp > pCfg.comfortAmbientHigh) {
            // Heat stress mitigated by heatResistance & shelter shade
            const shadeRelief = this.shelterFactor * 0.35;
            const effHeatRes = Math.max(-0.35, Math.min(0.80, cloth.heatResistance + shadeRelief));
            ambientDiff = (this.localTemp - pCfg.comfortAmbientHigh) * (1 - effHeatRes * 0.65);
        }

        // 3. Internal heat generation (physical activity)
        let activityHeat = 0;
        if (p.isMoving) activityHeat += pCfg.activityHeatMove;
        if (p.attackCooldown > 0) activityHeat += pCfg.activityHeatAttack;

        // 4. Evaporative & water immersion cooling
        const evapCool = this.wetness * (0.4 + effectiveWind * 0.5) * (1 - this.humidity * 0.45) * pCfg.wetnessCoolingCoeff;
        const immersionCool = this.inWater ? Math.max(0, (30 - this.localTemp) * 0.03 + pCfg.waterImmersionCooling) : 0;

        // 5. Homeostatic regulation back toward 37°C + net heat flux
        const homeo = (pCfg.normalCoreTemp - this.bodyTemp) * pCfg.metabolicHeatBase;
        const envFlux = ambientDiff * pCfg.ambientTransferCoeff;
        const dTemp = (homeo + envFlux + activityHeat - evapCool - immersionCool) * dt;

        this.bodyTemp = Math.max(pCfg.minCoreTemp, Math.min(pCfg.maxCoreTemp, this.bodyTemp + dTemp));

        // 6. Classify temperature state & update visual intensities
        const th = pCfg.thresholds;
        let nextState = 'normal';
        if (this.bodyTemp <= th.hypothermia) nextState = 'hypothermia';
        else if (this.bodyTemp <= th.cold) nextState = 'cold';
        else if (this.bodyTemp >= th.hyperthermia) nextState = 'hyperthermia';
        else if (this.bodyTemp >= th.hot) nextState = 'hot';

        this.prevTempState = this.tempState;
        this.tempState = nextState;

        this.shiverIntensity = nextState === 'hypothermia' ? 1.0 : (nextState === 'cold' ? 0.45 : 0.0);
        this.sweatIntensity = nextState === 'hyperthermia' ? 1.0 : (nextState === 'hot' ? 0.45 : 0.0);

        // Gradual HP impact only in severe hypothermia / hyperthermia
        const stCfg = pCfg.states[nextState] || pCfg.states.normal;
        if (stCfg.hpDrainPerSec > 0 && p.state !== 'dead') {
            p.hp = Math.max(0, p.hp - stCfg.hpDrainPerSec * dt);
            if (p.hp <= 0) {
                p.state = 'dead';
            }
        }

        // State transition warning audio & floating alert
        if (this.prevTempState !== this.tempState && this.tempState !== 'normal' && this._sfxCooldown <= 0) {
            this._sfxCooldown = 6.0;
            const isHot = this.tempState === 'hot' || this.tempState === 'hyperthermia';
            if (typeof soundEngine !== 'undefined') {
                if (isHot && soundEngine.playTempWarning) soundEngine.playTempWarning(true);
                else if (!isHot && soundEngine.playShiver) soundEngine.playShiver();
            }
            game.addFloatingText?.(p.x, p.y - 24, stCfg.label, stCfg.color, 11);
        }
    }

    /** Simulates thermal exchange for nearby gameplay-relevant world objects (rocks, ores, wood, etc.). */
    _updateNearbyObjects(game, dt) {
        const p = game.player;
        const world = game.world;
        const maxR = this.cfg.sim.objectActiveRadius;
        const mats = this.cfg.materials;
        const wDef = this.cfg.weather[this.weatherId] || this.cfg.weather.sunny;

        this._nearbyObjects.length = 0;

        for (const chunkKey of world.activeChunks) {
            const chunk = world.chunks.get(chunkKey);
            if (!chunk || !Array.isArray(chunk.objects)) continue;

            for (let i = 0; i < chunk.objects.length; i++) {
                const obj = chunk.objects[i];
                if (!obj) continue;
                const ox = obj.wx * TILE_SIZE + 8;
                const oy = obj.wy * TILE_SIZE + 8;
                if (Math.abs(ox - p.x) > maxR || Math.abs(oy - p.y) > maxR) continue;

                const matKey = this._classifyObjectMaterial(obj.type);
                if (!matKey) continue;
                const mat = mats[matKey] || mats.rock;

                if (!obj._thermal) {
                    obj._thermal = { temp: this.ambientTemp, wetness: 0, material: matKey };
                }
                const th = obj._thermal;

                // Wetness from rain/snow vs drying
                const wetDelta = (wDef.wetRate > 0 ? wDef.wetRate * this.weatherIntensity : -0.04) * dt;
                th.wetness = Math.max(0, Math.min(1, th.wetness + wetDelta));

                // Local zone heat + solar absorption + evaporative cooling
                const zEval = this.evaluateThermalZones(ox, oy, null);
                const targetEnv = this.ambientTemp + zEval.tempContrib;
                const solarGain = this.sunIntensity * mat.sunAbsorption * 6.0;
                const evapLoss = th.wetness * mat.evapCooling * (0.5 + this.windSpeed * 0.4) * 3.0;
                const eqTemp = targetEnv + solarGain - evapLoss;

                const rate = (mat.coolingRate + mat.conductivity * 0.3) / Math.max(0.5, mat.thermalMass * mat.heatCapacity);
                th.temp += (eqTemp - th.temp) * Math.min(1, rate * dt);

                this._nearbyObjects.push(obj);
            }
        }

        // Direct-contact heat transfer between adjacent simulated objects (1-tile neighbors)
        const list = this._nearbyObjects;
        for (let i = 0; i < list.length; i++) {
            const a = list[i];
            const matA = mats[a._thermal.material] || mats.rock;
            for (let j = i + 1; j < list.length; j++) {
                const b = list[j];
                if (Math.abs(a.wx - b.wx) + Math.abs(a.wy - b.wy) !== 1) continue;
                const matB = mats[b._thermal.material] || mats.rock;
                const k = Math.min(matA.conductivity, matB.conductivity) * 0.25 * dt;
                const diff = a._thermal.temp - b._thermal.temp;
                a._thermal.temp -= diff * (k / Math.max(0.5, matA.thermalMass));
                b._thermal.temp += diff * (k / Math.max(0.5, matB.thermalMass));
            }
        }
    }

    _classifyObjectMaterial(type) {
        if (!type) return null;
        if (type.startsWith('ore_')) return 'metal';
        if (type === 'rock' || type === 'river_rock' || type === 'broken_rock' || type === 'pebble' || type === 'ruin_pillar') return 'rock';
        if (type.includes('tree') || type === 'chest' || type === 'bed') return 'wood';
        if (type === 'campfire' || type === 'torch' || type === 'furnace') return 'metal';
        return null;
    }

    /** Spawns subtle cold breath puffs or sweat droplets around the player. */
    _updateVisualParticles(game, dt) {
        if (!game.particles || !game.player || game.player.state === 'dead') return;
        this._fxAcc += dt;
        if (this._fxAcc < 0.65) return;
        this._fxAcc = 0;

        const p = game.player;
        const pZ = (typeof p.visualZ === 'number' && Number.isFinite(p.visualZ)) ? p.visualZ : 1;
        const pElev = Math.max(0, pZ - 1);
        const basis = game.renderer?.getViewBasis ? game.renderer.getViewBasis() : { ux: 0, uy: -1 };
        const px = p.x + basis.ux * pElev * TILE_SIZE;
        const py = p.y + basis.uy * pElev * TILE_SIZE;

        // Cold breath mist in cold environments or cold body states
        if (this.localTemp <= 9.0 || this.tempState === 'cold' || this.tempState === 'hypothermia') {
            if (Math.random() < 0.75) {
                const dir = p.facing || 1;
                game.particles.push(new Particle(
                    px + dir * 4, py - 3,
                    dir * (8 + Math.random() * 8), -12 - Math.random() * 6,
                    'rgba(225, 245, 255, 0.75)', 2.5, 0.55
                ));
            }
        }

        // Sweat droplets when hot / hyperthermia
        if (this.tempState === 'hot' || this.tempState === 'hyperthermia') {
            if (Math.random() < (this.tempState === 'hyperthermia' ? 0.9 : 0.5)) {
                game.particles.push(new Particle(
                    px + (Math.random() - 0.5) * 10, py - 6,
                    (Math.random() - 0.5) * 14, 18 + Math.random() * 10,
                    '#74b9ff', 2, 0.42
                ));
            }
        }
    }

    /** Returns gameplay multipliers applied in player.update(). */
    getPlayerModifiers() {
        const states = this.cfg ? this.cfg.player.states : null;
        if (!states) return { speedMult: 1, staminaRegenMult: 1, hungerDrainMult: 1, hpDrainPerSec: 0 };
        return states[this.tempState] || states.normal;
    }

    getStateConfig() {
        const states = this.cfg ? this.cfg.player.states : null;
        return (states && states[this.tempState]) || { id: 'normal', label: 'ỔN ĐỊNH', color: '#a3e635' };
    }

    getWeatherConfig() {
        const w = this.cfg ? this.cfg.weather : null;
        return (w && w[this.weatherId]) || { id: 'sunny', label: 'NẮNG' };
    }
}

window.SpatialThermalGrid = SpatialThermalGrid;
window.TemperatureSystem = TemperatureSystem;
