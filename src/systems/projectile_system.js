/**
 * Island Adventure - Realistic Parabolic Throwing & Bow Shooting System
 * ---------------------------------------------------------------------
 * Unified 3D-in-2.5D parabolic projectile physics shared identically between
 * live projectiles and real-time trajectory previews, with full mountain
 * elevation, obstacle clearance, hold-and-drag aiming, and movement locking.
 */

const ProjectileSystem = {
    // Reusable aiming state (avoids per-frame allocation)
    aim: {
        active: false,
        mode: null,            // 'stone' | 'arrow'
        slotIndex: -1,
        downScreenX: 0,
        downScreenY: 0,
        angle: 0,
        power: 0,
        targetPower: 0,
        drawTime: 0,
        dir4: 'down',
        recoveryTimer: 0,
        lastMode: null,
        previewCount: 0,
        previewHitType: 'ground', // 'ground' | 'mountain' | 'obstacle' | 'monster'
        previewLandX: 0,
        previewLandY: 0,
        previewLandZ: 0
    },

    // Pre-allocated trajectory preview buffer
    _previewPoints: Array.from({ length: 48 }, () => ({ x: 0, y: 0, zHeight: 0, terrainH: 0 })),
    _simScratch: { x: 0, y: 0, vx: 0, vy: 0, zHeight: 0, vz: 0, prevTerrainH: 0, dist: 0, life: 0 },

    // Anti-farming & variety tracker for throwing XP
    _throwTracker: {
        lowValueStreak: 0,
        lastThrowTime: 0,
        lastDirBucket: -1
    },

    getConfig() {
        return typeof PROJECTILE_CONFIG !== 'undefined' ? PROJECTILE_CONFIG : null;
    },

    // ================== THROWING SKILL PROGRESSION ==================
    ensureThrowingSkill(player) {
        if (!player) return { xp: 0, level: 1 };
        if (!player.skills) player.skills = {};
        const key = this.getConfig()?.throwingSkill?.skillKey || 'throwing';
        const raw = player.skills[key];
        if (typeof raw === 'number') {
            player.skills[key] = { xp: Math.max(0, raw), level: this.calcThrowingLevel(raw) };
        } else if (!raw || typeof raw !== 'object') {
            player.skills[key] = { xp: 0, level: 1 };
        } else {
            raw.xp = Number.isFinite(raw.xp) ? Math.max(0, raw.xp) : 0;
            raw.level = this.calcThrowingLevel(raw.xp);
        }
        return player.skills[key];
    },

    calcThrowingLevel(xp) {
        const sCfg = this.getConfig()?.throwingSkill;
        const thresholds = sCfg?.levelXpThresholds || [0, 35, 90, 175, 290, 440, 630, 860];
        let lvl = 1;
        for (let i = 0; i < thresholds.length; i++) {
            if (xp >= thresholds[i]) lvl = i + 1;
            else break;
        }
        return Math.min(sCfg?.maxLevel || thresholds.length, lvl);
    },

    /** Continuous skill mastery [0..1] for smooth, jump-free accuracy improvement. */
    getThrowingMastery(player) {
        const sCfg = this.getConfig()?.throwingSkill;
        const thresholds = sCfg?.levelXpThresholds || [0, 35, 90, 175, 290, 440, 630, 860];
        const maxXp = thresholds[thresholds.length - 1] || 860;
        const data = this.ensureThrowingSkill(player);
        return Math.max(0, Math.min(1, data.xp / Math.max(1, maxXp)));
    },

    getThrowingAccuracy(player) {
        const aCfg = this.getConfig()?.throwingSkill?.accuracy;
        if (!aCfg) return 0.5;
        const m = this.getThrowingMastery(player);
        const curved = Math.pow(m, aCfg.curveExponent || 0.85);
        return aCfg.initialAccuracy + (aCfg.maxAccuracy - aCfg.initialAccuracy) * curved;
    },

    getThrowingStageInfo(player) {
        const sCfg = this.getConfig()?.throwingSkill;
        const data = this.ensureThrowingSkill(player);
        const names = sCfg?.stageNames || ['Tập Sự'];
        const thresholds = sCfg?.levelXpThresholds || [0];
        const lvl = data.level;
        const curFloor = thresholds[lvl - 1] || 0;
        const nextCeil = thresholds[lvl] ?? curFloor;
        const accuracy = this.getThrowingAccuracy(player);
        return {
            level: lvl,
            maxLevel: sCfg?.maxLevel || names.length,
            stageName: names[Math.min(names.length - 1, lvl - 1)],
            xp: data.xp,
            curFloor,
            nextCeil,
            accuracy
        };
    },

    /** Triangular bell-curve random in [-1, 1] (centered near 0 so beginners still occasionally hit). */
    _bellRand() {
        return Math.random() + Math.random() - 1;
    },

    /** Computes actual launch angle & velocity multipliers from intended parameters and player throwing skill. */
    applyThrowingAccuracy(intendedAngle, intendedPower, player) {
        const aCfg = this.getConfig()?.throwingSkill?.accuracy;
        if (!aCfg) return { actualAngle: intendedAngle, speedMult: 1, vzMult: 1, inaccuracy: 0 };

        const acc = this.getThrowingAccuracy(player);
        const inaccuracy = Math.max(aCfg.minRandomVariation || 0.03, 1 - acc);

        // Isotropic deviation across all 4 cardinal & diagonal directions
        const angleOffset = this._bellRand() * aCfg.maxAngleDeviationRad * inaccuracy;
        const speedMult = 1 + this._bellRand() * aCfg.maxVelocityVariation * inaccuracy;
        const vzMult = 1 + this._bellRand() * aCfg.maxVzVariation * inaccuracy;

        return {
            actualAngle: intendedAngle + angleOffset,
            speedMult: Math.max(0.65, Math.min(1.35, speedMult)),
            vzMult: Math.max(0.70, Math.min(1.30, vzMult)),
            inaccuracy
        };
    },

    /** Awards throwing XP upon stone impact/landing, with diminishing returns for repetitive ground-only throws. */
    awardThrowingXp(game, proj, hitType) {
        if (!game?.player || !proj || proj.type !== 'stone' || proj.xpAwarded) return;
        proj.xpAwarded = true;

        const sCfg = this.getConfig()?.throwingSkill;
        const xCfg = sCfg?.xp;
        if (!xCfg) return;

        const player = game.player;
        const data = this.ensureThrowingSkill(player);
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
        const tr = this._throwTracker;

        // Reset diminishing streak if enough time has passed
        if (now - tr.lastThrowTime > xCfg.diminishingWindowSec) {
            tr.lowValueStreak = 0;
        }
        tr.lastThrowTime = now;

        const dist = proj.dist || 0;
        const isMonsterHit = hitType === 'monster';
        const isObstacleHit = hitType === 'obstacle';
        const isLowValue = !isMonsterHit && !isObstacleHit;

        let xp = dist >= xCfg.minEffectiveDistPx ? xCfg.baseThrowXp : xCfg.baseThrowXp * 0.25;
        xp += Math.min(xCfg.maxDistanceXp, dist * xCfg.distanceXpMult);

        if (isMonsterHit) {
            xp += xCfg.hitMonsterXp;
            if (dist >= xCfg.longRangeThresholdPx) {
                xp += xCfg.longRangeHitBonus;
            }
            tr.lowValueStreak = 0;
        } else if (isObstacleHit) {
            xp += xCfg.hitObstacleXp;
            tr.lowValueStreak = Math.max(0, tr.lowValueStreak - 1);
        }

        // Accuracy bonus relative to intended landing point
        if (Number.isFinite(proj.intendedLandX) && Number.isFinite(proj.intendedLandY) && dist >= xCfg.minEffectiveDistPx) {
            const err = Math.hypot(proj.x - proj.intendedLandX, proj.y - proj.intendedLandY);
            if (err < xCfg.accuracyRadiusPx) {
                const accRatio = 1 - err / xCfg.accuracyRadiusPx;
                xp += accRatio * xCfg.accuracyBonusMax * (isMonsterHit ? 1.0 : 0.45);
            }
        }

        // Variety bonus when throwing in a different 8-way direction bucket
        const dirBucket = ((Math.round((proj.intendedAngle || 0) / (Math.PI / 4)) % 8) + 8) % 8;
        if (dirBucket !== tr.lastDirBucket && dist >= xCfg.minEffectiveDistPx) {
            xp += xCfg.varietyBonusXp;
        }
        tr.lastDirBucket = dirBucket;

        // Diminishing returns for repetitive ground-only throws
        if (isLowValue) {
            const mult = Math.max(xCfg.diminishingMinMult, Math.pow(xCfg.diminishingDecay, tr.lowValueStreak));
            xp *= mult;
            tr.lowValueStreak++;
        }

        const gained = Math.round(xp * 10) / 10;
        if (gained <= 0) return;

        const prevLevel = data.level;
        data.xp = Math.round((data.xp + gained) * 10) / 10;
        data.level = this.calcThrowingLevel(data.xp);

        if (data.level > prevLevel) {
            const info = this.getThrowingStageInfo(player);
            if (typeof soundEngine !== 'undefined' && soundEngine.playLevelUp) soundEngine.playLevelUp();
            game.addFloatingText?.(player.x, player.y - 28, `Ném Đá Lv.${info.level} (${info.stageName})!`, '#ffd166', 12);
        } else if (isMonsterHit && gained >= 4) {
            game.addFloatingText?.(player.x, player.y - 24, `+${Math.round(gained)} KN Ném`, '#a3e635', 10);
        }
    },

    /** Returns 'stone' or 'arrow' if the selected hotbar item uses hold-drag parabolic aiming. */
    getAimModeForItem(item) {
        if (!item || !item.id) return null;
        if (item.id === 'stone') return 'stone';
        if (item.id === 'wooden_bow') return 'arrow';
        return null;
    },

    isAiming() {
        return Boolean(this.aim.active);
    },

    /** Terrain surface height in world pixels at (x, y): z=1 -> 0px, z=3 -> 32px, z=5 -> 64px. */
    getTerrainHeightPx(world, x, y) {
        if (!world || typeof world.getTileZ !== 'function') return 0;
        const tx = Math.floor(x / TILE_SIZE);
        const ty = Math.floor(y / TILE_SIZE);
        const z = Math.max(1, world.getTileZ(tx, ty));
        const pxPerZ = this.getConfig()?.elevation?.pixelsPerZ || TILE_SIZE;
        return (z - 1) * pxPerZ;
    },

    /** Obstacle height above terrain for a solid world object. */
    getObstacleHeightPx(obj) {
        if (!obj || !obj.solid) return 0;
        const cfg = this.getConfig()?.elevation || { lowObstacleHeight: 12, tallObstacleHeight: 30 };
        if (/tree|pillar/i.test(obj.type || '')) return cfg.tallObstacleHeight;
        return cfg.lowObstacleHeight;
    },

    /** Computes launch velocity components (vx, vy, vz) from mode, angle, and normalized power [0..1]. */
    computeLaunchVelocity(mode, angle, power) {
        const pCfg = this.getConfig()?.projectiles?.[mode];
        if (!pCfg) return { vx: 0, vy: 0, vz: 0 };
        const p = Math.max(0, Math.min(1, power));
        const speed = pCfg.minSpeed + (pCfg.maxSpeed - pCfg.minSpeed) * p;
        const vz = pCfg.minVz + (pCfg.maxVz - pCfg.minVz) * (0.35 + 0.65 * p);
        return {
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            vz
        };
    },

    /** Begin hold-and-drag aiming; locks player movement immediately. */
    startAim(game, screenX, screenY) {
        const player = game?.player;
        if (!player || player.state === 'dead' || player.shieldRaised || player.liftedObject) return false;
        if (player.attackCooldown > 0) return false;

        const item = player.getSelectedItem ? player.getSelectedItem() : null;
        const mode = this.getAimModeForItem(item);
        if (!mode) return false;

        this.aim.active = true;
        this.aim.mode = mode;
        this.aim.slotIndex = player.selectedSlot;
        this.aim.downScreenX = screenX;
        this.aim.downScreenY = screenY;
        this.aim.power = 0;
        this.aim.targetPower = 0;
        this.aim.drawTime = 0;
        this.aim.previewCount = 0;

        player.vx = 0;
        player.vy = 0;
        player.isMoving = false;
        player.isAiming = true;

        this.updateAim(game, 0.016);
        return true;
    },

    /** Safely cancel aiming and restore player movement. */
    cancelAim(game) {
        if (!this.aim.active) return;
        this.aim.active = false;
        this.aim.mode = null;
        this.aim.power = 0;
        this.aim.targetPower = 0;
        this.aim.drawTime = 0;
        this.aim.previewCount = 0;
        if (game?.player) {
            game.player.isAiming = false;
        }
    },

    /** Update aim direction (4-direction facing + exact diagonal aim angle), smooth power, and trajectory preview. */
    updateAim(game, dt) {
        const cfg = this.getConfig();
        if (!cfg || !game?.player || !game?.world) return;

        if (this.aim.recoveryTimer > 0) {
            this.aim.recoveryTimer = Math.max(0, this.aim.recoveryTimer - dt);
        }

        if (!this.aim.active) return;

        const player = game.player;
        // Cancel safely if player died, switched slot, or lost item
        const item = player.getSelectedItem ? player.getSelectedItem() : null;
        if (player.state === 'dead' || player.selectedSlot !== this.aim.slotIndex || this.getAimModeForItem(item) !== this.aim.mode) {
            this.cancelAim(game);
            return;
        }

        // Keep player movement strictly locked while aiming
        player.vx = 0;
        player.vy = 0;
        player.isMoving = false;
        player.isAiming = true;

        // Direction follows mouse position relative to player
        const dx = (game.mouse?.worldX ?? player.x) - player.x;
        const dy = (game.mouse?.worldY ?? player.y) - (player.y + 4);
        if (Math.hypot(dx, dy) > 1) {
            this.aim.angle = Math.atan2(dy, dx);
            player.aimAngle = this.aim.angle;
        }

        // Update 4-direction visual facing according to screen-space angle (respecting 90° camera rotation)
        const camAngle = game.renderer?.camAngle || 0;
        const screenAngle = Math.atan2(
            Math.sin(this.aim.angle + camAngle),
            Math.cos(this.aim.angle + camAngle)
        );
        player.facing = Math.cos(screenAngle) < 0 ? -1 : 1;
        if (screenAngle >= -Math.PI / 4 && screenAngle < Math.PI / 4) player.dir4 = 'right';
        else if (screenAngle >= Math.PI / 4 && screenAngle < 3 * Math.PI / 4) player.dir4 = 'down';
        else if (screenAngle >= 3 * Math.PI / 4 || screenAngle < -3 * Math.PI / 4) player.dir4 = 'left';
        else player.dir4 = 'up';
        this.aim.dir4 = player.dir4;

        // Calculate pull/drag distance in screen pixels (supports both pull-from-click and distance-from-player)
        const mx = game.mouse?.x ?? this.aim.downScreenX;
        const my = game.mouse?.y ?? this.aim.downScreenY;
        const dragFromDown = Math.hypot(mx - this.aim.downScreenX, my - this.aim.downScreenY);

        let distFromPlayerScr = 0;
        if (game.renderer?.worldToScreen) {
            const pElev = this.getTerrainHeightPx(game.world, player.x, player.y + 8);
            const basis = game.renderer.getViewBasis ? game.renderer.getViewBasis() : { ux: 0, uy: -1 };
            const pScr = game.renderer.worldToScreen(
                player.x + basis.ux * pElev,
                player.y + basis.uy * pElev
            );
            distFromPlayerScr = Math.max(0, Math.hypot(mx - pScr.x, my - pScr.y) - 14);
        }

        const effectiveDrag = Math.max(dragFromDown, distFromPlayerScr);
        const dragNorm = Math.max(0, Math.min(1, (effectiveDrag - cfg.aiming.minDragPx) / Math.max(1, cfg.aiming.maxDragPx - cfg.aiming.minDragPx)));

        this.aim.drawTime += dt;
        if (this.aim.mode === 'arrow') {
            // Bow gradually accumulates draw tension up to dragNorm (or full draw while held)
            const timeCap = Math.min(1, this.aim.drawTime * cfg.aiming.bowDrawRate);
            this.aim.targetPower = Math.max(dragNorm * timeCap, Math.min(timeCap, Math.max(0.25, dragNorm)));
        } else {
            // Stone throw power controlled smoothly by drag distance
            this.aim.targetPower = dragNorm;
        }

        const lerp = 1 - Math.exp(-cfg.aiming.powerSmoothRate * Math.max(0.001, dt));
        this.aim.power += (this.aim.targetPower - this.aim.power) * lerp;

        this._computeTrajectoryPreview(game);
    },

    /** Release mouse to launch projectile (or cancel if below minimum threshold). */
    releaseAim(game) {
        if (!this.aim.active) return false;
        const cfg = this.getConfig();
        const mode = this.aim.mode;
        const pCfg = cfg?.projectiles?.[mode];
        const power = this.aim.power;
        const intendedAngle = this.aim.angle;
        const intendedLandX = this.aim.previewLandX;
        const intendedLandY = this.aim.previewLandY;
        const slotIndex = this.aim.slotIndex;

        this.cancelAim(game);

        if (!pCfg || !game?.player || !game?.world || power < pCfg.minPower) {
            return false;
        }

        const player = game.player;
        const item = player.hotbar?.[slotIndex];
        if (!item || this.getAimModeForItem(item) !== mode) return false;

        // Consume stone or deduct bow durability
        if (pCfg.consumesItem) {
            item.count = (item.count || 1) - 1;
            if (item.count <= 0) player.hotbar[slotIndex] = null;
            game.uiPack?.renderHotbar(game);
            game.refreshModalGrids?.();
        } else if (pCfg.durabilityCost && player.damageEquippedTool) {
            player.damageEquippedTool(pCfg.durabilityCost, game, slotIndex);
        }

        // Apply throwing skill deviation ONLY for stone throws (bows unaffected)
        let launchAngle = intendedAngle;
        let speedMult = 1.0;
        let vzMult = 1.0;
        if (mode === 'stone') {
            const dev = this.applyThrowingAccuracy(intendedAngle, power, player);
            launchAngle = dev.actualAngle;
            speedMult = dev.speedMult;
            vzMult = dev.vzMult;
        }

        // Launch physics state
        const startX = player.x + Math.cos(launchAngle) * 8;
        const startY = player.y + 4 + Math.sin(launchAngle) * 8;
        const startTerrainH = this.getTerrainHeightPx(game.world, player.x, player.y + 8);
        const startZHeight = startTerrainH + cfg.elevation.releaseHeight;
        const baseVel = this.computeLaunchVelocity(mode, launchAngle, power);
        const vel = {
            vx: baseVel.vx * speedMult,
            vy: baseVel.vy * speedMult,
            vz: baseVel.vz * vzMult
        };

        const dmg = Math.round(pCfg.baseDamage + pCfg.velocityDamageBonus * power);
        const canPierce = (pCfg.penetration || 0) > 0 && power >= (pCfg.penetrationPowerMin || 0.8);

        game.world.projectiles.push({
            isParabolic: true,
            type: mode,
            owner: 'player',
            x: startX,
            y: startY,
            vx: vel.vx,
            vy: vel.vy,
            zHeight: startZHeight,
            vz: vel.vz,
            prevTerrainH: startTerrainH,
            gravity: pCfg.gravity,
            mass: pCfg.mass,
            power,
            intendedPower: power,
            intendedAngle,
            intendedLandX,
            intendedLandY,
            xpAwarded: false,
            angle: launchAngle,
            spin: 0,
            life: 0,
            dist: 0,
            maxLife: pCfg.maxFlightTime,
            maxDistance: pCfg.maxDistance,
            hitRadius: pCfg.hitRadius,
            damage: dmg,
            impactForce: pCfg.impactForce * (0.5 + 0.5 * power),
            penetrationLeft: canPierce ? pCfg.penetration : 0,
            hitTargets: new Set(),
            bouncesLeft: pCfg.bounces || 0,
            bounceDamping: pCfg.bounceDamping || 0.4,
            bounceHorizontalDamping: pCfg.bounceHorizontalDamping || 0.55,
            dropOnLand: Boolean(pCfg.dropOnLand)
        });

        // Cooldown, recoil, visual release & audio feedback
        const cd = Math.max(0.45, pCfg.cooldown || 0.55);
        player.attackCooldown = cd;
        player.attackCooldownMax = cd;
        player.triggerSlashVisual?.(game.renderer, 0.16, 16, launchAngle);
        player.vx -= Math.cos(launchAngle) * (mode === 'arrow' ? 22 : 16);
        player.vy -= Math.sin(launchAngle) * (mode === 'arrow' ? 22 : 16);
        this.aim.recoveryTimer = cfg.aiming.recoveryDuration;
        this.aim.lastMode = mode;

        if (typeof soundEngine !== 'undefined' && soundEngine.playThrow) {
            soundEngine.playThrow();
        }
        return true;
    },

    /**
     * Core shared physics step used by BOTH trajectory preview and live projectiles.
     * Returns collision status: null | 'ground' | 'mountain' | 'obstacle' | 'monster' | 'expired'.
     */
    stepPhysics(state, dt, world, monsters, cfg, pCfg, isPreview = false) {
        const prevX = state.x;
        const prevY = state.y;

        state.x += state.vx * dt;
        state.y += state.vy * dt;
        state.vz -= (state.gravity ?? pCfg.gravity) * dt;
        state.zHeight += state.vz * dt;
        state.life += dt;
        state.dist += Math.hypot(state.x - prevX, state.y - prevY);

        if (state.life >= (state.maxLife ?? pCfg.maxFlightTime) || state.dist >= (state.maxDistance ?? pCfg.maxDistance)) {
            return { hit: 'expired' };
        }

        const terrainH = this.getTerrainHeightPx(world, state.x, state.y);
        const wallStep = cfg.elevation.cliffWallStep;

        // 1. Kiểm tra va chạm với quái vật TRƯỚC khi chạm đất (để đá/tên rơi trúng người hoặc chân quái luôn gây sát thương)
        if (Array.isArray(monsters)) {
            const r = state.hitRadius ?? pCfg.hitRadius;
            for (let i = 0; i < monsters.length; i++) {
                const m = monsters[i];
                if (!m || m.isDead || m.inBurrow) continue;
                if (!isPreview && state.hitTargets && state.hitTargets.has(m)) continue;
                const d = Math.hypot(state.x - m.x, state.y - m.y);
                const hitRad = r + (m.width || 20) * 0.65;
                if (d <= hitRad) {
                    const mTerrainH = this.getTerrainHeightPx(world, m.x, m.y + 8);
                    const relH = state.zHeight - mTerrainH;
                    const maxHitH = m.creatureType === 'boss_goblin' ? 46 : 34;
                    if (relH >= -8 && relH <= maxHitH) {
                        return { hit: 'monster', monster: m, terrainH: mTerrainH };
                    }
                }
            }
        }

        // 2. Va chạm địa hình núi / chạm đất
        if (state.zHeight <= terrainH) {
            if (terrainH > state.prevTerrainH + wallStep) {
                state.x = prevX;
                state.y = prevY;
                return { hit: 'mountain', terrainH: state.prevTerrainH };
            }
            state.zHeight = terrainH;
            state.prevTerrainH = terrainH;
            return { hit: 'ground', terrainH };
        }
        state.prevTerrainH = terrainH;

        // 3. Va chạm chướng ngại vật cứng (vật bay đủ cao sẽ bay QUA chướng ngại vật thấp)
        const tx = Math.floor(state.x / TILE_SIZE);
        const ty = Math.floor(state.y / TILE_SIZE);
        const obj = world.getObjectAt ? world.getObjectAt(tx, ty) : null;
        if (obj && obj.solid) {
            const obsH = this.getObstacleHeightPx(obj);
            if ((state.zHeight - terrainH) < obsH) {
                return { hit: 'obstacle', obj, terrainH };
            }
        }

        return null;
    },

    /** Computes predicted parabolic path with zero per-frame allocations. */
    _computeTrajectoryPreview(game) {
        const cfg = this.getConfig();
        const mode = this.aim.mode;
        const pCfg = cfg?.projectiles?.[mode];
        if (!pCfg) { this.aim.previewCount = 0; return; }

        const player = game.player;
        const power = Math.max(pCfg.minPower, this.aim.power);
        const angle = this.aim.angle;
        const startTerrainH = this.getTerrainHeightPx(game.world, player.x, player.y + 8);
        const vel = this.computeLaunchVelocity(mode, angle, power);

        const s = this._simScratch;
        s.x = player.x + Math.cos(angle) * 8;
        s.y = player.y + 4 + Math.sin(angle) * 8;
        s.vx = vel.vx;
        s.vy = vel.vy;
        s.zHeight = startTerrainH + cfg.elevation.releaseHeight;
        s.vz = vel.vz;
        s.prevTerrainH = startTerrainH;
        s.dist = 0;
        s.life = 0;
        s.gravity = pCfg.gravity;
        s.maxLife = pCfg.maxFlightTime;
        s.maxDistance = pCfg.maxDistance;
        s.hitRadius = pCfg.hitRadius;

        const maxSteps = Math.min(this._previewPoints.length, cfg.preview.maxSteps);
        const stepDt = cfg.preview.stepDt;
        let count = 0;
        let hitType = 'ground';

        for (let i = 0; i < maxSteps; i++) {
            const pt = this._previewPoints[count++];
            pt.x = s.x;
            pt.y = s.y;
            pt.zHeight = s.zHeight;
            pt.terrainH = s.prevTerrainH;

            const res = this.stepPhysics(s, stepDt, game.world, game.monsters, cfg, pCfg, true);
            if (res) {
                hitType = res.hit;
                break;
            }
        }

        this.aim.previewCount = count;
        this.aim.previewHitType = hitType;
        this.aim.previewLandX = s.x;
        this.aim.previewLandY = s.y;
        this.aim.previewLandZ = s.zHeight;
    },

    /** Updates a single live parabolic projectile inside World.update(). Returns true if projectile should be removed. */
    updateLiveProjectile(proj, dt, world, game) {
        const cfg = this.getConfig();
        const pCfg = cfg?.projectiles?.[proj.type];
        if (!cfg || !pCfg) return true;

        proj.spin = (proj.spin || 0) + dt * (proj.type === 'stone' ? 11 : 0);
        const res = this.stepPhysics(proj, dt, world, game?.monsters, cfg, pCfg, false);
        if (!res) return false;

        const spawnBurst = (color, count = 5) => {
            if (!game?.particles) return;
            const basis = game.renderer?.getViewBasis ? game.renderer.getViewBasis() : { ux: 0, uy: -1 };
            const px = proj.x + basis.ux * proj.zHeight;
            const py = proj.y + basis.uy * proj.zHeight;
            for (let k = 0; k < count; k++) {
                game.particles.push(new Particle(
                    px, py,
                    (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80 - 20,
                    color, 2, 0.3
                ));
            }
        };

        if (res.hit === 'monster' && res.monster) {
            const m = res.monster;
            const speedNorm = Math.min(1.2, Math.hypot(proj.vx, proj.vy) / Math.max(1, pCfg.maxSpeed));
            const finalDmg = Math.max(1, Math.round(proj.damage * (0.75 + 0.35 * speedNorm)));
            m.takeDamage(finalDmg, proj.x - proj.vx * 0.05, game);
            // Apply impact knockback
            const len = Math.hypot(proj.vx, proj.vy) || 1;
            m.vx = (m.vx || 0) + (proj.vx / len) * (proj.impactForce || 80);
            m.vy = (m.vy || 0) + (proj.vy / len) * (proj.impactForce || 80);
            proj.hitTargets.add(m);
            this.awardThrowingXp(game, proj, 'monster');
            spawnBurst(proj.type === 'arrow' ? '#e6f2ff' : '#c5c7dd', 6);

            if (proj.penetrationLeft > 0) {
                proj.penetrationLeft--;
                proj.vx *= 0.78;
                proj.vy *= 0.78;
                proj.damage = Math.max(1, Math.round(proj.damage * 0.75));
                return false;
            }
            if (proj.dropOnLand) {
                world.dropItem(proj.x, proj.y, 'stone', 1, 0.3, 0, 0, { placed: true });
            }
            return true;
        }

        if (res.hit === 'mountain' || res.hit === 'obstacle') {
            this.awardThrowingXp(game, proj, res.hit);
            spawnBurst('#b2bec3', 5);
            if (typeof soundEngine !== 'undefined' && soundEngine.playHit) soundEngine.playHit();
            if (proj.type === 'stone' && proj.bouncesLeft > 0) {
                proj.bouncesLeft--;
                proj.vx *= -0.35;
                proj.vy *= -0.35;
                proj.vz = Math.max(35, Math.abs(proj.vz) * 0.35);
                return false;
            }
            if (proj.dropOnLand) {
                world.dropItem(proj.x, proj.y, 'stone', 1, 0.3, 0, 0, { placed: true });
            }
            return true;
        }

        if (res.hit === 'ground') {
            this.awardThrowingXp(game, proj, 'ground');
            if (proj.bouncesLeft > 0 && Math.abs(proj.vz) > 35) {
                proj.bouncesLeft--;
                proj.vz = Math.abs(proj.vz) * proj.bounceDamping;
                proj.vx *= proj.bounceHorizontalDamping;
                proj.vy *= proj.bounceHorizontalDamping;
                spawnBurst('#dfe6e9', 3);
                if (typeof soundEngine !== 'undefined' && soundEngine.playFootstep) soundEngine.playFootstep('stone');
                return false;
            }
            spawnBurst('#dfe6e9', 4);
            if (proj.dropOnLand) {
                const tileId = world.peekTileIdAt ? world.peekTileIdAt(Math.floor(proj.x / TILE_SIZE), Math.floor(proj.y / TILE_SIZE)) : 0;
                const isWater = world.isWaterTileId && world.isWaterTileId(tileId);
                if (!isWater) {
                    world.dropItem(proj.x, proj.y, 'stone', 1, 0.3, 0, 0, { placed: true });
                }
            }
            return true;
        }

        // Expired
        return true;
    }
};

window.ProjectileSystem = ProjectileSystem;
