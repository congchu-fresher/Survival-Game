/**
 * Island Adventure - Character Health, Nutrition & Disease Modal UI ([H])
 * -----------------------------------------------------------------------
 * Displays deep nutrition balance, hygiene, active diseases/symptoms,
 * and contextual self-care actions without cluttering the main HUD.
 */

const HealthNutritionUI = {
    isOpen: false,
    overlayEl: null,
    _refreshTimer: null,

    init() {
        if (this.overlayEl) return;

        const ov = document.createElement('div');
        ov.id = 'healthNutritionOverlay';
        ov.style.cssText = [
            'display:none;position:fixed;inset:0;z-index:2200;',
            'background:rgba(8,12,24,0.72);align-items:center;justify-content:center;',
            'font-family:"Courier New",monospace;color:#e2e8f0;'
        ].join('');

        ov.addEventListener('click', (e) => {
            if (e.target === ov) this.close();
        });

        document.body.appendChild(ov);
        this.overlayEl = ov;

        // Phím H đã trả lại cho chế độ hiển thị Hitbox; tab Sức Khỏe mở trong Inventory [B]
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Escape' && this.isOpen) {
                e.preventDefault();
                this.close();
            }
        });
    },

    toggle(game) {
        if (this.isOpen) this.close();
        else this.open(game || window.game);
    },

    open(game) {
        this.init();
        if (!game || !game.healthSystem) return;
        this.isOpen = true;
        this.overlayEl.style.display = 'flex';
        this.render(game);
        if (this._refreshTimer) clearInterval(this._refreshTimer);
        this._refreshTimer = setInterval(() => {
            if (this.isOpen && window.game) this.render(window.game);
        }, 500);
    },

    close() {
        this.isOpen = false;
        if (this.overlayEl) this.overlayEl.style.display = 'none';
        if (this._refreshTimer) {
            clearInterval(this._refreshTimer);
            this._refreshTimer = null;
        }
    },

    _isNearWater(game) {
        if (!game?.world || !game?.player || typeof game.world.isWaterTileId !== 'function') return false;
        const tx = Math.floor(game.player.x / TILE_SIZE);
        const ty = Math.floor((game.player.y + 8) / TILE_SIZE);
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                const tid = game.world.peekTileIdAt ? game.world.peekTileIdAt(tx + dx, ty + dy) : 0;
                if (game.world.isWaterTileId(tid)) return true;
            }
        }
        return false;
    },

    _isNearBed(game) {
        if (!game?.world || !game?.player) return false;
        for (const key of game.world.activeChunks || []) {
            const chunk = game.world.chunks.get(key);
            if (!chunk) continue;
            for (const obj of chunk.objects || []) {
                if (obj.type === 'bed') {
                    const dist = Math.hypot((obj.wx * TILE_SIZE + 8) - game.player.x, (obj.wy * TILE_SIZE + 8) - game.player.y);
                    if (dist <= 64) return true;
                }
            }
        }
        return false;
    },

    render(game) {
        if (!this.overlayEl || !game || !game.healthSystem || !game.player) return;
        const hs = game.healthSystem;
        const p = game.player;
        const cfg = hs.cfg;
        const nut = hs.nutrition;
        const hyg = hs.hygiene;
        const mStage = cfg.malnutritionStages[nut.malnutritionStage] || cfg.malnutritionStages.none;
        const sStage = hs.getSurvivalStage();
        const mods = hs.getPlayerModifiers();
        const nearWater = this._isNearWater(game);
        const nearBed = this._isNearBed(game);
        const activeDiseases = hs.diseases.getActiveList();

        const barHtml = (label, val, max, color, rightText) => {
            const pct = Math.max(0, Math.min(100, (val / Math.max(1, max)) * 100));
            return `
                <div style="margin-bottom:6px;">
                    <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px;">
                        <span>${label}</span>
                        <span style="color:${color};font-weight:bold;">${rightText}</span>
                    </div>
                    <div style="height:7px;background:#0f172a;border:1px solid #334155;border-radius:3px;overflow:hidden;">
                        <div style="height:100%;width:${pct.toFixed(1)}%;background:${color};"></div>
                    </div>
                </div>
            `;
        };

        const nutBars = Object.entries(cfg.nutrients).map(([k, def]) => {
            const sc = nut.scores[k] || 0;
            const lv = nut.getDeficiencyLevel(sc);
            return barHtml(def.label, sc, 100, lv.color, `${Math.round(sc)}% (${lv.label})`);
        }).join('');

        const diseaseHtml = activeDiseases.length === 0
            ? `<div style="padding:8px;background:#0f172a;border:1px solid #1e293b;border-radius:5px;color:#7bed9f;font-size:11px;">Không có dấu hiệu bệnh lý. Duy trì ăn đa dạng, nước sạch và vệ sinh tốt.</div>`
            : activeDiseases.map(st => {
                const def = cfg.diseases[st.id];
                const title = st.diagnosed ? def.name : 'Triệu Chứng Bất Thường (Đang Ủ Bệnh)';
                const desc = st.diagnosed ? def.symptoms.join(' • ') : def.vagueClue;
                const treatedTxt = st.treatmentTimer > 0 ? ` • Đang chăm sóc (${Math.ceil(st.treatmentTimer)}s)` : '';
                return `
                    <div style="padding:8px;background:#1e1318;border:1px solid #991b1b;border-radius:5px;margin-bottom:6px;">
                        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:bold;color:#fca5a5;">
                            <span>${title}</span>
                            <span>Mức độ: ${Math.round(st.severity)}%</span>
                        </div>
                        <div style="font-size:10px;color:#cbd5e1;margin:4px 0;">${desc}${treatedTxt}</div>
                        <div style="height:5px;background:#0f172a;border-radius:2px;overflow:hidden;">
                            <div style="height:100%;width:${Math.min(100, Math.round(st.severity))}%;background:#ef4444;"></div>
                        </div>
                    </div>
                `;
            }).join('');

        this.overlayEl.innerHTML = `
            <div style="width:min(740px,94vw);max-height:88vh;overflow-y:auto;background:#111827;border:2px solid #475569;border-radius:10px;box-shadow:0 16px 40px rgba(0,0,0,0.75);padding:14px 16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #334155;padding-bottom:8px;margin-bottom:10px;">
                    <div>
                        <div style="font-size:15px;font-weight:bold;color:#facc15;">SỨC KHỎE & DINH DƯỠNG NHÂN VẬT</div>
                        <div style="font-size:11px;color:${sStage.color};">Ngày sinh tồn: ${hs.survivalDays.toFixed(1)} • ${sStage.label}</div>
                    </div>
                    <button id="btnCloseHealthUI" style="padding:5px 10px;background:#334155;color:#fff;border:1px solid #64748b;border-radius:5px;cursor:pointer;font-family:inherit;font-size:11px;">Đóng [H / ESC]</button>
                </div>

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                    <div style="background:#172033;padding:10px;border-radius:7px;border:1px solid #293548;">
                        <div style="font-size:12px;font-weight:bold;color:#93c5fd;margin-bottom:8px;">CHỈ SỐ SINH TỒN & VỆ SINH</div>
                        ${barHtml('Máu (Health)', p.hp, p.maxHp, '#ef4444', `${Math.ceil(p.hp)}/${Math.round(p.maxHp)}`)}
                        ${barHtml('Đói (Hunger)', p.hunger, p.maxHunger, '#f59e0b', `${Math.ceil(p.hunger)}%`)}
                        ${barHtml('Nước (Thirst)', hs.thirst, hs.maxThirst, hs.thirst <= 30 ? '#f87171' : '#38bdf8', `${Math.round(hs.thirst)}%`)}
                        ${barHtml('Thể Lực (Stamina)', p.stamina, p.maxStamina, '#4ade80', `${Math.ceil(p.stamina)}%`)}
                        <div style="border-top:1px solid #293548;margin:8px 0;padding-top:8px;font-size:11px;">
                            ${barHtml('Vệ Sinh Cá Nhân', hyg.personal, 100, hyg.personal < 45 ? '#fb923c' : '#60a5fa', `${Math.round(hyg.personal)}%`)}
                            ${barHtml('Vệ Sinh Nơi Trú Ẩn', hyg.shelter, 100, hyg.shelter < 50 ? '#facc15' : '#34d399', `${Math.round(hyg.shelter)}%`)}
                            ${barHtml('An Toàn Thực Phẩm', hyg.food, 100, hyg.food < 60 ? '#fb923c' : '#a3e635', `${Math.round(hyg.food)}%`)}
                        </div>
                    </div>

                    <div style="background:#172033;padding:10px;border-radius:7px;border:1px solid #293548;">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                            <span style="font-size:12px;font-weight:bold;color:#fde047;">CÂN BẰNG DINH DƯỠNG (10 NGÀY)</span>
                            <span style="font-size:11px;font-weight:bold;color:${mStage.color};">${mStage.label}</span>
                        </div>
                        <div style="font-size:10px;color:#94a3b8;margin-bottom:8px;">${mStage.description} (Đa dạng: ${nut.varietyCount} nhóm thực phẩm)</div>
                        ${nutBars}
                        <div style="margin-top:8px;padding:6px;background:#0f172a;border-radius:4px;font-size:10px;color:#cbd5e1;">
                            Ảnh hưởng hiện tại: Tốc độ ${(mods.speedMult * 100).toFixed(0)}% • Hồi thể lực ${(mods.staminaRegenMult * 100).toFixed(0)}% • Hồi máu ${(mods.hpRegenMult * 100).toFixed(0)}%
                        </div>
                    </div>
                </div>

                <div style="margin-top:12px;background:#172033;padding:10px;border-radius:7px;border:1px solid #293548;">
                    <div style="font-size:12px;font-weight:bold;color:#fca5a5;margin-bottom:6px;">TÌNH TRẠNG BỆNH LÝ & TRIỆU CHỨNG</div>
                    ${diseaseHtml}
                </div>

                <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:8px;">
                    <button data-hact="rest" style="flex:1;min-width:160px;padding:7px 10px;background:#1e3a5f;color:#fff;border:1px solid #38bdf8;border-radius:5px;cursor:pointer;font-family:inherit;font-size:11px;">
                        ${nearBed ? '🛏 Ngủ trên Giường (Chất lượng cao)' : '⛺ Nghỉ Ngơi Hồi Phục'}
                    </button>
                    <button data-hact="wash" ${nearWater ? '' : 'disabled'} style="flex:1;min-width:150px;padding:7px 10px;background:${nearWater ? '#0f766e' : '#1e293b'};color:${nearWater ? '#fff' : '#64748b'};border:1px solid ${nearWater ? '#2dd4bf' : '#334155'};border-radius:5px;cursor:${nearWater ? 'pointer' : 'not-allowed'};font-family:inherit;font-size:11px;">
                        🧼 Rửa Ráy (${nearWater ? 'Gần nguồn nước' : 'Cần đứng gần nước'})
                    </button>
                    <button data-hact="drink-raw" ${nearWater ? '' : 'disabled'} style="flex:1;min-width:150px;padding:7px 10px;background:${nearWater ? '#78350f' : '#1e293b'};color:${nearWater ? '#fde68a' : '#64748b'};border:1px solid ${nearWater ? '#f59e0b' : '#334155'};border-radius:5px;cursor:${nearWater ? 'pointer' : 'not-allowed'};font-family:inherit;font-size:11px;">
                        💧 Uống Nước Sông (Nguy cơ bệnh)
                    </button>
                </div>
            </div>
        `;

        const closeBtn = this.overlayEl.querySelector('#btnCloseHealthUI');
        if (closeBtn) closeBtn.addEventListener('click', () => this.close());

        this.overlayEl.querySelectorAll('button[data-hact]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-hact');
                if (act === 'rest') {
                    const res = hs.recovery.performRest(game, hs, nearBed);
                    if (res.ok) {
                        game.addFloatingText?.(p.x, p.y - 26, `Nghỉ ngơi (${res.qualityLabel}) +${res.hpGain} HP`, '#7bed9f', 11);
                    }
                } else if (act === 'wash' && nearWater) {
                    const gain = hs.hygiene.washPersonal();
                    game.addFloatingText?.(p.x, p.y - 24, `Vệ sinh cá nhân +${gain}%`, '#38bdf8', 11);
                } else if (act === 'drink-raw' && nearWater) {
                    hs.drinkRawWater(game);
                }
                this.render(game);
            });
        });
    }
};

window.HealthNutritionUI = HealthNutritionUI;
window.addEventListener('DOMContentLoaded', () => HealthNutritionUI.init());
