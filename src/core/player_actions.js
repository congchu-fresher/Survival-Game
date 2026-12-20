/**
 * Island Adventure - Hover Targeting, Action Click, Consumables, Chest/Campfire Interaction & Pickups (Game mixin)
 */

extendClass(Game, class {
    /**
     * Tính ô đang được trỏ tới: trạng thái, yêu cầu dụng cụ/cấp khai thác,
     * đồng thời xác định xem con trỏ có đang trỏ vào Đá lớn trong tầm với hay không.
     */
    updateHoverTarget() {
        if (!this.player || !this.world || typeof TILE_SIZE === 'undefined') return;

        // Cập nhật lại tọa độ worldX/worldY khi camera di chuyển/xoay kể cả lúc chuột đứng yên
        if (this.mouse.moved) {
            if (this.renderer && this.renderer.screenToWorldElevated) {
                const wp = this.renderer.screenToWorldElevated(this.mouse.x, this.mouse.y, this.world, this.player);
                this.mouse.worldX = wp.x;
                this.mouse.worldY = wp.y;
            } else if (this.renderer && this.renderer.screenToWorld) {
                const wp = this.renderer.screenToWorld(this.mouse.x, this.mouse.y);
                this.mouse.worldX = wp.x;
                this.mouse.worldY = wp.y;
            } else {
                const screenCenterX = this.canvas.width / 2;
                const screenCenterY = this.canvas.height / 2;
                this.mouse.worldX = (this.mouse.x - screenCenterX) / this.renderer.scale + this.renderer.camX;
                this.mouse.worldY = (this.mouse.y - screenCenterY) / this.renderer.scale + this.renderer.camY;
            }
        }

        const tx = Math.floor(this.mouse.worldX / TILE_SIZE);
        const ty = Math.floor(this.mouse.worldY / TILE_SIZE);

        // Kiểm tra vật phẩm đặt/rơi dưới đất dưới con trỏ chuột
        let hoveredDrop = null;
        if (this.world && Array.isArray(this.world.droppedItems)) {
            for (let i = this.world.droppedItems.length - 1; i >= 0; i--) {
                const drop = this.world.droppedItems[i];
                if (!drop || (drop.count || 0) < 1) continue;
                if (Math.hypot(this.mouse.worldX - drop.x, this.mouse.worldY - drop.y) <= 12) {
                    hoveredDrop = drop;
                    break;
                }
            }
        }

        // Tìm vật thể theo ĐIỂM chuột (sprite cây/bụi/đá tràn ra ngoài ô đăng ký)
        const obj = hoveredDrop ? null : (this.world.getObjectAtPoint
            ? this.world.getObjectAtPoint(this.mouse.worldX, this.mouse.worldY)
            : (this.world.getObjectAt ? this.world.getObjectAt(tx, ty) : null));
        // Nếu không trỏ vào vật rơi/vật thể, kiểm tra dây leo tự nhiên mọc trên các mặt vách núi
        const viewQuad = (this.renderer && this.renderer.getViewBasis) ? this.renderer.getViewBasis().quad : 0;
        const frontFaceBit = [1, 2, 4, 8][viewQuad] || 1;
        const hoveredVine = (!hoveredDrop && !obj && this.world && typeof this.world.getVineSourceAt === 'function')
            ? this.world.getVineSourceAt(tx, ty, frontFaceBit)
            : null;

        let stats = { gatherTier: 0, toolType: null, itemDef: null };
        if (this.player.getEquippedWeaponStats) {
            stats = this.player.getEquippedWeaponStats() || stats;
        }
        const gatherTier = stats.gatherTier || 0;

        // Vùng bao: theo vật phẩm rơi/đặt, hoặc vật thể, hoặc ô
        const box = hoveredDrop
            ? { x: hoveredDrop.x - 8, y: hoveredDrop.y - 8, w: 16, h: 16 }
            : ((obj && this.world.getObjectBox)
                ? this.world.getObjectBox(obj)
                : { x: tx * TILE_SIZE, y: ty * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE });

        // Khoảng cách từ chân người chơi tới điểm gần nhất trên vùng bao + kiểm tra cùng độ cao z
        const playerZ = (this.player.getElevationZ)
            ? this.player.getElevationZ(this.world)
            : (this.world.getTileZ ? Math.max(1, this.world.getTileZ(Math.floor(this.player.x / TILE_SIZE), Math.floor((this.player.y + 8) / TILE_SIZE))) : 1);
        const targetTileX = hoveredDrop ? Math.floor(hoveredDrop.x / TILE_SIZE) : (obj ? obj.wx : tx);
        const targetTileY = hoveredDrop ? Math.floor(hoveredDrop.y / TILE_SIZE) : (obj ? obj.wy : ty);
        const targetZ = this.world.getTileZ
            ? Math.max(1, this.world.getTileZ(targetTileX, targetTileY))
            : 1;
        const sameElevation = (targetZ === playerZ);

        const nearestX = Math.max(box.x, Math.min(this.player.x, box.x + box.w));
        const nearestY = Math.max(box.y, Math.min(this.player.y + 8, box.y + box.h));
        const dist = Math.hypot(this.player.x - nearestX, (this.player.y + 8) - nearestY);
        let inRange = sameElevation && dist <= (hoveredDrop ? 28 : 24);
        if (hoveredVine) {
            const vineSrcZ = this.world.getTileZ ? Math.max(1, this.world.getTileZ(hoveredVine.wx, hoveredVine.wy)) : 2;
            const minVx = Math.min(hoveredVine.wx, hoveredVine.wx + hoveredVine.dx * 3) * TILE_SIZE;
            const maxVx = (Math.max(hoveredVine.wx, hoveredVine.wx + hoveredVine.dx * 3) + 1) * TILE_SIZE;
            const minVy = Math.min(hoveredVine.wy, hoveredVine.wy + hoveredVine.dy * 3) * TILE_SIZE;
            const maxVy = (Math.max(hoveredVine.wy, hoveredVine.wy + hoveredVine.dy * 3) + 1) * TILE_SIZE;
            const vineNearX = Math.max(minVx, Math.min(this.player.x, maxVx));
            const vineNearY = Math.max(minVy, Math.min(this.player.y + 8, maxVy));
            const vineDist = Math.hypot(this.player.x - vineNearX, (this.player.y + 8) - vineNearY);
            inRange = (playerZ <= vineSrcZ) && vineDist <= 30;
        }

        let state = 'none';
        let requiredTool = null;
        let minTier = 0;
        let label = '';
        let warning = false;
        let canHarvest = false;

        if (hoveredDrop) {
            state = 'pickup';
            canHarvest = true;
            const dDef = (typeof ITEMS !== 'undefined') ? ITEMS[hoveredDrop.id] : null;
            label = dDef ? `Nhặt ${dDef.name}` : 'Nhặt vật phẩm';
        } else if (hoveredVine) {
            const canCutVine = Boolean(
                stats.toolType === 'axe'
                || (stats.itemDef && (stats.itemDef.id === 'sharp_stone' || stats.itemDef.id === 'stone_knife' || stats.itemDef.type === ITEM_TYPES.WEAPON))
            );
            if (hoveredVine.harvestedCount > 0) {
                state = 'blocked';
                label = `Đang mọc lại (${Math.ceil(hoveredVine.regrowthTimer || 0)}s)`;
            } else if (canCutVine) {
                state = 'gather';
                canHarvest = true;
                label = 'Cắt đốt dây leo';
            } else {
                state = 'blocked';
                requiredTool = 'axe';
                label = 'Cần công cụ cắt';
            }
        } else if (obj) {
            const req = (typeof GATHER_REQUIREMENTS !== 'undefined' && GATHER_REQUIREMENTS[obj.type])
                || { requiredTool: null, minTier: 0, handHarvestable: true };
            requiredTool = req.requiredTool;
            minTier = req.minTier || 0;

            if (obj.type === 'berry_bush') {
                const bState = (typeof SurvivalRealism !== 'undefined')
                    ? SurvivalRealism.getBerryBushState(this.world, obj.wx, obj.wy)
                    : 'Ripe';
                if (bState === 'Ripe') {
                    state = 'interact';
                    canHarvest = true;
                    label = 'Có thể thu hoạch';
                } else {
                    state = 'blocked';
                    label = 'Quả chưa mọc lại';
                }
            } else if (obj.type === 'chest' || obj.type === 'campfire' || obj.type === 'drying_rack' || obj.type === 'tree_stump' || obj.type === 'shelter' || obj.type === 'bed') {
                state = 'interact';
                if (obj.type === 'chest') label = 'Mở rương [F]';
                else if (obj.type === 'campfire') label = obj.lit ? 'Bếp lửa [F]' : 'Nhóm lửa [F]';
                else if (obj.type === 'drying_rack') label = 'Giàn phơi [F]';
                else if (obj.type === 'shelter') label = 'Nơi trú ẩn [F]';
                else if (obj.type === 'bed') label = 'Ngủ / Nghỉ ngơi [F]';
                else label = 'Sơ chế gỗ [F]';
            } else if (requiredTool && stats.toolType !== requiredTool) {
                state = 'blocked';
                label = requiredTool === 'axe' ? 'Cần rìu' : 'Cần cuốc';
            } else if (gatherTier < minTier) {
                state = 'blocked';
                label = `Cần cấp ${minTier}`;
            } else {
                state = 'gather';
                canHarvest = !requiredTool
                    || (stats.toolType === requiredTool && gatherTier >= minTier);
                if (requiredTool === 'pickaxe') label = 'Khai thác';
                else if (requiredTool === 'axe') label = 'Đốn cây';
                else label = 'Thu hoạch';
            }
        }

        this.hover = {
            tx: targetTileX, ty: targetTileY, obj, droppedItem: hoveredDrop, vine: hoveredVine, state, requiredTool, minTier, label, warning,
            canHarvest,
            dist, inRange, box,
            cx: box.x + box.w / 2, cy: box.y + box.h / 2
        };

        // Cập nhật Đá lớn đang được trỏ chuột và nằm trong khoảng cách tương tác
        if (obj && this.isBigRockObject(obj) && inRange) {
            this.hoveredBigRock = obj;
        } else {
            this.hoveredBigRock = null;
        }
    }

    /**
     * Phím F thống nhất:
     *   1. Tương tác với vật thể / tile đang được trỏ bằng chuột (vùng xây, đập đá sắc, đá lớn, rương, bếp, giàn phơi, gốc cây, nơi trú ẩn, bụi quả, giường).
     *   2. Nếu không tương tác vật thể -> dùng chức năng của vật phẩm đang chọn trên Hotbar (ăn/uống, mặc áo, dùng thuốc, đặt công trình/sàn tại tile đang trỏ, ném vật đang bê).
     *   3. Dự phòng: tương tác vật thể gần nhất quanh nhân vật.
     */
    handleUseOrInteractKey() {
        if (!this.player || this.player.state === 'dead') return;

        // 1a. Vùng chọn xây dựng (AreaBuild)
        const zone = (typeof AreaBuild !== 'undefined') ? AreaBuild.getInteractableZone(this) : null;
        if (zone && typeof AreaBuildUI !== 'undefined') {
            this.uiPack?.closeModal();
            AreaBuildUI.open(zone, this);
            return;
        }

        // 1b. Đập đá sắc (cầm đá + trỏ vào viên đá đặt trên đất)
        if (this.tryOpenSharpStoneAtMouse && this.tryOpenSharpStoneAtMouse()) {
            return;
        }

        // 1c. Đá lớn (Knapping)
        if (typeof RockCraftingUI !== 'undefined' && this.hoveredBigRock) {
            this.uiPack?.closeModal();
            RockCraftingUI.open(this.hoveredBigRock, this);
            return;
        }

        // 1d. Vật thể tương tác đang trỏ bằng chuột trong tầm với
        if (this.hover && this.hover.obj && this.hover.inRange) {
            const t = this.hover.obj.type;
            if (t === 'chest' || t === 'campfire' || t === 'drying_rack' || t === 'tree_stump'
                || t === 'shelter' || t === 'berry_bush' || t === 'bed') {
                this.interactWithObject(this.hover.obj);
                return;
            }
        }

        // 2. Dùng chức năng của vật phẩm đang chọn trên thanh Hotbar
        if (this.useHeldHotbarItem()) {
            return;
        }

        // 3. Dự phòng: tương tác công trình/vật thể gần nhân vật
        this.handleInteraction();
    }

    /** Kích hoạt chức năng của vật phẩm đang được chọn trên thanh Hotbar (phím F). */
    useHeldHotbarItem() {
        if (!this.player || this.player.state === 'dead') return false;

        if (this.player.liftedObject) {
            this.player.throwLifted(this);
            return true;
        }

        const item = this.player.getSelectedItem();
        const itemDef = (item && ITEMS[item.id]) ? ITEMS[item.id] : null;
        if (!item || !itemDef) return false;

        if (itemDef.type === ITEM_TYPES.CLOTHING) {
            this.player.equipClothingFromSlot?.(this.player.selectedSlot, this);
            return true;
        }

        if (itemDef.type === ITEM_TYPES.CONSUMABLE) {
            if (item.id === 'bomb') {
                if (this.player.isItemOnCooldown('bomb')) return true;
                this.player.startItemCooldown('bomb', ITEMS.bomb.cooldown || 0.65);
                item.count--;
                if (item.count <= 0) this.player.hotbar[this.player.selectedSlot] = null;
                this.player.liftedObject = 'bomb';
                this.player.throwLifted(this);
                return true;
            }
            if (this.player.isItemOnCooldown(item.id)) return true;
            this.consumeItem(item);
            return true;
        }

        if (itemDef.type === ITEM_TYPES.PLACEABLE) {
            if (this.player.isItemOnCooldown(item.id)) return true;
            const placeRange = itemDef.range || 80;
            const targetTileX = Math.floor(this.mouse.worldX / TILE_SIZE);
            const targetTileY = Math.floor(this.mouse.worldY / TILE_SIZE);
            const dist = Math.hypot(this.player.x - (targetTileX * TILE_SIZE + 8), this.player.y - (targetTileY * TILE_SIZE + 8));

            if (dist <= placeRange) {
                const pTileX = Math.floor(this.player.x / TILE_SIZE);
                const pTileY = Math.floor(this.player.y / TILE_SIZE);

                if (itemDef.solid && targetTileX === pTileX && targetTileY === pTileY) {
                    this.addFloatingText(this.player.x, this.player.y - 18, 'Blocked!', '#ff9999');
                    return true;
                }

                const placed = this.world.placeTile(targetTileX, targetTileY, itemDef);
                if (placed) {
                    this.player.startItemCooldown(item.id, itemDef.cooldown || 0.18);
                    this.player.triggerSlashVisual?.(this.renderer, 0.16, 24, this.player.aimAngle);
                    soundEngine.playChop();
                    item.count--;
                    if (item.count <= 0) this.player.hotbar[this.player.selectedSlot] = null;
                    this.addFloatingText(targetTileX * TILE_SIZE + 8, targetTileY * TILE_SIZE, 'Placed!', '#88ff88');
                    this.uiPack?.renderHotbar?.(this);
                    return true;
                }
            }
            return true;
        }

        return false;
    }

    handleActionClick(opts) {
        if (!this.player || this.player.state === 'dead') return;
        if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) return;

        this.player.isAiming = true;
        this.player.updateLookAtMouse(this.mouse, this.renderer?.camAngle || 0);

        // Chuột trái: chỉ dùng để tấn công / chặt cây / đào đá
        this.player.attack(this);
        if (!this.mouse.left && !this.mouse.right) {
            this.player.isAiming = false;
        }
    }

    consumeItem(item) {
        const def = ITEMS[item.id];
        let consumed = false;

        if (def.healHp && this.player.hp < this.player.maxHp) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + def.healHp);
            this.addFloatingText(this.player.x, this.player.y - 20, `+${def.healHp} HP`, '#44ff44');
            consumed = true;
        }
        if (def.healHunger && this.player.hunger < this.player.maxHunger) {
            this.player.hunger = Math.min(this.player.maxHunger, this.player.hunger + def.healHunger);
            this.addFloatingText(this.player.x, this.player.y - 20, `+${def.healHunger} Hunger`, '#ffaa33');
            consumed = true;
        }
        if (def.healStamina) {
            this.player.stamina = this.player.maxStamina;
            this.addFloatingText(this.player.x, this.player.y - 20, `Stamina Max!`, '#33ccff');
            consumed = true;
        }
        if (def.healThirst && this.healthSystem && this.healthSystem.thirst < this.healthSystem.maxThirst) {
            this.addFloatingText(this.player.x, this.player.y - 20, `+${def.healThirst} Nước`, '#38bdf8');
            consumed = true;
        }
        if (def.medical) {
            consumed = true;
        }

        if (consumed) {
            if (this.healthSystem && this.healthSystem.onConsumeItem) {
                this.healthSystem.onConsumeItem(item, def, this);
            }
            soundEngine.playPickup();
            item.count--;
            if (item.count <= 0) this.player.hotbar[this.player.selectedSlot] = null;
        }
    }

    dropHeldItem(countToDrop = 1) {
        const item = this.player.getSelectedItem();
        if (item && item.count > 0) {
            const dropCount = Math.min(countToDrop, item.count);
            const throwVx = this.player.facing * 80 + (Math.random() - 0.5) * 20;
            const throwVy = -35 + (Math.random() - 0.5) * 20;
            const extra = (dropCount === 1 && typeof item.durability === 'number') ? { durability: item.durability } : null;

            this.world.dropItem(
                this.player.x + this.player.facing * 18,
                this.player.y,
                item.id,
                dropCount,
                1.8,
                throwVx,
                throwVy,
                extra
            );

            item.count -= dropCount;
            if (item.count <= 0) this.player.hotbar[this.player.selectedSlot] = null;
            soundEngine.playPickup();
            this.addFloatingText(this.player.x, this.player.y - 20, `Vứt ${ITEMS[item.id] ? ITEMS[item.id].name : item.id}`, '#ffcc66');
            this.uiPack?.renderHotbar(this);
            this.refreshModalGrids();
        }
    }

    /** Chủ động đặt 1 vật phẩm đang cầm xuống đúng vị trí con trỏ (hoặc trước mặt nếu dùng phím R). */
    tryPlaceHeldItemAtMouse(allowFrontFallback = false) {
        if (!this.player || this.player.state === 'dead' || !this.world) return false;
        const item = this.player.getSelectedItem ? this.player.getSelectedItem() : null;
        if (!item || !item.id || (item.count || 0) < 1) return false;

        const def = (typeof ITEMS !== 'undefined') ? ITEMS[item.id] : null;
        // Không giành chuột phải của khiên khi đang giơ khiên (trừ khi nhấn phím R chủ động)
        if (!allowFrontFallback && def && def.type === ITEM_TYPES.SHIELD) return false;

        const playerZ = this.player.getElevationZ
            ? this.player.getElevationZ(this.world)
            : (this.world.getTileZ ? Math.max(1, this.world.getTileZ(Math.floor(this.player.x / TILE_SIZE), Math.floor((this.player.y + 8) / TILE_SIZE))) : 1);

        let targetX = this.mouse && Number.isFinite(this.mouse.worldX) ? this.mouse.worldX : (this.player.x + Math.cos(this.player.aimAngle || 0) * 16);
        let targetY = this.mouse && Number.isFinite(this.mouse.worldY) ? this.mouse.worldY : (this.player.y + 8 + Math.sin(this.player.aimAngle || 0) * 16);

        let dist = Math.hypot(this.player.x - targetX, (this.player.y + 8) - targetY);
        if (dist > 34) {
            if (allowFrontFallback) {
                const ang = typeof this.player.aimAngle === 'number' ? this.player.aimAngle : 0;
                targetX = this.player.x + Math.cos(ang) * 16;
                targetY = this.player.y + 8 + Math.sin(ang) * 16;
                dist = 16;
            } else {
                return false;
            }
        }

        const tx = Math.floor(targetX / TILE_SIZE);
        const ty = Math.floor(targetY / TILE_SIZE);
        const targetZ = this.world.getTileZ ? Math.max(1, this.world.getTileZ(tx, ty)) : 1;
        if (targetZ !== playerZ) return false;

        // Không đặt xuống nước sâu hoặc ô có vật cản cứng
        const tileId = this.world.peekTileIdAt ? this.world.peekTileIdAt(tx, ty) : 0;
        if (this.world.isWaterTileId && this.world.isWaterTileId(tileId)) return false;
        const blockObj = this.world.getObjectAt ? this.world.getObjectAt(tx, ty) : null;
        if (blockObj && blockObj.solid) return false;

        const opts = { placed: true };
        if (typeof item.durability === 'number') opts.durability = item.durability;

        this.world.dropItem(targetX, targetY, item.id, 1, 0.2, 0, 0, opts);

        item.count -= 1;
        if (item.count <= 0) this.player.hotbar[this.player.selectedSlot] = null;

        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        if (this.player.triggerPickupAnim) this.player.triggerPickupAnim(0.25);
        this.addFloatingText(targetX, targetY - 12, `Đặt ${def ? def.name : item.id}`, '#ffeaa7', 11);
        this.uiPack?.renderHotbar(this);
        this.refreshModalGrids?.();
        return true;
    }

    /** Tương tác với một vật thể bất kỳ (rương / bếp / đồ nhấc được). */
    interactWithObject(obj) {
        if (!obj) return false;

        if (obj.type === 'chest') {
            soundEngine.playChest();
            if (obj.locked) {
                if (this.inventoryManager.getItemCount('key') > 0) {
                    this.inventoryManager.removeItem('key', 1);
                    obj.locked = false;
                    this.addFloatingText(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE, 'UNLOCKED!', '#ffdd00');
                } else {
                    this.addFloatingText(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE, 'Needs Key!', '#ff4444');
                    return true;
                }
            }
            obj.opened = true;
            if (!obj.chestItems) {
                obj.chestItems = new Array(16).fill(null);
                if (obj.loot) {
                    obj.loot.forEach((l, idx) => {
                        if (idx < 16) obj.chestItems[idx] = { id: l.id, count: l.count };
                    });
                    obj.loot = null;
                }
            }
            this.inventoryManager.openChest(obj);
            this.renderChestUI();
            return true;
        }

        if (obj.type === 'campfire') {
            if (typeof SurvivalStationsUI !== 'undefined') {
                if (obj.lit === true) SurvivalStationsUI.openLitCampfire(obj, this);
                else SurvivalStationsUI.openFireIgnition(obj, this);
                return true;
            }
            if (this.inventoryManager.getItemCount('raw_meat') > 0) {
                this.inventoryManager.removeItem('raw_meat', 1);
                this.inventoryManager.addItem('cooked_meat', 1);
                soundEngine.playCraft();
                this.addFloatingText(this.player.x, this.player.y - 20, 'COOKED MEAT!', '#ffaa44');
            } else {
                this.addFloatingText(this.player.x, this.player.y - 20, 'Warm Campfire', '#ffff66');
            }
            return true;
        }

        if (obj.type === 'drying_rack') {
            if (typeof SurvivalStationsUI !== 'undefined') {
                SurvivalStationsUI.openDryingRack(obj, this);
            }
            return true;
        }

        if (obj.type === 'tree_stump') {
            if (typeof SurvivalStationsUI !== 'undefined') {
                SurvivalStationsUI.openTreeStump(obj, this);
            }
            return true;
        }

        if (obj.type === 'berry_bush') {
            if (typeof SurvivalRealism !== 'undefined') {
                return SurvivalRealism.harvestBerryBush(this, obj);
            }
            return true;
        }

        if (obj.type === 'shelter') {
            if (typeof SurvivalStationsUI !== 'undefined') {
                SurvivalStationsUI.openShelter(obj, this);
            }
            return true;
        }

        if (obj.type === 'bed') {
            if (this.healthSystem && this.healthSystem.recovery) {
                const res = this.healthSystem.recovery.performRest(this, this.healthSystem, true);
                if (res.ok) {
                    this.addFloatingText(this.player.x, this.player.y - 26, `Ngủ (${res.qualityLabel}) +${res.hpGain} HP`, '#7bed9f', 11);
                }
            }
            return true;
        }

        if (obj.liftable || obj.type === 'red_flower' || obj.type === 'yellow_flower' || obj.type === 'blue_flower' || obj.type === 'daisy_flower') {
            this.player.lift(this);
            return true;
        }

        return false;
    }

    /** Chuột phải khi đang cầm 1 viên đá và trỏ vào 1 viên đá đặt/rơi dưới đất -> mở SharpStoneUI. */
    tryOpenSharpStoneAtMouse() {
        if (!this.player || this.player.state === 'dead' || typeof SharpStoneUI === 'undefined') return false;
        const held = this.player.getSelectedItem ? this.player.getSelectedItem() : null;
        if (!held || held.id !== 'stone' || (held.count || 0) < 1) return false;

        const playerZ = this.player.getElevationZ
            ? this.player.getElevationZ(this.world)
            : (this.world && this.world.getTileZ ? Math.max(1, this.world.getTileZ(Math.floor(this.player.x / TILE_SIZE), Math.floor((this.player.y + 8) / TILE_SIZE))) : 1);

        // 1. Kiểm tra viên đá đã đặt/vứt xuống đất (droppedItems)
        if (this.world && Array.isArray(this.world.droppedItems)) {
            for (let i = this.world.droppedItems.length - 1; i >= 0; i--) {
                const drop = this.world.droppedItems[i];
                if (!drop || drop.id !== 'stone' || (drop.count || 0) < 1) continue;
                if (Math.hypot(this.mouse.worldX - drop.x, this.mouse.worldY - drop.y) <= 16) {
                    const dropZ = this.world.getTileZ ? Math.max(1, this.world.getTileZ(Math.floor(drop.x / TILE_SIZE), Math.floor(drop.y / TILE_SIZE))) : 1;
                    if (dropZ !== playerZ || Math.hypot(this.player.x - drop.x, (this.player.y + 8) - drop.y) > 28) {
                        this.addFloatingText(drop.x, drop.y - 10, 'Qua xa', '#cccccc', 11);
                        return true;
                    }
                    return SharpStoneUI.open({ kind: 'drop', drop, x: drop.x, y: drop.y }, this);
                }
            }
        }

        // 2. Kiểm tra viên đá nhỏ có sẵn trên mặt đất (pebble / sea_pebble)
        const obj = (this.hover && this.hover.obj && (this.hover.obj.type === 'pebble' || this.hover.obj.type === 'sea_pebble'))
            ? this.hover.obj
            : (this.world.getObjectAtPoint ? this.world.getObjectAtPoint(this.mouse.worldX, this.mouse.worldY) : null);
        if (obj && (obj.type === 'pebble' || obj.type === 'sea_pebble')) {
            const objZ = this.world.getTileZ ? Math.max(1, this.world.getTileZ(obj.wx, obj.wy)) : 1;
            const cx = obj.wx * TILE_SIZE + 8, cy = obj.wy * TILE_SIZE + 8;
            if (objZ !== playerZ || Math.hypot(this.player.x - cx, (this.player.y + 8) - cy) > 28) {
                this.addFloatingText(cx, cy - 10, 'Qua xa', '#cccccc', 11);
                return true;
            }
            return SharpStoneUI.open({ kind: 'obj', obj, x: cx, y: cy }, this);
        }

        return false;
    }

    /** Nhặt vật thể hoặc vật phẩm rơi dưới con trỏ (trong tầm với). */
    tryPickupAtMouse() {
        if (!this.player || this.player.state === 'dead') return false;

        const playerZ = (this.player.getElevationZ)
            ? this.player.getElevationZ(this.world)
            : (this.world && this.world.getTileZ ? Math.max(1, this.world.getTileZ(Math.floor(this.player.x / TILE_SIZE), Math.floor((this.player.y + 8) / TILE_SIZE))) : 1);

        if (this.world && Array.isArray(this.world.droppedItems)) {
            for (let i = this.world.droppedItems.length - 1; i >= 0; i--) {
                const drop = this.world.droppedItems[i];
                if (drop.pickupDelay > 0) continue;
                const dropZ = this.world.getTileZ ? Math.max(1, this.world.getTileZ(Math.floor(drop.x / TILE_SIZE), Math.floor(drop.y / TILE_SIZE))) : 1;
                if (Math.hypot(this.mouse.worldX - drop.x, this.mouse.worldY - drop.y) <= 14) {
                    if (dropZ !== playerZ || Math.hypot(this.player.x - drop.x, (this.player.y + 8) - drop.y) > 24) {
                        this.addFloatingText(drop.x, drop.y - 10, 'Qua xa', '#cccccc', 11);
                        return true;
                    }
                    return this.pickupDroppedItem(drop, i);
                }
            }
        }

        if (typeof PICKUP_ITEMS === 'undefined') return false;
        let obj = this.hover && this.hover.obj;
        if (!obj || !PICKUP_ITEMS[obj.type]) {
            obj = this.world.getObjectAtPoint
                ? this.world.getObjectAtPoint(this.mouse.worldX, this.mouse.worldY) : null;
        }
        if (!obj || !PICKUP_ITEMS[obj.type]) return false;
        const objZ = this.world.getTileZ ? Math.max(1, this.world.getTileZ(obj.wx, obj.wy)) : 1;
        const cx = obj.wx * TILE_SIZE + 8, cy = obj.wy * TILE_SIZE + 8;
        if (objZ !== playerZ || Math.hypot(this.player.x - cx, (this.player.y + 8) - cy) > 22) {
            this.addFloatingText(cx, cy - 10, 'Qua xa', '#cccccc', 11);
            return true;
        }
        return this.pickupObject(obj);
    }

    pickupObject(obj) {
        const def = PICKUP_ITEMS[obj.type];
        if (!def) return false;
        if (this.inventoryManager && typeof this.inventoryManager.canAddWeight === 'function') {
            const fit = this.inventoryManager.canAddWeight(def.id, def.count);
            if (fit.maxFit <= 0) {
                this.addFloatingText(this.player.x, this.player.y - 18, 'Quá tải! Không thể nhặt thêm', '#f87171', 11);
                return false;
            }
        }
        this.world.removeObjectAt(obj.wx, obj.wy);
        const leftover = this.inventoryManager.addItem(def.id, def.count);
        const picked = def.count - leftover;
        if (leftover > 0) {
            this.world.dropItem(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE + 8, def.id, leftover, 0.8, 0, 0, { placed: true });
        }
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        if (this.player && this.player.triggerPickupAnim) this.player.triggerPickupAnim();
        this.addFloatingText(obj.wx * TILE_SIZE + 8, obj.wy * TILE_SIZE - 6, `+${picked} ${def.label}`, '#ccff99', 11);
        this.uiPack?.renderHotbar(this);
        this.refreshModalGrids?.();
        return true;
    }

    pickupDroppedItem(drop, index) {
        const leftover = this.inventoryManager.addItem(drop.id, drop.count);
        const picked = drop.count - leftover;
        if (picked <= 0) {
            this.addFloatingText(this.player.x, this.player.y - 18, 'Quá tải! Không thể mang thêm', '#f87171', 11);
            return false;
        }
        // Giữ nguyên độ bền nếu nhặt lại công cụ/vũ khí đã đặt xuống đất
        if (typeof drop.durability === 'number' && this.player) {
            const slots = [...(this.player.hotbar || []), ...(this.player.inventory || [])];
            const match = slots.find(s => s && s.id === drop.id && typeof s.durability !== 'number');
            if (match) match.durability = drop.durability;
        }
        if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
        if (this.player && this.player.triggerPickupAnim) this.player.triggerPickupAnim();
        const itemDef = typeof ITEMS !== 'undefined' ? ITEMS[drop.id] : null;
        this.addFloatingText(this.player.x, this.player.y - 18, `+${picked} ${itemDef ? itemDef.name : drop.id}`, '#ffffff', 12);
        if (leftover === 0) {
            this.world.droppedItems.splice(index, 1);
        } else {
            drop.count = leftover;
        }
        this.uiPack?.renderHotbar(this);
        this.refreshModalGrids?.();
        return true;
    }

    handleInteraction() {
        // Ưu tiên vật thể đang trỏ chuột (nếu trong tầm), sau đó tới ô ngay trước mặt
        if (this.hover && this.hover.obj && this.hover.inRange) {
            if (this.interactWithObject(this.hover.obj)) return;
        }

        const offset = this.player.getHitOffset4();
        const tileX = Math.floor((this.player.x + offset.dx) / TILE_SIZE);
        const tileY = Math.floor((this.player.y + offset.dy) / TILE_SIZE);
        const obj = this.world.getObjectAt(tileX, tileY);

        if (this.interactWithObject(obj)) return;

        if (this.world && Array.isArray(this.world.droppedItems)) {
            for (let i = this.world.droppedItems.length - 1; i >= 0; i--) {
                const drop = this.world.droppedItems[i];
                if (drop.pickupDelay > 0) continue;
                if (Math.hypot(this.player.x - drop.x, this.player.y - drop.y) <= 24) {
                    if (this.pickupDroppedItem(drop, i)) return;
                }
            }
        }

        this.player.lift(this);
    }
});
