/**
 * Island Adventure - Monster & Wildlife AI Entity (Passive, Neutral, Hostile, Boss)
 */

class Monster {
    // Chỉ cần nhận vào Tên (creatureType) và Tọa độ
    constructor(creatureType, x, y) {
        const type = CREATURE_BEHAVIORS[creatureType] ? creatureType : 'slime';
        const cfg = CREATURE_BEHAVIORS[type];

        this.creatureType = type; 
        this.aiType = cfg.ai;

        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        
        this.name = cfg.label;
        this.maxHp = cfg.hp;
        this.hp = this.maxHp;
        this.speed = cfg.speed;
        this.attackDmg = cfg.dmg;
        
        this.detectRadius = cfg.detectRadius;
        this.chaseRadius = cfg.chaseRadius || cfg.detectRadius;
        this.fleeRadius = cfg.fleeRadius || (cfg.detectRadius * 1.4);
        this.attackRange = cfg.attackRange || 24;
        this.attackCooldownDuration = cfg.attackCooldown || 1.1;
        this.attackHitDelayMultiplier = cfg.hitDelayMultiplier || 0.5;

        this.facing = 1;
        this.dir4 = 'down';
        this.width = (type === 'boss_goblin') ? 32 : 18;
        this.height = (type === 'boss_goblin') ? 40 : 24;

        this.state = 'idle';
        this.animFrame = 0;
        this.animTimer = 0;
        this.attackCooldown = 0;
        this.hurtTimer = 0;
        this.isProvoked = false;
        this.provokeTimer = 0;
        this.fleeTimer = 0;

        this.patrolTimer = 1.0 + Math.random() * 2.0;
        this.patrolDir = { x: 0, y: 0 };

        this.isDead = false;
        this.deathTimer = 0;
        
        // Các biến cho đòn đánh có delay
        this.attackAnimTimer = 0;
        this.attackDamageDelay = 0;
        this.pendingDamage = null;
    }

    resolveCreatureType(rawType, name, charId) {
        const candidates = [rawType, name].filter(Boolean).map(s => String(s).trim().toLowerCase());
        const sortedAliases = Object.entries(CREATURE_ALIASES).sort((a, b) => b[0].length - a[0].length);

        for (const c of candidates) {
            if (CREATURE_BEHAVIORS[c]) return c;
            for (const [alias, id] of sortedAliases) {
                if (c === alias) return id;
            }
        }
        if (charId === 4) return 'boar';
        if (charId === 8) return 'buffalo';
        if (charId === 9) return 'goblin';
        return 'slime';
    }

    takeDamage(amount, fromX, game) {
        if (this.isDead || this.inBurrow) return;

        this.hp = Math.max(0, this.hp - amount);
        this.state = 'hurt';
        this.hurtTimer = 0.25;
        this.animFrame = 0;
        soundEngine.playHit();
        game.addFloatingText(this.x, this.y - 18, `-${amount}`, '#ffffff', 14);

        if (this.aiType === 'neutral') {
            this.isProvoked = true;
            this.provokeTimer = 8.0;
        }
        if (this.creatureType === 'rabbit') {
            this.fleeToBurrow = true;
            this.scaredBurrowTime = 15 + Math.random() * 45; // 15s - 60s trong hang sau khi bị ném/đánh
        } else if (this.aiType === 'passive') {
            this.fleeTimer = 3.5;
        }

        const kb = this.aiType === 'passive' ? 95 : (this.charId === 8 ? 40 : (this.charId === 9 ? 20 : 130));
        const pushSign = (this.x - fromX >= 0) ? 1 : -1;
        this.vx = pushSign * kb;
        setEntityDir4(this, pushSign < 0 ? 'right' : 'left');

        if (game && Array.isArray(game.particles)) {
            for (let i = 0; i < 5; i++) {
                game.particles.push(new Particle(
                    this.x, this.y,
                    (Math.random() - 0.5) * 80,
                    (Math.random() - 0.5) * 80 - 20,
                    '#dd3333', 2, 0.4
                ));
            }
        }

        if (this.hp <= 0) {
            this.isDead = true;
            this.state = 'dead';
            this.animFrame = 0;
            soundEngine.playEnemyDeath();
            this.onDeath(game);
        }
    }

    onDeath(game) {
        if (!game || !game.player) return;
        game.player.addExp(Math.max(5, Math.floor(this.maxHp * 0.4)), game);

        if (this.charId === 9) {
            game.addFloatingText(this.x, this.y - 30, 'VICTORY! CHIEFTAIN SLAIN!', '#ffdd00', 18);
        }
    }

    updateWanderPatrol(dt) {
        this.patrolTimer -= dt;
        if (this.patrolTimer <= 0) {
            this.patrolTimer = 1.5 + Math.random() * 2.5;
            if (Math.random() < 0.55) {
                const angle = Math.random() * Math.PI * 2;
                const vx = Math.cos(angle) * 0.45;
                const vy = Math.sin(angle) * 0.45;
                this.patrolDir = { x: vx, y: vy };
                setEntityDir4(this, vectorToDir4(vx, vy, this.dir4));
            } else {
                this.patrolDir = { x: 0, y: 0 };
            }
        }
        return { vx: this.patrolDir.x * this.speed, vy: this.patrolDir.y * this.speed };
    }

    update(player, game, dt) {
        if (this.isDead) {
            this.deathTimer += dt;
            return;
        }

        // 1. Giảm các bộ đếm thời gian
        if (this.attackCooldown > 0) this.attackCooldown -= dt;
        if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
        if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);
        
        const getZ = (x, y) => (game && game.world && typeof game.world.getTileZ === 'function')
            ? Math.max(1, game.world.getTileZ(Math.floor(x / TILE_SIZE), Math.floor((y + 8) / TILE_SIZE)))
            : 1;
        const myZ = getZ(this.x, this.y);
        const playerZ = player ? getZ(player.x, player.y) : myZ;
        const sameElevAsPlayer = (myZ === playerZ);

        // 2. Đếm ngược gây sát thương
        if (this.attackDamageDelay > 0) {
            this.attackDamageDelay -= dt;
            if (this.attackDamageDelay <= 0 && this.pendingDamage) {
                const { target, dmg, sourceX } = this.pendingDamage;
                const targetZ = target ? getZ(target.x, target.y) : myZ;
                if (target && target.state !== 'dead' && targetZ === myZ && Math.hypot(target.x - this.x, target.y - this.y) <= this.attackRange + 15) {
                    target.takeDamage(dmg, sourceX, game);
                }
                this.pendingDamage = null; 
            }
        }

        if (this.provokeTimer > 0) {
            this.provokeTimer = Math.max(0, this.provokeTimer - dt);
            if (this.provokeTimer === 0) this.isProvoked = false;
        }
        if (this.fleeTimer > 0) {
            this.fleeTimer = Math.max(0, this.fleeTimer - dt);
        }

        const dxToPlayer = player ? (player.x - this.x) : 0;
        const dyToPlayer = player ? (player.y - this.y) : 0;
        const distToPlayer = player ? Math.hypot(dxToPlayer, dyToPlayer) : Infinity;

        let targetVx = 0;
        let targetVy = 0;
        let isAttacking = this.state === 'attack';

        // 3. Xử lý AI
        // 1. Nếu đang trong animation vung đòn -> Khóa di chuyển cho tới khi đánh xong
        if (isAttacking) {
            targetVx = 0;
            targetVy = 0;
        } else {

const isPlayerAlive = player && player.state !== 'dead';

if (this.creatureType === 'rabbit') {
    const hx = this.homeX ?? this.spawnX ?? this.x;
    const hy = this.homeY ?? this.spawnY ?? this.y;
    const distToHome = Math.hypot(hx - this.x, hy - this.y);
    const distPlayerToHome = player ? Math.hypot(player.x - hx, player.y - hy) : 9999;

    if (this.inBurrow) {
        if (distPlayerToHome > 150) {
            this.burrowTimer = (this.burrowTimer ?? 1.5) - dt;
            if (this.burrowTimer <= 0) {
                this.inBurrow = false;
                this.x = hx + (Math.random() - 0.5) * 16;
                this.y = hy + (Math.random() - 0.5) * 16;
                // Khôi phục miệng hang nếu người chơi đã đập vỡ
                const bwx = Math.floor(hx / TILE_SIZE);
                const bwy = Math.floor(hy / TILE_SIZE);
                const existing = game.world.getObjectAt(bwx, bwy);
                if (!existing || existing.type !== 'rabbit_burrow') {
                    game.world.removedObjects.delete(game.world.getTileKey(bwx, bwy));
                    const cx = Math.floor(bwx / CHUNK_SIZE);
                    const cy = Math.floor(bwy / CHUNK_SIZE);
                    const chunk = game.world.getChunk(cx, cy);
                    chunk.objects.push({ type: 'rabbit_burrow', wx: bwx, wy: bwy, solid: false });
                    const lx = ((bwx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
                    const ly = ((bwy % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
                    chunk.tiles[ly * CHUNK_SIZE + lx] = game.world._tileHash(bwx, bwy) % 3 === 0
                        ? game.world.TILES.GRASS_ALT
                        : game.world.TILES.GRASS;
                }
            }
        } else {
            this.burrowTimer = Math.max(this.burrowTimer ?? 1.5, 1.5);
        }
        return;
    }

    if (this.fleeToBurrow || (isPlayerAlive && distToPlayer <= this.detectRadius)) {
        if (distToHome < 10) {
            this.inBurrow = true;
            this.burrowTimer = this.fleeToBurrow
                ? (this.scaredBurrowTime || (15 + Math.random() * 45))
                : 1.5;
            this.fleeToBurrow = false;
            this.scaredBurrowTime = 0;
            this.vx = 0;
            this.vy = 0;
            return;
        }
        const angle = Math.atan2(hy - this.y, hx - this.x);
        const runMult = this.fleeToBurrow ? 1.5 : 1.35;
        targetVx = Math.cos(angle) * this.speed * runMult;
        targetVy = Math.sin(angle) * this.speed * runMult;
        setEntityDir4(this, vectorToDir4(targetVx, targetVy, this.dir4));
    } else if (distToHome > 64) {
        const angle = Math.atan2(hy - this.y, hx - this.x);
        targetVx = Math.cos(angle) * this.speed * 0.5;
        targetVy = Math.sin(angle) * this.speed * 0.5;
        setEntityDir4(this, vectorToDir4(targetVx, targetVy, this.dir4));
    } else {
        const patrol = this.updateWanderPatrol(dt);
        targetVx = patrol.vx;
        targetVy = patrol.vy;
    }
} else if (this.aiType === 'passive') {
    if (isPlayerAlive && (distToPlayer <= this.detectRadius || this.fleeTimer > 0)) {
        // Tránh đứng im nếu trùng tọa độ (distToPlayer === 0)
        const dx = distToPlayer > 0 ? -dxToPlayer / distToPlayer : (Math.random() - 0.5);
        const dy = distToPlayer > 0 ? -dyToPlayer / distToPlayer : (Math.random() - 0.5);
        
        targetVx = dx * this.speed * 1.15;
        targetVy = dy * this.speed * 1.15;
        setEntityDir4(this, vectorToDir4(targetVx, targetVy, this.dir4));
    } else {
        const patrol = this.updateWanderPatrol(dt);
        targetVx = patrol.vx;
        targetVy = patrol.vy;
    }
} else {
    // Xác định điều kiện truy đuổi cho cả Neutral và Hostile
    let shouldChase = false;

    if (isPlayerAlive) {
        if (this.aiType === 'neutral') {
            if (this.isProvoked && distToPlayer <= this.chaseRadius) {
                shouldChase = true;
            } else if (distToPlayer > this.chaseRadius) {
                this.isProvoked = false; // Reset trạng thái thù địch khi player chạy thoát
            }
        } else { // Hostile
            shouldChase = distToPlayer <= this.detectRadius;
        }
    }

    if (shouldChase) {
        setEntityDir4(this, vectorToDir4(dxToPlayer, dyToPlayer, this.dir4));

        if (sameElevAsPlayer && distToPlayer <= this.attackRange) {
            targetVx = 0;
            targetVy = 0;

            if (this.attackCooldown <= 0) {
                this.state = 'attack';
                isAttacking = true;
                this.animFrame = 0;
                this.attackCooldown = this.attackCooldownDuration;
                this.attackDamageDelay = this.attackHitDelayMultiplier;
                this.attackAnimTimer = Math.max(0.55, this.attackHitDelayMultiplier);
                this.pendingDamage = { target: player, dmg: this.attackDmg, sourceX: this.x };
            }
        } else {
            const len = distToPlayer || 1;
            targetVx = (dxToPlayer / len) * this.speed;
            targetVy = (dyToPlayer / len) * this.speed;
        }
    } else {
        const patrol = this.updateWanderPatrol(dt);
        targetVx = patrol.vx;
        targetVy = patrol.vy;
    }
}
        }

        // 4. Cập nhật vật lý
        // Nếu đang attack, ép vận tốc về 0 ngay lập tức để không bị trượt
        if (isAttacking) {
            this.vx = 0;
            this.vy = 0;
        } else {
            this.vx += (targetVx - this.vx) * 8 * dt;
            this.vy += (targetVy - this.vy) * 8 * dt;
        }

        const nextX = this.x + this.vx * dt;
        const nextY = this.y + this.vy * dt;

        if (this.creatureType === 'bird' || game.world.canMoveHitbox(this.x, this.y, nextX, this.y)) {
            this.x = nextX;
        }
        if (this.creatureType === 'bird' || game.world.canMoveHitbox(this.x, this.y, this.x, nextY)) {
            this.y = nextY;
        }

        // 5. Cập nhật trạng thái (State Machine) - SỬA LẠI THỨ TỰ ƯU TIÊN
        if (this.hurtTimer > 0) {
            this.state = 'hurt';
        } else if (this.state === 'attack') {
            // Nếu đang attack, kiểm tra xem animation đã chạy xong chưa
            if (this.attackAnimTimer <= 0) {
                // Animation xong -> Về trạng thái đứng yên (vì đã ép vận tốc = 0 lúc nãy)
                this.state = 'idle'; 
            }
        } else {
            // Không attack, không hurt -> Walk hoặc Idle dựa vào vận tốc
            const isMoving = Math.abs(this.vx) > 3 || Math.abs(this.vy) > 3;
            this.state = isMoving ? 'walk' : 'idle';
        }

        // 6. Cập nhật frame animation
        this.animTimer += dt;
        // Lưu ý: animFrame ở đây chỉ dùng để vẽ, không ảnh hưởng đến logic nếu logic đã chuẩn
    }
}

window.Monster = Monster;
