/**
 * Island Adventure - Day/Night Lighting, Rain & Canvas Overlays (Renderer mixin)
 */

extendClass(Renderer, class {
    renderLighting(ctx, game, w, h) {
        const lCtx = this.lightCtx;
        lCtx.clearRect(0, 0, w, h);

        const time = game.timeOfDay;
        let darkness = 0.0;

        if (time < 0.2) {
            darkness = 0.85 - (time / 0.2) * 0.7;
        } else if (time >= 0.2 && time < 0.7) {
            darkness = 0.05;
        } else if (time >= 0.7 && time < 0.85) {
            darkness = 0.05 + ((time - 0.7) / 0.15) * 0.8;
        } else {
            darkness = 0.85;
        }

        if (darkness <= 0.05) return;

        lCtx.fillStyle = `rgba(6, 10, 24, ${darkness})`;
        lCtx.fillRect(0, 0, w, h);

        lCtx.globalCompositeOperation = 'destination-out';

        const hasTorch = game.player.getSelectedItem() && game.player.getSelectedItem().id === 'torch';
        const playerLightRadius = (hasTorch ? 130 : 65) * this.scale;

        const pZ = (typeof game.player.visualZ === 'number' && Number.isFinite(game.player.visualZ))
            ? game.player.visualZ
            : (game.world && game.world.getTileZ
                ? Math.max(1, game.world.getTileZ(Math.floor(game.player.x / TILE_SIZE), Math.floor((game.player.y + 8) / TILE_SIZE)))
                : 1);
        const pElev = Math.max(0, pZ - 1);
        const lBasis = this.getViewBasis ? this.getViewBasis() : { ux: 0, uy: -1 };
        const pScr = this.worldToScreen(
            game.player.x + lBasis.ux * pElev * TILE_SIZE,
            game.player.y + lBasis.uy * pElev * TILE_SIZE,
            w, h
        );
        const screenPx = Math.floor(pScr.x);
        const screenPy = Math.floor(pScr.y);

        const pGrad = lCtx.createRadialGradient(screenPx, screenPy, 10, screenPx, screenPy, playerLightRadius);
        pGrad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
        pGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.6)');
        pGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');

        lCtx.fillStyle = pGrad;
        lCtx.beginPath();
        lCtx.arc(screenPx, screenPy, playerLightRadius, 0, Math.PI * 2);
        lCtx.fill();

        for (const chunkKey of game.world.activeChunks) {
            const chunk = game.world.chunks.get(chunkKey);
            if (!chunk) continue;

            chunk.objects.forEach(obj => {
                if (obj.type === 'campfire' && obj.lit !== true) return; // Bếp chưa nhóm lửa không phát sáng
                if (obj.lightRadius || obj.type === 'campfire' || obj.type === 'torch') {
                    const worldObjX = obj.wx * TILE_SIZE + 8;
                    const worldObjY = obj.wy * TILE_SIZE + 8;
                    const lowFuelMult = (obj.type === 'campfire' && typeof obj.fuel === 'number' && obj.fuel < 22) ? 0.65 : 1.0;

                    const radius = (obj.type === 'campfire' ? 160 * lowFuelMult : 110) + 20;
                    const lightBox = {
                        x: worldObjX - radius,
                        y: worldObjY - radius,
                        w: radius * 2,
                        h: radius * 2
                    };
                    if (!this.isWorldBoxVisible(lightBox)) return;

                    const scr = this.worldToScreen(worldObjX, worldObjY, w, h);
                    const scrX = Math.floor(scr.x);
                    const scrY = Math.floor(scr.y);

                    const baseRadius = (obj.type === 'campfire' ? 160 * lowFuelMult : 110);
                    const flicker = Math.sin(this.animTime * 10 + obj.wx) * 6;
                    const rad = (baseRadius + flicker) * this.scale;

                    const grad = lCtx.createRadialGradient(scrX, scrY, 10, scrX, scrY, rad);
                    grad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
                    grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.6)');
                    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');

                    lCtx.fillStyle = grad;
                    lCtx.beginPath();
                    lCtx.arc(scrX, scrY, rad, 0, Math.PI * 2);
                    lCtx.fill();
                }
            });
        }

        lCtx.globalCompositeOperation = 'source-over';
        ctx.drawImage(this.lightCanvas, 0, 0);
    }

    _ensureWeatherEngine(game) {
        if (typeof WeatherEffectsEngine === 'undefined') return null;
        if (!this.weatherEngine) {
            this.weatherEngine = new WeatherEffectsEngine();
        }
        if (game && game.weatherEffectsEngine !== this.weatherEngine) {
            game.weatherEffectsEngine = this.weatherEngine;
        }
        return this.weatherEngine;
    }

    /** World-space Cloud Shadows rendered AFTER terrain/floors and BEFORE trees/rocks/player. */
    renderCloudShadows(ctx, game, w, h, dt) {
        const eng = this._ensureWeatherEngine(game);
        if (eng && eng.renderCloudShadows) {
            eng.renderCloudShadows(ctx, this, game, w, h, dt);
        }
    }

    renderWeather(ctx, game, w, h, dt) {
        const eng = this._ensureWeatherEngine(game);
        if (eng) {
            eng.render(ctx, this, game, w, h, dt);
            return;
        }

        const ts = game.temperatureSystem;
        const wId = ts ? ts.weatherId : (game.weather === 'rain' ? 'rain' : 'sunny');
        const intensity = ts ? ts.weatherIntensity : 1.0;
        if (wId === 'sunny' || intensity <= 0.02) return;

        ctx.save();
        if (wId === 'cloudy') {
            ctx.fillStyle = `rgba(22, 32, 48, ${(0.12 * intensity).toFixed(3)})`;
            ctx.fillRect(0, 0, w, h);
        } else if (wId === 'rain' || wId === 'heavy_rain') {
            const heavy = wId === 'heavy_rain';
            if (heavy) {
                ctx.fillStyle = `rgba(12, 20, 36, ${(0.20 * intensity).toFixed(3)})`;
                ctx.fillRect(0, 0, w, h);
            }
            const count = heavy ? 130 : 70;
            ctx.strokeStyle = `rgba(180, 215, 255, ${(heavy ? 0.52 : 0.38) * intensity})`;
            ctx.lineWidth = heavy ? 1.3 : 1;
            ctx.beginPath();
            for (let i = 0; i < count; i++) {
                const rx = (Math.sin(i * 99 + this.animTime * (heavy ? 22 : 15)) * 0.5 + 0.5) * w;
                const ry = (Math.cos(i * 33 + this.animTime * (heavy ? 28 : 20)) * 0.5 + 0.5) * h;
                ctx.moveTo(rx, ry);
                ctx.lineTo(rx - (heavy ? 7 : 4), ry + (heavy ? 22 : 16));
            }
            ctx.stroke();
        } else if (wId === 'snow' || wId === 'blizzard') {
            const bliz = wId === 'blizzard';
            ctx.fillStyle = `rgba(210, 232, 255, ${((bliz ? 0.16 : 0.06) * intensity).toFixed(3)})`;
            ctx.fillRect(0, 0, w, h);
            const count = bliz ? 120 : 65;
            ctx.fillStyle = `rgba(240, 248, 255, ${(bliz ? 0.85 : 0.7) * intensity})`;
            for (let i = 0; i < count; i++) {
                const sx = (((i * 73.1 + this.animTime * (bliz ? -170 : -35)) % w) + w) % w;
                const sy = (((i * 41.7 + this.animTime * (bliz ? 95 : 42)) % h) + h) % h;
                const sz = (i % 3 === 0) ? 3 : 2;
                ctx.fillRect(Math.floor(sx), Math.floor(sy), sz, sz);
            }
        } else if (wId === 'wind') {
            ctx.strokeStyle = `rgba(225, 240, 255, ${(0.22 * intensity).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let i = 0; i < 18; i++) {
                const wx = (((i * 137 + this.animTime * 260) % (w + 80)) - 40);
                const wy = ((i * 67) % h);
                ctx.moveTo(wx, wy);
                ctx.lineTo(wx + 32, wy + 2);
            }
            ctx.stroke();
        }
        ctx.restore();
    }

    renderTemperatureOverlay(ctx, game, w, h) {
        const ts = game.temperatureSystem;
        if (!ts || ts.tempState === 'normal') return;

        const isCold = ts.tempState === 'cold' || ts.tempState === 'hypothermia';
        const isSevere = ts.tempState === 'hypothermia' || ts.tempState === 'hyperthermia';
        const pulse = isSevere ? (0.8 + 0.2 * Math.sin(this.animTime * 5.0)) : 1.0;
        const alpha = (isSevere ? 0.34 : 0.16) * pulse;

        ctx.save();
        const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.30, w / 2, h / 2, Math.max(w, h) * 0.72);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, isCold
            ? `rgba(110, 200, 255, ${alpha.toFixed(3)})`
            : `rgba(255, 110, 45, ${alpha.toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
    }

    renderRain(ctx, w, h, dt) {
        ctx.strokeStyle = 'rgba(180, 215, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < 70; i++) {
            const rx = (Math.sin(i * 99 + this.animTime * 15) * 0.5 + 0.5) * w;
            const ry = (Math.cos(i * 33 + this.animTime * 20) * 0.5 + 0.5) * h;
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx - 4, ry + 16);
        }
        ctx.stroke();
    }

    // Ghi chú: HUD (HP / Thể lực / Đói / XP / Boss) đã chuyển hẳn sang DOM
    // trong src/ui_pack.js và dùng sprite assets/UI/LifeBars/Round_LBs_4x8.png.

    renderHotbar(ctx, game, w, h) {
        const slotSize = 42;
        const totalW = 8 * (slotSize + 4);
        const startX = Math.floor((w - totalW) / 2);
        const startY = h - slotSize - 16;

        for (let i = 0; i < 8; i++) {
            const sx = startX + i * (slotSize + 4);
            const isSelected = (game.player.selectedSlot === i);

            ctx.fillStyle = isSelected ? 'rgba(255, 230, 100, 0.85)' : 'rgba(30, 35, 45, 0.8)';
            ctx.fillRect(sx, startY, slotSize, slotSize);

            ctx.lineWidth = isSelected ? 3 : 1;
            ctx.strokeStyle = isSelected ? '#ffffff' : '#667788';
            ctx.strokeRect(sx, startY, slotSize, slotSize);

            const item = game.player.hotbar[i];
            if (item) {
                const itemDef = ITEMS[item.id];
                if (itemDef) {
                    const slotImg = getItemIconImage(itemDef);
                    if (slotImg) {
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(slotImg, sx + 7, startY + 7, slotSize - 14, slotSize - 14);
                    }

                    if (item.count > 1) {
                        ctx.font = 'bold 11px monospace';
                        ctx.fillStyle = '#ffffff';
                        ctx.textAlign = 'right';
                        ctx.fillText(`${item.count}`, sx + slotSize - 4, startY + slotSize - 4);
                    }
                }
            }
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }

    renderMinimap(ctx, game, w) {
        const mapW = 110;
        const mapH = 110;
        const mx = w - mapW - 16;
        const my = 16;

        ctx.fillStyle = 'rgba(15, 20, 30, 0.85)';
        ctx.fillRect(mx - 2, my - 2, mapW + 4, mapH + 4);
        ctx.strokeStyle = '#556677';
        ctx.lineWidth = 2;
        ctx.strokeRect(mx - 2, my - 2, mapW + 4, mapH + 4);

        const pTileX = Math.floor(game.player.x / TILE_SIZE);
        const pTileY = Math.floor(game.player.y / TILE_SIZE);
        const halfMap = Math.floor(mapW / 2);

        const cacheKey = `${pTileX},${pTileY}`;
        const now = this.animTime;
        const needRebuild =
            cacheKey !== this._minimapCacheKey ||
            !this._minimapCacheData ||
            (now - this._minimapLastDraw) > 0.25;

        if (needRebuild) {
            const imgData = ctx.createImageData(mapW, mapH);
            const data = imgData.data;

            for (let py = 0; py < mapH; py++) {
                for (let px = 0; px < mapW; px++) {
                    const wx = pTileX - halfMap + px;
                    const wy = pTileY - halfMap + py;
                    const elev = game.world.generator.getElevation(wx, wy);

                    let r = 25, g = 65, b = 130;
                    if (elev > 0.72) { r = 140; g = 135; b = 130; }
                    else if (elev > 0.45) { r = 35; g = 115; b = 45; }
                    else if (elev > 0.12) { r = 65; g = 155; b = 55; }
                    else if (elev > -0.05) { r = 215; g = 195; b = 130; }

                    const pIdx = (py * mapW + px) * 4;
                    data[pIdx] = r;
                    data[pIdx + 1] = g;
                    data[pIdx + 2] = b;
                    data[pIdx + 3] = 255;
                }
            }
            this._minimapCacheData = imgData;
            this._minimapCacheKey = cacheKey;
            this._minimapLastDraw = now;
        }

        if (this._minimapCacheData) {
            ctx.putImageData(this._minimapCacheData, mx, my);
        }

        game.monsters.forEach(m => {
            if (m.isDead) return;
            const rx = Math.floor(m.x / TILE_SIZE) - (pTileX - halfMap);
            const ry = Math.floor(m.y / TILE_SIZE) - (pTileY - halfMap);
            if (rx >= 0 && rx < mapW && ry >= 0 && ry < mapH) {
                ctx.fillStyle = m.charId === 9 ? '#ffcc00' : (m.charId === 4 ? '#44ff44' : '#ff2222');
                ctx.fillRect(mx + rx - 1, my + ry - 1, m.charId === 9 ? 4 : 2, m.charId === 9 ? 4 : 2);
            }
        });

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(mx + halfMap, my + halfMap, 3, 0, Math.PI * 2);
        ctx.fill();

        const bossAngle = Math.atan2(180 - pTileY, 180 - pTileX);
        const bossIndX = mx + halfMap + Math.cos(bossAngle) * (halfMap - 6);
        const bossIndY = my + halfMap + Math.sin(bossAngle) * (halfMap - 6);

        ctx.font = '10px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('👑', bossIndX, bossIndY);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }
});
