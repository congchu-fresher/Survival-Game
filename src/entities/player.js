/**
 * Island Adventure - Player Entity (Movement, Combat, Harvesting, Stats)
 */

class Player {
    constructor(charId = 1, x = 0, y = 0) {
        this.charId = charId;
        this.x = x; this.y = y;
        this.vx = 0; this.vy = 0;
        this.speed = 100;
        this.facing = 1;
        this.dir4 = 'down';
        this.aimAngle = 0;
        this.isAiming= false;
        this.width = 16; this.height = 24;

        this.maxHp = 100; this.hp = 100;
        this.maxStamina = 100; this.stamina = 100;
        this.maxHunger = 100; this.hunger = 100;
        this.level = 1; this.exp = 0; this.expToNext = 50;
        this.skills = {};

        this.state = 'idle';
        this.isMoving = false;
        this.actionLockTimer = 0;

        this._slashStartTime = 0;
        this._slashEndTime = 0;
        this._slashDuration = 0;
        this._slashAngle = 0;
        this._slashRange = 36;

        this.animFrame = 0;
        this.animTimer = 0;
        this.pickupAnimTimer = 0;
        this.visualZ = null;
        this.isClimbing = false;
        this.attackCooldown = 0;
        this.attackCooldownMax = 0.55;
        this.footstepTimer = 0;

        this.itemCooldowns = {};
        this.comboWindow = 0;
        this.comboStep = 1;
        this.shieldRaised = false;
        this.invulnerableTimer = 0;
        this.liftedObject = null;

        this.hotbar = new Array(8).fill(null);
        this.inventory = new Array(16).fill(null);
        this.selectedSlot = 0;
        this.offhandItem = null; // Tay trái (Off-hand)
        this.clothing = { head: null, body: null }; // Trang bị giữ ấm / chống nóng / chống mưa
        this.baseCarryCapacity = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.weight?.baseCarryCapacity) || 30.0;
        this.carryCapacityBonus = 0;
    }

    updateActionLock(dt = 0) {
        if (this.actionLockTimer > 0) {
            this.actionLockTimer = Math.max(0, this.actionLockTimer - (dt || 0));
        }
    }

    getSelectedItem() { return this.hotbar[this.selectedSlot]; }

    getOffhandItem() { return this.offhandItem; }

    hasStoneInBothHands() {
        const right = this.getSelectedItem();
        const left = this.offhandItem;
        return Boolean(
            right && right.id === 'stone' && (right.count || 0) >= 1 &&
            left && left.id === 'stone' && (left.count || 0) >= 1
        );
    }

    equipClothingFromSlot(slotIndex, game) {
        const idx = typeof slotIndex === 'number' ? slotIndex : this.selectedSlot;
        const item = this.hotbar[idx];
        if (!item || !item.id || typeof ITEMS === 'undefined') return false;
        const def = ITEMS[item.id];
        if (!def || def.type !== ITEM_TYPES.CLOTHING) return false;

        const eqSlot = def.equipSlot === 'head' ? 'head' : 'body';
        const prev = this.clothing[eqSlot] || null;
        this.clothing[eqSlot] = item;
        this.hotbar[idx] = prev;

        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        game?.addFloatingText?.(this.x, this.y - 22, `Mặc ${def.name}`, '#a3e635', 11);
        game?.uiPack?.renderHotbar(game);
        game?.refreshModalGrids?.();
        return true;
    }

    /** Chuyển 1 vật phẩm giữa ô hotbar (tay phải) và ô tay trái (off-hand). */
    toggleOffhandSlot(slotIndex, game) {
        const idx = typeof slotIndex === 'number' ? slotIndex : this.selectedSlot;
        const slot = this.hotbar[idx];

        if (this.offhandItem) {
            if (!slot) {
                this.hotbar[idx] = this.offhandItem;
                this.offhandItem = null;
            } else if (slot.id === this.offhandItem.id && slot.count < (ITEMS[slot.id]?.maxStack || 64)) {
                slot.count += this.offhandItem.count || 1;
                this.offhandItem = null;
            } else if (game && game.inventoryManager) {
                const left = game.inventoryManager.addItem(this.offhandItem.id, this.offhandItem.count || 1);
                if (left === 0) {
                    this.offhandItem = null;
                } else if (slot.count === 1) {
                    const tmp = this.offhandItem;
                    this.offhandItem = slot;
                    this.hotbar[idx] = tmp;
                }
            }
        } else if (slot && slot.id && slot.count > 0) {
            if (slot.count > 1) {
                slot.count -= 1;
                this.offhandItem = { id: slot.id, count: 1 };
                if (typeof slot.durability === 'number') this.offhandItem.durability = slot.durability;
            } else {
                this.offhandItem = slot;
                this.hotbar[idx] = null;
            }
        }

        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        game?.uiPack?.renderHotbar(game);
        game?.refreshModalGrids?.();
    }

    getEquippedWeaponStats() {
        const slotItem = this.getSelectedItem();
        const itemDef = (slotItem && typeof ITEMS !== 'undefined' && ITEMS[slotItem.id]) ? ITEMS[slotItem.id] : null;

        if (!itemDef || itemDef.craftStage === 'knapped_component' || itemDef.craftStage === 'assembled_tool') {
            return {
                key: itemDef ? itemDef.id : 'unarmed', itemDef: itemDef || null, weaponType: 'melee',
                gatherTier: 0, toolType: null, damage: 1,
                range: 20, arcAngle: 1.5, cooldown: 0.55,
                projectileSpeed: 0, projectileType: null
            };
        }

        const heldSlot = this.getSelectedItem ? this.getSelectedItem() : null;
        let efficiencyMult = 1.0;
        if (heldSlot && typeof ToolMaintenance !== 'undefined' && ToolMaintenance.isMaintainableTool(heldSlot)) {
            const summary = ToolMaintenance.ensureToolParts(heldSlot);
            if (summary && summary.isBroken) {
                return {
                    key: itemDef.id,
                    itemDef,
                    isBroken: true,
                    efficiencyMult: 0,
                    weaponType: 'melee',
                    gatherTier: 0,
                    toolType: null,
                    damage: 1,
                    range: 20,
                    arcAngle: 1.5,
                    cooldown: 0.55,
                    projectileSpeed: 0,
                    projectileType: null
                };
            }
            if (summary && typeof summary.efficiencyMult === 'number') {
                efficiencyMult = summary.efficiencyMult;
            }
        }

        const hasGatherRank =
            (typeof itemDef.gatherTier === 'number' && itemDef.gatherTier > 0) ||
            Boolean(itemDef.toolType);

        // Cấp khai thác = power của dụng cụ (cuốc gỗ 1, đá 2, sắt 3).
        // Trước đây mọi dụng cụ đều bị coi là cấp 1 -> quặng vàng/kim cương (minTier 3)
        // không bao giờ khai thác được dù cầm cuốc sắt.
        const gatherTier = hasGatherRank
            ? (typeof itemDef.gatherTier === 'number'
                ? itemDef.gatherTier
                : (typeof itemDef.power === 'number' ? itemDef.power : 1))
            : 0;

        const isRanged = itemDef.weaponType === 'ranged';
        const baseDamage = typeof itemDef.damage === 'number' ? itemDef.damage : 1;

        return {
            key: itemDef.id,
            itemDef,
            isBroken: false,
            efficiencyMult,
            weaponType: isRanged ? 'ranged' : 'melee',
            gatherTier,
            toolType: hasGatherRank ? (itemDef.toolType || null) : null,
            damage: Math.max(1, Math.round(baseDamage * efficiencyMult)),
            range: isRanged ? (itemDef.range || 220) : Math.min(24, itemDef.range || 22),
            arcAngle: itemDef.arcAngle || 1.6,
            cooldown: Math.max(0.55, typeof itemDef.cooldown === 'number' ? itemDef.cooldown : 0.55),
            projectileSpeed: itemDef.projectileSpeed || 320,
            projectileType: itemDef.projectileType || 'arrow'
        };
    }

    getAttackDamage() { return this.getEquippedWeaponStats().damage; }

    getItemCooldownKey(itemOrId = null) {
        if (!itemOrId) {
            const sel = this.getSelectedItem();
            return sel && sel.id ? sel.id : 'unarmed';
        }
        if (typeof itemOrId === 'string') return itemOrId;
        return itemOrId.id || 'unarmed';
    }

    isItemOnCooldown(itemOrId = null) {
        const key = this.getItemCooldownKey(itemOrId);
        const cd = this.itemCooldowns[key];
        return Boolean(cd && cd.remaining > 0);
    }

    getItemCooldownState(itemOrId = null) {
        const key = this.getItemCooldownKey(itemOrId);
        const cd = this.itemCooldowns[key];
        if (!cd || cd.remaining <= 0 || cd.duration <= 0) {
            return { remaining: 0, duration: 0, ratio: 0 };
        }
        return {
            remaining: cd.remaining,
            duration: cd.duration,
            ratio: Math.min(1, Math.max(0, cd.remaining / cd.duration))
        };
    }

    startItemCooldown(itemOrId = null, customDuration = null) {
        const key = this.getItemCooldownKey(itemOrId);
        const def = (typeof ITEMS !== 'undefined' && ITEMS[key]) ? ITEMS[key] : null;
        const duration = typeof customDuration === 'number'
            ? customDuration
            : (def && typeof def.cooldown === 'number' ? def.cooldown : 0.30);
        if (duration > 0) {
            this.itemCooldowns[key] = { remaining: duration, duration };
        }
    }

    updateItemCooldowns(dt) {
        for (const key of Object.keys(this.itemCooldowns)) {
            const cd = this.itemCooldowns[key];
            if (!cd) continue;
            cd.remaining -= dt;
            if (cd.remaining <= 0) delete this.itemCooldowns[key];
        }
    }

        updateLookAtMouse(mouse, camAngle = 0) {
        if (!mouse || typeof mouse.worldX !== 'number' || typeof mouse.worldY !== 'number') return;
        
        // Chỉ ngắm nếu đang thực sự giữ chuột
        if (!this.isAiming) return;

        const dx = mouse.worldX - this.x;
        const dy = mouse.worldY - this.y;
        if (Math.hypot(dx, dy) > 1) {
            this.aimAngle = Math.atan2(dy, dx);
            
            // Cập nhật dir4 theo hướng chuột trên màn hình (tính cả góc xoay camera)
            const screenAngle = Math.atan2(
                Math.sin(this.aimAngle + camAngle),
                Math.cos(this.aimAngle + camAngle)
            );
            this.facing = Math.cos(screenAngle) < 0 ? -1 : 1;
            if (screenAngle >= -Math.PI/4 && screenAngle < Math.PI/4) this.dir4 = 'right';
            else if (screenAngle >= Math.PI/4 && screenAngle < 3*Math.PI/4) this.dir4 = 'down';
            else if (screenAngle >= 3*Math.PI/4 || screenAngle < -3*Math.PI/4) this.dir4 = 'left';
            else this.dir4 = 'up';
        }
    }

    triggerSlashVisual(renderer = null, duration = 0.22, range = 36, angle = null) {
        const now = renderer && typeof renderer.animTime === 'number'
            ? renderer.animTime : this.animTimer;
        this._slashStartTime = now;
        this._slashEndTime = now + duration;
        this._slashDuration = duration;
        this._slashRange = range;
        this._slashAngle = typeof angle === 'number' ? angle : this.aimAngle;
    }

    getHitOffset4(dist = 18) {
        return { dx: Math.cos(this.aimAngle) * dist, dy: Math.sin(this.aimAngle) * dist };
    }

    spawnBurst(game, x, y, count, color, size = 2, spread = 80, life = 0.4) {
        if (!game || !Array.isArray(game.particles)) return;
        for (let i = 0; i < count; i++) {
            game.particles.push(new Particle(
                x, y,
                (Math.random() - 0.5) * spread,
                (Math.random() - 0.5) * spread - 20,
                color, size, life
            ));
        }
    }

    takeDamage(amount, fromX, game) {
        if (this.state === 'dead' || this.invulnerableTimer > 0) return 0;

        if (this.shieldRaised && this.stamina > 10) {
            let blockReduction = 0.6;
            let shieldSlotIdx = -1;
            for (let i = 0; i < this.hotbar.length; i++) {
                const slot = this.hotbar[i];
                if (slot && ITEMS[slot.id] && ITEMS[slot.id].type === ITEM_TYPES.SHIELD) {
                    const red = ITEMS[slot.id].blockReduction || 0.6;
                    if (red >= blockReduction) {
                        blockReduction = red;
                        shieldSlotIdx = i;
                    }
                }
            }
            if (shieldSlotIdx !== -1) this.damageEquippedTool(1, game, shieldSlotIdx);
            amount = Math.floor(amount * (1.0 - blockReduction));
            this.stamina -= 12;
            soundEngine.playShield();
            game.addFloatingText(this.x, this.y - 16, 'BLOCKED!', '#66ccff');
            this.vx = (this.x - fromX > 0 ? 1 : -1) * 60;
            if (amount <= 0) return 0;
        }

        this.hp = Math.max(0, this.hp - amount);
        if (game && game.healthSystem && game.healthSystem.onPlayerDamaged) {
            game.healthSystem.onPlayerDamaged(amount, game);
        }
        this.invulnerableTimer = 0.5;
        this.state = 'hurt';
        soundEngine.playHurt();
        game.addFloatingText(this.x, this.y - 16, `-${amount}`, '#ff3333');
        this.vx = (this.x - fromX > 0 ? 1 : -1) * 120;
        this.spawnBurst(game, this.x, this.y, 6, '#dd2222', 2, 80, 0.4);

        if (this.hp <= 0) {
            this.state = 'dead';
            this.animFrame = 0;
            soundEngine.playEnemyDeath();
        }
        return amount;
    }

    /** Giảm độ bền theo từng bộ phận của công cụ/vũ khí (KHÔNG xóa công cụ khi hỏng). */
    damageEquippedTool(amount, game, slotOverride = null, actionType = 'gather', targetHardness = 1.0) {
        if (!amount || amount <= 0) return;
        const slotIdx = typeof slotOverride === 'number' ? slotOverride : this.selectedSlot;
        const held = this.hotbar[slotIdx];
        if (!held || !held.id) return;
        const def = (typeof ITEMS !== 'undefined') ? ITEMS[held.id] : null;
        if (!def || typeof def.durability !== 'number' || def.durability <= 0) return;

        if (typeof ToolMaintenance !== 'undefined' && ToolMaintenance.isMaintainableTool(held)) {
            ToolMaintenance.applyWear(held, amount, actionType, targetHardness, game);
        } else {
            if (typeof held.durability !== 'number') held.durability = def.durability;
            held.durability = Math.max(0, held.durability - amount);
            if (held.durability <= 0) {
                held.isBroken = true;
                if (typeof soundEngine !== 'undefined' && soundEngine.playBreak) soundEngine.playBreak();
                game?.addFloatingText?.(this.x, this.y - 22, `${def.name} đã hỏng!`, '#ff7675', 11);
            }
        }
        game?.uiPack?.renderHotbar(game);
        game?.refreshModalGrids?.();
    }

    getElevationZ(world) {
        if (!world || typeof world.getTileZ !== 'function') return 1;
        return Math.max(1, world.getTileZ(Math.floor(this.x / TILE_SIZE), Math.floor((this.y + 8) / TILE_SIZE)));
    }

    attack(game) {
        if (this.state === 'dead' || this.shieldRaised) return;
        if (this.liftedObject) { this.throwLifted(game); return; }

        // Hệ thống cooldown đòn đánh toàn cục (chống spam kể cả khi đổi ô hotbar)
        if (this.attackCooldown > 0) return;

        this.updateLookAtMouse(game.mouse, game.renderer?.camAngle || 0);
        const stats = this.getEquippedWeaponStats();
        if (this.isItemOnCooldown(stats.key)) return;

        const cd = Math.max(0.55, stats.cooldown || 0.55);
        this.attackCooldown = cd;
        this.attackCooldownMax = cd;
        this.startItemCooldown(stats.key, cd);

        if (stats.weaponType === 'ranged') this.performRangedAttack(game, stats);
        else this.performMeleeAttack(game, stats);
    }

    performRangedAttack(game, stats) {
        soundEngine.playThrow();
        this.damageEquippedTool(1, game);
        const aimAngle = this.aimAngle;
        const speed = stats.projectileSpeed || 320;
        const maxRange = stats.range || 220;

        this.triggerSlashVisual(game.renderer, Math.min(0.18, stats.cooldown * 0.6), 16, aimAngle);
        this.vx -= Math.cos(aimAngle) * 28;
        this.vy -= Math.sin(aimAngle) * 28;

        game.world.projectiles.push({
            x: this.x + Math.cos(aimAngle) * 12,
            y: this.y + Math.sin(aimAngle) * 12,
            vx: Math.cos(aimAngle) * speed,
            vy: Math.sin(aimAngle) * speed,
            angle: aimAngle,
            height: 0, life: 0,
            maxLife: Math.max(0.15, maxRange / speed),
            isWeaponProjectile: true,
            owner: 'player',
            damage: stats.damage,
            hitRadius: stats.projectileType === 'bullet' ? 9 : 11,
            type: stats.projectileType || 'arrow',
            onHit: (px, py) => {
                const color = stats.projectileType === 'bullet' ? '#ffdd55' : '#e6f2ff';
                this.spawnBurst(game, px, py, 6, color, 2, 90, 0.25);
            }
        });
    }

    performMeleeAttack(game, stats) {
        soundEngine.playAttack();

        if (this.comboWindow > 0 && this.comboStep === 1) {
            this.comboStep = 2;
            this.comboWindow = 0;
        } else {
            this.comboStep = 1;
            this.comboWindow = 0.5;
        }

        const aimAngle = this.aimAngle;
        // Tầm đánh cận chiến sát người
        const reach = Math.min(24, stats.range || 20);
        const halfArc = (stats.arcAngle || 1.6) * 0.5;
        const visualDur = Math.min(0.24, Math.max(0.14, stats.cooldown * 0.45));

        this.triggerSlashVisual(game.renderer, visualDur, reach, aimAngle);

        let hitSomething = false;
        const damage = Math.round(stats.damage * (this.comboStep === 2 ? 1.25 : 1.0));
        const playerZ = this.getElevationZ(game.world);

        // FIX: Monster.takeDamage() tự phát playHit() → không phát trùng ở đây.
        let hitMonster = false;
        game.monsters.forEach(m => {
            if (m.isDead) return;
            // Không thể đánh trúng mob ở tầng độ cao z khác
            const mobZ = (game.world && typeof game.world.getTileZ === 'function')
                ? Math.max(1, game.world.getTileZ(Math.floor(m.x / TILE_SIZE), Math.floor((m.y + 8) / TILE_SIZE)))
                : 1;
            if (mobZ !== playerZ) return;

            const dx = m.x - this.x;
            const dy = m.y - this.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= reach + (m.width || 16) * 0.25) {
                const diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - aimAngle));
                if (diff <= halfArc || dist < 8) {
                    m.takeDamage(damage, this.x, game);
                    hitSomething = true;
                    hitMonster = true;
                }
            }
        });

        if (hitMonster && stats.itemDef && typeof stats.itemDef.durability === 'number') {
            // Dùng cuốc đánh quái là sai công dụng -> hao độ bền gấp đôi
            const isImproperForCombat = stats.toolType === 'pickaxe';
            this.damageEquippedTool(isImproperForCombat ? 2 : 1, game);
        }

        const mouseWorldX = game.mouse && typeof game.mouse.worldX === 'number'
            ? game.mouse.worldX : (this.x + Math.cos(aimAngle) * Math.min(reach, 18));
        const mouseWorldY = game.mouse && typeof game.mouse.worldY === 'number'
            ? game.mouse.worldY : (this.y + Math.sin(aimAngle) * Math.min(reach, 18));

        let targetObj = null;

        // Tìm vật thể dưới con trỏ, chỉ cho chạm khi cùng độ cao z và sát người
        if (game.world.getObjectAtPoint) {
            const candidate = game.world.getObjectAtPoint(mouseWorldX, mouseWorldY);
            if (candidate) {
                const objZ = (game.world && typeof game.world.getTileZ === 'function')
                    ? Math.max(1, game.world.getTileZ(candidate.wx, candidate.wy))
                    : 1;
                if (objZ === playerZ) {
                    const box = game.world.getObjectBox
                        ? game.world.getObjectBox(candidate)
                        : { x: candidate.wx * TILE_SIZE, y: candidate.wy * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE };
                    const nearX = Math.max(box.x, Math.min(this.x, box.x + box.w));
                    const nearY = Math.max(box.y, Math.min(this.y + 8, box.y + box.h));
                    if (Math.hypot(this.x - nearX, (this.y + 8) - nearY) <= reach) {
                        targetObj = candidate;
                    }
                }
            }
        } else if (Math.hypot(mouseWorldX - this.x, mouseWorldY - (this.y + 8)) <= reach) {
            const candidate = game.world.getObjectAt(
                Math.floor(mouseWorldX / TILE_SIZE),
                Math.floor(mouseWorldY / TILE_SIZE)
            );
            if (candidate) {
                const objZ = (game.world && typeof game.world.getTileZ === 'function')
                    ? Math.max(1, game.world.getTileZ(candidate.wx, candidate.wy))
                    : 1;
                if (objZ === playerZ) targetObj = candidate;
            }
        }

        // if (!targetObj) {
        //     const probeDist = Math.min(reach * 0.75, 24);
        //     targetObj = game.world.getObjectAt(
        //         Math.floor((this.x + Math.cos(aimAngle) * probeDist) / TILE_SIZE),
        //         Math.floor((this.y + Math.sin(aimAngle) * probeDist) / TILE_SIZE)
        //     );
        // }
        if (targetObj) {
            this.harvestObject(targetObj, game);
            hitSomething = true;
        } else if (!hitSomething && game.world && typeof game.world.getVineSourceAt === 'function') {
            // Kiểm tra cắt đốt dưới cùng của dây leo tự nhiên mọc trên các mặt vách núi
            const vtx = Math.floor(mouseWorldX / TILE_SIZE);
            const vty = Math.floor(mouseWorldY / TILE_SIZE);
            const viewQuad = (game.renderer && game.renderer.getViewBasis) ? game.renderer.getViewBasis().quad : 0;
            const frontFaceBit = [1, 2, 4, 8][viewQuad] || 1;
            const vine = game.world.getVineSourceAt(vtx, vty, frontFaceBit)
                || (game.hover && game.hover.vine ? game.hover.vine : null);
            if (vine) {
                const vineSrcZ = game.world.getTileZ ? Math.max(1, game.world.getTileZ(vine.wx, vine.wy)) : 2;
                const minVx = Math.min(vine.wx, vine.wx + vine.dx * 3) * TILE_SIZE;
                const maxVx = (Math.max(vine.wx, vine.wx + vine.dx * 3) + 1) * TILE_SIZE;
                const minVy = Math.min(vine.wy, vine.wy + vine.dy * 3) * TILE_SIZE;
                const maxVy = (Math.max(vine.wy, vine.wy + vine.dy * 3) + 1) * TILE_SIZE;
                const vineNearX = Math.max(minVx, Math.min(this.x, maxVx));
                const vineNearY = Math.max(minVy, Math.min(this.y + 8, maxVy));
                const vineDist = Math.hypot(this.x - vineNearX, (this.y + 8) - vineNearY);
                if (playerZ <= vineSrcZ && vineDist <= 32) {
                    this.harvestCliffVine(vine, game);
                    hitSomething = true;
                }
            }
        }
    }

    harvestCliffVine(vine, game) {
        if (!vine || !game || !game.world) return;
        const stats = this.getEquippedWeaponStats ? this.getEquippedWeaponStats() : { toolType: null, itemDef: null };
        const canCut = Boolean(
            stats.toolType === 'axe'
            || (stats.itemDef && (stats.itemDef.id === 'sharp_stone' || stats.itemDef.id === 'stone_knife' || stats.itemDef.type === ITEM_TYPES.WEAPON))
        );
        const px = (vine.wx + (vine.dx || 0)) * TILE_SIZE + 8;
        const py = (vine.wy + (vine.dy || 1)) * TILE_SIZE + 8;

        if (!canCut) {
            if (typeof game.addFloatingText === 'function') {
                game.addFloatingText(px, py - 10, 'Cần công cụ cắt (Đá sắc / Dao / Rìu)', '#ffaa55', 11);
            }
            return;
        }

        const res = game.world.cutVineAt(vine.wx, vine.wy, vine.faceBit);
        if (!res || !res.ok) {
            if (res && res.reason === 'regrowing' && typeof game.addFloatingText === 'function') {
                game.addFloatingText(px, py - 10, `Dây leo đang mọc lại (${res.remainingSec}s)`, '#a3e635', 11);
            }
            return;
        }

        if (stats.itemDef && typeof stats.itemDef.durability === 'number') {
            this.damageEquippedTool(1, game);
        }

        if (typeof soundEngine !== 'undefined' && soundEngine.playChop) soundEngine.playChop();
        this.spawnBurst(game, px, py, 5, '#5ea832', 2.5, 50, 0.35);

        // Rớt đúng lượng tài nguyên tương ứng 1 đốt dây leo dưới cùng tại chân nhân vật
        const dropX = this.x + (Math.random() - 0.5) * 8;
        const dropY = this.y + 8 + (Math.random() - 0.5) * 6;
        const vineCount = res.yieldCount || 1;
        if (typeof game.world.dropItem === 'function') {
            game.world.dropItem(dropX, dropY, 'mountain_vine', vineCount, 0.25, 0, 0, { placed: true });
        }
        if (typeof game.addFloatingText === 'function') {
            game.addFloatingText(px, py - 10, `+${vineCount} Dây Leo (mọc lại sau ${res.regrowthSec}s)`, '#7bed9f', 11);
        }
        this.addExp(2, game);
    }

    harvestObject(obj, game) {
        if (!obj) return;
        // Vật nhặt được: click trái cũng nhặt luôn (không phá hủy mất đồ).
        if (typeof PICKUP_ITEMS !== 'undefined' && PICKUP_ITEMS[obj.type] && game.pickupObject) {
            game.pickupObject(obj);
            return;
        }
        // Bụi quả mọng: chỉ thu hoạch quả theo trạng thái nội bộ (Ripe/Harvested/Regrowing), không phá hủy bụi
        if (obj.type === 'berry_bush') {
            if (typeof SurvivalRealism !== 'undefined') {
                SurvivalRealism.harvestBerryBush(game, obj);
            }
            return;
        }
        // Gốc cây là bàn sơ chế gỗ tương tác
        if (obj.type === 'tree_stump') {
            if (typeof SurvivalStationsUI !== 'undefined' && SurvivalStationsUI.openTreeStump) {
                SurvivalStationsUI.openTreeStump(obj, game);
            }
            return;
        }
        const stats = this.getEquippedWeaponStats();
        const req = GATHER_REQUIREMENTS[obj.type] || {
            requiredTool: null, minTier: 0, baseHp: 5, handHarvestable: true
        };

        const box = (typeof getObjectVisualBox === 'function') ? getObjectVisualBox(obj) : null;
        const px = box ? box.x + box.w / 2 : obj.wx * TILE_SIZE + 8;
        const py = box ? box.y + box.h * 0.62 : obj.wy * TILE_SIZE + 8;

        if (stats.isBroken) {
            if (typeof game.addFloatingText === 'function') {
                game.addFloatingText(px, py - 10, 'Công cụ đã hỏng! Mở túi để sửa/thay bộ phận', '#ff7675', 11);
            }
            return;
        }

        if (stats.gatherTier === 0 && !req.handHarvestable) {
            if (stats.itemDef && typeof stats.itemDef.durability === 'number') {
                this.damageEquippedTool(3, game);
            }
            if (typeof game.addFloatingText === 'function') {
                game.addFloatingText(px, py - 10, 'Can dung cu khai thac', '#cccccc', 11);
            }
            return;
        }

        if (stats.gatherTier < req.minTier) {
            if (stats.itemDef && typeof stats.itemDef.durability === 'number') {
                this.damageEquippedTool(3, game);
            }
            if (typeof game.addFloatingText === 'function') {
                game.addFloatingText(px, py - 10, `Can cap ${req.minTier}`, '#ffaa55', 11);
            }
            return;
        }

        const effMult = typeof stats.efficiencyMult === 'number' ? Math.max(0.2, stats.efficiencyMult) : 1.0;
        let gatherPower = 1;
        let durabilityCost = 1;
        let wearAction = req.requiredTool === 'axe' ? 'chop' : (req.requiredTool === 'pickaxe' ? 'mine' : 'gather');
        let targetHardness = req.requiredTool === 'pickaxe' ? 1.2 : (req.requiredTool === 'axe' ? 1.0 : 0.7);

        if (stats.gatherTier === 0) {
            gatherPower = 1;
            if (stats.itemDef && typeof stats.itemDef.durability === 'number') {
                durabilityCost = 2; // Dùng vũ khí đánh vào vật thể thu hoạch
                wearAction = 'improper';
            }
        } else if (req.requiredTool && stats.toolType === req.requiredTool) {
            const toolBonus = stats.itemDef && typeof stats.itemDef.power === 'number'
                ? stats.itemDef.power : stats.gatherTier;
            gatherPower = Math.max(0.4, toolBonus * effMult);
            durabilityCost = 1;
        } else if (req.requiredTool && stats.toolType !== req.requiredTool) {
            gatherPower = Math.max(0.25, (stats.itemDef && stats.itemDef.power ? stats.itemDef.power : 1) * 0.4 * effMult);
            durabilityCost = 2; // Dùng sai loại công cụ -> hao mòn nhanh
            wearAction = 'improper';
        } else {
            gatherPower = Math.max(0.4, stats.gatherTier * effMult);
            durabilityCost = (stats.toolType === 'pickaxe' && (obj.type === 'grass' || obj.type === 'bush_small' || obj.type === 'bush_large')) ? 2 : 1;
        }

        if (stats.itemDef && typeof stats.itemDef.durability === 'number') {
            this.damageEquippedTool(durabilityCost, game, null, wearAction, targetHardness);
        }

        if (typeof obj.hp !== 'number') obj.hp = req.baseHp;
        obj.hp -= gatherPower;

        // FIX: chỉ phát 1 âm thanh theo loại công cụ, không chồng.
        if (req.requiredTool === 'axe') {
            if (typeof soundEngine !== 'undefined' && soundEngine.playChop) soundEngine.playChop();
            this.spawnBurst(game, px, py, 5, '#8B5A2B', 3, 60, 0.4);
        } else if (req.requiredTool === 'pickaxe') {
            if (typeof soundEngine !== 'undefined' && soundEngine.playMine) soundEngine.playMine();
            this.spawnBurst(game, px, py, 5, '#A9A9A9', 2, 60, 0.4);
        } else {
            if (typeof soundEngine !== 'undefined' && soundEngine.playBreak) soundEngine.playBreak();
            this.spawnBurst(game, px, py, 4, '#76b852', 2, 45, 0.3);
        }

        if (obj.hp <= 0) {
            const isTree = (
                obj.type === 'pine_tree_large' || obj.type === 'oak_tree_large' ||
                obj.type === 'pine_tree_medium' || obj.type === 'oak_tree_medium' ||
                obj.type === 'pine_tree_small' || obj.type === 'palm_tree' || obj.type === 'banana_tree'
            );
            const origType = obj.type;
            if (isTree && game.world && typeof game.world.transformObject === 'function') {
                const stumpIds = (typeof SURVIVAL_CONFIG !== 'undefined' && Array.isArray(SURVIVAL_CONFIG.stump?.tileIds) && SURVIVAL_CONFIG.stump.tileIds.length > 0)
                    ? SURVIVAL_CONFIG.stump.tileIds
                    : [1071, 1072];
                const stumpTileId = stumpIds[0];
                delete obj.hp;
                obj.stumpLog = null;
                game.world.transformObject(obj, 'tree_stump', stumpTileId);
            } else if (game.world && typeof game.world.removeObjectAt === 'function') {
                game.world.removeObjectAt(obj.wx, obj.wy);
            }

            // Rớt vật phẩm trực tiếp xuống mặt đất tại chân vật thể (như đồ người chơi đặt ra),
            // không tự động bay vào túi đồ -> người chơi cần chủ động nhặt lên.
            const dropX = obj.wx * TILE_SIZE + 8;
            const dropY = obj.wy * TILE_SIZE + 8;
            const dropOnGround = (itemId, count) => {
                if (!count || count <= 0 || !game.world || typeof game.world.dropItem !== 'function') return;
                const ox = (Math.random() - 0.5) * 10;
                const oy = (Math.random() - 0.5) * 8;
                game.world.dropItem(dropX + ox, dropY + oy, itemId, count, 0.25, 0, 0, { placed: true });
            };

            if (origType === 'grass' && stats.itemDef && stats.itemDef.id === 'sharp_stone') {
                dropOnGround('grass_bundle', 1);
            } else if (origType === 'bush_small' || origType === 'bush_large') {
                const dropChance = origType === 'bush_large' ? 0.65 : 0.45;
                if (Math.random() < dropChance) {
                    const branchCount = (origType === 'bush_large' && Math.random() < 0.25) ? 2 : 1;
                    dropOnGround('fresh_branch', branchCount);
                }
                if (Math.random() < 0.65) {
                    dropOnGround('fresh_leaves', origType === 'bush_large' ? 2 : 1);
                }
            } else if (origType === 'pine_tree_large' || origType === 'oak_tree_large') {
                dropOnGround('wood', 3);
                dropOnGround('stick', Math.random() < 0.5 ? 2 : 1);
                dropOnGround('fresh_leaves', 2);
            } else if (origType === 'pine_tree_medium' || origType === 'oak_tree_medium' || origType === 'palm_tree') {
                dropOnGround('wood', 2);
                dropOnGround('stick', 1);
                dropOnGround('fresh_leaves', 1);
            } else if (origType === 'banana_tree') {
                dropOnGround('wood', 1);
                dropOnGround('fresh_branch', 1);
                dropOnGround('fresh_leaves', 2);
            } else if (origType === 'pine_tree_small') {
                dropOnGround('wood', 1);
                dropOnGround('stick', 1);
                dropOnGround('fresh_leaves', 1);
            } else if (origType === 'rock' || origType === 'river_rock') {
                dropOnGround('stone', Math.random() < 0.45 ? 3 : 2);
            } else if (origType === 'broken_rock') {
                dropOnGround('stone', Math.random() < 0.4 ? 2 : 1);
            } else if (origType === 'ore_coal') {
                dropOnGround('coal', 2);
                dropOnGround('stone', 1);
            } else if (origType === 'ore_iron') {
                dropOnGround('iron_ore', 2);
                dropOnGround('stone', 1);
            } else if (origType === 'ore_gold') {
                dropOnGround('gold_ore', 2);
                dropOnGround('stone', 1);
            } else if (origType === 'ore_diamond') {
                dropOnGround('diamond', 1);
                dropOnGround('stone', 2);
            }

            if (typeof soundEngine !== 'undefined' && soundEngine.playBreak) {
                soundEngine.playBreak();
            }
            const expGain = Math.max(2, Math.round(req.baseHp * 0.6));
            this.addExp(expGain, game);
        }
    }

    lift(game) {
        if (this.liftedObject || this.state === 'dead') return;
        const offset = this.getHitOffset4(18);
        const checkX = Math.floor((this.x + offset.dx) / TILE_SIZE);
        const checkY = Math.floor((this.y + offset.dy) / TILE_SIZE);
        const obj = game.world.getObjectAt(checkX, checkY);

        if (obj && (obj.type === 'red_flower' || obj.type === 'yellow_flower' || obj.type === 'blue_flower' || obj.type === 'daisy_flower' || obj.type === 'rock')) {
            this.liftedObject = obj.type;
            game.world.removeObjectAt(checkX, checkY);
            soundEngine.playLift();
            this.state = 'lift';
            this.animFrame = 0;
            game.addFloatingText(this.x, this.y - 20, 'LIFTED!', '#ffff66');
        }
    }

    throwLifted(game) {
        if (!this.liftedObject) return;
        const throwObj = this.liftedObject;
        this.liftedObject = null;
        soundEngine.playThrow();

        game.world.projectiles.push({
            x: this.x, y: this.y - 12,
            vx: Math.cos(this.aimAngle) * 190,
            vy: Math.sin(this.aimAngle) * 190,
            life: 0, maxLife: 0.5,
            type: throwObj,
            onImpact: (px, py) => {
                soundEngine.playExplosion();
                game.shakeScreen(0.2, 5);
                game.monsters.forEach(m => {
                    if (!m.isDead && Math.hypot(px - m.x, py - m.y) < 36) {
                        m.takeDamage(45, px, game);
                    }
                });
                const color = throwObj === 'bomb' ? '#ffaa00' : '#d2b48c';
                this.spawnBurst(game, px, py, 12, color, 3, 120, 0.5);
            }
        });
    }

    addExp(amount, game) {
        this.exp += amount;
        game.addFloatingText(this.x, this.y - 14, `+${amount} EXP`, '#44ff44');
        if (this.exp >= this.expToNext) {
            this.exp -= this.expToNext;
            this.level++;
            this.expToNext = Math.floor(this.expToNext * 1.5);
            this.maxHp += 15;
            this.hp = this.maxHp;
            soundEngine.playLevelUp();
            game.addFloatingText(this.x, this.y - 26, `LEVEL UP! (Lv. ${this.level})`, '#ffdd00', 16);
        }
    }

        triggerPickupAnim(duration = 0.35) {
            if (this.state === 'dead') return;
            this.pickupAnimTimer = duration;
            this.state = 'pickup';
            this.animTimer = 0;
        }

        update(arg1, arg2, arg3, arg4) {
        let keys, mouse, game, dt;
        if (arg4 !== undefined) {
            keys = arg1 || {}; mouse = arg2 || {}; game = arg3; dt = arg4;
        } else {
            keys = (arg2 && arg2.keys) || {}; mouse = arg1 || {}; game = arg2; dt = arg3;
        }

        if (!game || !game.world || typeof dt !== 'number' || Number.isNaN(dt)) return;
        if (this.state === 'dead') return;

        this.updateActionLock(dt);
        this.updateItemCooldowns(dt);

        // 1. Xác định trạng thái ngắm: Đang giữ chuột trái HOẶC chuột phải
        this.isAiming = Boolean(mouse && (mouse.left || mouse.right));

        // 2. Nếu đang ngắm, cập nhật góc và hướng nhìn theo chuột
        const camAngle = (game && game.renderer && typeof game.renderer.camAngle === 'number')
            ? game.renderer.camAngle
            : 0;
        if (this.isAiming) {
            this.updateLookAtMouse(mouse, camAngle);
        }

        if (this.invulnerableTimer > 0) this.invulnerableTimer -= dt;
        if (this.comboWindow > 0) this.comboWindow -= dt;

        const tempMods = (game.temperatureSystem && game.temperatureSystem.getPlayerModifiers)
            ? game.temperatureSystem.getPlayerModifiers()
            : { speedMult: 1, staminaRegenMult: 1, hungerDrainMult: 1, hpDrainPerSec: 0 };
        const healthMods = (game.healthSystem && game.healthSystem.getPlayerModifiers)
            ? game.healthSystem.getPlayerModifiers()
            : { speedMult: 1, staminaRegenMult: 1, hpRegenMult: 1 };

        this.hunger = Math.max(0, this.hunger - dt * 0.15 * (tempMods.hungerDrainMult || 1));
        if (this.hunger > 80 && this.hp < this.maxHp && (tempMods.hpDrainPerSec || 0) <= 0) {
            this.hp = Math.min(this.maxHp, this.hp + dt * 2.0 * (healthMods.hpRegenMult ?? 1));
        }

        if (!this.shieldRaised && this.stamina < this.maxStamina) {
            this.stamina = Math.min(this.maxStamina, this.stamina + dt * 25 * (tempMods.staminaRegenMult || 1) * (healthMods.staminaRegenMult || 1));
        }

        const hasShield = this.hotbar.some(s => s && ITEMS[s.id] && ITEMS[s.id].type === ITEM_TYPES.SHIELD);
        this.shieldRaised = Boolean((mouse && mouse.right) || keys['KeyC']) && this.stamina > 5 && hasShield;

        // 3. Xử lý di chuyển (khóa cứng di chuyển khi đang ngắm ném đá, giương cung hoặc mở Xưởng Chế Tạo)
        const aimLocked = (typeof ProjectileSystem !== 'undefined' && ProjectileSystem.isAiming())
            || (typeof MinecraftInventoryUI !== 'undefined' && MinecraftInventoryUI.isOpen)
            || (typeof CraftingWorkspaceUI !== 'undefined' && CraftingWorkspaceUI.isOpen)
            || (typeof SurvivalStationsUI !== 'undefined' && SurvivalStationsUI.isOpen);
        let inputX = 0;
        let inputY = 0;
        if (!aimLocked) {
            if (keys['KeyW'] || keys['ArrowUp'] || keys['Numpad8'] || keys['w'] || keys['W'] || keys['ư'] || keys['Ư'] || keys['z'] || keys['Z']) inputY -= 1;
            if (keys['KeyS'] || keys['ArrowDown'] || keys['Numpad2'] || keys['s'] || keys['S']) inputY += 1;
            if (keys['KeyA'] || keys['ArrowLeft'] || keys['Numpad4'] || keys['a'] || keys['A']) inputX -= 1;
            if (keys['KeyD'] || keys['ArrowRight'] || keys['Numpad6'] || keys['d'] || keys['D']) inputX += 1;
        } else {
            this.vx = 0;
            this.vy = 0;
            this.isMoving = false;
        }

        // 4. Nếu KHÔNG ngắm (không giữ chuột) và CÓ di chuyển -> Cập nhật hướng nhìn trên màn hình theo phím
        if (!this.isAiming && (inputX !== 0 || inputY !== 0)) {
            if (Math.abs(inputX) > Math.abs(inputY)) {
                this.dir4 = inputX > 0 ? 'right' : 'left';
                this.facing = inputX > 0 ? 1 : -1;
            } else if (Math.abs(inputY) > Math.abs(inputX)) {
                this.dir4 = inputY > 0 ? 'down' : 'up';
            } else {
                // Đi chéo: ưu tiên hướng ngang
                this.dir4 = inputX > 0 ? 'right' : 'left';
                this.facing = inputX > 0 ? 1 : -1;
            }
        }

        // 5. Nếu KHÔNG ngắm, đồng bộ aimAngle theo dir4 (quy đổi sang world space theo camAngle)
        if (!this.isAiming) {
            let screenDirAngle = Math.PI / 2;
            if (this.dir4 === 'right') screenDirAngle = 0;
            else if (this.dir4 === 'left') screenDirAngle = Math.PI;
            else if (this.dir4 === 'down') screenDirAngle = Math.PI / 2;
            else if (this.dir4 === 'up') screenDirAngle = -Math.PI / 2;
            this.aimAngle = screenDirAngle - camAngle;
        }

        if (inputX !== 0 && inputY !== 0) {
            const invSqrt2 = 0.7071;
            inputX *= invSqrt2;
            inputY *= invSqrt2;
        }

        // Xoay vector di chuyển từ màn hình sang world space
        const cosCam = Math.cos(-camAngle);
        const sinCam = Math.sin(-camAngle);
        const moveX = inputX * cosCam - inputY * sinCam;
        const moveY = inputX * sinCam + inputY * cosCam;

        const weightInfo = (game.inventoryManager && typeof game.inventoryManager.getWeightState === 'function')
            ? game.inventoryManager.getWeightState() : null;
        const wState = weightInfo ? weightInfo.state : { speedMult: 1, staminaDrainMult: 1 };

        let curSpeed = this.speed * (tempMods.speedMult || 1) * (healthMods.speedMult || 1) * (wState.speedMult || 1);
        if (this.shieldRaised) curSpeed *= 0.4;
        if (this.liftedObject) curSpeed *= 0.8;
        if ((moveX !== 0 || moveY !== 0) && (wState.staminaDrainMult || 1) > 1.0) {
            const extraDrain = ((wState.staminaDrainMult || 1) - 1.0) * 8.0 * dt;
            this.stamina = Math.max(0, this.stamina - extraDrain);
        }

        // Xử lý leo núi mượt theo cao độ z (dây leo / thang / dây): không nhảy thẳng lên mặt trên mà leo từ từ
        const footWx = Math.floor(this.x / TILE_SIZE);
        const footWy = Math.floor((this.y + 8) / TILE_SIZE);
        const targetZ = (game.world && typeof game.world.getTileZ === 'function')
            ? Math.max(1, game.world.getTileZ(footWx, footWy))
            : 1;
        if (this.visualZ === null || !Number.isFinite(this.visualZ)) {
            this.visualZ = targetZ;
            this.isClimbing = false;
        } else {
            const diffZ = targetZ - this.visualZ;
            if (Math.abs(diffZ) > 0.01) {
                this.isClimbing = true;
                const climbRate = 2.2; // tầng Z mỗi giây (~1.35s cho vách cao 3 tầng)
                const stepZ = Math.sign(diffZ) * Math.min(Math.abs(diffZ), climbRate * dt);
                this.visualZ += stepZ;
            } else {
                this.visualZ = targetZ;
                this.isClimbing = false;
            }
        }

        const onVine = Boolean(game.world && typeof game.world.isVineColumn === 'function' && game.world.isVineColumn(footWx, footWy));
        if (this.isClimbing) {
            curSpeed *= 0.32;
        } else if (onVine) {
            curSpeed *= 0.55;
        }

        const currentElev = game.world.generator.getElevation(Math.floor(this.x / TILE_SIZE), Math.floor(this.y / TILE_SIZE));
        if (currentElev < -0.05 && currentElev >= -0.3) {
            curSpeed *= 0.6;
        }

        const targetVx = moveX * curSpeed;
        const targetVy = moveY * curSpeed;

        this.vx += (targetVx - this.vx) * 16 * dt;
        this.vy += (targetVy - this.vy) * 16 * dt;

        // Va chạm & di chuyển (dùng hàm canMoveHitbox của world)
        const nextX = this.x + this.vx * dt;
        const nextY = this.y + this.vy * dt;

        if (game.world.canMoveHitbox(this.x, this.y, nextX, this.y)) {
            this.x = nextX;
        } else {
            this.vx = 0;
        }

        if (game.world.canMoveHitbox(this.x, this.y, this.x, nextY)) {
            this.y = nextY;
        } else {
            this.vy = 0;
        }

        this.isMoving = Math.abs(this.vx) > 5 || Math.abs(this.vy) > 5;

        if (this.pickupAnimTimer > 0) {
            this.pickupAnimTimer = Math.max(0, this.pickupAnimTimer - dt);
        }
        if (this.attackCooldown > 0) {
            this.attackCooldown = Math.max(0, this.attackCooldown - dt);
        }

        // Cập nhật state
        if (this.shieldRaised) {
            this.state = 'shield';
        } else if (this.liftedObject) {
            this.state = 'lift';
        } else if (this.invulnerableTimer > 0.25 && this.state === 'hurt') {
            this.state = 'hurt';
        } else if (this.pickupAnimTimer > 0) {
            this.state = 'pickup';
        } else if (this.isMoving) {
            this.state = 'walk';
        } else {
            this.state = 'idle';
        }

        this.animTimer += dt;

        const stepInterval = this.state === 'walk' ? 0.14 : 0.24;
        this.footstepTimer += dt;
        if (this.footstepTimer >= stepInterval) {
            this.footstepTimer = 0;
            this.animFrame++;
            if (this.isMoving && this.animFrame % 2 === 0) {
                soundEngine.playFootstep();
            }
        }
    }
}

window.Player = Player;
