/**
 * Island Adventure - Inventory, Hotbar, Crafting, and Chest Container
 */

class InventoryManager {
    constructor(player, world) {
        this.player = player;
        this.world = world;
        this.isOpen = false;
        this.activeCategory = 'All';
        this.activeChest = null;
        this.draggedItem = null;
        this.draggedSource = null;
    }

    toggle() {
        this.isOpen = !this.isOpen;
        if (!this.isOpen) {
            this.activeChest = null;
            this.returnDragged();
        }
    }

    openChest(chestObj) {
        this.activeChest = chestObj;
        this.isOpen = true;
    }

    close() {
        this.isOpen = false;
        this.activeChest = null;
        this.returnDragged();
    }

    returnDragged() {
        if (this.draggedItem && this.draggedSource) {
            this.addItem(this.draggedItem.id, this.draggedItem.count, { ignoreWeight: true });
            this.draggedItem = null;
            this.draggedSource = null;
        }
    }

    /** Sức chịu tải tối đa của nhân vật (kg), dễ mở rộng qua carryCapacityBonus. */
    getMaxCarryCapacity() {
        const defaultCap = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.weight?.baseCarryCapacity)
            ? SURVIVAL_CONFIG.weight.baseCarryCapacity : 30.0;
        const base = (this.player && typeof this.player.baseCarryCapacity === 'number' && this.player.baseCarryCapacity > 0)
            ? this.player.baseCarryCapacity : defaultCap;
        const bonus = (this.player && typeof this.player.carryCapacityBonus === 'number')
            ? this.player.carryCapacityBonus : 0;
        return Math.max(5, base + bonus);
    }

    /** Tính tổng cân nặng thực tế nhân vật đang mang (không tính trùng khi chuyển ô). */
    getCurrentWeight() {
        if (!this.player) return 0;
        const weightOf = (id) => (typeof getItemWeight === 'function' ? getItemWeight(id) : 0.4);
        let total = 0;

        if (Array.isArray(this.player.hotbar)) {
            for (let i = 0; i < this.player.hotbar.length; i++) {
                const slot = this.player.hotbar[i];
                if (slot && slot.id && slot.count > 0) total += weightOf(slot.id) * slot.count;
            }
        }
        if (Array.isArray(this.player.inventory)) {
            for (let i = 0; i < this.player.inventory.length; i++) {
                const slot = this.player.inventory[i];
                if (slot && slot.id && slot.count > 0) total += weightOf(slot.id) * slot.count;
            }
        }
        if (this.player.offhandItem && this.player.offhandItem.id && this.player.offhandItem.count > 0) {
            total += weightOf(this.player.offhandItem.id) * this.player.offhandItem.count;
        }
        if (this.player.clothing) {
            if (this.player.clothing.head && this.player.clothing.head.id) total += weightOf(this.player.clothing.head.id);
            if (this.player.clothing.body && this.player.clothing.body.id) total += weightOf(this.player.clothing.body.id);
        }
        return Math.round(total * 100) / 100;
    }

    getCarryRatio() {
        const maxCap = this.getMaxCarryCapacity();
        return maxCap > 0 ? (this.getCurrentWeight() / maxCap) : 0;
    }

    /** Trả về trạng thái tải trọng hiện tại (normal / heavy / overloaded) và hệ số phạt. */
    getWeightState() {
        const wCfg = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.weight) ? SURVIVAL_CONFIG.weight : null;
        const currentWeight = this.getCurrentWeight();
        const maxCarryCapacity = this.getMaxCarryCapacity();
        const carryRatio = maxCarryCapacity > 0 ? (currentWeight / maxCarryCapacity) : 0;
        const thHeavy = wCfg?.thresholds?.heavy ?? 0.70;
        const thOver = wCfg?.thresholds?.overloaded ?? 1.00;
        const states = wCfg?.states || {
            normal:     { id: 'normal',     label: 'Bình thường', color: '#4ade80', speedMult: 1.00, staminaDrainMult: 1.00, canSprint: true,  canPickup: true  },
            heavy:      { id: 'heavy',      label: 'Nặng',        color: '#facc15', speedMult: 0.76, staminaDrainMult: 1.45, canSprint: false, canPickup: true  },
            overloaded: { id: 'overloaded', label: 'Quá tải',     color: '#f87171', speedMult: 0.45, staminaDrainMult: 2.00, canSprint: false, canPickup: false }
        };
        const state = carryRatio >= thOver ? states.overloaded : (carryRatio >= thHeavy ? states.heavy : states.normal);
        return {
            currentWeight,
            maxCarryCapacity,
            carryRatio,
            remainingCapacity: Math.max(0, maxCarryCapacity - currentWeight),
            state
        };
    }

    canAddWeight(itemId, count = 1) {
        const unitWeight = typeof getItemWeight === 'function' ? getItemWeight(itemId) : 0.4;
        const remaining = Math.max(0, this.getMaxCarryCapacity() - this.getCurrentWeight());
        if (unitWeight <= 0) return { maxFit: count, allowed: true, unitWeight: 0 };
        const maxFit = Math.max(0, Math.min(count, Math.floor((remaining + 1e-6) / unitWeight)));
        return { maxFit, allowed: maxFit > 0, unitWeight };
    }

    _getLayoutCfg() {
        const cfg = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.inventory) ? SURVIVAL_CONFIG.inventory : null;
        return {
            columns: cfg?.columns || 4,
            minSlots: cfg?.minSlots || 16,
            expandBatch: cfg?.expandBatch || 4,
            keepTrailingEmptyRows: typeof cfg?.keepTrailingEmptyRows === 'number' ? cfg.keepTrailingEmptyRows : 1
        };
    }

    /**
     * Đảm bảo inventory luôn tròn hàng (bội số columns), tối thiểu minSlots,
     * và tự động mở rộng thêm 1 hàng (expandBatch) khi tất cả ô hiện tại đã đầy
     * nhưng nhân vật vẫn còn sức chịu tải.
     */
    ensureBagExpansion(forceExpandIfFull = false) {
        if (!this.player) return;
        if (!Array.isArray(this.player.inventory)) this.player.inventory = [];
        const { columns, minSlots, expandBatch } = this._getLayoutCfg();
        const bag = this.player.inventory;

        while (bag.length < minSlots) bag.push(null);
        const rem = bag.length % columns;
        if (rem !== 0) {
            for (let i = 0; i < columns - rem; i++) bag.push(null);
        }

        const hasEmpty = bag.some(s => !s || !s.id);
        if (!hasEmpty) {
            const hasCapacity = forceExpandIfFull || (this.getCurrentWeight() < this.getMaxCarryCapacity() - 1e-6);
            if (hasCapacity) {
                for (let i = 0; i < expandBatch; i++) bag.push(null);
            }
        }
    }

    /**
     * Thu gọn an toàn các hàng trống thừa ở CUỐI inventory (giữ lại ít nhất minSlots
     * và keepTrailingEmptyRows hàng trống đệm). KHÔNG làm thay đổi thứ tự hay vị trí bất kỳ vật phẩm nào.
     */
    trimExcessTrailingRows() {
        if (!this.player || !Array.isArray(this.player.inventory)) return;
        const { columns, minSlots, keepTrailingEmptyRows } = this._getLayoutCfg();
        const bag = this.player.inventory;

        let lastOccupied = -1;
        for (let i = bag.length - 1; i >= 0; i--) {
            if (bag[i] && bag[i].id) {
                lastOccupied = i;
                break;
            }
        }

        const occupiedRows = lastOccupied >= 0 ? Math.floor(lastOccupied / columns) + 1 : 0;
        const targetRows = Math.max(Math.ceil(minSlots / columns), occupiedRows + keepTrailingEmptyRows);
        const targetLen = targetRows * columns;

        if (bag.length > targetLen) {
            bag.length = targetLen;
        }
    }

    addItem(itemId, count = 1, opts = null) {
        const itemDef = ITEMS[itemId];
        if (!itemDef || count <= 0) return 0;
        const maxStack = itemDef.maxStack || 64;

        let rejected = 0;
        let toAdd = count;
        if (!opts || !opts.ignoreWeight) {
            const fit = this.canAddWeight(itemId, count);
            toAdd = fit.maxFit;
            rejected = count - toAdd;
            if (toAdd <= 0) return count;
        }

        this.ensureBagExpansion(true);

        // 1. Gộp vào stack sẵn có trên Hotbar
        for (let i = 0; i < 8; i++) {
            const slot = this.player.hotbar[i];
            if (slot && slot.id === itemId && slot.count < maxStack) {
                const add = Math.min(toAdd, maxStack - slot.count);
                slot.count += add;
                toAdd -= add;
                if (toAdd <= 0) {
                    this.ensureBagExpansion(false);
                    return rejected;
                }
            }
        }

        // 2. Gộp vào stack sẵn có trong Túi (không giới hạn số ô)
        for (let i = 0; i < this.player.inventory.length; i++) {
            const slot = this.player.inventory[i];
            if (slot && slot.id === itemId && slot.count < maxStack) {
                const add = Math.min(toAdd, maxStack - slot.count);
                slot.count += add;
                toAdd -= add;
                if (toAdd <= 0) {
                    this.ensureBagExpansion(false);
                    return rejected;
                }
            }
        }

        // 3. Đặt vào ô trống trên Hotbar
        for (let i = 0; i < 8; i++) {
            if (!this.player.hotbar[i]) {
                const add = Math.min(toAdd, maxStack);
                this.player.hotbar[i] = { id: itemId, count: add };
                toAdd -= add;
                if (toAdd <= 0) {
                    this.ensureBagExpansion(false);
                    return rejected;
                }
            }
        }

        // 4. Đặt vào ô trống trong Túi; nếu hết ô trống, tự động mở rộng thêm 1 hàng (expandBatch)
        const { expandBatch } = this._getLayoutCfg();
        while (toAdd > 0) {
            let placed = false;
            for (let i = 0; i < this.player.inventory.length; i++) {
                if (!this.player.inventory[i]) {
                    const add = Math.min(toAdd, maxStack);
                    this.player.inventory[i] = { id: itemId, count: add };
                    toAdd -= add;
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                const startIdx = this.player.inventory.length;
                for (let j = 0; j < expandBatch; j++) this.player.inventory.push(null);
                const add = Math.min(toAdd, maxStack);
                this.player.inventory[startIdx] = { id: itemId, count: add };
                toAdd -= add;
            }
        }

        // Mở rộng thêm 1 hàng trống sẵn nếu vừa lấp đầy ô cuối nhưng vẫn còn sức chịu tải
        this.ensureBagExpansion(false);
        return rejected;
    }

    getItemCount(itemId) {
        let total = 0;
        for (const slot of this.player.hotbar) {
            if (slot && slot.id === itemId) total += slot.count;
        }
        for (const slot of this.player.inventory) {
            if (slot && slot.id === itemId) total += slot.count;
        }
        return total;
    }

    removeItem(itemId, count = 1) {
        if (this.getItemCount(itemId) < count) return false;

        let needed = count;
        for (let i = 0; i < this.player.inventory.length; i++) {
            const slot = this.player.inventory[i];
            if (slot && slot.id === itemId) {
                const rem = Math.min(needed, slot.count);
                slot.count -= rem;
                needed -= rem;
                if (slot.count <= 0) this.player.inventory[i] = null;
                if (needed <= 0) {
                    // Giữ nguyên ô trống tại chỗ để tránh nhảy giao diện; chỉ thu gọn hàng trống thừa ở cuối
                    this.trimExcessTrailingRows();
                    return true;
                }
            }
        }

        for (let i = 0; i < 8; i++) {
            const slot = this.player.hotbar[i];
            if (slot && slot.id === itemId) {
                const rem = Math.min(needed, slot.count);
                slot.count -= rem;
                needed -= rem;
                if (slot.count <= 0) this.player.hotbar[i] = null;
                if (needed <= 0) {
                    this.trimExcessTrailingRows();
                    return true;
                }
            }
        }

        this.trimExcessTrailingRows();
        return true;
    }

    canCraft(recipe) {
        for (const input of recipe.inputs) {
            if (this.getItemCount(input.id) < input.count) return false;
        }
        return true;
    }

    craft(recipe) {
        if (!this.canCraft(recipe)) return false;
        for (const input of recipe.inputs) {
            this.removeItem(input.id, input.count);
        }
        this.addItem(recipe.output.id, recipe.output.count);
        soundEngine.playCraft();
        return true;
    }
}

window.InventoryManager = InventoryManager;
