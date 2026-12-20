/**
 * Island Adventure - Backpack, Hotbar Swap & Crafting Modal UI (UIPackController mixin)
 */

extendClass(UIPackController, class {
    isModalOpen() {
        if (typeof MinecraftInventoryUI !== 'undefined') return MinecraftInventoryUI.isOpen;
        return Boolean(this.modalEl && this.modalEl.style.display === 'flex');
    }

    openModal(tab = 'inventory') {
        this.hideLegacyUI();
        if (this.modalEl) this.modalEl.style.display = 'none';
        if (typeof MinecraftInventoryUI !== 'undefined') {
            MinecraftInventoryUI.open(this.game, tab);
            return;
        }
    }

    closeModal() {
        if (this.modalEl) this.modalEl.style.display = 'none';
        if (typeof MinecraftInventoryUI !== 'undefined' && MinecraftInventoryUI.isOpen) {
            MinecraftInventoryUI.close();
        }
    }

    toggleModal() {
        if (typeof MinecraftInventoryUI !== 'undefined') {
            MinecraftInventoryUI.toggle(this.game, 'inventory');
            return;
        }
    }

    cloneSlotItem(item) {
        if (!item || !item.id) return null;
        return { ...item };
    }

    getZoneItem(zone, index) {
        const p = this.game?.player;
        if (!p) return null;
        const arr = zone === 'hotbar' ? p.hotbar : p.inventory;
        if (!Array.isArray(arr) || index < 0) return null;
        const val = arr[index];
        return val && val.id ? val : null;
    }

    setZoneItem(zone, index, value) {
        const p = this.game?.player;
        if (!p) return;
        const arr = zone === 'hotbar' ? p.hotbar : p.inventory;
        if (!Array.isArray(arr) || index < 0) return;

        // Lấp đầy khoảng trống nếu mảng chưa đủ độ dài
        while (arr.length <= index) {
            arr.push(null);
        }
        arr[index] = this.cloneSlotItem(value);
    }

    quickMoveSlot(zone, index) {
        const p = this.game?.player;
        if (!p) return;
        const item = this.getZoneItem(zone, index);
        if (!item) return;

        const targetZone = zone === 'bag' ? 'hotbar' : 'bag';
        const targetArr = targetZone === 'hotbar' ? (p.hotbar || []) : (p.inventory || []);
        if (targetZone === 'bag') {
            this.game?.inventoryManager?.ensureBagExpansion?.(true);
        }
        const maxLen = targetZone === 'hotbar' ? 8 : targetArr.length;

        let targetIdx = -1;
        for (let i = 0; i < maxLen; i++) {
            if (!targetArr[i] || !targetArr[i].id) {
                targetIdx = i;
                break;
            }
        }
        if (targetIdx === -1) return;

        this.setZoneItem(targetZone, targetIdx, item);
        this.setZoneItem(zone, index, null);
        this.selectedSlotRef = null;
        this.game?.inventoryManager?.ensureBagExpansion?.(false);

        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) {
            soundEngine.playPickup();
        }
        this.renderInventory();
        this.renderHotbar(this.game);
    }

    /** Chia đôi một stack (Alt+Click) vào ô trống trong túi mà không làm thay đổi tổng cân nặng. */
    splitSlotStack(zone, index) {
        const item = this.getZoneItem(zone, index);
        if (!item || (item.count || 1) < 2) return;
        const p = this.game?.player;
        if (!p) return;

        this.game?.inventoryManager?.ensureBagExpansion?.(true);
        const bag = p.inventory;
        let emptyIdx = bag.findIndex(s => !s || !s.id);
        if (emptyIdx === -1) {
            const start = bag.length;
            const batch = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.inventory?.expandBatch) || 4;
            for (let i = 0; i < batch; i++) bag.push(null);
            emptyIdx = start;
        }

        const half = Math.floor(item.count / 2);
        const remain = item.count - half;
        this.setZoneItem(zone, index, { ...item, count: remain });
        this.setZoneItem('bag', emptyIdx, { ...item, count: half });
        this.selectedSlotRef = null;
        this.game?.inventoryManager?.ensureBagExpansion?.(false);

        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        this.renderInventory();
        this.renderHotbar(this.game);
    }

    /** Hoán đổi hoặc gộp stack giữa 2 ô (dùng chung cho click và kéo-thả). */
    swapOrMergeSlots(fromZone, fromIdx, toZone, toIdx) {
        if (fromZone === toZone && fromIdx === toIdx) return;
        const srcItem = this.getZoneItem(fromZone, fromIdx);
        const dstItem = this.getZoneItem(toZone, toIdx);
        if (!srcItem) return;

        if (dstItem && dstItem.id === srcItem.id) {
            const def = typeof ITEMS !== 'undefined' ? ITEMS[dstItem.id] : null;
            const maxStack = def?.maxStack || 64;
            if (dstItem.count < maxStack) {
                const move = Math.min(srcItem.count, maxStack - dstItem.count);
                dstItem.count += move;
                srcItem.count -= move;
                this.setZoneItem(toZone, toIdx, dstItem);
                this.setZoneItem(fromZone, fromIdx, srcItem.count > 0 ? srcItem : null);
            } else {
                this.setZoneItem(fromZone, fromIdx, dstItem);
                this.setZoneItem(toZone, toIdx, srcItem);
            }
        } else {
            this.setZoneItem(fromZone, fromIdx, dstItem);
            this.setZoneItem(toZone, toIdx, srcItem);
        }

        this.selectedSlotRef = null;
        this.game?.inventoryManager?.ensureBagExpansion?.(false);
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        this.renderInventory();
        this.renderHotbar(this.game);
    }

    handleSlotClick(zone, index, event) {
        if (event && event.altKey) {
            this.splitSlotStack(zone, index);
            return;
        }
        if (event && event.shiftKey) {
            this.quickMoveSlot(zone, index);
            return;
        }

        const clickedItem = this.getZoneItem(zone, index);

        // Chưa chọn ô nào -> chỉ chọn nếu ô hiện tại có vật phẩm
        if (!this.selectedSlotRef) {
            if (clickedItem) {
                this.selectedSlotRef = { zone, index };
                this.renderInventory();
            }
            return;
        }

        const prev = this.selectedSlotRef;

        // Click lại đúng ô đang chọn -> bỏ chọn
        if (prev.zone === zone && prev.index === index) {
            this.selectedSlotRef = null;
            this.renderInventory();
            return;
        }

        this.swapOrMergeSlots(prev.zone, prev.index, zone, index);
    }

    createSlotElement(zone, index, item, showKeyHint = false) {
        const slot = document.createElement('div');
        const isSel = Boolean(
            this.selectedSlotRef &&
            this.selectedSlotRef.zone === zone &&
            this.selectedSlotRef.index === index
        );
        slot.className = `ui-slot ${isSel ? 'selected' : ''}`;
        slot.style.position = 'relative';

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
            if (def && typeof def.durability === 'number' && def.durability > 0) {
                if (typeof ToolMaintenance !== 'undefined' && ToolMaintenance.isMaintainableTool(item)) {
                    ToolMaintenance.ensureToolParts(item);
                }
                const maxDur = item.maxDurability || def.durability;
                const curDur = typeof item.durability === 'number' ? Math.max(0, Math.min(maxDur, item.durability)) : maxDur;
                const ratio = maxDur > 0 ? (curDur / maxDur) : 0;
                const barWrap = document.createElement('div');
                barWrap.style.cssText = 'position:absolute;left:4px;right:4px;bottom:3px;height:4px;background:rgba(10,12,20,0.85);border:1px solid rgba(0,0,0,0.9);border-radius:2px;pointer-events:none;z-index:3;overflow:hidden;';
                const fill = document.createElement('div');
                const color = item.isBroken ? '#ef4444' : (ratio > 0.55 ? '#63ab3f' : (ratio > 0.25 ? '#f0b541' : '#e64539'));
                fill.style.cssText = `height:100%;width:${Math.round(ratio * 100)}%;background:${color};`;
                barWrap.appendChild(fill);
                slot.appendChild(barWrap);
                if (item.isBroken) {
                    const brk = document.createElement('span');
                    brk.textContent = '✕';
                    brk.style.cssText = 'position:absolute;top:1px;right:3px;color:#ef4444;font-weight:bold;font-size:11px;pointer-events:none;text-shadow:0 0 3px #000;z-index:4;';
                    slot.appendChild(brk);
                }
            }
            const durText = (def && typeof def.durability === 'number')
                ? ` | Độ bền: ${typeof item.durability === 'number' ? item.durability : def.durability}/${def.durability}`
                : '';
            let matMeta = '';
            if (typeof MaterialProcessingEngine !== 'undefined') {
                const mp = MaterialProcessingEngine.getMaterialProfile(item.id);
                if (mp) {
                    const stLbl = MaterialProcessingEngine.getStateLabel(mp.processingState);
                    const mStr = mp.moisture != null ? ` • Ẩm ${mp.moisture}%` : '';
                    matMeta = ` [${stLbl}${mStr}]`;
                }
            }
            slot.title = def ? `${def.name}${matMeta} (${item.count})${durText} - Click/Kéo thả sắp xếp, Alt+Click chia đôi, Chuột phải chuyển nhanh` : item.id;
            slot.draggable = true;
            slot.addEventListener('dragstart', (e) => {
                this._dragRef = { zone, index };
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', `${zone}:${index}`);
                }
            });
            slot.addEventListener('dragend', () => {
                this._dragRef = null;
            });
        }

        slot.addEventListener('dragover', (e) => {
            if (this._dragRef) {
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            }
        });
        slot.addEventListener('drop', (e) => {
            if (!this._dragRef) return;
            e.preventDefault();
            e.stopPropagation();
            const from = this._dragRef;
            this._dragRef = null;
            this.swapOrMergeSlots(from.zone, from.index, zone, index);
        });

        slot.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.handleSlotClick(zone, index, e);
        });

        slot.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.quickMoveSlot(zone, index);
        });

        return slot;
    }

    renderInventory() {
        const bagGrid = document.getElementById('uiBagGrid');
        const modalHotbarGrid = document.getElementById('uiModalHotbarGrid');
        if (!bagGrid || !this.game?.player) return;

        if (!Array.isArray(this.game.player.inventory)) {
            this.game.player.inventory = [];
        }
        if (!Array.isArray(this.game.player.hotbar)) {
            this.game.player.hotbar = [];
        }

        const prevScrollTop = bagGrid.scrollTop || 0;
        this.game?.inventoryManager?.ensureBagExpansion?.(false);

        bagGrid.innerHTML = '';
        // Hiển thị thanh Cân Nặng & Sức Chịu Tải ngay phía trên lưới túi đồ
        if (this.game.inventoryManager && typeof this.game.inventoryManager.getWeightState === 'function') {
            const wi = this.game.inventoryManager.getWeightState();
            let wBar = document.getElementById('uiInventoryWeightBar');
            if (!wBar && bagGrid.parentElement) {
                wBar = document.createElement('div');
                wBar.id = 'uiInventoryWeightBar';
                wBar.style.cssText = 'margin:0 0 8px 0;padding:6px 8px;background:#111827;border:1px solid #334155;border-radius:6px;font-size:12px;font-family:"Courier New",monospace;';
                bagGrid.parentElement.insertBefore(wBar, bagGrid);
            }
            if (wBar) {
                const pct = Math.min(100, Math.round(wi.carryRatio * 100));
                wBar.innerHTML = `
                    <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                        <span>⚖ Cân nặng: <b style="color:${wi.state.color};">${wi.currentWeight.toFixed(1)}</b> / ${wi.maxCarryCapacity.toFixed(1)} kg</span>
                        <span style="color:${wi.state.color};font-weight:bold;">${wi.state.label} (${pct}%)</span>
                    </div>
                    <div style="height:6px;background:#1e293b;border-radius:3px;overflow:hidden;">
                        <div style="height:100%;width:${pct}%;background:${wi.state.color};"></div>
                    </div>
                `;
            }
        }

        // Bảng tình trạng bộ phận công cụ khi chọn 1 công cụ/vũ khí trong túi hoặc hotbar
        let toolBox = document.getElementById('uiToolConditionBox');
        if (!toolBox && bagGrid.parentElement) {
            toolBox = document.createElement('div');
            toolBox.id = 'uiToolConditionBox';
            toolBox.style.cssText = 'margin:0 0 8px 0;padding:7px 9px;background:#0f172a;border:1px solid #334155;border-radius:6px;font-size:11px;font-family:"Courier New",monospace;display:none;';
            bagGrid.parentElement.insertBefore(toolBox, bagGrid);
        }
        if (toolBox) {
            const selRef = this.selectedSlotRef;
            const selItem = selRef ? this.getZoneItem(selRef.zone, selRef.index) : null;
            if (selItem && typeof ToolMaintenance !== 'undefined' && ToolMaintenance.isMaintainableTool(selItem)) {
                const sum = ToolMaintenance.ensureToolParts(selItem);
                const def = ITEMS[selItem.id];
                const partLines = sum.parts.map(p => {
                    const ps = ToolMaintenance.getPartState(p);
                    const pct = p.maxDurability > 0 ? Math.round((p.durability / p.maxDurability) * 100) : 0;
                    return `<div style="display:flex;justify-content:space-between;"><span>${p.label}</span><span style="color:${ps.color};">${ps.label} (${pct}%)</span></div>`;
                }).join('');
                toolBox.style.display = 'block';
                toolBox.innerHTML = `
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                        <b style="color:${sum.state.color};">${def?.name || selItem.id} [${sum.state.label} • ${Math.round(sum.efficiencyMult * 100)}%]</b>
                        <button id="uiOpenToolMaintBtn" style="padding:3px 7px;background:#1e3a5f;color:#facc15;border:1px solid #d4af37;border-radius:4px;cursor:pointer;font-family:inherit;font-size:11px;">🔧 Bảo Trì / Sửa</button>
                    </div>
                    ${partLines}
                `;
                const btn = toolBox.querySelector('#uiOpenToolMaintBtn');
                if (btn) {
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (typeof SurvivalStationsUI !== 'undefined') {
                            SurvivalStationsUI.openToolMaintenance(selRef.zone, selRef.index, this.game);
                        }
                    });
                }
            } else {
                toolBox.style.display = 'none';
            }
        }

        const bag = this.game.player.inventory;
        const bagCount = bag.length;
        for (let i = 0; i < bagCount; i++) {
            const item = bag[i] && bag[i].id ? bag[i] : null;
            const slotEl = this.createSlotElement('bag', i, item, false);
            if (item && typeof getItemWeight === 'function') {
                const totalW = (getItemWeight(item.id) * (item.count || 1)).toFixed(2);
                slotEl.title = `${slotEl.title ? slotEl.title + ' — ' : ''}${totalW} kg`;
            }
            bagGrid.appendChild(slotEl);
        }
        bagGrid.scrollTop = prevScrollTop;

        if (modalHotbarGrid) {
            modalHotbarGrid.innerHTML = '';
            const hotbar = this.game.player.hotbar;
            for (let i = 0; i < 8; i++) {
                const item = hotbar[i] && hotbar[i].id ? hotbar[i] : null;
                modalHotbarGrid.appendChild(this.createSlotElement('hotbar', i, item, true));
            }
        }
    }

    renderCraft() {
        const list = document.getElementById('uiCraftList');
        if (!list || !this.game?.inventoryManager || typeof RECIPES === 'undefined') return;

        list.innerHTML = '';
        const invMgr = this.game.inventoryManager;

        RECIPES.forEach((recipe) => {
            const canMake = typeof invMgr.canCraft === 'function' ? invMgr.canCraft(recipe) : false;
            const outDef = (typeof ITEMS !== 'undefined' && ITEMS[recipe.output?.id]) ? ITEMS[recipe.output.id] : null;

            const matHtml = (recipe.inputs || []).map((inp) => {
                const mDef = (typeof ITEMS !== 'undefined' && ITEMS[inp.id]) ? ITEMS[inp.id] : null;
                const has = typeof invMgr.getItemCount === 'function' ? invMgr.getItemCount(inp.id) : 0;
                const ok = has >= inp.count;
                return `<span style="color:${ok ? '#69db7c' : '#ff6b6b'}">${mDef ? mDef.name : inp.id} (${has}/${inp.count})</span>`;
            }).join(', ');

            const hasWs = Boolean(recipe.workspaceRecipeId && typeof CraftingWorkspaceUI !== 'undefined');
            const card = document.createElement('div');
            card.className = 'ui-recipe-card';
            card.innerHTML = `
                <div class="ui-recipe-main">
                    <div class="ui-recipe-icon">${getItemIconHTML(outDef)}</div>
                    <div>
                        <div class="ui-recipe-name">${recipe.name || (outDef ? outDef.name : 'Recipe')}</div>
                        <div class="ui-recipe-mats">${matHtml}</div>
                    </div>
                </div>
                <button type="button" class="ui-craft-btn" ${(canMake || hasWs) ? '' : 'disabled'}>${hasWs ? 'Lắp Ráp' : 'Tạo'}</button>
            `;

            const btn = card.querySelector('.ui-craft-btn');
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (hasWs) {
                    this.closeModal();
                    CraftingWorkspaceUI.open(recipe.workspaceRecipeId, this.game);
                    return;
                }
                if (typeof invMgr.craft === 'function' && invMgr.craft(recipe)) {
                    this.renderCraft();
                    this.renderInventory();
                    this.renderHotbar(this.game);
                }
            });

            list.appendChild(card);
        });
    }
});
