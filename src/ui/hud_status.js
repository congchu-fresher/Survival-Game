/**
 * Island Adventure - Status Bars, Clock Bar, Boss Bar & Hotbar HUD (UIPackController mixin)
 */

extendClass(UIPackController, class {
    /* ==================================================================
     *  STATUS BAR - vẽ bằng asset UI/LifeBars/Round_LBs_4x8.png
     * ================================================================== */

    /** Lấy (và cache) element theo id để khỏi query mỗi frame. */
    _statEl(id) {
        if (!this._statusEls) this._statusEls = {};
        if (!this._statusEls[id]) this._statusEls[id] = document.getElementById(id);
        return this._statusEls[id];
    }

    /** Chỉ ghi textContent khi giá trị thật sự đổi (tránh layout lại mỗi frame). */
    _setText(el, text) {
        if (el && el.textContent !== text) el.textContent = text;
    }

    /**
     * Vẽ một thanh stat (có nội suy mượt + vệt máu mất + nháy trắng).
     * @returns {number} tỉ lệ thật (0..1)
     */
    _drawStatBar(key, canvasId, value, max, dt) {
        const canvas = this._statEl(canvasId);
        if (!canvas) return 0;

        const style = UI_STAT_BAR_STYLE[key] || UI_STAT_BAR_STYLE.hp;
        const safeMax = max > 0 ? max : 1;
        const target = Math.max(0, Math.min(1, (value || 0) / safeMax));

        let st = this._barAnim[key];
        if (!st) {
            st = this._barAnim[key] = { shown: target, ghost: target, flash: 0 };
        }

        // Vừa mất máu -> nháy trắng
        if (target < st.shown - 0.001) {
            st.flash = Math.max(st.flash, 0.6);
        }

        // Nội suy: tăng nhanh (hồi máu), giảm mềm hơn
        const speed = target > st.shown ? 26 : 15;
        st.shown += (target - st.shown) * (1 - Math.exp(-speed * dt));
        if (Math.abs(target - st.shown) < 0.002) st.shown = target;

        // Vệt "máu vừa mất" tụt chậm rồi đuổi kịp
        if (st.ghost > target) {
            st.ghost = Math.max(target, st.ghost - dt * 0.5);
        } else {
            st.ghost = target;
        }
        st.flash = Math.max(0, st.flash - dt * 2.4);

        const ctx = this._barCtx[canvasId] || (this._barCtx[canvasId] = canvas.getContext('2d'));
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const ghost = st.ghost > st.shown + 0.004 ? st.ghost : null;
        const drawn = (typeof LifeBars !== 'undefined') && LifeBars.draw(ctx, {
            x: 0,
            y: 0,
            width: canvas.width,
            ratio: st.shown,
            ghost: ghost,
            ghostAlpha: 0.32,
            flash: st.flash,
            color: style.color,
            variant: style.variant,
            scale: style.scale,
            flat: Boolean(style.flat),
            outline: Boolean(style.outline)
        });

        if (!drawn) this._drawStatBarFallback(ctx, canvas, style, st, ghost);

        return target;
    }

    /** Fallback nếu asset chưa tải xong / lỗi: vẽ thanh phẳng theo đúng palette pack. */
    _drawStatBarFallback(ctx, canvas, style, st, ghost) {
        const h = canvas.height;
        ctx.fillStyle = '#14182e';
        ctx.fillRect(0, 0, canvas.width, h);
        if (ghost) {
            ctx.fillStyle = 'rgba(223, 224, 232, 0.25)';
            ctx.fillRect(0, 0, Math.round(canvas.width * ghost), h);
        }
        ctx.fillStyle = style.fallback || '#e64539';
        ctx.fillRect(0, 0, Math.round(canvas.width * st.shown), h);
    }

    /** Vẽ số/chữ ngắn bằng font pixel của pack vào canvas nhỏ. */
    _drawPixelText(id, text, color, align = 'right') {
        const canvas = this._statEl(id);
        if (!canvas || !canvas.getContext) return;

        const key = 'text_' + id;
        const ctx = this._barCtx[key] || (this._barCtx[key] = canvas.getContext('2d'));
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const font = (typeof PixelFonts !== 'undefined') ? PixelFonts.small : null;
        if (font && font.ready) {
            const x = align === 'right' ? canvas.width - 1 : canvas.width / 2;
            const drawn = font.draw(ctx, text, x, canvas.height - 1, {
                scale: 2, color: color, align: align, shadow: '#14182e'
            });
            if (drawn) return;
        }

        // Fallback nếu font chưa tải xong
        ctx.fillStyle = color;
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = align === 'right' ? 'right' : 'center';
        ctx.fillText(text, align === 'right' ? canvas.width - 1 : canvas.width / 2, canvas.height - 3);
    }

    /** Bản sprite Clock_16x16 đã tô màu (cache theo màu). */
    _tintClock(color) {
        this._clockTints = this._clockTints || {};
        if (this._clockTints[color]) return this._clockTints[color];

        const img = this._clockImg;
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(img, 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = color;
        g.fillRect(0, 0, c.width, c.height);
        this._clockTints[color] = c;
        return c;
    }

    /** Thanh thời gian: dùng sprite trong assets/UI/Misc/Clock_16x16.png
     *  - ô (0,0): thanh ray + vạch, (0,1): đầu mút phải, (1,1): con trỏ kim cương
     *  Đây là bộ "timeline" của pack UI nên đúng vai trò thanh thời gian.
     */
    _drawTimeBar(game) {
        const canvas = this._statEl('uiBarTime');
        if (!canvas || !canvas.getContext) return;

        const ctx = this._barCtx.time || (this._barCtx.time = canvas.getContext('2d'));
        const W = canvas.width;
        const H = canvas.height;
        const t = game.timeOfDay == null ? 0.35 : Math.max(0, Math.min(0.999, game.timeOfDay));

        ctx.clearRect(0, 0, W, H);

        // Buổi trong ngày -> màu phần đã trôi qua
        const isNight = (t >= 0.72 || t < 0.2);
        const isTwilight = (t >= 0.2 && t < 0.3) || (t >= 0.65 && t < 0.72);
        const fillColor = isNight ? '#4c6885' : (isTwilight ? '#f0b541' : '#ffee83');

        const img = this._clockImg;
        if (!img || !img.complete || !img.naturalWidth) {
            // fallback khi ảnh chưa tải xong
            ctx.fillStyle = '#3a3f5e';
            ctx.fillRect(0, H / 2 - 2, W, 4);
            ctx.fillStyle = fillColor;
            ctx.fillRect(0, H / 2 - 2, Math.round(W * t), 4);
            return;
        }

        const S = 2;                    // phóng 2x cho khớp HUD
        const cellW = 16;
        const capW = 2 * S;             // độ rộng đầu mút (2px gốc)
        const barH = 5 * S;             // cao 5px gốc
        const barY = Math.round((H - barH) / 2);
        const trackEnd = 0;             // ô (0,1) là đầu mút phải

        const tint = (color) => this._tintClock(color);

        // Vẽ 1 mảnh sprite (đã tint) theo toạ độ nguồn
        const piece = (sheet, sx, sy, sw, sh, dx, dy, dw, dh) => {
            if (dw <= 0) return;
            ctx.drawImage(sheet, sx, sy, sw, sh, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
        };

        // 3-slice thanh ray: đầu trái + ruột(kéo) + đầu phải
        const drawTrack = (sheet, width) => {
            if (width <= 0) return;
            const midW = width - capW * 2;
            piece(sheet, 0, 11, 2, 5, 0, barY, capW, barH);                    // đầu trái
            if (midW > 0) {
                piece(sheet, 2, 11, 5, 5, capW, barY, midW, barH);             // ruột (không lấy vạch)
                piece(sheet, 0, 11, 2, 5, width - capW, barY, capW, barH);     // đầu phải
            } else {
                piece(sheet, 0, 11, 2, 5, Math.max(0, width - capW), barY, capW, barH);
            }
        };

        // 1. Nền thanh (phần chưa trôi qua)
        drawTrack(tint('#3a3f5e'), W);

        // 2. Phần đã trôi qua
        const fillW = Math.round(W * t);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, fillW, H);
        ctx.clip();
        drawTrack(tint(fillColor), W);
        ctx.restore();

        // 3. Vạch mốc 25/50/75%
        ctx.fillStyle = 'rgba(20, 24, 46, 0.55)';
        [0.25, 0.5, 0.75].forEach((p) => {
            const x = Math.round(p * W);
            ctx.fillRect(x, barY + 2, 1, barH - 4);
        });

        // 4. Con trỏ kim cương (ô 1,1) chạy theo thời gian
        const thumbW = 9 * S;
        const thumbH = 6 * S;
        const tx = Math.max(0, Math.min(W - thumbW, Math.round(t * (W - thumbW))));
        const ty = Math.round((H - thumbH) / 2) - 1;
        piece(tint('#14182e'), 0, 10, 9, 6, tx - 1, ty - 1, thumbW + 2, thumbH + 2); // viền tối
        piece(tint('#f5ffe8'), 0, 10, 9, 6, tx, ty, thumbW, thumbH);
    }

    renderStatusBar(game) {
        const p = game.player;
        if (!p) return;

        // dt nội bộ cho animation của HUD
        const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
        let dt = this._statusLast ? (now - this._statusLast) / 1000 : 0.016;
        this._statusLast = now;
        if (!(dt > 0) || dt > 0.25) dt = 0.016;

        const hpRatio = this._drawStatBar('hp', 'uiBarHp', p.hp, p.maxHp || 100, dt);
        const spRatio = this._drawStatBar('stamina', 'uiBarStamina', p.stamina, p.maxStamina || 100, dt);
        const fdRatio = this._drawStatBar('hunger', 'uiBarHunger', p.hunger, p.maxHunger || 100, dt);
        this._drawStatBar('exp', 'uiBarExp', p.exp, p.expToNext || 50, dt);

        // Chữ số trên HUD vẽ bằng font pixel của pack
        this._drawPixelText('uiStatusLv', `LV.${p.level || 1}`, '#f0b541', 'center');
        this._drawPixelText('uiTextHp', `${Math.ceil(p.hp)}/${Math.round(p.maxHp)}`, '#dfe0e8');
        this._drawPixelText('uiTextStamina', `${Math.ceil(p.stamina)}/${Math.round(p.maxStamina)}`, '#dfe0e8');
        this._drawPixelText('uiTextHunger', `${Math.ceil(p.hunger)}/${Math.round(p.maxHunger)}`, '#dfe0e8');
        this._drawPixelText('uiTextExp', `${Math.floor(p.exp || 0)}/${Math.round(p.expToNext || 50)}`, '#a3a7c2');

        // Thanh thời gian + nhãn buổi
        this._drawTimeBar(game);
        const t = game.timeOfDay == null ? 0.35 : game.timeOfDay;
        this._setText(this._statEl('uiTextTime'), t < 0.22 ? 'BÌNH MINH'
            : (t < 0.55 ? 'BAN NGÀY'
            : (t < 0.72 ? 'HOÀNG HÔN'
            : (t < 0.9 ? 'BAN ĐÊM' : 'ĐÊM SÂU'))));

        // Nhấp nháy cảnh báo khi HP thấp / đói
        const rowHp = this._statEl('uiRowHp');
        const rowFd = this._statEl('uiRowHunger');
        if (rowHp) rowHp.classList.toggle('is-critical', hpRatio > 0 && hpRatio <= 0.3);
        if (rowFd) rowFd.classList.toggle('is-critical', fdRatio > 0 && fdRatio <= 0.15);

        // Hiển thị nhiệt độ cơ thể, nhiệt độ môi trường, trạng thái & thời tiết
        const ts = game.temperatureSystem;
        if (ts) {
            const stCfg = ts.getStateConfig();
            const wCfg = ts.getWeatherConfig();
            const bodyEl = this._statEl('uiTempBody');
            const envEl = this._statEl('uiTempEnv');
            const stateEl = this._statEl('uiTempState');
            const weatherEl = this._statEl('uiTempWeather');
            const flagsEl = this._statEl('uiTempFlags');
            const rowTemp = this._statEl('uiRowTemp');

            this._setText(bodyEl, `🌡 ${ts.bodyTemp.toFixed(1)}°C`);
            if (bodyEl) bodyEl.style.color = stCfg.color;
            this._setText(envEl, `${Math.round(ts.localTemp)}°C`);
            this._setText(stateEl, stCfg.label);
            if (stateEl) stateEl.style.color = stCfg.color;
            this._setText(weatherEl, `${wCfg.label}`);

            const flags = [];
            if (ts.wetness >= 0.25) flags.push(`💧${Math.round(ts.wetness * 100)}%`);
            if (ts.shelterFactor >= 0.25) flags.push('🏠Trú');
            if (p.clothing && (p.clothing.head || p.clothing.body)) flags.push('🧥Áo');
            if (game.inventoryManager && typeof game.inventoryManager.getWeightState === 'function') {
                const wi = game.inventoryManager.getWeightState();
                flags.push(`⚖${wi.currentWeight.toFixed(1)}/${wi.maxCarryCapacity.toFixed(0)}kg`);
            }
            if (game.healthSystem) {
                const hs = game.healthSystem;
                const sum = hs.getHudSummary();
                flags.push(`💧${Math.round(hs.thirst)}%`);
                flags.push(`${sum.label}[B]`);
            }
            this._setText(flagsEl, flags.join(' '));

            if (rowTemp) {
                const isExtreme = ts.tempState === 'hypothermia' || ts.tempState === 'hyperthermia';
                rowTemp.classList.toggle('is-critical', isExtreme);
                rowTemp.style.borderColor = isExtreme ? stCfg.color : 'rgba(120,145,185,0.28)';
            }
        }

        this.renderBossBar(game, dt);
    }

    /** Thanh máu Boss (cùng bộ asset, đặt giữa phía trên màn hình). */
    renderBossBar(game, dt) {
        if (!this.bossEl) return;

        const boss = (game.monsters || []).find((m) => m && m.creatureType === 'boss_goblin');
        const player = game.player;
        const inRange = Boolean(boss && !boss.isDead && player
            && Math.hypot(player.x - boss.x, player.y - boss.y) < 380);
        const show = inRange && (game.state === 'PLAYING' || game.state === 'PAUSED');
        this.bossEl.style.display = show ? 'flex' : 'none';
        if (!show || !this.bossCanvas) return;

        if (this.bossNameEl) {
            const label = String(boss.name || 'Chieftain').toUpperCase();
            const text = `👑 ${label}`;
            if (this.bossNameEl.textContent !== text) this.bossNameEl.textContent = text;
        }

        const ctx = this._barCtx.boss || (this._barCtx.boss = this.bossCanvas.getContext('2d'));
        const w = Math.max(120, Math.round(this.bossCanvas.clientWidth || 420));
        if (this.bossCanvas.width !== w) this.bossCanvas.width = w;

        const target = Math.max(0, Math.min(1, boss.hp / (boss.maxHp || 1)));
        let st = this._bossAnim;
        if (!st) st = this._bossAnim = { shown: target, ghost: target, flash: 0 };
        if (target < st.shown - 0.001) st.flash = Math.max(st.flash, 0.6);
        st.shown += (target - st.shown) * (1 - Math.exp(-18 * dt));
        if (Math.abs(target - st.shown) < 0.002) st.shown = target;
        if (st.ghost > target) st.ghost = Math.max(target, st.ghost - dt * 0.4);
        else st.ghost = target;
        st.flash = Math.max(0, st.flash - dt * 2.2);

        ctx.clearRect(0, 0, this.bossCanvas.width, this.bossCanvas.height);
        const ghost = st.ghost > st.shown + 0.004 ? st.ghost : null;
        const drawn = (typeof LifeBars !== 'undefined') && LifeBars.draw(ctx, {
            x: 0,
            y: 0,
            width: this.bossCanvas.width,
            ratio: st.shown,
            ghost: ghost,
            ghostAlpha: 0.3,
            flash: st.flash,
            color: 'red',
            variant: 0,
            scale: 3
        });
        if (!drawn) this._drawStatBarFallback(ctx, this.bossCanvas, UI_STAT_BAR_STYLE.hp, st, ghost);
    }

    _appendDurabilityBar(slotEl, item, def) {
        if (!item || !def || typeof def.durability !== 'number' || def.durability <= 0) return;
        const maxDur = item.maxDurability || def.durability;
        const curDur = typeof item.durability === 'number' ? Math.max(0, Math.min(maxDur, item.durability)) : maxDur;
        const ratio = maxDur > 0 ? (curDur / maxDur) : 0;

        const barWrap = document.createElement('div');
        barWrap.style.cssText = 'position:absolute;left:4px;right:4px;bottom:3px;height:4px;background:rgba(10,12,20,0.85);border:1px solid rgba(0,0,0,0.9);border-radius:2px;pointer-events:none;z-index:3;overflow:hidden;';
        const fill = document.createElement('div');
        const color = item.isBroken ? '#ef4444' : (ratio > 0.55 ? '#63ab3f' : (ratio > 0.25 ? '#f0b541' : '#e64539'));
        fill.style.cssText = `height:100%;width:${Math.round(ratio * 100)}%;background:${color};transition:width 0.12s ease;`;
        barWrap.appendChild(fill);
        slotEl.appendChild(barWrap);
        if (item.isBroken) {
            const brk = document.createElement('span');
            brk.textContent = '✕';
            brk.style.cssText = 'position:absolute;top:1px;right:3px;color:#ef4444;font-weight:bold;font-size:11px;pointer-events:none;text-shadow:0 0 3px #000;z-index:4;';
            slotEl.appendChild(brk);
        }
    }

    renderHotbar(game) {
        if (!this.hotbarEl || !game.player) return;
        const hotbar = game.player.hotbar || [];
        const offhand = game.player.offhandItem || null;
        let signature = `${game.player.selectedSlot}|${offhand ? `${offhand.id}:${offhand.count || 0}:${offhand.durability ?? ''}` : ''}|`;
        for (let i = 0; i < 8; i++) {
            const item = hotbar[i];
            signature += item ? `${item.id}:${item.count || 0}:${item.durability ?? ''};` : ';';
        }
        if (this._hotbarSignature === signature) return;
        this._hotbarSignature = signature;
        this.hotbarEl.innerHTML = '';

        // Ô Tay Trái (Off-hand) đặt bên trái thanh hotbar
        const offSlot = document.createElement('div');
        offSlot.className = `ui-slot ui-slot-offhand ${offhand ? 'has-item' : ''}`;
        offSlot.style.marginRight = '8px';
        offSlot.style.position = 'relative';
        offSlot.title = offhand
            ? `Tay trái (X): ${(typeof ITEMS !== 'undefined' && ITEMS[offhand.id]) ? ITEMS[offhand.id].name : offhand.id} (${offhand.count || 1})`
            : 'Tay trái (Nhấn X hoặc click để cầm đồ từ tay phải)';

        const lBadge = document.createElement('span');
        lBadge.textContent = 'L';
        lBadge.style.cssText = 'position:absolute;top:2px;left:4px;font-size:9px;font-weight:700;color:#74b9ff;text-shadow:0 1px 2px #000;pointer-events:none;z-index:2;';
        offSlot.appendChild(lBadge);

        if (offhand && offhand.id) {
            const def = (typeof ITEMS !== 'undefined' && ITEMS[offhand.id]) ? ITEMS[offhand.id] : null;
            const icon = createItemIconElement(def, 'ui-slot-icon');
            if (icon) offSlot.appendChild(icon);
            if ((offhand.count || 1) > 1) {
                const count = document.createElement('span');
                count.className = 'ui-slot-count';
                count.textContent = `${offhand.count}`;
                offSlot.appendChild(count);
            }
            this._appendDurabilityBar(offSlot, offhand, def);
        }

        offSlot.addEventListener('click', (e) => {
            e.stopPropagation();
            if (game.player.toggleOffhandSlot) {
                game.player.toggleOffhandSlot(game.player.selectedSlot, game);
            }
        });

        offSlot.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (game.player.hasStoneInBothHands?.() && typeof SharpStoneUI !== 'undefined') {
                SharpStoneUI.open(game.player.selectedSlot, game);
            } else if (game.player.toggleOffhandSlot) {
                game.player.toggleOffhandSlot(game.player.selectedSlot, game);
            }
        });

        this.hotbarEl.appendChild(offSlot);

        for (let i = 0; i < 8; i++) {
            const slot = document.createElement('div');
            slot.className = `ui-slot ${game.player.selectedSlot === i ? 'selected' : ''}`;
            slot.style.position = 'relative';

            if (game.player.selectedSlot === i) {
                const rBadge = document.createElement('span');
                rBadge.textContent = 'R';
                rBadge.style.cssText = 'position:absolute;top:2px;left:4px;font-size:9px;font-weight:700;color:#ffeaa7;text-shadow:0 1px 2px #000;pointer-events:none;z-index:2;';
                slot.appendChild(rBadge);
            }

            const item = hotbar[i];
            if (item && item.id) {
                const def = (typeof ITEMS !== 'undefined' && ITEMS[item.id]) ? ITEMS[item.id] : null;
                const icon = createItemIconElement(def, 'ui-slot-icon');
                if (icon) slot.appendChild(icon);

                if (item.count > 1) {
                    const count = document.createElement('span');
                    count.className = 'ui-slot-count';
                    count.textContent = `${item.count}`;
                    slot.appendChild(count);
                }

                this._appendDurabilityBar(slot, item, def);
                const durText = (def && typeof def.durability === 'number')
                    ? ` | Độ bền: ${typeof item.durability === 'number' ? item.durability : def.durability}/${def.durability}`
                    : '';
                slot.title = def ? `${def.name} (${item.count})${durText}` : item.id;
            }

            slot.addEventListener('mousedown', (e) => {
                if (e.button !== 0 || !item || !item.id) return;
                if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.canAcceptItem?.(item.id)) {
                    e.preventDefault();
                    e.stopPropagation();
                    RockCraftingUI.startHotbarDrag(i, item, e.clientX, e.clientY);
                }
            });

            slot.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (item && item.id && game.player.toggleOffhandSlot) {
                    game.player.toggleOffhandSlot(i, game);
                }
            });

            slot.addEventListener('click', (e) => {
                e.stopPropagation();
                game.player.selectedSlot = i;
                if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) {
                    soundEngine.playPickup();
                }
                this.renderHotbar(game);
            });

            this.hotbarEl.appendChild(slot);
        }
    }
});
