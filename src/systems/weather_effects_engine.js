/**
 * Island Adventure - World-Space Decoupled Weather Rendering Engine
 * -----------------------------------------------------------------
 * Strict separation of World Space (physics) and Screen Space (camera projection):
 *   - World Space : positionX, positionY, velocityX, velocityY, accelerationX, accelerationY,
 *                   age, lifetime, groundX, groundY. Completely independent of player & camera!
 *   - Screen Space: worldToScreen projection + viewport culling only.
 *
 * Includes 3 separated atmospheric systems + world-space particles:
 *   A. Cloud Shadow  : World-space soft shadow mask built once from Clouds.png (under entities).
 *   B. Ground Fog    : World-space localized, radial-feathered drifting fog patches.
 *   C. Cloud Cover   : Subtle global ambient lighting/contrast tint.
 *   + Atmospheric (light rays, world-space smoke, lightning), 2-phase Precipitation (falling -> splash),
 *     World-space Wind gusts (WindBlown / LongWindBlown), and World-locked Sandstorm veil.
 */

class WeatherEffectsEngine {
    constructor(config = null) {
        this.cfg = config || (typeof WEATHER_EFFECTS_CONFIG !== 'undefined' ? WEATHER_EFFECTS_CONFIG : null);
        this.images = {};
        this._tintedCache = {};
        this._cloudShadowMask = null;
        this._fogPatchCache = {};
        this.loaded = false;

        // Smooth cross-fade weights per weather preset ID
        this.weights = {};
        this.activeWeatherId = 'sunny';
        this.time = 0;
        this._frameToken = -1;

        // Environmental wind vector (independent of player/camera movement)
        this.windDirX = 1.0;
        this.windDirY = 0.12;
        this.envWindSpeed = 1.0;

        // Lightning flash state
        this.lightningAlpha = 0;
        this._lightningCooldown = 2.0;

        // Pre-allocated reusable World-Space particle pools (zero per-frame GC)
        const perf = this.cfg ? this.cfg.performance : {
            maxPrecipParticles: 160, maxWindParticles: 24, maxSmokeParticles: 16, maxFogPatches: 26
        };
        this._precipPool = this._createWorldPool(perf.maxPrecipParticles || 160, 'precip');
        this._windPool = this._createWorldPool(perf.maxWindParticles || 24, 'wind');
        this._smokePool = this._createWorldPool(perf.maxSmokeParticles || 16, 'smoke');
        this._fogPool = this._createWorldPool(perf.maxFogPatches || 26, 'fog');

        // Reused offscreen canvas for sandstorm clarity cutout
        this._fgCanvas = null;
        this._fgCtx = null;

        this._preloadAssets();
    }

    /** Creates a pool of pure World-Space particles with explicit physics fields. */
    _createWorldPool(size, kind) {
        const arr = new Array(size);
        for (let i = 0; i < size; i++) {
            arr[i] = {
                active: false,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                accelerationX: 0,
                accelerationY: 0,
                age: 0,
                lifetime: 1.0,
                // 2-phase rain/hail world ground target
                groundX: 0,
                groundY: 0,
                state: 'falling',     // 'falling' | 'splash'
                splashTime: 0,
                // Per-particle visual variation (fixed at spawn)
                phase: Math.random() * Math.PI * 2,
                sizeNorm: Math.random(),
                alphaJitter: 0.68 + Math.random() * 0.40,
                row: i % 2,
                useSecondary: (i % 3 === 1),
                kind
            };
        }
        return arr;
    }

    _preloadAssets() {
        if (!this.cfg || !this.cfg.assets) return;
        for (const [key, def] of Object.entries(this.cfg.assets)) {
            const img = new Image();
            const entry = { img, def, ready: false, failed: false };
            img.onload = () => {
                entry.ready = (img.naturalWidth > 0 && img.naturalHeight > 0);
            };
            img.onerror = () => {
                entry.failed = true;
                console.warn('[WeatherEffectsEngine] Failed to load PNG:', def.path);
            };
            img.src = def.path;
            this.images[key] = entry;
        }
        this.loaded = true;
    }

    getAsset(key) {
        const entry = this.images[key];
        if (!entry || !entry.ready) return null;
        return entry;
    }

    /** Allow external wind direction changes (normalized vector; independent of player). */
    setWindDirection(dx, dy) {
        const len = Math.hypot(dx, dy);
        if (len > 0.001) {
            this.windDirX = dx / len;
            this.windDirY = dy / len;
        }
    }

    /**
     * Converts Clouds.png (24bppRgb) ONCE into a silky-soft dark ground shadow mask.
     */
    _getCloudShadowMask(assetKey = 'clouds') {
        if (this._cloudShadowMask) return this._cloudShadowMask;
        const entry = this.getAsset(assetKey);
        if (!entry) return null;

        const size = 256;
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = size;
        srcCanvas.height = size;
        const sctx = srcCanvas.getContext('2d');
        sctx.drawImage(entry.img, 0, 0, size, size);

        let builtFromPng = false;
        try {
            const imgData = sctx.getImageData(0, 0, size, size);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
                const lum = (d[i] + d[i + 1] + d[i + 2]) / 765;
                let t = (lum - 0.30) / 0.58;
                if (t < 0) t = 0;
                else if (t > 1) t = 1;
                const soft = t * t * (3 - 2 * t);
                d[i] = 12;
                d[i + 1] = 20;
                d[i + 2] = 36;
                d[i + 3] = Math.round(soft * 225);
            }
            sctx.putImageData(imgData, 0, 0);
            builtFromPng = true;
        } catch (_taintErr) {
            // Fallback safe for file:// origin (where getImageData is blocked by browser CORS policy):
            // Build a seamless soft multi-lobe cloud shadow tile without reading pixels.
            sctx.clearRect(0, 0, size, size);
            const lobes = [
                [68, 72, 54], [110, 62, 46], [96, 98, 48],
                [188, 174, 58], [150, 186, 44], [216, 198, 40],
                [46, 192, 42], [205, 58, 44]
            ];
            for (let i = 0; i < lobes.length; i++) {
                const [cx, cy, r] = lobes[i];
                const g = sctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
                g.addColorStop(0.0, 'rgba(12, 20, 36, 0.85)');
                g.addColorStop(0.55, 'rgba(12, 20, 36, 0.42)');
                g.addColorStop(1.0, 'rgba(12, 20, 36, 0.0)');
                sctx.fillStyle = g;
                sctx.beginPath();
                sctx.arc(cx, cy, r, 0, Math.PI * 2);
                sctx.fill();
            }
        }

        const outCanvas = document.createElement('canvas');
        outCanvas.width = size;
        outCanvas.height = size;
        const octx = outCanvas.getContext('2d');
        if (builtFromPng) octx.filter = 'blur(4px)';
        octx.drawImage(srcCanvas, 0, 0);
        octx.filter = 'none';

        this._cloudShadowMask = outCanvas;
        return outCanvas;
    }

    /**
     * Converts a Fog*CoF.png or Fog*.png texture ONCE into a radial-feathered organic fog patch.
     */
    _getFeatheredFogPatch(assetKey) {
        if (this._fogPatchCache[assetKey]) return this._fogPatchCache[assetKey];
        const entry = this.getAsset(assetKey);
        if (!entry) return null;

        const size = 128;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const cctx = c.getContext('2d');
        cctx.drawImage(entry.img, 0, 0, size, size);

        cctx.globalCompositeOperation = 'destination-in';
        const half = size * 0.5;
        const grad = cctx.createRadialGradient(half, half, size * 0.08, half, half, half * 0.96);
        grad.addColorStop(0.0, 'rgba(0,0,0,1.0)');
        grad.addColorStop(0.45, 'rgba(0,0,0,0.72)');
        grad.addColorStop(0.76, 'rgba(0,0,0,0.26)');
        grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
        cctx.fillStyle = grad;
        cctx.fillRect(0, 0, size, size);

        this._fogPatchCache[assetKey] = c;
        return c;
    }

    _getDrawableSprite(assetKey, entry, tintColor) {
        if (!tintColor || !entry || !entry.ready) return entry ? entry.img : null;
        const cacheKey = `${assetKey}|${tintColor}`;
        if (this._tintedCache[cacheKey]) return this._tintedCache[cacheKey];

        const w = entry.img.naturalWidth;
        const h = entry.img.naturalHeight;
        if (!w || !h) return entry.img;

        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const cctx = c.getContext('2d');
        cctx.imageSmoothingEnabled = false;
        cctx.drawImage(entry.img, 0, 0);
        cctx.globalCompositeOperation = 'source-in';
        cctx.fillStyle = tintColor;
        cctx.fillRect(0, 0, w, h);
        this._tintedCache[cacheKey] = c;
        return c;
    }

    getLoadedSummary() {
        let ready = 0, failed = 0, total = 0;
        for (const e of Object.values(this.images)) {
            total++;
            if (e.ready) ready++;
            else if (e.failed) failed++;
        }
        return { ready, failed, total };
    }

    setLayerEnabled(layerName, enabled) {
        if (this.cfg && this.cfg.layers && this.cfg.layers[layerName]) {
            this.cfg.layers[layerName].enabled = !!enabled;
        }
    }

    setLayerOpacity(layerName, opacityScale) {
        if (this.cfg && this.cfg.layers && this.cfg.layers[layerName]) {
            this.cfg.layers[layerName].opacityScale = Math.max(0, Math.min(2, Number(opacityScale) || 0));
        }
    }

    snapToWeather(weatherId, intensity = 1.0) {
        this.weights = {};
        if (weatherId && this.cfg?.presets?.[weatherId]) {
            this.weights[weatherId] = Math.max(0, Math.min(1, intensity));
            this.activeWeatherId = weatherId;
        }
        this.lightningAlpha = 0;
    }

    serialize() {
        return {
            activeWeatherId: this.activeWeatherId,
            weights: { ...this.weights }
        };
    }

    deserialize(data) {
        if (!data || typeof data !== 'object') return;
        this.weights = {};
        if (data.weights && typeof data.weights === 'object') {
            for (const [k, v] of Object.entries(data.weights)) {
                if (this.cfg?.presets?.[k] && typeof v === 'number' && v > 0.005) {
                    this.weights[k] = Math.max(0, Math.min(1, v));
                }
            }
        }
        if (typeof data.activeWeatherId === 'string') {
            this.activeWeatherId = data.activeWeatherId;
        }
    }

    _ensureFgCanvas(w, h) {
        if (!this._fgCanvas) {
            this._fgCanvas = document.createElement('canvas');
            this._fgCtx = this._fgCanvas.getContext('2d');
        }
        if (this._fgCanvas.width !== w || this._fgCanvas.height !== h) {
            this._fgCanvas.width = w;
            this._fgCanvas.height = h;
        }
        return this._fgCtx;
    }

    /** Returns the dominant active weather preset for single-pass World-Space particle physics. */
    _getDominantPreset() {
        let bestId = this.activeWeatherId;
        let bestW = -1;
        for (const [wId, wt] of Object.entries(this.weights)) {
            if (wt > bestW && this.cfg?.presets?.[wId]) {
                bestW = wt;
                bestId = wId;
            }
        }
        return this.cfg?.presets?.[bestId] || null;
    }

    /** Computes the World-Space spawn/management region centered on the camera (with generous buffer). */
    _getWorldSpawnBounds(renderer, w, h) {
        const scale = Math.max(0.25, renderer?.scale || 1);
        const camX = renderer?.camX || 0;
        const camY = renderer?.camY || 0;
        const halfDiag = Math.hypot(w || 1280, h || 720) * 0.5 / scale;
        const spawnRadius = halfDiag + 140;     // Extended spawn area around camera
        const cullRadius = spawnRadius + 160;   // Larger cull boundary so particles are never reset prematurely
        return { camX, camY, spawnRadius, cullRadius };
    }

    /** Runs simulation strictly ONCE per frame (never twice even when multiple passes render). */
    _stepOncePerFrame(renderer, game, w, h, dt) {
        const token = renderer ? renderer.animTime : (this.time + dt);
        if (token === this._frameToken) return;
        this._frameToken = token;

        if (dt > 0) {
            this.update(game, dt, renderer, w, h);
        } else if (Object.keys(this.weights).length === 0) {
            const ts = game?.temperatureSystem;
            const curId = ts ? (ts.weatherId || 'sunny') : (game?.weather === 'rain' ? 'rain' : 'sunny');
            if (this.cfg?.presets?.[curId]) this.weights[curId] = ts ? (ts.weatherIntensity ?? 1.0) : 1.0;
        }
    }

    /**
     * Frame-rate independent World-Space simulation update.
     * NEVER reads player velocity or camera velocity for particle motion!
     */
    update(game, dt, renderer = null, w = 1280, h = 720) {
        if (!this.cfg || dt <= 0) return;
        const safeDt = Math.min(0.1, dt);
        this.time += safeDt;

        const ts = game?.temperatureSystem;
        const targetId = ts ? (ts.weatherId || 'sunny') : (game?.weather === 'rain' ? 'rain' : 'sunny');
        const targetIntensity = ts ? Math.max(0, Math.min(1, ts.weatherIntensity ?? 1.0)) : 1.0;
        this.envWindSpeed = ts && typeof ts.windSpeed === 'number' ? Math.max(0.2, ts.windSpeed) : 1.0;
        this.activeWeatherId = targetId;

        const fadeRate = this.cfg.performance?.transitionFadeSpeed || 0.70;
        const presetKeys = Object.keys(this.cfg.presets);

        for (let i = 0; i < presetKeys.length; i++) {
            const k = presetKeys[i];
            const cur = this.weights[k] || 0;
            const goal = (k === targetId) ? targetIntensity : 0;
            if (Math.abs(goal - cur) <= 0.004) {
                if (goal === 0) delete this.weights[k];
                else this.weights[k] = goal;
            } else if (cur < goal) {
                this.weights[k] = Math.min(goal, cur + fadeRate * safeDt);
            } else {
                const next = Math.max(goal, cur - fadeRate * safeDt);
                if (next <= 0.004 && goal === 0) delete this.weights[k];
                else this.weights[k] = next;
            }
        }

        // Lightning timer
        if (this.lightningAlpha > 0) {
            this.lightningAlpha = Math.max(0, this.lightningAlpha - safeDt * 2.8);
        }
        if (this._lightningCooldown > 0) {
            this._lightningCooldown -= safeDt;
        } else {
            let maxChance = 0;
            for (const [wId, weight] of Object.entries(this.weights)) {
                const lc = this.cfg.presets[wId]?.atmospheric?.lightningChance || 0;
                if (lc > 0) maxChance = Math.max(maxChance, lc * weight);
            }
            if (maxChance > 0.02 && Math.random() < maxChance * safeDt * 1.4) {
                this.lightningAlpha = 0.34 + Math.random() * 0.24;
                this._lightningCooldown = 3.5 + Math.random() * 6.5;
            }
        }

        // Step ALL particle pools strictly ONCE in pure World Space
        const bounds = this._getWorldSpawnBounds(renderer, w, h);
        const densityScale = (game?.uiPack?.settings && game.uiPack.settings.particles === false) ? 0.35 : 1.0;
        this._updateWorldParticles(bounds, safeDt, densityScale);
    }

    /**
     * Pure World-Space physics integration for all environmental particle pools.
     * Particle trajectories (positionX, positionY) depend ONLY on their own velocity,
     * acceleration, and environmental wind — NEVER on player or camera movement.
     */
    _updateWorldParticles(bounds, dt, densityScale) {
        const preset = this._getDominantPreset();
        const { camX, camY, spawnRadius, cullRadius } = bounds;
        const wFactor = Math.max(0.5, Math.min(2.2, this.envWindSpeed));

        // 1. PRECIPITATION POOL (Rain / Hail 2-phase falling -> ground splash, Snow, Tumbleweed)
        const pr = preset?.precipitation || null;
        const precipTarget = pr ? Math.min(this._precipPool.length, Math.max(1, Math.round((pr.count || 60) * densityScale))) : 0;
        const precipEntry = pr ? this.getAsset(pr.asset) : null;
        const splashFrames = (pr && !pr.noSplash && Array.isArray(precipEntry?.def?.splashFrames))
            ? precipEntry.def.splashFrames : [];
        const splashFps = precipEntry?.def?.splashFps || 13;
        const splashDur = splashFrames.length > 0 ? (splashFrames.length / splashFps) : 0;

        for (let i = 0; i < this._precipPool.length; i++) {
            const p = this._precipPool[i];
            if (!pr || i >= precipTarget) {
                p.active = false;
                continue;
            }

            if (!p.active) {
                this._spawnPrecipParticle(p, pr, camX, camY, spawnRadius, true);
                continue;
            }

            // World-space Euler integration (independent of player/camera!)
            p.age += dt;
            if (pr.mode === 'rain_drop') {
                if (p.state === 'falling') {
                    p.velocityX += p.accelerationX * dt;
                    p.velocityY += p.accelerationY * dt;
                    const swayVx = pr.swayAmp ? Math.cos(this.time * 2.1 + p.phase) * pr.swayAmp * 0.9 : 0;
                    p.positionX += (p.velocityX + swayVx) * dt;
                    p.positionY += p.velocityY * dt;

                    if (p.positionY >= p.groundY) {
                        p.positionX = p.groundX;
                        p.positionY = p.groundY;
                        p.velocityX = 0;
                        p.velocityY = 0;
                        if (splashDur > 0) {
                            p.state = 'splash';
                            p.splashTime = 0;
                        } else {
                            this._spawnPrecipParticle(p, pr, camX, camY, spawnRadius, false);
                            continue;
                        }
                    }
                } else {
                    p.splashTime += dt;
                    if (p.splashTime >= splashDur) {
                        this._spawnPrecipParticle(p, pr, camX, camY, spawnRadius, false);
                        continue;
                    }
                }
            } else {
                // Continuous world-space sprite (e.g. tumbleweed)
                p.velocityX += p.accelerationX * dt;
                p.velocityY += p.accelerationY * dt;
                p.positionX += p.velocityX * dt;
                p.positionY += p.velocityY * dt;
                if (p.age >= p.lifetime) {
                    this._spawnPrecipParticle(p, pr, camX, camY, spawnRadius, false);
                    continue;
                }
            }

            // Only recycle when particle leaves the generous World Management Region
            if (Math.abs(p.positionX - camX) > cullRadius || Math.abs(p.positionY - camY) > cullRadius) {
                this._spawnPrecipParticle(p, pr, camX, camY, spawnRadius, true);
            }
        }

        // 2. WIND GUST POOL (World-space WindBlown & LongWindBlown)
        const wn = preset?.wind || null;
        const windTarget = wn ? Math.min(this._windPool.length, Math.max(1, Math.round(((wn.count || 8) + (wn.secondaryCount || 0)) * densityScale))) : 0;
        for (let i = 0; i < this._windPool.length; i++) {
            const p = this._windPool[i];
            if (!wn || i >= windTarget) {
                p.active = false;
                continue;
            }
            if (!p.active) {
                this._spawnWindParticle(p, wn, camX, camY, spawnRadius, wFactor, true);
                continue;
            }
            p.age += dt;
            p.velocityX += p.accelerationX * dt;
            p.velocityY += p.accelerationY * dt;
            p.positionX += p.velocityX * dt;
            p.positionY += (p.velocityY + Math.sin(this.time * 2.2 + p.phase) * 6) * dt;

            if (p.age >= p.lifetime || Math.abs(p.positionX - camX) > cullRadius || Math.abs(p.positionY - camY) > cullRadius) {
                this._spawnWindParticle(p, wn, camX, camY, spawnRadius, wFactor, false);
            }
        }

        // 3. SMOKE POOL (World-space Smoke wisps)
        const sm = preset?.atmospheric?.smoke || null;
        const smokeTarget = sm ? Math.min(this._smokePool.length, Math.max(1, Math.round((sm.count || 10) * densityScale))) : 0;
        for (let i = 0; i < this._smokePool.length; i++) {
            const p = this._smokePool[i];
            if (!sm || i >= smokeTarget) {
                p.active = false;
                continue;
            }
            if (!p.active) {
                this._spawnSmokeParticle(p, sm, camX, camY, spawnRadius, true);
                continue;
            }
            p.age += dt;
            p.velocityX += p.accelerationX * dt;
            p.velocityY += p.accelerationY * dt;
            p.positionX += p.velocityX * dt;
            p.positionY += p.velocityY * dt;

            if (p.age >= p.lifetime || Math.abs(p.positionX - camX) > cullRadius || Math.abs(p.positionY - camY) > cullRadius) {
                this._spawnSmokeParticle(p, sm, camX, camY, spawnRadius, false);
            }
        }

        // 4. GROUND FOG PATCH POOL (World-space localized drifting fog patches)
        const gf = preset?.groundFog || null;
        const fogTarget = gf ? Math.min(this._fogPool.length, Math.max(2, Math.round((gf.count || 12) * densityScale))) : 0;
        for (let i = 0; i < this._fogPool.length; i++) {
            const p = this._fogPool[i];
            if (!gf || i >= fogTarget) {
                p.active = false;
                continue;
            }
            if (!p.active) {
                this._spawnFogPatch(p, gf, camX, camY, spawnRadius, true);
                continue;
            }
            p.age += dt;
            p.positionX += p.velocityX * dt;
            p.positionY += (p.velocityY + Math.sin(this.time * 0.45 + p.phase) * 2.2) * dt;

            if (p.age >= p.lifetime || Math.abs(p.positionX - camX) > cullRadius + 80 || Math.abs(p.positionY - camY) > cullRadius + 80) {
                this._spawnFogPatch(p, gf, camX, camY, spawnRadius, false);
            }
        }
    }

    _spawnPrecipParticle(p, pr, camX, camY, spawnRadius, scatter) {
        const speedVar = 0.82 + Math.random() * 0.36;
        // Convert nominal config speeds to World Space (world px/sec), independent of player
        const worldVx = ((pr.speedX ?? -115) * 0.48) * speedVar;
        const worldVy = Math.max(20, ((pr.speedY ?? 430) * 0.48) * speedVar);

        p.active = true;
        p.velocityX = worldVx;
        p.velocityY = worldVy;
        p.accelerationX = 0;
        p.accelerationY = 0;
        p.age = 0;
        p.row = (Math.random() < 0.5) ? 0 : 1;
        p.phase = Math.random() * Math.PI * 2;

        if (pr.mode === 'rain_drop') {
            p.groundX = camX + (Math.random() * 2 - 1) * spawnRadius;
            p.groundY = camY + (Math.random() * 2 - 1) * spawnRadius;
            const fallDuration = (0.40 + Math.random() * 0.42) * (200 / Math.max(35, worldVy));
            const progress = scatter ? Math.random() : 0;
            const rem = fallDuration * (1 - progress);
            p.positionX = p.groundX - worldVx * rem;
            p.positionY = p.groundY - worldVy * rem;
            p.lifetime = fallDuration + 0.5;
            p.state = 'falling';
            p.splashTime = 0;
        } else {
            // Tumbleweed / continuous wind-blown sprite in World Space
            p.positionX = camX + (scatter ? (Math.random() * 2 - 1) * spawnRadius : -spawnRadius * Math.sign(worldVx || 1));
            p.positionY = camY + (Math.random() * 2 - 1) * spawnRadius;
            p.lifetime = 5.0 + Math.random() * 4.0;
            p.state = 'falling';
            p.splashTime = 0;
        }
    }

    _spawnWindParticle(p, wn, camX, camY, spawnRadius, wFactor, scatter) {
        const speedVar = 0.80 + Math.random() * 0.42;
        const baseSpeed = Math.hypot(wn.speedX || 260, wn.speedY || 20) * 0.46;
        const spd = baseSpeed * speedVar * (0.75 + 0.25 * wFactor);
        p.active = true;
        p.velocityX = this.windDirX * spd;
        p.velocityY = this.windDirY * spd + (Math.random() - 0.5) * 10;
        p.accelerationX = 0;
        p.accelerationY = 0;
        p.age = 0;
        p.lifetime = 2.6 + Math.random() * 2.2;
        p.phase = Math.random() * Math.PI * 2;
        p.positionX = camX + (scatter ? (Math.random() * 2 - 1) * spawnRadius : -this.windDirX * spawnRadius * (0.7 + Math.random() * 0.35));
        p.positionY = camY + (Math.random() * 2 - 1) * spawnRadius;
    }

    _spawnSmokeParticle(p, sm, camX, camY, spawnRadius, scatter) {
        const speedVar = 0.78 + Math.random() * 0.44;
        p.active = true;
        p.velocityX = ((sm.speedX || 28) * 0.45) * speedVar;
        p.velocityY = ((sm.speedY || -30) * 0.45) * speedVar;
        p.accelerationX = 0;
        p.accelerationY = -2.0; // Gentle upward buoyancy in World Space
        p.age = 0;
        p.lifetime = 3.5 + Math.random() * 3.0;
        p.phase = Math.random() * Math.PI * 2;
        p.positionX = camX + (Math.random() * 2 - 1) * spawnRadius;
        p.positionY = camY + (Math.random() * 2 - 1) * spawnRadius;
    }

    _spawnFogPatch(p, gf, camX, camY, spawnRadius, scatter) {
        const speedVar = 0.55 + Math.random() * 0.85;
        p.active = true;
        p.velocityX = (gf.speedX || 10) * speedVar;
        p.velocityY = (gf.speedY || 3) * speedVar;
        p.accelerationX = 0;
        p.accelerationY = 0;
        p.age = scatter ? Math.random() * 6.0 : 0;
        p.lifetime = 14.0 + Math.random() * 10.0;
        p.phase = Math.random() * Math.PI * 2;
        p.sizeNorm = Math.random();
        p.alphaJitter = 0.65 + Math.random() * 0.45;
        p.positionX = camX + (Math.random() * 2 - 1) * spawnRadius;
        p.positionY = camY + (Math.random() * 2 - 1) * spawnRadius;
    }

    /** Projects a World-Space coordinate into Screen Space via the active camera (read-only). */
    _worldToScreen(renderer, wx, wy, w, h) {
        if (renderer && renderer.worldToScreen) {
            return renderer.worldToScreen(wx, wy, w, h);
        }
        const scale = renderer?.scale || 1;
        const camX = renderer?.camX || 0;
        const camY = renderer?.camY || 0;
        return {
            x: w * 0.5 + (wx - camX) * scale,
            y: h * 0.5 + (wy - camY) * scale
        };
    }

    /**
     * SYSTEM A: CLOUD SHADOW (World-space pass, drawn UNDER trees/rocks/player).
     */
    renderCloudShadows(ctx, renderer, game, w, h, dt) {
        if (!this.cfg || !ctx) return;
        this._stepOncePerFrame(renderer, game, w, h, dt);

        const layer = this.cfg.layers?.cloudShadow;
        if (!layer || !layer.enabled || layer.opacityScale <= 0) return;

        const activeEntries = Object.entries(this.weights).filter(([, wt]) => wt > 0.01);
        if (activeEntries.length === 0) return;

        const scale = Math.max(0.25, renderer?.scale || 1);
        const camX = renderer?.camX || 0;
        const camY = renderer?.camY || 0;
        const viewRadius = Math.hypot(w, h) * 0.55 / scale;
        const minX = camX - viewRadius;
        const maxX = camX + viewRadius;
        const minY = camY - viewRadius;
        const maxY = camY + viewRadius;

        ctx.save();
        ctx.imageSmoothingEnabled = true;

        for (const [wId, wt] of activeEntries) {
            const cs = this.cfg.presets[wId]?.cloudShadow;
            if (!cs) continue;
            const mask = this._getCloudShadowMask(cs.asset || 'clouds');
            if (!mask) continue;

            const tileW = Math.max(180, cs.worldTileSize || 360);
            const tileH = tileW;
            const pulse = 0.86 + 0.14 * Math.sin(this.time * (cs.pulseSpeed || 0.25));
            const alpha = Math.min(0.45, (cs.opacity || 0.16) * wt * layer.opacityScale * pulse);
            if (alpha <= 0.004) continue;

            // Pure World-Space drift independent of player/camera
            const driftX = this.time * (cs.speedX || 12);
            const driftY = this.time * (cs.speedY || 4);

            const startX = Math.floor((minX - driftX) / tileW) * tileW + driftX;
            const startY = Math.floor((minY - driftY) / tileH) * tileH + driftY;

            ctx.globalAlpha = alpha;
            for (let y = startY - tileH; y <= maxY + tileH; y += tileH) {
                for (let x = startX - tileW; x <= maxX + tileW; x += tileW) {
                    ctx.drawImage(mask, x, y, tileW, tileH);
                }
            }
        }

        ctx.restore();
    }

    /**
     * SCREEN-SPACE WEATHER PASS (pure read-only projection of World-Space particles).
     */
    render(ctx, renderer, game, w, h, dt) {
        if (!this.cfg || !ctx || w <= 0 || h <= 0) return;
        this._stepOncePerFrame(renderer, game, w, h, dt);

        const activeEntries = Object.entries(this.weights).filter(([, wt]) => wt > 0.01);
        if (activeEntries.length === 0) return;

        const layers = this.cfg.layers;
        const camX = renderer ? (renderer.camX || 0) : 0;
        const camY = renderer ? (renderer.camY || 0) : 0;
        const camScale = renderer ? (renderer.scale || 1) : 1;
        const timeOfDay = game ? (game.timeOfDay ?? 0.35) : 0.35;

        let playerScrX = w * 0.5;
        let playerScrY = h * 0.5;
        if (game?.player) {
            const pScr = this._worldToScreen(renderer, game.player.x, game.player.y, w, h);
            if (pScr && Number.isFinite(pScr.x) && Number.isFinite(pScr.y)) {
                playerScrX = pScr.x;
                playerScrY = pScr.y;
            }
        }

        ctx.save();
        ctx.imageSmoothingEnabled = false;

        // SYSTEM C: Cloud Cover (global ambient light & contrast shift)
        if (layers.cloudCover.enabled && layers.cloudCover.opacityScale > 0) {
            const ls = layers.cloudCover.opacityScale;
            for (const [wId, wt] of activeEntries) {
                const cc = this.cfg.presets[wId]?.cloudCover;
                if (!cc || !cc.tint) continue;
                ctx.save();
                ctx.globalAlpha = Math.min(1, wt * ls);
                ctx.fillStyle = cc.tint;
                ctx.fillRect(0, 0, w, h);
                ctx.restore();
            }
        }

        // SYSTEM B: Ground Fog (read-only projection of World-Space fog patches)
        if (layers.groundFog.enabled && layers.groundFog.opacityScale > 0) {
            const ls = layers.groundFog.opacityScale;
            for (const [wId, wt] of activeEntries) {
                const gf = this.cfg.presets[wId]?.groundFog;
                if (!gf) continue;
                this._renderGroundFogPatches(ctx, renderer, gf, wt * ls, w, h, camScale, playerScrX, playerScrY);
            }
        }

        // ATMOSPHERIC: Light rays, World-Space Smoke wisps, lightning flashes
        if (layers.atmospheric.enabled && layers.atmospheric.opacityScale > 0) {
            const ls = layers.atmospheric.opacityScale;
            for (const [wId, wt] of activeEntries) {
                const atm = this.cfg.presets[wId]?.atmospheric;
                if (!atm) continue;
                this._renderAtmosphericLayer(ctx, renderer, atm, wt * ls, w, h, timeOfDay);
            }
            if (this.lightningAlpha > 0.01) {
                ctx.save();
                ctx.fillStyle = `rgba(225, 240, 255, ${(this.lightningAlpha * ls).toFixed(3)})`;
                ctx.fillRect(0, 0, w, h);
                ctx.restore();
            }
        }

        // PRECIPITATION: Read-only projection of World-Space 2-phase rain/hail/snow/tumbleweed
        if (layers.precipitation.enabled && layers.precipitation.opacityScale > 0) {
            const ls = layers.precipitation.opacityScale;
            for (const [wId, wt] of activeEntries) {
                const pr = this.cfg.presets[wId]?.precipitation;
                if (!pr) continue;
                this._renderPrecipitationLayer(ctx, renderer, pr, wt * ls, w, h);
            }
        }

        // WIND: Read-only projection of World-Space WindBlown / LongWindBlown gusts
        if (layers.wind.enabled && layers.wind.opacityScale > 0) {
            const ls = layers.wind.opacityScale;
            for (const [wId, wt] of activeEntries) {
                const wn = this.cfg.presets[wId]?.wind;
                if (!wn) continue;
                this._renderWindLayer(ctx, renderer, wn, wt * ls, w, h);
            }
        }

        // FOREGROUND: World-locked 1:1 Sandstorm veil (no fractional parallax dragging!)
        if (layers.foreground.enabled && layers.foreground.opacityScale > 0) {
            const ls = layers.foreground.opacityScale;
            for (const [wId, wt] of activeEntries) {
                const fg = this.cfg.presets[wId]?.foreground;
                if (!fg) continue;
                this._renderForegroundLayer(ctx, fg, wt * ls, w, h, camX, camY, camScale, playerScrX, playerScrY);
            }
        }

        ctx.restore();
    }

    _renderGroundFogPatches(ctx, renderer, gf, weight, w, h, camScale, playerScrX, playerScrY) {
        const primaryPatch = this._getFeatheredFogPatch(gf.asset || 'fogWhiteCoF');
        if (!primaryPatch) return;
        const secondaryPatch = gf.secondaryAsset ? this._getFeatheredFogPatch(gf.secondaryAsset) : null;

        const minSize = gf.minSize || 135;
        const maxSize = gf.maxSize || 235;
        const clearR = this.cfg.performance?.playerClarityRadius || 135;

        ctx.save();
        ctx.imageSmoothingEnabled = true;

        for (let i = 0; i < this._fogPool.length; i++) {
            const p = this._fogPool[i];
            if (!p.active) continue;

            const scr = this._worldToScreen(renderer, p.positionX, p.positionY, w, h);
            const drawW = (minSize + (maxSize - minSize) * p.sizeNorm) * Math.max(0.8, Math.min(1.45, camScale * 0.65));
            const drawH = drawW * 0.72;

            if (scr.x + drawW * 0.5 < -20 || scr.x - drawW * 0.5 > w + 20 || scr.y + drawH * 0.5 < -20 || scr.y - drawH * 0.5 > h + 20) {
                continue;
            }

            // Smooth fade-in and fade-out at start/end of particle lifetime
            const lifeFade = Math.min(1, p.age / 1.8) * Math.min(1, Math.max(0, (p.lifetime - p.age) / 2.0));
            const breath = 0.78 + 0.22 * Math.sin(this.time * 0.55 + p.phase);
            const distToPlayer = Math.hypot(scr.x - playerScrX, scr.y - playerScrY);
            const playerClear = distToPlayer < clearR ? (0.35 + 0.65 * (distToPlayer / clearR)) : 1.0;

            const alpha = Math.min(0.55, (gf.opacity || 0.22) * weight * p.alphaJitter * breath * lifeFade * playerClear);
            if (alpha <= 0.005) continue;

            const img = (p.useSecondary && secondaryPatch) ? secondaryPatch : primaryPatch;
            ctx.globalAlpha = alpha;
            ctx.drawImage(img, Math.floor(scr.x - drawW * 0.5), Math.floor(scr.y - drawH * 0.5), Math.round(drawW), Math.round(drawH));
        }

        ctx.restore();
    }

    _renderAtmosphericLayer(ctx, renderer, atm, weight, w, h, timeOfDay) {
        if (atm.lightRays) {
            const lr = atm.lightRays;
            const isDay = timeOfDay >= 0.20 && timeOfDay <= 0.78;
            if (!lr.dayOnly || isDay) {
                const entry = this.getAsset(lr.asset || 'redLightRays');
                if (entry) {
                    const dayPulse = lr.dayOnly ? Math.sin(((timeOfDay - 0.20) / 0.58) * Math.PI) : 1.0;
                    const alpha = (lr.opacity || 0.10) * weight * Math.max(0.15, dayPulse);
                    ctx.save();
                    ctx.globalCompositeOperation = lr.blend || 'screen';
                    ctx.globalAlpha = Math.min(0.45, alpha);
                    const sway = Math.sin(this.time * 0.28) * 36;
                    ctx.drawImage(entry.img, sway - 60, -20, w + 120, h * 0.68);
                    ctx.restore();
                }
            }
        }

        if (atm.smoke) {
            const sm = atm.smoke;
            const entry = this.getAsset(sm.asset || 'smoke');
            if (entry) {
                const fw = entry.def.frameW;
                const fh = entry.def.frameH;
                const cols = Math.min(entry.def.cols, Math.max(1, Math.floor(entry.img.naturalWidth / fw)));
                const fps = entry.def.fps || 8;
                const scale = sm.scale || 2.4;
                const dw = fw * scale;
                const dh = fh * scale;
                const srcImg = this._getDrawableSprite(sm.asset || 'smoke', entry, sm.tint);

                ctx.save();
                for (let i = 0; i < this._smokePool.length; i++) {
                    const p = this._smokePool[i];
                    if (!p.active) continue;
                    const scr = this._worldToScreen(renderer, p.positionX, p.positionY, w, h);
                    if (scr.x < -dw || scr.x > w + dw || scr.y < -dh || scr.y > h + dh) continue;

                    const lifeFade = Math.min(1, p.age / 0.5) * Math.min(1, Math.max(0, (p.lifetime - p.age) / 0.8));
                    ctx.globalAlpha = Math.min(0.85, (sm.opacity || 0.35) * weight * lifeFade);
                    const frame = Math.floor(this.time * fps + p.phase) % cols;
                    ctx.drawImage(srcImg, frame * fw, 0, fw, fh, Math.floor(scr.x - dw * 0.5), Math.floor(scr.y - dh * 0.5), dw, dh);
                }
                ctx.restore();
            }
        }
    }

    _renderPrecipitationLayer(ctx, renderer, pr, weight, w, h) {
        const entry = this.getAsset(pr.asset);
        if (!entry) return;

        const fw = entry.def.frameW;
        const fh = entry.def.frameH;
        const cols = Math.min(entry.def.cols, Math.max(1, Math.floor(entry.img.naturalWidth / fw)));
        const rows = pr.multiRow ? Math.min(entry.def.rows || 1, Math.max(1, Math.floor(entry.img.naturalHeight / fh))) : 1;
        const fallFrames = (Array.isArray(entry.def.fallFrames) && entry.def.fallFrames.length > 0) ? entry.def.fallFrames : [0];
        const splashFrames = (!pr.noSplash && Array.isArray(entry.def.splashFrames) && entry.def.splashFrames.length > 0)
            ? entry.def.splashFrames : [];
        const splashFps = entry.def.splashFps || 13;
        const fps = entry.def.fps || 12;

        const scale = pr.scale || 2.5;
        const dw = Math.round(fw * scale);
        const dh = Math.round(fh * scale);
        const srcImg = this._getDrawableSprite(pr.asset, entry, pr.tint);

        ctx.save();
        ctx.globalAlpha = Math.min(1, (pr.opacity ?? 0.95) * weight);

        for (let i = 0; i < this._precipPool.length; i++) {
            const p = this._precipPool[i];
            if (!p.active) continue;

            const scr = this._worldToScreen(renderer, p.positionX, p.positionY, w, h);
            if (scr.x < -dw || scr.x > w + dw || scr.y < -dh || scr.y > h + dh) continue;

            const row = rows > 1 ? (p.row % rows) : 0;
            let frameIdx = 0;

            if (pr.mode === 'rain_drop') {
                if (p.state === 'falling') {
                    const fIdx = Math.floor(this.time * 8 + p.phase) % fallFrames.length;
                    frameIdx = fallFrames[fIdx] % cols;
                } else if (splashFrames.length > 0) {
                    const sIdx = Math.min(splashFrames.length - 1, Math.floor(p.splashTime * splashFps));
                    frameIdx = splashFrames[sIdx] % cols;
                }
            } else {
                frameIdx = Math.floor(this.time * fps + p.phase) % cols;
            }

            ctx.drawImage(
                srcImg,
                frameIdx * fw, row * fh, fw, fh,
                Math.floor(scr.x - dw * 0.5),
                Math.floor(scr.y - dh * 0.85),
                dw, dh
            );
        }

        ctx.restore();
    }

    _renderWindLayer(ctx, renderer, wn, weight, w, h) {
        const primaryEntry = this.getAsset(wn.asset || 'windBlown');
        const secondaryEntry = wn.secondaryAsset ? this.getAsset(wn.secondaryAsset) : null;
        if (!primaryEntry && !secondaryEntry) return;

        const primaryCap = wn.count || 8;
        const scale = wn.scale || 3.4;

        ctx.save();
        for (let i = 0; i < this._windPool.length; i++) {
            const p = this._windPool[i];
            if (!p.active) continue;

            const entry = (i >= primaryCap && secondaryEntry) ? secondaryEntry : primaryEntry;
            if (!entry) continue;

            const fw = entry.def.frameW;
            const fh = entry.def.frameH;
            const cols = Math.min(entry.def.cols, Math.max(1, Math.floor(entry.img.naturalWidth / fw)));
            const fps = entry.def.fps || 16;
            const dw = Math.round(fw * scale);
            const dh = Math.round(fh * scale);

            const scr = this._worldToScreen(renderer, p.positionX, p.positionY, w, h);
            if (scr.x < -dw || scr.x > w + dw || scr.y < -dh || scr.y > h + dh) continue;

            const lifeFade = Math.min(1, p.age / 0.35) * Math.min(1, Math.max(0, (p.lifetime - p.age) / 0.5));
            ctx.globalAlpha = Math.min(0.85, (wn.opacity || 0.45) * weight * lifeFade);
            const frame = Math.floor(this.time * fps + p.phase) % cols;
            ctx.drawImage(entry.img, frame * fw, 0, fw, fh, Math.floor(scr.x - dw * 0.5), Math.floor(scr.y - dh * 0.5), dw, dh);
        }
        ctx.restore();
    }

    /**
     * Sandstorm foreground veil anchored 1:1 to World Space (no fractional parallax dragging!).
     */
    _renderForegroundLayer(ctx, fg, weight, w, h, camX, camY, camScale, playerScrX, playerScrY) {
        if (!Array.isArray(fg.scrollLayers) || fg.scrollLayers.length === 0) return;
        const useCutout = !!fg.clarityCutout;
        let targetCtx = ctx;

        if (useCutout) {
            targetCtx = this._ensureFgCanvas(w, h);
            targetCtx.clearRect(0, 0, w, h);
            targetCtx.imageSmoothingEnabled = true;
        }

        for (let i = 0; i < fg.scrollLayers.length; i++) {
            const sl = fg.scrollLayers[i];
            const entry = this.getAsset(sl.asset);
            if (!entry) continue;
            // 1:1 World-Space anchor (-camX * camScale) + independent wind drift
            this._drawTiledScroll(
                targetCtx, entry.img, w, h,
                sl.scale || 1.0,
                this.time * (sl.speedX || 240) - camX * camScale,
                this.time * (sl.speedY || 10) - camY * camScale,
                (sl.opacity || 0.55) * weight,
                'source-over'
            );
        }

        if (useCutout) {
            const clearR = this.cfg.performance?.playerClarityRadius || 135;
            targetCtx.save();
            targetCtx.globalCompositeOperation = 'destination-out';
            const grad = targetCtx.createRadialGradient(
                playerScrX, playerScrY, clearR * 0.20,
                playerScrX, playerScrY, clearR
            );
            grad.addColorStop(0, 'rgba(0,0,0,0.72)');
            grad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            targetCtx.fillStyle = grad;
            targetCtx.beginPath();
            targetCtx.arc(playerScrX, playerScrY, clearR, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.restore();

            ctx.drawImage(this._fgCanvas, 0, 0);
        }
    }

    _drawTiledScroll(ctx, img, w, h, scale, offsetX, offsetY, alpha, blendMode) {
        if (!img || !img.naturalWidth || !img.naturalHeight || alpha <= 0.004) return;
        const tw = Math.max(16, Math.round(img.naturalWidth * scale));
        const th = Math.max(16, Math.round(img.naturalHeight * scale));
        const ox = ((offsetX % tw) + tw) % tw;
        const oy = ((offsetY % th) + th) % th;

        ctx.save();
        ctx.globalCompositeOperation = blendMode || 'source-over';
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        for (let y = oy - th; y < h; y += th) {
            for (let x = ox - tw; x < w; x += tw) {
                ctx.drawImage(img, Math.floor(x), Math.floor(y), tw, th);
            }
        }
        ctx.restore();
    }
}

window.WeatherEffectsEngine = WeatherEffectsEngine;
