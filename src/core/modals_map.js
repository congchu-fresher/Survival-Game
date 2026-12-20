/**
 * Island Adventure - World Map Radar & Chest Container Modal Logic (Game mixin)
 */

extendClass(Game, class {
    toggleWorldMap() {
        if (!this.worldMapModal) return;
        if (this.worldMapModal.style.display === 'flex') {
            this.worldMapModal.style.display = 'none';
        } else {
            this.worldMapModal.style.display = 'flex';
            this.renderFullWorldMap();
        }
    }

    renderFullWorldMap() {
        const mapCanvas = document.getElementById('fullMapCanvas');
        if (!mapCanvas) return;
        const ctx = mapCanvas.getContext('2d');
        const mw = mapCanvas.width;
        const mh = mapCanvas.height;

        const pTileX = Math.floor(this.player.x / TILE_SIZE);
        const pTileY = Math.floor(this.player.y / TILE_SIZE);

        ctx.fillStyle = '#152538';
        ctx.fillRect(0, 0, mw, mh);

        const imgData = ctx.createImageData(mw, mh);
        const data = imgData.data;

        for (let y = 0; y < mh; y++) {
            for (let x = 0; x < mw; x++) {
                const wx = pTileX - Math.floor(mw / 2) + x;
                const wy = pTileY - Math.floor(mh / 2) + y;
                const elev = this.world.generator.getElevation(wx, wy);

                let r = 20, g = 50, b = 110;
                if (elev > 0.75) { r = 130; g = 125; b = 120; }
                else if (elev > 0.45) { r = 30; g = 105; b = 40; }
                else if (elev > 0.1) { r = 60; g = 145; b = 50; }
                else if (elev > -0.05) { r = 210; g = 190; b = 120; }

                const idx = (y * mw + x) * 4;
                data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(mw / 2, mh / 2, 4, 0, Math.PI * 2);
        ctx.fill();

        const bossScrX = mw / 2 + (180 - pTileX);
        const bossScrY = mh / 2 + (180 - pTileY);
        if (bossScrX >= 0 && bossScrX < mw && bossScrY >= 0 && bossScrY < mh) {
            ctx.font = '16px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('👑', bossScrX, bossScrY);
        }
    }

    renderCraftingUI() {
        const recipeList = document.getElementById('recipeList');
        if (!recipeList) return;
        recipeList.innerHTML = '';

        const activeCat = this.inventoryManager.activeCategory;
        const filtered = activeCat === 'All'
            ? RECIPES
            : RECIPES.filter(r => r.category === activeCat);

        filtered.forEach(recipe => {
            const canMake = this.inventoryManager.canCraft(recipe);
            const div = document.createElement('div');
            div.className = `recipe-item ${canMake ? 'can-craft' : 'cannot-craft'}`;

            const outDef = ITEMS[recipe.output.id];
            const matList = recipe.inputs.map(i => {
                const itemDef = ITEMS[i.id];
                const has = this.inventoryManager.getItemCount(i.id);
                const color = has >= i.count ? '#44ff44' : '#ff5555';
                return `<span style="color:${color}">${itemDef.name} (${has}/${i.count})</span>`;
            }).join(', ');

            div.innerHTML = `
                <div class="recipe-icon">${getItemIconHTML(outDef)}</div>
                <div class="recipe-info">
                    <div class="recipe-name">${recipe.name}</div>
                    <div class="recipe-mats">${matList}</div>
                </div>
                <button class="btn-craft" ${canMake ? '' : 'disabled'}>Craft</button>
            `;

            const btn = div.querySelector('.btn-craft');
            btn.onclick = () => {
                if (this.inventoryManager.craft(recipe)) this.renderCraftingUI();
            };

            recipeList.appendChild(div);
        });

        this.renderBackpackGrid();
        this.renderModalHotbarGrid();
    }

    getSlotItem(container, index) {
        if (container === 'hotbar') return this.player.hotbar[index];
        if (container === 'backpack') return this.player.inventory[index];
        if (container === 'chest' && this.inventoryManager.activeChest) {
            return this.inventoryManager.activeChest.chestItems[index];
        }
        return null;
    }

    setSlotItem(container, index, item) {
        if (container === 'hotbar') this.player.hotbar[index] = item;
        else if (container === 'backpack') this.player.inventory[index] = item;
        else if (container === 'chest' && this.inventoryManager.activeChest) {
            this.inventoryManager.activeChest.chestItems[index] = item;
        }
    }

    handleSlotClick(container, index, e) {
        const item = this.getSlotItem(container, index);

        if (e && e.shiftKey && item) {
            if (container === 'hotbar') {
                const emptyIdx = this.player.inventory.findIndex(s => s === null);
                if (emptyIdx !== -1) {
                    this.player.inventory[emptyIdx] = item;
                    this.player.hotbar[index] = null;
                    soundEngine.playPickup();
                    this.refreshModalGrids();
                    return;
                }
            } else if (container === 'backpack') {
                if (this.inventoryManager.activeChest) {
                    const chestItems = this.inventoryManager.activeChest.chestItems;
                    const emptyIdx = chestItems.findIndex(s => s === null);
                    if (emptyIdx !== -1) {
                        chestItems[emptyIdx] = item;
                        this.player.inventory[index] = null;
                        soundEngine.playPickup();
                        this.refreshModalGrids();
                        return;
                    }
                } else {
                    const emptyIdx = this.player.hotbar.findIndex(s => s === null);
                    if (emptyIdx !== -1) {
                        this.player.hotbar[emptyIdx] = item;
                        this.player.inventory[index] = null;
                        soundEngine.playPickup();
                        this.refreshModalGrids();
                        return;
                    }
                }
            } else if (container === 'chest') {
                const leftover = this.inventoryManager.addItem(item.id, item.count);
                if (leftover === 0) this.setSlotItem('chest', index, null);
                else item.count = leftover;
                soundEngine.playPickup();
                this.refreshModalGrids();
                return;
            }
        }

        if (!this.selectedModalSlot) {
            if (item) {
                this.selectedModalSlot = { container, index };
                soundEngine.playPickup();
            }
        } else {
            const prev = this.selectedModalSlot;
            if (prev.container === container && prev.index === index) {
                this.selectedModalSlot = null;
            } else {
                const prevItem = this.getSlotItem(prev.container, prev.index);
                if (item && prevItem && item.id === prevItem.id) {
                    const maxStack = ITEMS[item.id]?.maxStack || 64;
                    const canAdd = maxStack - item.count;
                    if (canAdd > 0) {
                        const transfer = Math.min(canAdd, prevItem.count);
                        item.count += transfer;
                        prevItem.count -= transfer;
                        if (prevItem.count <= 0) this.setSlotItem(prev.container, prev.index, null);
                    } else {
                        this.setSlotItem(prev.container, prev.index, item);
                        this.setSlotItem(container, index, prevItem);
                    }
                } else {
                    this.setSlotItem(prev.container, prev.index, item);
                    this.setSlotItem(container, index, prevItem);
                }
                soundEngine.playPickup();
                this.selectedModalSlot = null;
            }
        }

        this.refreshModalGrids();
    }

    createSlotElement(container, index, item, keyHint = null) {
        const div = document.createElement('div');
        div.className = 'slot';
        if (this.selectedModalSlot && this.selectedModalSlot.container === container && this.selectedModalSlot.index === index) {
            div.classList.add('selected-slot');
        }

        if (item) {
            const itemDef = ITEMS[item.id];
            const iconEl = createItemIconElement(itemDef, 'slot-icon');
            if (iconEl) div.appendChild(iconEl);

            if (item.count > 1) {
                const countDiv = document.createElement('div');
                countDiv.className = 'slot-count';
                countDiv.textContent = item.count;
                div.appendChild(countDiv);
            }

            div.title = itemDef ? `${itemDef.name} (${item.count})\n${itemDef.description}\n[Click 2 ô để hoán đổi | Shift+Click để chuyển nhanh]` : '';
        } else {
            div.title = '[Ô trống - Bấm ô khác rồi bấm vào đây để chuyển đồ sang]';
        }

        div.onclick = (e) => this.handleSlotClick(container, index, e);
        return div;
    }

    dropSelectedItemFromModal() {
        let container = 'hotbar';
        let index = this.player.selectedSlot;

        if (this.selectedModalSlot) {
            container = this.selectedModalSlot.container;
            index = this.selectedModalSlot.index;
        }

        const item = this.getSlotItem(container, index);
        if (item && item.count > 0) {
            const throwVx = this.player.facing * 75 + (Math.random() - 0.5) * 20;
            const throwVy = -35 + (Math.random() - 0.5) * 20;

            this.world.dropItem(
                this.player.x + this.player.facing * 18,
                this.player.y,
                item.id,
                1,
                1.8,
                throwVx,
                throwVy
            );

            item.count -= 1;
            if (item.count <= 0) {
                this.setSlotItem(container, index, null);
                this.selectedModalSlot = null;
            }
            soundEngine.playPickup();
            this.addFloatingText(this.player.x, this.player.y - 20, `Vứt 1 ${ITEMS[item.id] ? ITEMS[item.id].name : item.id}`, '#ffcc66');
            this.refreshModalGrids();
        }
    }

    renderBackpackGrid() {
        const grid = document.getElementById('backpackGrid');
        if (!grid) return;
        grid.innerHTML = '';
        for (let i = 0; i < 16; i++) {
            grid.appendChild(this.createSlotElement('backpack', i, this.player.inventory[i]));
        }
    }

    renderModalHotbarGrid() {
        const grid = document.getElementById('modalHotbarGrid');
        if (!grid) return;
        grid.innerHTML = '';
        for (let i = 0; i < 8; i++) {
            grid.appendChild(this.createSlotElement('hotbar', i, this.player.hotbar[i], i + 1));
        }
    }

    renderChestUI() {
        if (!this.inventoryManager.activeChest) return;
        if (this.chestModal) this.chestModal.style.display = 'flex';

        const chestContainer = document.getElementById('chestSlots');
        if (chestContainer) {
            chestContainer.innerHTML = '';
            const items = this.inventoryManager.activeChest.chestItems || [];
            for (let i = 0; i < 16; i++) {
                chestContainer.appendChild(this.createSlotElement('chest', i, items[i]));
            }
        }

        const bpContainer = document.getElementById('chestBackpackGrid');
        if (bpContainer) {
            bpContainer.innerHTML = '';
            for (let i = 0; i < 16; i++) {
                bpContainer.appendChild(this.createSlotElement('backpack', i, this.player.inventory[i]));
            }
        }

        const hbContainer = document.getElementById('chestHotbarGrid');
        if (hbContainer) {
            hbContainer.innerHTML = '';
            for (let i = 0; i < 8; i++) {
                hbContainer.appendChild(this.createSlotElement('hotbar', i, this.player.hotbar[i], i + 1));
            }
        }
    }

    closeChestModal() {
        if (this.chestModal) this.chestModal.style.display = 'none';
        this.selectedModalSlot = null;
        this.inventoryManager.activeChest = null;
    }

    refreshModalGrids() {
        this.renderBackpackGrid();
        this.renderModalHotbarGrid();
        if (this.inventoryManager.activeChest) this.renderChestUI();
    }
});
