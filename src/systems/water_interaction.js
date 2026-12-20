/**
 * Island Adventure - Dynamic Water Interaction & Collision Effects System
 * -----------------------------------------------------------------------
 * Pixel-art, pooled, World-Space decoupled water interaction for 2D Low Top-down:
 *   1. Water Detection & Depth (reuses world.isWaterTileId, placed bridges & generator elevation)
 *   2. Water Splash Droplets (pooled, ballistic World-Space arcs with height z + gravity)
 *   3. Water Ripples (pooled, organic multi-ring segmented pixel ellipses — never mechanical circles)
 *   4. Water Wake (pooled, directional fading V-trail behind moving characters in water)
 *   5. Split Depth Rendering:
 *        - Surface pass (Ripples + Wake): rendered AFTER terrain/floors, BEFORE player/entities
 *        - Airborne pass (Splash Droplets): rendered AFTER entities so droplets arc cleanly above feet
 *
 * Physics Rule:
 *   Player speed ONLY determines initial spawn intensity & cadence. Once spawned, every
 *   particle/ripple/wake node moves independently in World Space (zero camera/player drag).
 */

const WATER_INTERACTION_CONFIG = {
    pools: {
        maxRipples: 64,
        maxWakeNodes: 56,
        maxDroplets: 96
    },
    cadence: {
        walkStepDistance: 15,       // World px between footstep splashes while walking
        runStepDistance: 12,        // World px between footstep splashes while running
        wakeEmitDistance: 7.5,      // World px between wake trail nodes
        idleRippleInterval: 1.65,   // Seconds between gentle ambient ripples when standing still
        runSpeedThreshold: 68       // World px/sec threshold separating walk vs run in water
    },
    depthMultipliers: {
        shallow: { splashCount: 1.0, rippleScale: 0.90, wakeAlpha: 0.72, dropletSpeed: 0.92 },
        medium:  { splashCount: 1.45, rippleScale: 1.25, wakeAlpha: 0.95, dropletSpeed: 1.15 },
        deep:    { splashCount: 1.6, rippleScale: 1.35, wakeAlpha: 1.0, dropletSpeed: 1.20 }
    },
    palette: {
        rippleBright: '#d6f2ff',
        rippleMid:    '#90d5f7',
        wakeCore:     '#cceeff',
        wakeEdge:     '#78c6ed',
        dropletCore:  '#e8f8ff',
        dropletMid:   '#8cd4f8',
        dropletDeep:  '#55aee0'
    }
};

class WaterInteractionSystem {
    constructor(config = null) {
        this.cfg = config || WATER_INTERACTION_CONFIG;

        // Pre-allocated Object Pools (zero per-frame GC)
        this._ripples = this._createRipplePool(this.cfg.pools.maxRipples);
        this._wakes = this._createWakePool(this.cfg.pools.maxWakeNodes);
        this._droplets = this._createDropletPool(this.cfg.pools.maxDroplets);

        // Per-entity tracking (WeakMap keyed by player or monster instance)
        this._trackers = new WeakMap();
        this._activeRippleCount = 0;
        this._activeWakeCount = 0;
        this._activeDropletCount = 0;
    }

    _createRipplePool(size) {
        const arr = new Array(size);
        for (let i = 0; i < size; i++) {
            arr[i] = {
                active: false,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                radius: 2,
                maxRadius: 12,
                age: 0,
                lifetime: 0.7,
                aspect: 0.62,       // Low top-down perspective oval ratio
                alpha: 0.7,
                seed: 0,
                color: '#d6f2ff'
            };
        }
        return arr;
    }

    _createWakePool(size) {
        const arr = new Array(size);
        for (let i = 0; i < size; i++) {
            arr[i] = {
                active: false,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                dirX: 1,
                dirY: 0,
                width: 4,
                maxWidth: 11,
                age: 0,
                lifetime: 0.85,
                alpha: 0.55
            };
        }
        return arr;
    }

    _createDropletPool(size) {
        const arr = new Array(size);
        for (let i = 0; i < size; i++) {
            arr[i] = {
                active: false,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                z: 0,               // Height above water surface (world px)
                vz: 0,              // Vertical velocity
                gravity: 195,       // Downward vertical acceleration
                age: 0,
                lifetime: 0.45,
                size: 2,
                color: '#e8f8ff'
            };
        }
        return arr;
    }

    reset() {
        for (let i = 0; i < this._ripples.length; i++) this._ripples[i].active = false;
        for (let i = 0; i < this._wakes.length; i++) this._wakes[i].active = false;
        for (let i = 0; i < this._droplets.length; i++) this._droplets[i].active = false;
        this._trackers = new WeakMap();
    }

    /**
     * Queries existing World tile & elevation systems to determine if world foot point (wxPx, wyPx)
     * is in water and returns its real depth tier ('shallow' | 'medium' | 'deep') or null.
     * Respects placed bridges/floors (standing on a bridge over water is NOT in water).
     */
    sampleWaterAt(world, wxPx, wyPx) {
        if (!world || typeof world.isWaterTileId !== 'function') return null;
        const tx = Math.floor(wxPx / TILE_SIZE);
        const ty = Math.floor(wyPx / TILE_SIZE);

        // If a wooden floor/bridge is placed on this tile, entity is walking on the bridge
        if (typeof world.getPlacedFloorAt === 'function' && world.getPlacedFloorAt(tx, ty)) {
            return null;
        }
        const chunkKey = world.getChunkKey ? world.getChunkKey(Math.floor(tx / CHUNK_SIZE), Math.floor(ty / CHUNK_SIZE)) : null;
        const chunk = chunkKey && world.chunks ? world.chunks.get(chunkKey) : null;
        if (chunk && chunk.placedFloors && chunk.placedFloors.has(`${tx},${ty}`)) {
            return null;
        }

        const tileId = world.peekTileIdAt ? world.peekTileIdAt(tx, ty) : 0;
        if (!world.isWaterTileId(tileId)) return null;

        // Classify depth using existing world tile & generator elevation data
        const T = world.TILES || {};
        if (world.isPondWaterTileId && world.isPondWaterTileId(tileId)) return 'shallow';
        if (tileId === T.WATER_DEEP) return 'deep';

        let elev = -0.10;
        if (world.generator && typeof world.generator.getElevation === 'function') {
            elev = world.generator.getElevation(tx, ty);
        }
        if (tileId === T.WATER_FOAM || elev >= -0.16) return 'shallow';
        if (elev >= -0.30) return 'medium';
        return 'deep';
    }

    _getTracker(entity) {
        let tr = this._trackers.get(entity);
        if (!tr) {
            tr = {
                inWater: false,
                depth: null,
                lastX: entity.x || 0,
                lastY: entity.y || 0,
                stepDistAcc: 0,
                wakeDistAcc: 0,
                idleRippleTimer: 0.4 + Math.random() * 0.6,
                footSide: 1,
                soundCooldown: 0
            };
            this._trackers.set(entity, tr);
        }
        return tr;
    }

    /** Main per-frame update called from Game.update(dt). Decoupled from rendering. */
    update(game, dt) {
        if (!game || !game.world || dt <= 0) return;
        const safeDt = Math.min(0.1, dt);

        if (game.player && game.player.state !== 'dead') {
            this._updateEntityInteraction(game.player, game, safeDt, true);
        }

        // Optional lightweight support for wading mobs (throttled via pool limits)
        if (Array.isArray(game.monsters)) {
            const px = game.player ? game.player.x : 0;
            const py = game.player ? game.player.y : 0;
            for (let i = 0; i < game.monsters.length; i++) {
                const m = game.monsters[i];
                if (!m || m.isDead) continue;
                if (Math.abs(m.x - px) > 360 || Math.abs(m.y - py) > 260) continue;
                this._updateEntityInteraction(m, game, safeDt, false);
            }
        }

        this._stepPools(safeDt);
    }

    _updateEntityInteraction(entity, game, dt, isPlayer) {
        const tr = this._getTracker(entity);
        if (tr.soundCooldown > 0) tr.soundCooldown = Math.max(0, tr.soundCooldown - dt);

        // Foot contact point matches player hitbox (y + 8)
        const footX = entity.x;
        const footY = entity.y + 8;
        const depth = this.sampleWaterAt(game.world, footX, footY);
        const nowInWater = depth !== null;

        // Instantaneous movement vector & speed (used ONLY to determine interaction intensity!)
        const dx = entity.x - tr.lastX;
        const dy = entity.y - tr.lastY;
        const movedDist = Math.hypot(dx, dy);
        const speed = dt > 0.0001 ? (movedDist / dt) : 0;
        const dirX = movedDist > 0.001 ? (dx / movedDist) : (entity.facing || 1);
        const dirY = movedDist > 0.001 ? (dy / movedDist) : 0;

        tr.lastX = entity.x;
        tr.lastY = entity.y;

        // 1. ENTERING WATER
        if (nowInWater && !tr.inWater) {
            tr.inWater = true;
            tr.depth = depth;
            tr.stepDistAcc = 0;
            tr.wakeDistAcc = 0;
            tr.idleRippleTimer = 0.7;
            this.emitSplash(footX, footY, 'enter', depth, dirX, dirY, isPlayer ? 1.0 : 0.65);
            if (isPlayer && tr.soundCooldown <= 0 && typeof soundEngine !== 'undefined' && soundEngine.playHit) {
                soundEngine.playHit('water');
                tr.soundCooldown = 0.25;
            }
            return;
        }

        // 2. EXITING WATER
        if (!nowInWater && tr.inWater) {
            const prevDepth = tr.depth || 'shallow';
            tr.inWater = false;
            tr.depth = null;
            tr.stepDistAcc = 0;
            tr.wakeDistAcc = 0;
            // Spawn small exit splash right at the water-exit edge behind the character
            const exitX = footX - dirX * 4;
            const exitY = footY - dirY * 4;
            this.emitSplash(exitX, exitY, 'exit', prevDepth, dirX, dirY, isPlayer ? 0.8 : 0.5);
            return;
        }

        // 3. ON LAND — do nothing
        if (!nowInWater) return;

        tr.depth = depth;
        const isMoving = speed > 6.0;
        const isRunning = speed >= this.cfg.cadence.runSpeedThreshold;

        // 4. IDLE IN WATER — no continuous splash, only gentle ambient ripples
        if (!isMoving) {
            tr.idleRippleTimer -= dt;
            if (tr.idleRippleTimer <= 0) {
                const baseInt = this.cfg.cadence.idleRippleInterval;
                tr.idleRippleTimer = baseInt * (0.8 + Math.random() * 0.55);
                if (isPlayer) {
                    this._spawnRipple(
                        footX + (Math.random() - 0.5) * 3,
                        footY + (Math.random() - 0.5) * 2,
                        3.5, 9.5 + Math.random() * 2.5,
                        0.95 + Math.random() * 0.25,
                        0.36,
                        this.cfg.palette.rippleMid
                    );
                }
            }
            return;
        }

        // 5. WALKING / RUNNING IN WATER — step-cadence splashes + directional wake
        tr.stepDistAcc += movedDist;
        tr.wakeDistAcc += movedDist;

        const stepThreshold = isRunning ? this.cfg.cadence.runStepDistance : this.cfg.cadence.walkStepDistance;
        if (tr.stepDistAcc >= stepThreshold) {
            tr.stepDistAcc -= stepThreshold;
            tr.footSide = -tr.footSide;

            // Alternate left/right foot offset perpendicular to movement direction
            const perpX = -dirY * tr.footSide * 2.5;
            const perpY = dirX * tr.footSide * 1.8;
            const fx = footX + perpX;
            const fy = footY + perpY;

            const action = isRunning ? 'run' : 'walk';
            this.emitSplash(fx, fy, action, depth, dirX, dirY, isPlayer ? 1.0 : 0.55);

            if (isPlayer && tr.soundCooldown <= 0 && typeof soundEngine !== 'undefined' && soundEngine.playHit) {
                soundEngine.playHit('water');
                tr.soundCooldown = isRunning ? 0.22 : 0.34;
            }
        }

        // Directional wake nodes behind moving character
        if (tr.wakeDistAcc >= this.cfg.cadence.wakeEmitDistance) {
            tr.wakeDistAcc -= this.cfg.cadence.wakeEmitDistance;
            const dMult = this.cfg.depthMultipliers[depth] || this.cfg.depthMultipliers.shallow;
            const speedNorm = Math.min(1.5, speed / 75);
            this._spawnWakeNode(
                footX - dirX * 3.5,
                footY - dirY * 2.5,
                dirX, dirY,
                3.0 + speedNorm * 1.5,
                (7.5 + speedNorm * 5.0) * dMult.rippleScale,
                0.55 + speedNorm * 0.32,
                (0.32 + speedNorm * 0.20) * dMult.wakeAlpha * (isPlayer ? 1.0 : 0.65)
            );
        }
    }

    /**
     * Emits a physically decoupled World-Space splash + ripples based on action & water depth.
     * action: 'enter' | 'walk' | 'run' | 'exit'
     */
    emitSplash(wx, wy, action, depth = 'shallow', moveDirX = 1, moveDirY = 0, scaleMult = 1.0) {
        const dMult = this.cfg.depthMultipliers[depth] || this.cfg.depthMultipliers.shallow;
        const pal = this.cfg.palette;

        let count = 4;
        let speedBase = 26;
        let vzBase = 58;
        let rippleMax = 12;
        let rippleAlpha = 0.60;
        let backSpray = 0;

        if (action === 'enter') {
            count = 8;
            speedBase = 38;
            vzBase = 80;
            rippleMax = 16;
            rippleAlpha = 0.78;
        } else if (action === 'run') {
            count = 6;
            speedBase = 34;
            vzBase = 72;
            rippleMax = 14;
            rippleAlpha = 0.68;
            backSpray = 0.55;
        } else if (action === 'walk') {
            count = 3;
            speedBase = 20;
            vzBase = 48;
            rippleMax = 10;
            rippleAlpha = 0.52;
        } else if (action === 'exit') {
            count = 4;
            speedBase = 22;
            vzBase = 52;
            rippleMax = 11;
            rippleAlpha = 0.56;
        }

        const finalCount = Math.min(12, Math.max(2, Math.round(count * dMult.splashCount * scaleMult)));

        // Spawn ballistic water droplets in pure World Space
        for (let i = 0; i < finalCount; i++) {
            const angle = (Math.PI * 2 * i) / finalCount + (Math.random() - 0.5) * 0.75;
            const spd = speedBase * dMult.dropletSpeed * (0.55 + Math.random() * 0.75);
            // Independent initial velocity (optional gentle backward spray kick when running, NEVER coupled afterward)
            const vx = Math.cos(angle) * spd - moveDirX * speedBase * backSpray * (0.4 + Math.random() * 0.6);
            const vy = Math.sin(angle) * spd * 0.65 - moveDirY * speedBase * backSpray * 0.5;
            const vz = vzBase * dMult.dropletSpeed * (0.65 + Math.random() * 0.55);
            const col = (i % 3 === 0) ? pal.dropletCore : ((i % 3 === 1) ? pal.dropletMid : pal.dropletDeep);
            const sz = (action === 'enter' || action === 'run') && (i % 2 === 0) ? 2 : 1.5;

            this._spawnDroplet(
                wx + (Math.random() - 0.5) * 3,
                wy + (Math.random() - 0.5) * 2,
                vx, vy, vz, sz, col
            );
        }

        // Spawn organic ripples (staggered pair on enter/run, single on walk/exit)
        const rMax = rippleMax * dMult.rippleScale * scaleMult;
        this._spawnRipple(wx, wy, 2.2, rMax, 0.62 + Math.random() * 0.22, rippleAlpha, pal.rippleBright);

        if (action === 'enter' || action === 'run') {
            this._spawnRipple(
                wx + (Math.random() - 0.5) * 2.5,
                wy + (Math.random() - 0.5) * 2.0,
                1.2, rMax * 0.72,
                0.48 + Math.random() * 0.18,
                rippleAlpha * 0.75,
                pal.rippleMid
            );
        }
    }

    _spawnRipple(wx, wy, startR, maxR, lifetime, alpha, color) {
        const pool = this._ripples;
        let slot = null;
        let oldest = pool[0];
        for (let i = 0; i < pool.length; i++) {
            if (!pool[i].active) { slot = pool[i]; break; }
            if (pool[i].age > oldest.age) oldest = pool[i];
        }
        const r = slot || oldest;
        r.active = true;
        r.positionX = wx;
        r.positionY = wy;
        r.velocityX = (Math.random() - 0.5) * 2.0; // Tiny independent surface drift
        r.velocityY = (Math.random() - 0.5) * 1.4;
        r.radius = startR;
        r.maxRadius = maxR;
        r.age = 0;
        r.lifetime = lifetime;
        r.aspect = 0.56 + Math.random() * 0.12;
        r.alpha = alpha;
        r.seed = Math.random() * Math.PI * 2;
        r.color = color;
    }

    _spawnWakeNode(wx, wy, dirX, dirY, startW, maxW, lifetime, alpha) {
        const pool = this._wakes;
        let slot = null;
        let oldest = pool[0];
        for (let i = 0; i < pool.length; i++) {
            if (!pool[i].active) { slot = pool[i]; break; }
            if (pool[i].age > oldest.age) oldest = pool[i];
        }
        const w = slot || oldest;
        w.active = true;
        w.positionX = wx;
        w.positionY = wy;
        // Independent outward dispersion velocity perpendicular to motion
        w.velocityX = -dirX * 3.5;
        w.velocityY = -dirY * 3.5;
        w.dirX = dirX;
        w.dirY = dirY;
        w.width = startW;
        w.maxWidth = maxW;
        w.age = 0;
        w.lifetime = lifetime;
        w.alpha = alpha;
    }

    _spawnDroplet(wx, wy, vx, vy, vz, size, color) {
        const pool = this._droplets;
        let slot = null;
        let oldest = pool[0];
        for (let i = 0; i < pool.length; i++) {
            if (!pool[i].active) { slot = pool[i]; break; }
            if (pool[i].age > oldest.age) oldest = pool[i];
        }
        const d = slot || oldest;
        d.active = true;
        d.positionX = wx;
        d.positionY = wy;
        d.velocityX = vx;
        d.velocityY = vy;
        d.z = 0.5;
        d.vz = vz;
        d.gravity = 210 + Math.random() * 45;
        d.age = 0;
        d.lifetime = 0.55;
        d.size = size;
        d.color = color;
    }

    /** Pure World-Space Euler integration for all active water effects (independent of player/camera). */
    _stepPools(dt) {
        let rc = 0, wc = 0, dc = 0;

        for (let i = 0; i < this._ripples.length; i++) {
            const r = this._ripples[i];
            if (!r.active) continue;
            r.age += dt;
            if (r.age >= r.lifetime) { r.active = false; continue; }
            r.positionX += r.velocityX * dt;
            r.positionY += r.velocityY * dt;
            const t = r.age / r.lifetime;
            // Ease-out expansion (fast at impact, slows as wave spreads)
            const ease = 1 - (1 - t) * (1 - t);
            r.radius = 2.0 + (r.maxRadius - 2.0) * ease;
            rc++;
        }

        for (let i = 0; i < this._wakes.length; i++) {
            const w = this._wakes[i];
            if (!w.active) continue;
            w.age += dt;
            if (w.age >= w.lifetime) { w.active = false; continue; }
            w.positionX += w.velocityX * dt;
            w.positionY += w.velocityY * dt;
            const t = w.age / w.lifetime;
            w.width = 3.0 + (w.maxWidth - 3.0) * (1 - (1 - t) * (1 - t));
            wc++;
        }

        for (let i = 0; i < this._droplets.length; i++) {
            const d = this._droplets[i];
            if (!d.active) continue;
            d.age += dt;
            d.positionX += d.velocityX * dt;
            d.positionY += d.velocityY * dt;
            d.vz -= d.gravity * dt;
            d.z += d.vz * dt;
            // Land back on water surface -> deactivate cleanly
            if (d.z <= 0 || d.age >= d.lifetime) {
                d.active = false;
                continue;
            }
            dc++;
        }

        this._activeRippleCount = rc;
        this._activeWakeCount = wc;
        this._activeDropletCount = dc;
    }

    /**
     * SURFACE LAYER RENDER (called inside world camera transform: AFTER terrain/floors, BEFORE player/entities).
     * Draws pixel-art Water Wake & organic segmented Water Ripples on the water surface.
     */
    renderSurface(ctx, renderer) {
        if (this._activeRippleCount === 0 && this._activeWakeCount === 0) return;
        const pal = this.cfg.palette;

        ctx.save();
        ctx.imageSmoothingEnabled = false;

        // 1. Directional Water Wake V-trails (drawn first on water surface)
        if (this._activeWakeCount > 0) {
            for (let i = 0; i < this._wakes.length; i++) {
                const w = this._wakes[i];
                if (!w.active) continue;
                const t = w.age / w.lifetime;
                const fade = (1 - t) * (1 - t) * w.alpha;
                if (fade <= 0.02) continue;

                // Two symmetrical V-crest foam pixels spreading perpendicular to travel direction
                const perpX = -w.dirY;
                const perpY = w.dirX;
                const halfSpread = w.width * 0.55;
                const lx = Math.round(w.positionX + perpX * halfSpread);
                const ly = Math.round(w.positionY + perpY * halfSpread);
                const rx = Math.round(w.positionX - perpX * halfSpread);
                const ry = Math.round(w.positionY - perpY * halfSpread);

                ctx.globalAlpha = fade;
                ctx.fillStyle = t < 0.35 ? pal.wakeCore : pal.wakeEdge;
                ctx.fillRect(lx, ly, 2, 1);
                ctx.fillRect(rx, ry, 2, 1);

                if (t < 0.45) {
                    ctx.globalAlpha = fade * 0.55;
                    ctx.fillStyle = pal.wakeEdge;
                    ctx.fillRect(Math.round(w.positionX), Math.round(w.positionY), 2, 1);
                }
            }
        }

        // 2. Organic Pixel-Art Segmented Ripples (broken arcs — NOT mechanical solid circles)
        if (this._activeRippleCount > 0) {
            for (let i = 0; i < this._ripples.length; i++) {
                const r = this._ripples[i];
                if (!r.active) continue;
                const t = r.age / r.lifetime;
                const fade = Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * (1 - t) * r.alpha;
                if (fade <= 0.02) continue;

                const rx = r.radius;
                const ry = r.radius * r.aspect;
                const steps = Math.max(8, Math.min(20, Math.round(rx * 1.6)));

                ctx.fillStyle = r.color;
                for (let s = 0; s < steps; s++) {
                    const ang = (s / steps) * Math.PI * 2 + r.seed;
                    // Organic pixel break-up so the wave ring looks natural, never a stiff geometric ring
                    const waveMask = Math.sin(ang * 3 + r.seed * 2);
                    if (waveMask < -0.35 && t > 0.25) continue;

                    const px = Math.round(r.positionX + Math.cos(ang) * rx);
                    const py = Math.round(r.positionY + Math.sin(ang) * ry);
                    ctx.globalAlpha = fade * (waveMask > 0.2 ? 1.0 : 0.65);
                    ctx.fillRect(px, py, 1, 1);
                }
            }
        }

        ctx.restore();
    }

    /**
     * AIRBORNE SPLASH LAYER RENDER (called inside world camera transform: AFTER depth objects).
     * Draws ballistic water droplets arcing above the water surface using camera up-basis!
     */
    renderDroplets(ctx, renderer) {
        if (this._activeDropletCount === 0) return;
        const basis = (renderer && renderer.getViewBasis) ? renderer.getViewBasis() : { ux: 0, uy: -1 };

        ctx.save();
        ctx.imageSmoothingEnabled = false;

        for (let i = 0; i < this._droplets.length; i++) {
            const d = this._droplets[i];
            if (!d.active) continue;
            const t = d.age / d.lifetime;
            const alpha = Math.min(1, (1 - t * 0.85) * 0.95);
            if (alpha <= 0.02) continue;

            // Project height z along camera view-up vector so arcs look vertical at any Q/E rotation
            const drawX = Math.round(d.positionX + basis.ux * d.z);
            const drawY = Math.round(d.positionY + basis.uy * d.z);
            const sz = d.size >= 2 && d.z > 2 ? 2 : 1;

            ctx.globalAlpha = alpha;
            ctx.fillStyle = d.color;
            ctx.fillRect(drawX, drawY, sz, sz);
        }

        ctx.restore();
    }
}

window.WATER_INTERACTION_CONFIG = WATER_INTERACTION_CONFIG;
window.WaterInteractionSystem = WaterInteractionSystem;
