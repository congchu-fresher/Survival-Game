/**
 * Island Adventure - Sharp Stone Striking UI (Chuột phải vào Đá)
 * ------------------------------------------------------------------
 * Cảnh đập đá: viên đá đặt trên phiến đá kê, bàn tay giơ lên khi giữ chuột,
 * đập xuống khi thả. Chỉ PERFECT mới tạo ra Đá Sắc và cộng kinh nghiệm.
 * Dùng chung KNAP_SKILL với bàn gọt đá (RockCraftingUI).
 */

const SharpStoneUI = {
    isOpen: false,
    slotIndex: -1,
    state: 'idle',            // idle | charge | strike | success | fail
    isCharging: false,
    chargePower: 0,
    chargePhase: 0,
    perfectCenter: 0.58,
    time: 0,
    openAnim: 0,
    stateT: 0,
    groundTarget: null,         // { kind: 'drop', drop, x, y } | { kind: 'obj', obj, x, y }
    strikeResolved: false,
    strikePower: 0,
    strikePerfect: false,
    strikeGrade: 'MISS',        // PERFECT | GOOD | MISS
    orangeMisses: 0,
    maxOrangeMisses: 2,
    closeAfterFail: false,
    shakeT: 0,
    particles: [],
    rings: [],
    bounds: { x: 0, y: 0, w: 300, h: 238 },
    images: {},

    open(target, game) {
        const player = game?.player;
        if (!player || !target) return false;
        const held = player.getSelectedItem ? player.getSelectedItem() : player.hotbar?.[player.selectedSlot];
        if (!held || held.id !== 'stone' || (held.count || 0) < 1) return false;

        this.isOpen = true;
        this.slotIndex = player.selectedSlot;
        this.groundTarget = target;
        this.state = 'idle';
        this.isCharging = false;
        this.chargePower = 0;
        this.chargePhase = 0;
        this.openAnim = 0;
        this.stateT = 0;
        this.shakeT = 0;
        this.particles = [];
        this.rings = [];
        this.strikeResolved = false;
        this.strikeGrade = 'MISS';
        this.orangeMisses = 0;
        this.closeAfterFail = false;
        this.rollZone();
        this._img('assets/UI/Misc/knap_boulder.png');
        this._img('assets/UI_Pack/Smashing_rock.png');
        this._img('assets/Items/Items_Sheet.png');
        return true;
    },

    close() {
        this.isOpen = false;
        this.slotIndex = -1;
        this.groundTarget = null;
        this.isCharging = false;
        this.chargePower = 0;
        this.particles = [];
        this.rings = [];
    },

    /** Tiêu thụ/làm vỡ 1 viên đá đặt dưới đất. Trả về true nếu dưới đất vẫn còn đá để đập tiếp. */
    _consumeGroundStone(game) {
        const t = this.groundTarget;
        if (!t || !game?.world) return false;
        if (t.kind === 'drop' && t.drop) {
            const list = game.world.droppedItems;
            const idx = Array.isArray(list) ? list.indexOf(t.drop) : -1;
            if (idx === -1) return false;
            t.drop.count = (t.drop.count || 1) - 1;
            if (t.drop.count <= 0) {
                list.splice(idx, 1);
                return false;
            }
            return true;
        }
        if (t.kind === 'obj' && t.obj) {
            game.world.removeObjectAt?.(t.obj.wx, t.obj.wy);
            return false;
        }
        return false;
    },

    rollZone() {
        this.perfectCenter = 0.36 + Math.random() * 0.4;
    },

    _img(src) {
        let im = this.images[src];
        if (!im && typeof Image !== 'undefined') {
            im = new Image();
            im.src = src;
            this.images[src] = im;
        }
        return (im && im.complete && im.naturalWidth > 0) ? im : null;
    },

    update(dt, game) {
        if (!this.isOpen) return;
        this.time += dt;
        this.stateT += dt;
        this.openAnim = Math.min(1, this.openAnim + dt * 5);
        if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt);

        if (this.state === 'charge' && this.isCharging) {
            const mastery = typeof RockCraftingUI !== 'undefined' ? RockCraftingUI.getMastery(game) : 0;
            const speed = 1.15 - 0.15 * mastery;
            this.chargePhase += dt * speed;
            const t = this.chargePhase % 2;
            this.chargePower = t <= 1 ? t : 2 - t;
        }

        if (this.state === 'strike' && !this.strikeResolved && this.stateT >= 0.09) {
            this.strikeResolved = true;
            this.resolveStrike(game);
        }
        if (this.state === 'strike' && this.stateT >= 0.34) {
            this.state = 'idle';
            this.stateT = 0;
        }
        if (this.state === 'fail' && this.stateT >= 0.35) {
            if (this.closeAfterFail) {
                this.close();
                return;
            }
            this.state = 'idle';
            this.stateT = 0;
        }
        if (this.state === 'success' && this.stateT >= 0.85) {
            this.close();
            return;
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += (p.spark ? 520 : 300) * dt;
            p.life -= dt;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
        for (let i = this.rings.length - 1; i >= 0; i--) {
            this.rings[i].life -= dt;
            if (this.rings[i].life <= 0) this.rings.splice(i, 1);
        }
    },

    resolveStrike(game) {
        const rc = typeof RockCraftingUI !== 'undefined' ? RockCraftingUI : null;
        const pw = rc ? rc.getPerfectWidth(game) : 0.03;
        const gw = rc ? rc.getGoodWidth(game) : 0.16;
        const dist = Math.abs(this.strikePower - this.perfectCenter);
        const perfect = dist <= pw / 2;
        const orange = !perfect && dist <= gw / 2;
        const grade = perfect ? 'PERFECT' : (orange ? 'GOOD' : 'MISS');

        this.strikePerfect = perfect;
        this.strikeGrade = grade;

        this.spawnImpact(this.bounds.x + this.bounds.w / 2, this.bounds.y + this.bounds.h * 0.5, grade);
        this.shakeT = perfect ? 0.14 : (orange ? 0.12 : 0.24);
        if (rc) rc.playStrikeSound(perfect ? 'PERFECT' : (orange ? 'GOOD' : 'WEAK'));

        const player = game?.player;
        const tx = this.groundTarget ? this.groundTarget.x : (player ? player.x : 0);
        const ty = this.groundTarget ? this.groundTarget.y : (player ? player.y : 0);

        if (perfect) {
            this._consumeGroundStone(game);
            if (game.inventoryManager) {
                const left = game.inventoryManager.addItem('sharp_stone', 1);
                if (left > 0 && game.world) {
                    game.world.dropItem(tx, ty, 'sharp_stone', left, 0.4);
                }
            }
            if (rc) rc.addSkillXp(KNAP_SKILL.xp.PERFECT, game);
            game.addFloatingText?.(tx, ty - 16, '+1 Đá Sắc!', '#7bed9f', 12);
            game.uiPack?.renderHotbar(game);
            game.refreshModalGrids?.();
            this.state = 'success';
            this.stateT = 0;
        } else if (orange) {
            // Vạch cam: được phép đập xịt tối đa 2 lần mà không vỡ đá; quá 2 lần thì vỡ viên đá đặt dưới đất
            this.orangeMisses++;
            if (this.orangeMisses <= this.maxOrangeMisses) {
                const remain = this.maxOrangeMisses - this.orangeMisses;
                const msg = remain > 0 ? `Vạch cam! (Còn ${remain} lần)` : 'Vạch cam! (Lần cuối)';
                game.addFloatingText?.(tx, ty - 16, msg, '#f39c12', 11);
                this.closeAfterFail = false;
                this.state = 'fail';
                this.stateT = 0;
                this.rollZone();
            } else {
                const hasMore = this._consumeGroundStone(game);
                this.orangeMisses = 0;
                game.addFloatingText?.(tx, ty - 16, 'Vỡ viên đá!', '#ff6b6b', 12);
                game.uiPack?.renderHotbar(game);
                game.refreshModalGrids?.();
                this.closeAfterFail = !hasMore;
                this.state = 'fail';
                this.stateT = 0;
                this.rollZone();
            }
        } else {
            // Trượt cả vạch cam lẫn vạch xanh: vỡ viên đá được đặt ra dưới đất
            const hasMore = this._consumeGroundStone(game);
            this.orangeMisses = 0;
            game.addFloatingText?.(tx, ty - 16, 'Vỡ viên đá!', '#ff6b6b', 12);
            game.uiPack?.renderHotbar(game);
            game.refreshModalGrids?.();
            this.closeAfterFail = !hasMore;
            this.state = 'fail';
            this.stateT = 0;
            this.rollZone();
        }
    },

    spawnImpact(cx, cy, grade) {
        const perfect = grade === 'PERFECT';
        const orange = grade === 'GOOD';
        this.rings.push({ x: cx, y: cy, life: 0.4, max: 0.4, perfect, orange });
        const shades = ['#c5c7dd', '#9a97b9', '#696682', '#464762'];
        const n = perfect ? 14 : (orange ? 8 : 16);
        for (let i = 0; i < n; i++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
            const s = 90 + Math.random() * 190;
            this.particles.push({
                x: cx, y: cy,
                vx: Math.cos(a) * s, vy: Math.sin(a) * s,
                size: 3 + Math.floor(Math.random() * 4),
                color: shades[i % shades.length],
                life: 0.5 + Math.random() * 0.3, max: 0.8
            });
        }
        const sparks = perfect ? 12 : 4;
        for (let i = 0; i < sparks; i++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.7;
            const s = 150 + Math.random() * 230;
            this.particles.push({
                x: cx, y: cy,
                vx: Math.cos(a) * s, vy: Math.sin(a) * s,
                size: 2, spark: true,
                color: Math.random() < 0.5 ? '#fff3b0' : '#ffd166',
                life: 0.2 + Math.random() * 0.2, max: 0.4
            });
        }
    },

    handleMouseDown(mx, my, game) {
        if (!this.isOpen) return false;
        const { x, y, w, h } = this.bounds;
        if (mx < x - 20 || mx > x + w + 20 || my < y - 60 || my > y + h + 90) {
            this.close();
            return true;
        }
        if (this.state === 'idle') {
            this.state = 'charge';
            this.stateT = 0;
            this.isCharging = true;
            this.chargePhase = 0;
            this.chargePower = 0;
        }
        return true;
    },

    handleMouseUp(game) {
        if (!this.isOpen || this.state !== 'charge' || !this.isCharging) return;
        this.isCharging = false;
        this.strikePower = this.chargePower;
        this.chargePower = 0;
        this.state = 'strike';
        this.stateT = 0;
        this.strikeResolved = false;
    },

    // ================== VẼ ==================
    _drawStone(ctx, cx, cy, s, glow = 0) {
        const u = s / 16;
        const px = (x, y, w, h, c) => {
            ctx.fillStyle = c;
            ctx.fillRect(Math.round(cx + x * u), Math.round(cy + y * u), Math.ceil(w * u), Math.ceil(h * u));
        };
        px(-6, -5, 12, 1, '#050403');
        px(-7, -4, 14, 9, '#050403');
        px(-6, 5, 12, 1, '#050403');
        px(-6, -4, 12, 8, '#9a97b9');
        px(-6, -4, 6, 3, '#c5c7dd');
        px(-6, 0, 12, 4, '#696682');
        px(1, 0, 5, 4, '#464762');
        if (glow > 0) {
            ctx.fillStyle = `rgba(255, 240, 170, ${glow * 0.35})`;
            ctx.fillRect(Math.round(cx - 6 * u), Math.round(cy - 4 * u), Math.ceil(12 * u), Math.ceil(8 * u));
        }
    },

    _drawSharpIcon(ctx, cx, cy, size) {
        const sheet = this._img('assets/Items/Items_Sheet.png');
        if (!sheet) return;
        ctx.imageSmoothingEnabled = false;
        const def = typeof ITEMS !== 'undefined' ? ITEMS.sharp_stone : null;
        const s = (def && typeof resolveIconSheet === 'function') ? resolveIconSheet(def) : { x: 5, y: 1, size: 16 };
        ctx.drawImage(sheet, s.x * s.size, s.y * s.size, s.size, s.size, cx - size / 2, cy - size / 2, size, size);
    },

    render(ctx, cw, ch, game) {
        if (!this.isOpen) return;
        const ease = 1 - Math.pow(1 - this.openAnim, 3);

        // Nền tối viền mờ (vignette) để tập trung vào cảnh đập đá
        ctx.save();
        const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.2, cw / 2, ch / 2, Math.max(cw, ch) * 0.7);
        vg.addColorStop(0, `rgba(8, 12, 20, ${0.45 * ease})`);
        vg.addColorStop(1, `rgba(4, 6, 12, ${0.8 * ease})`);
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, cw, ch);
        ctx.restore();

        const boulder = this._img('assets/UI/Misc/knap_boulder.png');
        const hand = this._img('assets/UI_Pack/Smashing_rock.png');

        const bw = 300, bh = Math.round(bw * (152 / 192));
        const bx = Math.floor((cw - bw) / 2);
        const by = Math.floor((ch - bh) / 2) + 20;
        this.bounds = { x: bx, y: by, w: bw, h: bh };

        ctx.save();
        ctx.globalAlpha = ease;
        ctx.translate(0, (1 - ease) * 30);

        if (this.shakeT > 0) {
            const m = this.shakeT * 30;
            ctx.translate(Math.round((Math.random() - 0.5) * m), Math.round((Math.random() - 0.5) * m));
        }

        // Bóng dưới phiến đá
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(bx + bw / 2, by + bh - 6, bw * 0.44, 16, 0, 0, Math.PI * 2);
        ctx.fill();

        if (boulder) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(boulder, bx, by, bw, bh);
        }

        const stoneX = bx + bw / 2;
        const stoneY = by + bh * 0.46;
        const pulse = 0.5 + Math.sin(this.time * 3) * 0.5;

        if (this.state !== 'success') {
            // Vòng sáng nhịp thở + bóng viên đá
            ctx.fillStyle = `rgba(255, 245, 190, ${0.07 + pulse * 0.06})`;
            ctx.beginPath();
            ctx.ellipse(stoneX, stoneY + 6, 52, 26, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
            ctx.beginPath();
            ctx.ellipse(stoneX, stoneY + 14, 26, 8, 0, 0, Math.PI * 2);
            ctx.fill();
            const hit = (this.state === 'strike' && this.stateT > 0.09 && this.stateT < 0.2) ? 1 : 0;
            this._drawStone(ctx, stoneX, stoneY + (hit ? 2 : 0), 68, hit);
        } else {
            // Thành công: Đá sắc bay lên và mờ dần
            const t = Math.min(1, this.stateT / 0.85);
            const rise = t * 46;
            ctx.save();
            ctx.globalAlpha = ease * (1 - Math.max(0, t - 0.6) / 0.4);
            ctx.fillStyle = 'rgba(123, 237, 159, 0.2)';
            ctx.beginPath();
            ctx.arc(stoneX, stoneY - rise, 38 + t * 14, 0, Math.PI * 2);
            ctx.fill();
            this._drawSharpIcon(ctx, stoneX, stoneY - rise, 64);
            ctx.restore();
        }

        // Hình đập đá Smashing_rock.png (32x32)
        if (hand && this.state !== 'success') {
            const drawSz = 96;
            let lift = 26 + Math.sin(this.time * 3.2) * 3;
            let ang = 0;
            let jx = 0, jy = 0;
            if (this.state === 'charge') {
                lift = 30 + this.chargePower * 88;
                ang = 0.45 * this.chargePower;
                const amp = 0.8 + this.chargePower * 2.4;
                jx = (Math.random() - 0.5) * amp * 2;
                jy = (Math.random() - 0.5) * amp * 2;
            } else if (this.state === 'strike') {
                const t = this.stateT;
                if (t < 0.09) {
                    const e = Math.pow(t / 0.09, 2);
                    const startLift = 30 + this.strikePower * 88;
                    lift = startLift + (-2 - startLift) * e;
                    ang = (0.45 * this.strikePower) * (1 - e) - 0.18 * e;
                } else {
                    const e = Math.min(1, (t - 0.09) / 0.25);
                    const ee = 1 - Math.pow(1 - e, 3);
                    lift = -2 + 28 * ee;
                    ang = -0.18 * (1 - ee);
                }
            }
            const tipX = stoneX + jx;
            const tipY = stoneY - 6 + jy;

            ctx.fillStyle = `rgba(0,0,0,${Math.max(0.1, 0.35 - Math.max(0, lift) * 0.003)})`;
            ctx.beginPath();
            ctx.ellipse(tipX + 6, tipY + 14, Math.max(14, 34 - lift * 0.15), 7, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.translate(Math.round(tipX), Math.round(tipY - lift));
            ctx.rotate(ang);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(hand, -drawSz / 2, -drawSz * 0.72, drawSz, drawSz);
            ctx.restore();

            if (this.state === 'strike' && this.stateT < 0.09) {
                ctx.strokeStyle = 'rgba(255,255,255,0.35)';
                ctx.lineWidth = 2;
                for (let i = 0; i < 3; i++) {
                    ctx.beginPath();
                    ctx.moveTo(tipX - 10 + i * 11, tipY - lift - 36);
                    ctx.lineTo(tipX - 10 + i * 11, tipY - lift - 10);
                    ctx.stroke();
                }
            }
        }

        // Vòng sóng va chạm + mảnh vụn
        for (const r of this.rings) {
            const k = 1 - r.life / r.max;
            ctx.strokeStyle = r.perfect
                ? `rgba(123, 237, 159, ${1 - k})`
                : (r.orange ? `rgba(243, 156, 18, ${(1 - k) * 0.9})` : `rgba(255, 107, 107, ${(1 - k) * 0.9})`);
            ctx.lineWidth = r.perfect ? 4 : 2.5;
            ctx.beginPath();
            ctx.ellipse(r.x, r.y, 10 + k * 56, (10 + k * 56) * 0.5, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        for (const p of this.particles) {
            ctx.globalAlpha = ease * Math.max(0, Math.min(1, (p.life / p.max) * 1.4));
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        }
        ctx.globalAlpha = ease;

        ctx.restore();

        // Thanh lực (chỉ hiện khi giữ chuột)
        if (this.state === 'charge') this.renderPowerBar(ctx, bx + 20, by + bh + 26, bw - 40, game);
    },

    renderPowerBar(c, x, y, w, game) {
        const h = 22;
        const rc = typeof RockCraftingUI !== 'undefined' ? RockCraftingUI : null;
        const pw = rc ? rc.getPerfectWidth(game) : 0.03;
        const gw = rc ? rc.getGoodWidth(game) : 0.16;

        c.save();
        c.fillStyle = 'rgba(12, 15, 22, 0.92)';
        c.beginPath();
        c.roundRect(x - 4, y - 4, w + 8, h + 8, 9);
        c.fill();

        c.save();
        c.beginPath();
        c.roundRect(x, y, w, h, 6);
        c.clip();
        const g = c.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, '#2d5a8a');
        g.addColorStop(0.55, '#8a6a2d');
        g.addColorStop(1, '#8a2d2d');
        c.fillStyle = g;
        c.globalAlpha = 0.5;
        c.fillRect(x, y, w, h);
        c.globalAlpha = 1;

        const cL = Math.max(0, this.perfectCenter - gw / 2), cR = Math.min(1, this.perfectCenter + gw / 2);
        c.fillStyle = 'rgba(243, 156, 18, 0.55)';
        c.fillRect(x + cL * w, y, (cR - cL) * w, h);

        const pL = Math.max(0, this.perfectCenter - pw / 2), pR = Math.min(1, this.perfectCenter + pw / 2);
        const pulse = 0.75 + Math.sin(this.time * 9) * 0.25;
        c.fillStyle = `rgba(46, 204, 113, ${pulse})`;
        c.fillRect(x + pL * w, y, Math.max(3, (pR - pL) * w), h);
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(x, y, w, 3);

        c.fillStyle = 'rgba(255,255,255,0.18)';
        c.fillRect(x, y, this.chargePower * w, h);
        c.restore();

        const nx = Math.round(x + this.chargePower * w);
        c.fillStyle = '#ffffff';
        c.fillRect(nx - 2, y - 7, 4, h + 14);
        c.beginPath();
        c.moveTo(nx - 6, y - 12);
        c.lineTo(nx + 6, y - 12);
        c.lineTo(nx, y - 5);
        c.closePath();
        c.fill();

        c.strokeStyle = 'rgba(190, 205, 225, 0.55)';
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(x, y, w, h, 6);
        c.stroke();
        c.restore();
    }
};

window.SharpStoneUI = SharpStoneUI;
