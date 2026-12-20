/**
 * Island Adventure - Player, Held Weapons, Slash VFX, Monsters, Drops & Projectiles (Renderer mixin)
 */

const HELD_ITEM_PROFILES = {
    sword: {
        anchorX: 5, anchorY: 2, pivotX: 0.2, pivotY: 0.8,
        idleAngle: -0.55, swingStart: -1.35, swingEnd: 1.15,
        thrustDist: 5, recoilDist: 0, drawSize: 10,
        slashColor: 'rgba(220, 245, 255, 0.85)', slashRadius: 18
    },
    gun: {
        anchorX: 6, anchorY: 2, pivotX: 0.25, pivotY: 0.55,
        idleAngle: 0, swingStart: -0.08, swingEnd: 0.08,
        thrustDist: 0, recoilDist: 4, drawSize: 10,
        slashColor: 'rgba(255, 220, 120, 0.7)', slashRadius: 12
    },
    tool: {
        anchorX: 5, anchorY: 2, pivotX: 0.2, pivotY: 0.85,
        idleAngle: -0.45, swingStart: -1.15, swingEnd: 0.85,
        thrustDist: 4, recoilDist: 0, drawSize: 10,
        slashColor: 'rgba(255, 235, 180, 0.75)', slashRadius: 15
    },
    item: {
        anchorX: 5, anchorY: 2, pivotX: 0.5, pivotY: 0.5,
        idleAngle: -0.15, swingStart: -0.4, swingEnd: 0.5,
        thrustDist: 2, recoilDist: 0, drawSize: 9,
        slashColor: 'rgba(255, 255, 255, 0.55)', slashRadius: 12
    }
};
window.HELD_ITEM_PROFILES = HELD_ITEM_PROFILES;

extendClass(Renderer, class {
    getUniformFrameTime() {
        return 0.14;
    }

    calcUniformFrameIndex(elapsedTime, frameCount) {
        if (frameCount <= 1) return 0;
        const stepTime = Math.max(0.01, this.getUniformFrameTime());
        return Math.floor(Math.max(0, elapsedTime) / stepTime) % frameCount;
    }

    triggerPlayerSlash(player) {
        if (!player) return;
        const now = this.animTime;
        if (!player._slashStartTime || !player._slashEndTime || now >= player._slashEndTime) {
            const duration = 0.24;
            player._slashStartTime = now;
            player._slashEndTime = now + duration;
            player._slashDuration = duration;
        }
    }

    isPlayerSlashing(player) {
        if (!player) return false;
        const now = this.animTime;
        if (player._slashEndTime && now < player._slashEndTime) {
            return true;
        }
        if (player._slashEndTime) {
            player._slashStartTime = 0;
            player._slashEndTime = 0;
            player._slashDuration = 0;
        }
        return false;
    }

    getSlashProgress(player) {
        if (!this.isPlayerSlashing(player)) return 0;
        const elapsed = Math.max(0, this.animTime - player._slashStartTime);
        const dur = Math.max(0.05, player._slashDuration || 0.24);
        return Math.min(1, Math.max(0, elapsed / dur));
    }

    resolvePlayerSheetKey(player) {
        const c = player.charId || 1;
        const isMoving = Boolean(player.isMoving || Math.abs(player.vx || 0) > 0.1 || Math.abs(player.vy || 0) > 0.1);
        
        // Lấy dir4 hiện tại, nếu không có thì mặc định down
        const dir = player.dir4 || 'down';

        if (player.state === 'dead') return `player_${c}_dead`;
        if (player.state === 'hurt') return `player_${c}_hurt`;
        if (player.state === 'shield') return `player_${c}_shield`;
        if (player.state === 'lift') return `player_${c}_lift`;
        if (player.state === 'pickup') return `player_${c}_pickup_${dir}`;

        if (player.state === 'walk' || isMoving) {
            return `player_${c}_walk_${dir}`;
        }

        return `player_${c}_idle_${dir}`;
    }

    calcPlayerFrameIndex(player, img) {
        const frameSize = 32;
        const frameCount = Math.max(1, Math.floor(img.width / frameSize));
        if (frameCount <= 1) return 0;

        const timer = (typeof player.animTimer === 'number' && player.animTimer > 0)
            ? player.animTimer
            : this.animTime;

        return this.calcUniformFrameIndex(timer, frameCount);
    }

    releaseEntityAttackLockIfFinished(entity) {
        if (!entity) return false;
        const now = this.animTime;
        if (entity._lockedAttackKey && now >= entity._lockedAttackEndTime) {
            entity._lockedAttackKey = null;
            entity._lockedAttackStartTime = 0;
            entity._lockedAttackEndTime = 0;
            entity._lockedAttackDuration = 0;
            entity._lockedAttackPos = null;
            return false;
        }
        return Boolean(entity._lockedAttackKey && now < entity._lockedAttackEndTime);
    }

    freezeEntityMovementDuringAttack(entity) {
        if (!entity) return;
        if (this.releaseEntityAttackLockIfFinished(entity)) {
            if (!entity._lockedAttackPos) {
                entity._lockedAttackPos = { x: entity.x, y: entity.y };
            } else {
                entity.x = entity._lockedAttackPos.x;
                entity.y = entity._lockedAttackPos.y;
            }
        }
    }

    resolveMonsterSheetKey(m) {
        const type = m.creatureType; // Lấy tên (vd: 'slime')
        const dir = this.getScreenDir4 ? this.getScreenDir4(m.dir4 || 'down') : (m.dir4 || 'down');

        if (m.isDead) return `${type}_dead_${dir}`;
        if (m.state === 'hurt') return `${type}_hurt_${dir}`;

        const stillAttacking = this.releaseEntityAttackLockIfFinished(m);
        if (stillAttacking && m._lockedAttackKey) {
            this.freezeEntityMovementDuringAttack(m);
            return m._lockedAttackKey;
        }

        if (m.state === 'attack') {
            const attackKey = `${type}_attack_${dir}`;
            const hasAttackSheet = Boolean(this.images[attackKey]);
            const chosenKey = hasAttackSheet ? attackKey : `${type}_walk_${dir}`;
            
            const img = this.images[chosenKey] || this.images[`${type}_idle_${dir}`];
            const frameSize = (img && img.height) ? img.height : 32;
            const frameCount = img ? Math.max(1, Math.floor(img.width / frameSize)) : 6;
            const duration = frameCount * this.getUniformFrameTime();

            m._lockedAttackKey = chosenKey;
            m._lockedAttackStartTime = this.animTime;
            m._lockedAttackEndTime = this.animTime + duration;
            m._lockedAttackDuration = duration;
            m._lockedAttackPos = { x: m.x, y: m.y };
            this.freezeEntityMovementDuringAttack(m);

            return chosenKey;
        }

        return m.state === 'walk' ? `${type}_walk_${dir}` : `${type}_idle_${dir}`;
    }

    calcMonsterFrameIndex(m, img) {
        const frameSize = img.height || 32;
        const frameCount = Math.max(1, Math.floor(img.width / frameSize));
        if (frameCount <= 1) return 0;

        if (m.isDead) {
            return frameCount - 1;
        }

        if (m._lockedAttackKey && m._lockedAttackEndTime > this.animTime) {
            const elapsed = Math.max(0, this.animTime - m._lockedAttackStartTime);
            const dur = Math.max(0.05, m._lockedAttackDuration);
            
            const progress = Math.min(0.9999, elapsed / dur); 
            return Math.floor(progress * frameCount);
        }

        if (m.state === 'hurt') {
            return this.calcUniformFrameIndex(m.hurtTimer, frameCount);
        }
        const timer = (typeof m.animTimer === 'number' && m.animTimer > 0) ? m.animTimer : this.animTime;
        return this.calcUniformFrameIndex(timer, frameCount);
    }

    getHeldItemProfile(itemDef) {
        const rawType = (itemDef && (itemDef.weaponType || itemDef.category || itemDef.type || '')).toLowerCase();
        const id = (itemDef && itemDef.id ? String(itemDef.id) : '').toLowerCase();

        if (rawType.includes('gun') || rawType.includes('ranged') || rawType.includes('bow') ||
            id.includes('gun') || id.includes('bow')) {
            return HELD_ITEM_PROFILES.gun;
        }
        if (rawType.includes('sword') || rawType.includes('melee') || rawType.includes('weapon') ||
            id.includes('sword') || id.includes('dagger') || id.includes('blade')) {
            return HELD_ITEM_PROFILES.sword;
        }
        if (rawType.includes('tool') || rawType.includes('axe') || rawType.includes('pick') ||
            id.includes('axe') || id.includes('pick') || id.includes('hoe') || id.includes('shovel')) {
            return HELD_ITEM_PROFILES.tool;
        }
        return HELD_ITEM_PROFILES.item;
    }

    getHeldItemSprite16(itemDef) {
        if (!itemDef) return null;

        const rawSrc =
            (itemDef.sprite instanceof HTMLImageElement || (typeof itemDef.sprite === 'string' && itemDef.sprite))
                ? itemDef.sprite
                : ((itemDef.icon instanceof HTMLImageElement || (typeof itemDef.icon === 'string' && itemDef.icon))
                    ? itemDef.icon
                    : null);

        if (rawSrc instanceof HTMLImageElement) {
            return { img: rawSrc, sx: 0, sy: 0, sw: rawSrc.naturalWidth || 16, sh: rawSrc.naturalHeight || 16 };
        }

        if (typeof rawSrc === 'string') {
            if (this.images[rawSrc]) {
                const cached = this.images[rawSrc];
                return { img: cached, sx: 0, sy: 0, sw: cached.naturalWidth || 16, sh: cached.naturalHeight || 16 };
            }
            if (!this._pendingItemSrcs.has(rawSrc) && typeof Image !== 'undefined') {
                this._pendingItemSrcs.add(rawSrc);
                const img = new Image();
                img.onload = () => {
                    this.images[rawSrc] = img;
                    this._pendingItemSrcs.delete(rawSrc);
                };
                img.onerror = () => {
                    this._pendingItemSrcs.delete(rawSrc);
                };
                img.src = rawSrc;
            }
        }

        if (itemDef.tileId && this.images['tileset']) {
            const tileset = this.images['tileset'];
            const id = itemDef.tileId - 1;
            const cols = Math.floor(tileset.width / 16);
            const rows = Math.floor(tileset.height / 16);
            if (id >= 0 && cols > 0 && id < cols * rows) {
                return {
                    img: tileset,
                    sx: (id % cols) * 16,
                    sy: Math.floor(id / cols) * 16,
                    sw: 16,
                    sh: 16
                };
            }
        }

        return null;
    }

        getLocalAimAngle(player) {
        const rawAim = typeof player.aimAngle === 'number'
            ? player.aimAngle
            : ((player.facing === -1 || player.dir4 === 'left') ? Math.PI : 0);

        return rawAim + (this.camAngle || 0);
    }

    drawSlashEffect(ctx, player, profile) {
        if (!this.isPlayerSlashing(player)) return;

        const p = this.getSlashProgress(player);
        const alpha = Math.max(0, 1 - Math.abs(p - 0.35) * 1.6);
        if (alpha <= 0.02) return;

        const radius = Math.min(28, Math.max(14, (player._slashRange || (profile ? profile.slashRadius : 16)) * 0.45));
        const color = (profile && profile.slashColor) || 'rgba(235, 248, 255, 0.85)';
        const localAim = this.getLocalAimAngle(player);

        ctx.save();
        ctx.rotate(localAim);
        ctx.translate(profile ? profile.anchorX + 2 : 6, 0);
        ctx.globalAlpha = alpha;

        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, radius, -0.95, 0.95);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(1, 0, Math.max(6, radius - 2.5), -0.65, 0.65);
        ctx.stroke();

        ctx.restore();
    }

    drawHeldItem(ctx, player, curFrame) {
        if (!player || player.state === 'dead' || player.liftedObject) return;
        if (!Array.isArray(player.hotbar)) return;

        const slotIndex = typeof player.selectedSlot === 'number' ? player.selectedSlot : 0;
        const slotItem = player.hotbar[slotIndex];
        if (!slotItem || !slotItem.id) {
            if (this.isPlayerSlashing(player)) {
                this.drawSlashEffect(ctx, player, HELD_ITEM_PROFILES.item);
            }
            return;
        }

        const itemDef = (typeof ITEMS !== 'undefined' && ITEMS[slotItem.id]) ? ITEMS[slotItem.id] : null;
        if (!itemDef) return;

        const profile = this.getHeldItemProfile(itemDef);
        const isSlashing = this.isPlayerSlashing(player);
        const isMoving = Boolean(player.isMoving || player.state === 'walk');
        const bobY = isMoving ? Math.sin(curFrame * 1.4) * 1.1 : Math.sin(this.animTime * 3.5) * 0.4;

        const drawSize = profile.drawSize || 10;
        const localAim = this.getLocalAimAngle(player);
        let swingAngle = profile.idleAngle;
        let offsetX = 0;
        const offsetY = bobY;

        if (isSlashing) {
            const prog = this.getSlashProgress(player);
            const ease = Math.sin(prog * Math.PI);
            swingAngle = profile.swingStart + (profile.swingEnd - profile.swingStart) * prog;
            offsetX = (profile.thrustDist || 0) * ease - (profile.recoilDist || 0) * ease;
        }

        // Hiệu ứng giơ tay ném đá / kéo dây cung khi đang giữ chuột ngắm
        const psAim = (typeof ProjectileSystem !== 'undefined' && ProjectileSystem.isAiming()) ? ProjectileSystem.aim : null;
        if (psAim && psAim.mode === 'stone' && slotItem.id === 'stone') {
            const p = psAim.power;
            offsetX -= p * 5.0;
            swingAngle -= p * 0.7;
            if (p >= 0.88) {
                offsetX += (Math.random() - 0.5) * 1.2;
            }
        } else if (psAim && psAim.mode === 'arrow' && slotItem.id === 'wooden_bow') {
            const p = psAim.power;
            ctx.save();
            ctx.translate(0, 2 + offsetY);
            ctx.rotate(localAim);
            // Cánh cung cong
            ctx.strokeStyle = '#8b5a2b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(5, 0, 7, -Math.PI * 0.44, Math.PI * 0.44);
            ctx.stroke();
            // Dây cung kéo căng theo lực p
            const pullX = 5 - p * 6.5;
            ctx.strokeStyle = p >= 0.85 ? '#ffeaa7' : '#dfe6e9';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(6, -6.8);
            ctx.lineTo(pullX, 0);
            ctx.lineTo(6, 6.8);
            ctx.stroke();
            // Mũi tên đang gài trên dây cung
            ctx.strokeStyle = '#e6f2ff';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(pullX, 0);
            ctx.lineTo(pullX + 11, 0);
            ctx.stroke();
            ctx.fillStyle = p >= 0.85 ? '#7bed9f' : '#ffffff';
            ctx.beginPath();
            ctx.moveTo(pullX + 13, 0);
            ctx.lineTo(pullX + 9.5, -2);
            ctx.lineTo(pullX + 9.5, 2);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            return;
        }

        this.drawSlashEffect(ctx, player, profile);

        const sprite16 = this.getHeldItemSprite16(itemDef);
        const pivotOffsetX = (profile.pivotX - 0.5) * drawSize;
        const pivotOffsetY = (profile.pivotY - 0.5) * drawSize;

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(0, 2 + offsetY);
        ctx.rotate(localAim);
        ctx.translate(profile.anchorX + offsetX, 0);
        ctx.rotate(swingAngle);

        if (sprite16 && sprite16.img) {
            ctx.drawImage(
                sprite16.img,
                sprite16.sx, sprite16.sy, sprite16.sw, sprite16.sh,
                -drawSize / 2 - pivotOffsetX,
                -drawSize / 2 - pivotOffsetY,
                drawSize, drawSize
            );
        }

        ctx.restore();
    }

    drawOffhandItem(ctx, player, curFrame) {
        if (!player || player.state === 'dead' || player.liftedObject) return;
        const off = player.offhandItem;
        if (!off || !off.id) return;
        const itemDef = (typeof ITEMS !== 'undefined' && ITEMS[off.id]) ? ITEMS[off.id] : null;
        if (!itemDef) return;
        const sprite16 = this.getHeldItemSprite16(itemDef);
        if (!sprite16 || !sprite16.img) return;
        const isMoving = Boolean(player.isMoving || player.state === 'walk');
        const bobY = isMoving ? Math.cos(curFrame * 1.4) * 1.0 : Math.sin(this.animTime * 3.5 + 1.2) * 0.4;
        const drawSize = 9;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(-7, 2 + bobY);
        ctx.drawImage(
            sprite16.img,
            sprite16.sx, sprite16.sy, sprite16.sw, sprite16.sh,
            -drawSize / 2, -drawSize / 2, drawSize, drawSize
        );
        ctx.restore();
    }

    drawPlayer(ctx, player, world, basis) {
        if (!player) return;
        const c = player.charId || 1;
        
        // SỬA: Dùng getEntityDir4 để cập nhật dir4 trước khi lấy ảnh
        this.getEntityDir4(player);
        
        const imgKey = this.resolvePlayerSheetKey(player);
        
        // SỬA: Fallback key dùng player_ thay vì char_
        let img = this.images[imgKey];
        if (!img) {
            img = this.images[`player_${c}_idle_down`] || 
                  this.images[`player_${c}_idle_${player.dir4 || 'down'}`] || 
                  this.images[`player_1_idle_down`];
        }

        const pTileX = Math.floor(player.x / TILE_SIZE);
        const pTileY = Math.floor((player.y + 8) / TILE_SIZE);
        let elevOff = { ox: 0, oy: 0 };
        if (typeof player.visualZ === 'number' && Number.isFinite(player.visualZ)) {
            const elev = Math.max(0, player.visualZ - 1);
            if (elev > 0) {
                const b = basis || (this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 });
                elevOff = { ox: b.ux * elev * TILE_SIZE, oy: b.uy * elev * TILE_SIZE };
            }
        } else if (this.getElevationPixelOffset) {
            elevOff = this.getElevationPixelOffset(world, pTileX, pTileY, basis);
        }

        const shiver = (window.game && window.game.temperatureSystem)
            ? window.game.temperatureSystem.shiverIntensity
            : 0;
        const shiverX = shiver > 0 ? Math.round(Math.sin(this.animTime * 42) * shiver * 1.4) : 0;

        ctx.save();
        ctx.translate(Math.floor(player.x + elevOff.ox) + shiverX, Math.floor(player.y + 8 + elevOff.oy));
        if (this.camAngle) {
            if (this.applyExactRotation) this.applyExactRotation(ctx, -this.camAngle);
            else ctx.rotate(-this.camAngle);
        }
        ctx.translate(0, -8);


        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.beginPath();
        ctx.ellipse(0, 10, 8, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Nếu vẫn không có ảnh thì mới vẽ hình vuông đỏ báo lỗi
        if (!img || !img.width) {
            ctx.fillStyle = '#ff5555';
            ctx.fillRect(-8, -14, 16, 24);
            ctx.fillStyle = '#ffffff';
            ctx.font = '10px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('P', 0, 0);
            this.drawHeldItem(ctx, player, 0);
            ctx.restore();
            return;
        }

        const curFrame = this.calcPlayerFrameIndex(player, img);

        if (player.invulnerableTimer > 0 && Math.floor(player.invulnerableTimer * 15) % 2 === 0) {
            ctx.globalAlpha = 0.5;
        }

        ctx.drawImage(img, curFrame * 32, 0, 32, 32, -16, -16, 32, 32);

        if (player.knapAnim && player.knapAnim.active) {
            this.drawPlayerKnapAnim(ctx, player);
        } else {
            this.drawOffhandItem(ctx, player, curFrame);
            this.drawHeldItem(ctx, player, curFrame);
        }

        if (player.liftedObject) {
            const tileset = this.images['tileset'];
            if (tileset) {
                const potTileId = player.liftedObject === 'pot' ? 161 : (player.liftedObject === 'rock' ? 226 : 226);
                this.drawTile(ctx, tileset, potTileId, -8, -32);
            }
        }

        ctx.restore();
    }

    /**
     * Animation tạm cho nhân vật khi đang gọt đá (nâng tay khi giữ chuột,
     * đập xuống khi thả). Sau này chỉ cần thay bằng spritesheet riêng
     * `player_${c}_knap_charge` / `player_${c}_knap_strike` ngay tại đây.
     */
    drawPlayerKnapAnim(ctx, player) {
        const ka = player.knapAnim;
        if (!ka) return;
        const side = (ka.dirX !== undefined ? (ka.dirX < 0 ? -1 : 1) : (player.facing || -1));
        let lift = 0;
        let reach = 6;
        if (ka.state === 'charge') {
            lift = 3 + ka.charge * 11;
            reach = 5 - ka.charge * 2;
        } else if (ka.state === 'strike') {
            // p: 0 -> 1 (nhanh xuống rồi hồi nhẹ)
            const p = Math.max(0, Math.min(1, ka.strikeProgress || 0));
            const down = p < 0.35 ? (p / 0.35) : (1 - (p - 0.35) / 0.65);
            lift = (1 - down) * 6 - down * 3;
            reach = 6 + down * 4;
        }

        const hx = Math.round(side * reach);
        const hy = Math.round(-2 - lift);

        ctx.save();
        // Cánh tay nhỏ nối từ vai
        ctx.strokeStyle = '#e0a477';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * 3, -1);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        // Viên đá nhỏ trên tay
        ctx.fillStyle = '#050403';
        ctx.fillRect(hx - 3, hy - 3, 6, 5);
        ctx.fillStyle = '#9a97b9';
        ctx.fillRect(hx - 2, hy - 2, 4, 3);
        ctx.restore();
    }

    drawMonster(ctx, m, world, basis) {
        if (m.inBurrow) return;
        // SỬA: Dùng creatureType (tên quái) thay vì charId
        const type = m.creatureType;
        
        // Không cần gọi getEntityDir4 nữa vì AI đã cập nhật dir4 chuẩn xác
        const imgKey = this.resolveMonsterSheetKey(m);

        // Fallback (dự phòng): Nếu thiếu ảnh của trạng thái hiện tại, dùng tạm idle_down
        let img = this.images[imgKey];
        if (!img) {
            img = this.images[`${type}_idle_down`] || this.images[`${type}_idle`];
        }
        
        if (!img || !img.width) return; // Nếu không có ảnh nào thì bỏ qua

        const curFrame = this.calcMonsterFrameIndex(m, img);
        const mTileX = Math.floor(m.x / TILE_SIZE);
        const mTileY = Math.floor((m.y + 8) / TILE_SIZE);
        const elevOff = this.getElevationPixelOffset
            ? this.getElevationPixelOffset(world, mTileX, mTileY, basis)
            : { ox: 0, oy: 0 };

        ctx.save();
        ctx.translate(Math.floor(m.x + elevOff.ox), Math.floor(m.y + 8 + elevOff.oy));
        if (this.camAngle) {
            if (this.applyExactRotation) this.applyExactRotation(ctx, -this.camAngle);
            else ctx.rotate(-this.camAngle);
        }
        ctx.translate(0, -8);

        // SỬA: Xóa đoạn if (m.facing...) vì đã có đủ asset 4 hướng.
        // Không cần lật ảnh nữa.

        // Vẽ bóng đổ (SỬA: Dùng type để xác định kích thước bóng)
        const isBoss = (type === 'boss_goblin');
        const MOB_SCALES = {
            boss_goblin: 1.6,
            goblin: 0.8,
            rabbit: 0.65,
            fox: 0.8
        };
        const scaleMult = m.scale ?? MOB_SCALES[type] ?? (isBoss ? 1.6 : 1.0);
        const shadowW = isBoss ? 18 : 8 * scaleMult;
        const shadowH = isBoss ? 8 : 4 * scaleMult;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(0, 10 * scaleMult, shadowW, shadowH, 0, 0, Math.PI * 2);
        ctx.fill();

        if (scaleMult !== 1.0) {
            ctx.scale(scaleMult, scaleMult);
        }

        // Vẽ ảnh
        const frameSize = img.height || 32;
        const half = Math.floor(frameSize / 2);
        ctx.drawImage(img, curFrame * frameSize, 0, frameSize, frameSize, -half, -half, frameSize, frameSize);

        ctx.restore();

        // Thanh máu nhỏ trên đầu quái - dùng sprite Round_LBs_outline để nổi bật trên nền đất.
        // (Boss có thanh máu riêng ở HUD nên bỏ qua.)
        if (!m.isDead && m.hp < m.maxHp && !isBoss) {
            const ratio = Math.max(0, Math.min(1, m.hp / m.maxHp));
            const barW = 24;
            const color = ratio > 0.55 ? 'green' : (ratio > 0.28 ? 'orange' : 'red');

            ctx.save();
            ctx.translate(Math.round(m.x + elevOff.ox), Math.round(m.y + 8 + elevOff.oy));
            if (this.camAngle) {
                if (this.applyExactRotation) this.applyExactRotation(ctx, -this.camAngle);
                else ctx.rotate(-this.camAngle);
            }
            const bx = -Math.round(barW / 2);
            const by = -28;

            const drawn = (typeof LifeBars !== 'undefined') && LifeBars.draw(ctx, {
                x: bx,
                y: by,
                width: barW,
                ratio: ratio,
                color: color,
                variant: 1,
                outline: true,
                endCap: false,
                scale: 1
            });

            if (!drawn) {
                // Fallback khi asset chưa sẵn sàng
                ctx.fillStyle = '#14182e';
                ctx.fillRect(bx, by, barW, 4);
                ctx.fillStyle = color === 'green' ? '#63ab3f' : (color === 'orange' ? '#f0b541' : '#e64539');
                ctx.fillRect(bx, by, Math.round(barW * ratio), 4);
            }
            ctx.restore();
        }
    }

    drawDroppedItem(ctx, item, world, basis) {
        const bounceY = item.placed ? 0 : Math.abs(Math.sin(item.life * 4.0)) * 5;
        const itemDef = ITEMS[item.id];
        if (!itemDef) return;

        const ix = Math.floor(item.x / TILE_SIZE);
        const iy = Math.floor(item.y / TILE_SIZE);
        const elevOff = this.getElevationPixelOffset
            ? this.getElevationPixelOffset(world, ix, iy, basis)
            : { ox: 0, oy: 0 };

        ctx.save();
        ctx.translate(Math.floor(item.x + elevOff.ox), Math.floor(item.y + elevOff.oy));
        if (this.camAngle) {
            if (this.applyExactRotation) this.applyExactRotation(ctx, -this.camAngle);
            else ctx.rotate(-this.camAngle);
        }

        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.beginPath();
        ctx.ellipse(0, 4, 5, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.imageSmoothingEnabled = false;
        const sheet = (typeof resolveIconSheet === 'function') ? resolveIconSheet(itemDef) : null;
        if (sheet && typeof getCachedIconSheetImage === 'function') {
            const sheetImg = getCachedIconSheetImage(sheet.src);
            if (sheetImg) {
                ctx.drawImage(
                    sheetImg,
                    sheet.x * sheet.size, sheet.y * sheet.size, sheet.size, sheet.size,
                    -6, -6 - bounceY, 12, 12
                );
            }
        } else {
            const dropImg = getItemIconImage(itemDef);
            if (dropImg) {
                ctx.drawImage(dropImg, -6, -6 - bounceY, 12, 12);
            }
        }

        if (typeof item.dryProgress === 'number' && item.dryProgress > 0 && item.dryProgress < 1) {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(-5, 6, 10, 2);
            ctx.fillStyle = '#d9b83c';
            ctx.fillRect(-5, 6, Math.max(1, Math.round(10 * item.dryProgress)), 2);
        }

        ctx.restore();
    }

    renderDroppedItems(ctx, game) {
        const basis = this.getViewBasis ? this.getViewBasis() : null;
        game.world.droppedItems.forEach(item => this.drawDroppedItem(ctx, item, game.world, basis));
    }

    renderProjectiles(ctx, game) {
        const basis = this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 };
        game.world.projectiles.forEach(proj => {
            if (proj.isParabolic) {
                const terrainH = (typeof ProjectileSystem !== 'undefined')
                    ? ProjectileSystem.getTerrainHeightPx(game.world, proj.x, proj.y)
                    : 0;
                const relH = Math.max(0, (proj.zHeight || 0) - terrainH);

                // 1. Bóng đổ bám chặt mặt địa hình bên dưới vật bay (thu nhỏ & mờ dần khi bay cao)
                const shScale = Math.max(0.4, 1 - relH * 0.008);
                const shAlpha = Math.max(0.12, 0.38 - relH * 0.004);
                ctx.save();
                ctx.translate(Math.floor(proj.x + basis.ux * terrainH), Math.floor(proj.y + basis.uy * terrainH));
                if (this.camAngle) {
                    if (this.applyExactRotation) this.applyExactRotation(ctx, -this.camAngle);
                    else ctx.rotate(-this.camAngle);
                }
                ctx.fillStyle = `rgba(0, 0, 0, ${shAlpha.toFixed(2)})`;
                ctx.beginPath();
                ctx.ellipse(0, 2, (proj.type === 'arrow' ? 4.5 : 5) * shScale, 2.2 * shScale, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();

                // 2. Vật thể bay theo đúng độ cao zHeight trên quỹ đạo parabol
                ctx.save();
                ctx.translate(
                    Math.floor(proj.x + basis.ux * (proj.zHeight || 0)),
                    Math.floor(proj.y + basis.uy * (proj.zHeight || 0))
                );

                if (proj.type === 'arrow') {
                    // Xoay mũi tên dọc theo tiếp tuyến vận tốc 2.5D (ngóc lên khi bay lên, chúi xuống khi rơi)
                    const visVx = proj.vx + basis.ux * (proj.vz || 0);
                    const visVy = proj.vy + basis.uy * (proj.vz || 0);
                    ctx.rotate(Math.atan2(visVy, visVx));
                    ctx.strokeStyle = '#d4a373';
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(-6, 0);
                    ctx.lineTo(5, 0);
                    ctx.stroke();
                    ctx.fillStyle = '#e6f2ff';
                    ctx.beginPath();
                    ctx.moveTo(7.5, 0);
                    ctx.lineTo(3.5, -2.2);
                    ctx.lineTo(3.5, 2.2);
                    ctx.closePath();
                    ctx.fill();
                    // Lông đuôi tên
                    ctx.strokeStyle = '#ff7675';
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(-6, 0); ctx.lineTo(-8, -2);
                    ctx.moveTo(-6, 0); ctx.lineTo(-8, 2);
                    ctx.stroke();
                } else {
                    // Đá ném: dùng đúng sprite đá trong túi đồ + xoay lăn trong không trung
                    if (this.camAngle) {
                        if (this.applyExactRotation) this.applyExactRotation(ctx, -this.camAngle);
                        else ctx.rotate(-this.camAngle);
                    }
                    ctx.rotate(proj.spin || 0);
                    const stoneDef = (typeof ITEMS !== 'undefined') ? ITEMS.stone : null;
                    const sheet = (stoneDef && typeof resolveIconSheet === 'function') ? resolveIconSheet(stoneDef) : null;
                    const sheetImg = (sheet && typeof getCachedIconSheetImage === 'function') ? getCachedIconSheetImage(sheet.src) : null;
                    if (sheetImg) {
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(sheetImg, sheet.x * sheet.size, sheet.y * sheet.size, sheet.size, sheet.size, -5.5, -5.5, 11, 11);
                    } else {
                        ctx.fillStyle = '#8a8a96';
                        ctx.beginPath();
                        ctx.arc(0, 0, 4, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
                ctx.restore();
                return;
            }

            ctx.save();
            ctx.translate(Math.floor(proj.x), Math.floor(proj.y - (proj.height || 0)));

            if (proj.type === 'arrow') {
                ctx.rotate(proj.angle || 0);
                ctx.strokeStyle = '#e6f2ff';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(-6, 0);
                ctx.lineTo(6, 0);
                ctx.stroke();
                ctx.fillStyle = '#e6f2ff';
                ctx.beginPath();
                ctx.moveTo(6, 0);
                ctx.lineTo(2, -2);
                ctx.lineTo(2, 2);
                ctx.closePath();
                ctx.fill();
            } else if (proj.type === 'bullet') {
                ctx.fillStyle = '#ffdd55';
                ctx.beginPath();
                ctx.arc(0, 0, 3, 0, Math.PI * 2);
                ctx.fill();
            } else {
                const projDef = (typeof ITEMS !== 'undefined')
                    ? (proj.type === 'bomb' ? ITEMS.bomb : (proj.type === 'rock' ? ITEMS.stone : null))
                    : null;
                const projImg = getItemIconImage(projDef);
                if (projImg) {
                    ctx.imageSmoothingEnabled = false;
                    ctx.drawImage(projImg, -7, -7, 14, 14);
                } else {
                    ctx.fillStyle = proj.type === 'bomb' ? '#2b2b33' : (proj.type === 'rock' ? '#8a8a96' : '#a0623a');
                    ctx.beginPath();
                    ctx.arc(0, 0, 4, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            ctx.restore();
        });
    }

    /** Vẽ đường quỹ đạo dự đoán parabol, điểm rơi/va chạm và thanh lực căng khi đang ngắm ném đá hoặc bắn cung. */
    renderAimPreview(ctx, game) {
        if (typeof ProjectileSystem === 'undefined' || !ProjectileSystem.isAiming()) return;
        const aim = ProjectileSystem.aim;
        const count = aim.previewCount || 0;
        if (count < 2) return;

        const cfg = ProjectileSystem.getConfig();
        const pCfg = cfg?.projectiles?.[aim.mode];
        const minP = pCfg ? pCfg.minPower : 0.12;
        const ready = aim.power >= minP;
        const basis = this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 };
        const pts = ProjectileSystem._previewPoints;

        const dotColor = !ready
            ? 'rgba(200, 210, 225, 0.45)'
            : (aim.power >= 0.85 ? 'rgba(123, 237, 159, 0.92)' : 'rgba(255, 224, 130, 0.85)');

        ctx.save();
        // 1. Các chấm quỹ đạo parabol dự đoán
        for (let i = 1; i < count; i += 2) {
            const pt = pts[i];
            const vx = pt.x + basis.ux * pt.zHeight;
            const vy = pt.y + basis.uy * pt.zHeight;
            const t = i / count;
            const r = Math.max(1.1, 2.2 - t * 0.9);
            ctx.globalAlpha = Math.max(0.25, 0.9 - t * 0.45);
            ctx.fillStyle = dotColor;
            ctx.beginPath();
            ctx.arc(vx, vy, r, 0, Math.PI * 2);
            ctx.fill();
        }

        // 2. Vòng đánh dấu điểm rơi dự kiến (kèm vòng tản xạ thực tế theo kỹ năng ném đá)
        const lx = aim.previewLandX + basis.ux * aim.previewLandZ;
        const ly = aim.previewLandY + basis.uy * aim.previewLandZ;
        const isBlocked = aim.previewHitType === 'mountain' || aim.previewHitType === 'obstacle';
        const isMonster = aim.previewHitType === 'monster';

        if (aim.mode === 'stone' && game.player && ProjectileSystem.getThrowingAccuracy) {
            const acc = ProjectileSystem.getThrowingAccuracy(game.player);
            const spreadR = Math.max(4, (1 - acc) * (10 + aim.power * 28));
            ctx.globalAlpha = ready ? 0.35 : 0.18;
            ctx.strokeStyle = '#ffd166';
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.arc(lx, ly, spreadR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        ctx.globalAlpha = ready ? 0.9 : 0.45;
        ctx.strokeStyle = isMonster ? '#ff5252' : (isBlocked ? '#ff9f43' : dotColor);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(lx, ly, isMonster ? 7 : 5, 0, Math.PI * 2);
        ctx.stroke();

        if (isBlocked) {
            ctx.beginPath();
            ctx.moveTo(lx - 3, ly - 3); ctx.lineTo(lx + 3, ly + 3);
            ctx.moveTo(lx + 3, ly - 3); ctx.lineTo(lx - 3, ly + 3);
            ctx.stroke();
        }

        // 3. Thanh lực căng + nhãn cấp độ kỹ năng ném gọn gàng trên đầu nhân vật
        const player = game.player;
        if (player) {
            const pTerrainH = ProjectileSystem.getTerrainHeightPx(game.world, player.x, player.y + 8);
            ctx.save();
            ctx.translate(
                Math.round(player.x + basis.ux * pTerrainH),
                Math.round(player.y + basis.uy * pTerrainH)
            );
            if (this.camAngle) {
                if (this.applyExactRotation) this.applyExactRotation(ctx, -this.camAngle);
                else ctx.rotate(-this.camAngle);
            }
            const bw = 26, bh = 4;
            const bx = -bw / 2, by = -22;
            ctx.globalAlpha = 0.92;
            ctx.fillStyle = 'rgba(12, 16, 28, 0.85)';
            ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
            ctx.fillStyle = !ready ? '#7f8c8d' : (aim.power >= 0.85 ? '#7bed9f' : '#f7d547');
            ctx.fillRect(bx, by, Math.round(bw * Math.max(0, Math.min(1, aim.power))), bh);
            // Vạch ngưỡng lực tối thiểu
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(bx + Math.round(bw * minP), by - 1, 1, bh + 2);

            if (aim.mode === 'stone' && ProjectileSystem.getThrowingStageInfo) {
                const info = ProjectileSystem.getThrowingStageInfo(player);
                ctx.font = 'bold 6px monospace';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#ffeaa7';
                ctx.fillText(`Lv.${info.level} ${Math.round(info.accuracy * 100)}%`, 0, by - 3);
            }
            ctx.restore();
        }
        ctx.restore();
    }
});
