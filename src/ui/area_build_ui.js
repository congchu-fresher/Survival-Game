/**
 * Island Adventure - Area Build Recipe Picker UI ([F] trên vùng đã đánh dấu)
 * ------------------------------------------------------------------
 * Hiển thị danh sách công thức phù hợp với kích thước vùng đã xác nhận
 * (ví dụ: 1×1 -> Cọc Phơi, Lửa Trại, Đuốc, Rương; 1×2 / 2×1 -> Giường Ngủ...).
 */

const AreaBuildUI = {
    isOpen: false,
    activeZone: null,
    _el: null,
    _game: null,

    ensureDOM() {
        if (this._el) return this._el;
        const overlay = document.createElement('div');
        overlay.id = 'areaBuildModal';
        overlay.style.cssText = [
            'position:fixed', 'inset:0', 'z-index:1200',
            'display:none', 'align-items:center', 'justify-content:center',
            'background:rgba(10,15,24,0.55)', 'backdrop-filter:blur(2px)',
            'font-family:monospace'
        ].join(';');

        overlay.addEventListener('mousedown', (e) => {
            if (e.target === overlay) this.close();
        });

        const box = document.createElement('div');
        box.className = 'area-build-box';
        box.style.cssText = [
            'width:min(460px, 92vw)', 'max-height:80vh', 'overflow-y:auto',
            'background:#1b2434', 'border:2px solid #f7d547', 'border-radius:8px',
            'box-shadow:0 14px 36px rgba(0,0,0,0.65)', 'padding:14px 16px',
            'color:#ecf0f1'
        ].join(';');

        overlay.appendChild(box);
        document.body.appendChild(overlay);
        this._el = overlay;
        return overlay;
    },

    open(zone, game) {
        if (!zone || !game || typeof AreaBuild === 'undefined') return;
        this.ensureDOM();
        this.isOpen = true;
        this.activeZone = zone;
        this._game = game;
        this.render();
        this._el.style.display = 'flex';
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) {
            soundEngine.playPickup();
        }
    },

    close() {
        this.isOpen = false;
        this.activeZone = null;
        if (this._el) this._el.style.display = 'none';
    },

    render() {
        if (!this._el || !this.activeZone || !this._game) return;
        const zone = this.activeZone;
        const game = this._game;
        const box = this._el.querySelector('.area-build-box');
        box.innerHTML = '';

        // Header
        const header = document.createElement('div');
        header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.12);padding-bottom:8px;';
        header.innerHTML = `
            <div style="font-size:15px;font-weight:bold;color:#f7d547;">${zone.w}×${zone.h}</div>
        `;
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = 'background:#34435a;color:#fff;border:1px solid #536885;border-radius:4px;padding:4px 9px;cursor:pointer;font-family:monospace;font-weight:bold;';
        closeBtn.onclick = () => this.close();
        header.appendChild(closeBtn);
        box.appendChild(header);

        // Recipe list
        const recipes = AreaBuild.getMatchingRecipes(zone);
        const list = document.createElement('div');
        list.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

        if (!recipes.length) {
            const empty = document.createElement('div');
            empty.style.cssText = 'padding:16px;text-align:center;color:#9fb3c8;font-size:12px;background:rgba(255,255,255,0.04);border-radius:6px;';
            empty.textContent = `Chưa có công thức nào cho vùng ${zone.w}×${zone.h}. (Hỗ trợ 1×1, 1×2, 2×1 hoặc phủ sàn gỗ từ 2 ô trở lên)`;
            list.appendChild(empty);
        } else {
            for (const recipe of recipes) {
                const canCraft = AreaBuild.canCraftInZone(recipe, zone, game);
                const inputs = AreaBuild.getRecipeInputs(recipe, zone);
                const itemDef = typeof ITEMS !== 'undefined' ? ITEMS[recipe.itemId] : null;

                const row = document.createElement('div');
                row.style.cssText = [
                    'display:flex', 'align-items:center', 'justify-content:space-between', 'gap:10px',
                    'padding:9px 10px', 'border-radius:6px',
                    `background:${canCraft ? 'rgba(46, 204, 113, 0.10)' : 'rgba(255,255,255,0.04)'}`,
                    `border:1px solid ${canCraft ? 'rgba(123, 237, 159, 0.45)' : 'rgba(255,255,255,0.12)'}`
                ].join(';');

                const left = document.createElement('div');
                left.style.cssText = 'display:flex;align-items:center;gap:10px;min-width:0;flex:1;';

                // Icon slot
                const iconBox = document.createElement('div');
                iconBox.style.cssText = 'width:36px;height:36px;flex-shrink:0;border-radius:5px;background:#111824;border:1px solid #3c4d66;display:flex;align-items:center;justify-content:center;';
                const iconEl = (itemDef && typeof createItemIconElement === 'function') ? createItemIconElement(itemDef) : null;
                if (iconEl) {
                    iconEl.style.width = '28px';
                    iconEl.style.height = '28px';
                    iconBox.appendChild(iconEl);
                } else {
                    const tag = document.createElement('span');
                    tag.style.cssText = 'font-size:11px;font-weight:bold;color:#f7d547;';
                    tag.textContent = recipe.fillArea ? `${zone.w}×${zone.h}` : `${recipe.size.w}×${recipe.size.h}`;
                    iconBox.appendChild(tag);
                }
                left.appendChild(iconBox);

                // Info + ingredients
                const info = document.createElement('div');
                info.style.cssText = 'min-width:0;flex:1;';
                const sizeText = recipe.fillArea
                    ? `Phủ ${zone.w * zone.h} ô`
                    : (recipe.rotatable ? `${recipe.size.w}×${recipe.size.h} / ${recipe.size.h}×${recipe.size.w}` : `${recipe.size.w}×${recipe.size.h}`);
                info.innerHTML = `
                    <div style="font-size:13px;font-weight:bold;color:#ffffff;">
                        ${recipe.name}
                        <span style="font-size:10px;color:#f7d547;margin-left:6px;background:rgba(247,213,71,0.15);padding:1px 5px;border-radius:3px;">${sizeText}</span>
                    </div>
                    <div style="font-size:11px;color:#9fb3c8;margin-top:2px;">${recipe.description || ''}</div>
                `;

                const matLine = document.createElement('div');
                matLine.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:5px;font-size:11px;';
                for (const inp of inputs) {
                    const have = game.inv ? game.inv.getItemCount(inp.id) : 0;
                    const matName = (typeof ITEMS !== 'undefined' && ITEMS[inp.id]) ? ITEMS[inp.id].name : inp.id;
                    const ok = have >= inp.count;
                    const pill = document.createElement('span');
                    pill.style.cssText = `padding:1px 6px;border-radius:3px;background:${ok ? 'rgba(46,204,113,0.18)' : 'rgba(231,76,60,0.18)'};color:${ok ? '#7bed9f' : '#ff7675'};`;
                    pill.textContent = `${matName}: ${have}/${inp.count}`;
                    matLine.appendChild(pill);
                }
                info.appendChild(matLine);
                left.appendChild(info);
                row.appendChild(left);

                // Build button (mở Xưởng Chế Tạo Tương Tác cho các công trình có quy trình lắp ghép)
                const hasWorkspace = (typeof WORKSPACE_RECIPES !== 'undefined' && Boolean(WORKSPACE_RECIPES[recipe.id]));
                const btn = document.createElement('button');
                btn.textContent = hasWorkspace ? 'Lắp Xây' : 'Xây';
                btn.disabled = !canCraft && !hasWorkspace;
                btn.style.cssText = [
                    'flex-shrink:0', 'padding:7px 14px', 'border-radius:5px',
                    'font-family:monospace', 'font-weight:bold', 'font-size:12px',
                    `cursor:${(canCraft || hasWorkspace) ? 'pointer' : 'not-allowed'}`,
                    `background:${canCraft ? '#2ecc71' : (hasWorkspace ? '#2e6da4' : '#2c384a')}`,
                    `color:${canCraft ? '#0f1c14' : (hasWorkspace ? '#ecf0f1' : '#6c7c92')}`,
                    `border:1px solid ${canCraft ? '#7bed9f' : (hasWorkspace ? '#74b9ff' : '#3d4c63')}`
                ].join(';');
                btn.onclick = () => {
                    if (hasWorkspace && typeof CraftingWorkspaceUI !== 'undefined') {
                        const targetZone = zone;
                        this.close();
                        CraftingWorkspaceUI.open(recipe.id, game, targetZone);
                        return;
                    }
                    if (AreaBuild.buildRecipeInZone(zone, recipe, game)) {
                        this.close();
                    }
                };
                row.appendChild(btn);
                list.appendChild(row);
            }
        }
        box.appendChild(list);

        // Footer actions (remove zone / close)
        const footer = document.createElement('div');
        footer.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.12);';

        const removeBtn = document.createElement('button');
        removeBtn.textContent = '🗑 Xóa vùng đánh dấu';
        removeBtn.style.cssText = 'background:#4a252a;color:#ff9f9f;border:1px solid #8c3f49;border-radius:5px;padding:6px 10px;cursor:pointer;font-family:monospace;font-size:11px;';
        removeBtn.onclick = () => {
            AreaBuild.removeZone(zone.id);
            this.close();
        };

        footer.appendChild(removeBtn);
        box.appendChild(footer);
    }
};

window.AreaBuildUI = AreaBuildUI;
