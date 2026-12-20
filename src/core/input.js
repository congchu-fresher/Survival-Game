/**
 * Island Adventure - Keyboard, Mouse & Wheel Input Handling (Game mixin)
 */

extendClass(Game, class {
    initInput() {
        window.addEventListener('keydown', (e) => {
            // Bỏ qua nếu đang gõ phím trong ô input (như ô nhập Seed) hoặc đang mở Xưởng Chế Tạo Tương Tác
            if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
            if (typeof CraftingWorkspaceUI !== 'undefined' && CraftingWorkspaceUI.isOpen) return;
            if (typeof SurvivalStationsUI !== 'undefined' && SurvivalStationsUI.isOpen) return;
            if (typeof MenuSaveUI !== 'undefined' && MenuSaveUI.isOpen()) {
                if (e.code === 'Escape') { e.preventDefault(); MenuSaveUI.close(); }
                return;
            }

            this.keys[e.code] = true;
            if (e.key) {
                this.keys[e.key] = true;
                this.keys[e.key.toLowerCase()] = true;
            }

            if (this.state === 'PLAYING') {
                if (e.code >= 'Digit1' && e.code <= 'Digit8') {
                    if (typeof ProjectileSystem !== 'undefined') ProjectileSystem.cancelAim(this);
                    this.player.selectedSlot = parseInt(e.key, 10) - 1;
                    soundEngine.playPickup();
                }

                if (e.code === 'KeyB' || e.code === 'Tab' || e.code === 'KeyI') {
                    e.preventDefault();
                    if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) {
                        RockCraftingUI.close();
                    }
                    if (typeof MinecraftInventoryUI !== 'undefined') {
                        MinecraftInventoryUI.toggle(this, 'inventory');
                    } else {
                        this.toggleCrafting();
                    }
                    return;
                }

                // Xoay hướng nhìn theo nấc 90°: Q = xoay trái (camera ngược chiều kim đồng hồ 90°), E = xoay phải (camera cùng chiều kim đồng hồ 90°)
                if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) {
                    const modalOpen = (typeof MinecraftInventoryUI !== 'undefined' && MinecraftInventoryUI.isOpen)
                        || (typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen)
                        || (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen)
                        || (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen)
                        || (this.craftingModal && this.craftingModal.style.display === 'flex')
                        || (this.chestModal && this.chestModal.style.display === 'flex')
                        || (this.worldMapModal && this.worldMapModal.style.display === 'flex');
                    if (!modalOpen && this.renderer && this.renderer.rotateCamera) {
                        this.renderer.rotateCamera(e.code === 'KeyQ' ? 1 : -1);
                    }
                }

                if (e.code === 'KeyF') {
                    if (typeof MinecraftInventoryUI !== 'undefined' && MinecraftInventoryUI.isOpen) return;
                    if (typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen) {
                        AreaBuildUI.close();
                    } else if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) {
                        RockCraftingUI.close(this);
                    } else if (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen) {
                        SharpStoneUI.close();
                    } else if (this.handleUseOrInteractKey) {
                        this.handleUseOrInteractKey();
                    } else {
                        this.handleInteraction();
                    }
                }

                if (e.code === 'KeyD' && typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) {
                    RockCraftingUI.toggleDebug();
                }

                if (e.code === 'KeyG') {
                    if (this.player.liftedObject) {
                        this.player.throwLifted(this);
                    } else {
                        const count = e.ctrlKey ? (this.player.getSelectedItem()?.count || 1) : 1;
                        this.dropHeldItem(count);
                    }
                }

                // Phím X: chuyển nhanh 1 vật phẩm giữa tay phải (hotbar) và tay trái (off-hand)
                if (e.code === 'KeyX' && !e.repeat) {
                    if (this.player && this.player.toggleOffhandSlot) {
                        this.player.toggleOffhandSlot(this.player.selectedSlot, this);
                    }
                }

                // Phím R: chủ động đặt 1 vật phẩm đang cầm xuống mặt đất tại vị trí con trỏ / trước mặt
                if (e.code === 'KeyR' && !e.repeat) {
                    if (this.tryPlaceHeldItemAtMouse) {
                        this.tryPlaceHeldItemAtMouse(true);
                    }
                }

                if (e.code === 'Space') {
                    e.preventDefault();
                    if (typeof RockCraftingUI === 'undefined' || !RockCraftingUI.isOpen) {
                        this.handleActionClick();
                    }
                }

                if (e.code === 'Escape') {
                    if (typeof MinecraftInventoryUI !== 'undefined' && MinecraftInventoryUI.isOpen) {
                        MinecraftInventoryUI.close();
                    } else if (typeof ProjectileSystem !== 'undefined' && ProjectileSystem.isAiming()) {
                        ProjectileSystem.cancelAim(this);
                    } else if (typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen) {
                        AreaBuildUI.close();
                    } else if (typeof AreaBuild !== 'undefined' && (AreaBuild.active || AreaBuild.pendingConfirm)) {
                        AreaBuild.cancel(this);
                    } else if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) {
                        RockCraftingUI.close(this);
                    } else if (this.craftingModal && this.craftingModal.style.display === 'flex') {
                        this.toggleCrafting();
                    } else if (this.chestModal && this.chestModal.style.display === 'flex') {
                        this.closeChestModal();
                    } else if (this.worldMapModal && this.worldMapModal.style.display === 'flex') {
                        this.toggleWorldMap();
                    } else {
                        this.togglePause();
                    }
                }

                if (e.code === 'KeyM') this.toggleWorldMap();
                if (e.code === 'KeyH') {
                    this.debugHitbox = !this.debugHitbox;
                    if (this.player) {
                        this.addFloatingText?.(this.player.x, this.player.y - 22, `Hitbox: ${this.debugHitbox ? 'BẬT' : 'TẮT'}`, '#facc15', 11);
                    }
                }

                // Phím tắt Zoom In (+ / =), Zoom Out (-), Reset Zoom (0)
                const ib = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.inputBindings) ? SURVIVAL_CONFIG.inputBindings : null;
                const zoomInKeys = ib?.zoomInKeys || ['Equal', 'NumpadAdd'];
                const zoomOutKeys = ib?.zoomOutKeys || ['Minus', 'NumpadSubtract'];
                const zoomResetKeys = ib?.zoomResetKeys || ['Digit0', 'Numpad0'];
                const isZoomIn = zoomInKeys.includes(e.code);
                const isZoomOut = zoomOutKeys.includes(e.code);
                const isZoomReset = zoomResetKeys.includes(e.code);
                if ((isZoomIn || isZoomOut || isZoomReset) && this.renderer) {
                    const modalOpen = (typeof MinecraftInventoryUI !== 'undefined' && MinecraftInventoryUI.isOpen)
                        || (typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen)
                        || (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen)
                        || (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen)
                        || (this.craftingModal && this.craftingModal.style.display === 'flex')
                        || (this.chestModal && this.chestModal.style.display === 'flex')
                        || (this.worldMapModal && this.worldMapModal.style.display === 'flex');
                    if (!modalOpen) {
                        e.preventDefault();
                        const step = ib?.zoomStep || 0.25;
                        const minZ = ib?.zoomMin || 1.75;
                        const maxZ = ib?.zoomMax || 4.0;
                        const defZ = ib?.zoomDefault || 2.5;
                        if (isZoomIn) this.renderer.scale = Math.min(maxZ, +(this.renderer.scale + step).toFixed(2));
                        else if (isZoomOut) this.renderer.scale = Math.max(minZ, +(this.renderer.scale - step).toFixed(2));
                        else if (isZoomReset) this.renderer.scale = defZ;
                    }
                }
            } else if (this.state === 'PAUSED' && e.code === 'Escape') {
                this.togglePause();
            }
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
            if (e.key) {
                this.keys[e.key] = false;
                this.keys[e.key.toLowerCase()] = false;
            }
        });

        // Xóa sạch phím khi mất focus (chuyển tab, bấm ra ngoài)
        window.addEventListener('blur', () => {
            this.keys = {};
            this.mouse.left = false;
            this.mouse.right = false;
            if (typeof ProjectileSystem !== 'undefined') ProjectileSystem.cancelAim(this);
            if (this.player) {
                this.player.vx = 0;
                this.player.vy = 0;
                this.player.isMoving = false;
            }
        });

        // Ngăn chuột phải bật menu của trình duyệt
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

        this.canvas.addEventListener('mousedown', (e) => {
            if (this.state !== 'PLAYING') return;
            if (typeof CraftingWorkspaceUI !== 'undefined' && CraftingWorkspaceUI.isOpen) return;
            if (typeof SurvivalStationsUI !== 'undefined' && SurvivalStationsUI.isOpen) return;
            if (typeof MenuSaveUI !== 'undefined' && MenuSaveUI.isOpen()) return;

            const rect = this.canvas.getBoundingClientRect();
            const clickX = e.clientX - rect.left;
            const clickY = e.clientY - rect.top;

            if (e.button === 0) {
                if (typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen) return;
                if (typeof AreaBuild !== 'undefined' && AreaBuild.pendingConfirm) {
                    AreaBuild.cancel(this);
                    return;
                }
                if (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen) {
                    if (SharpStoneUI.handleMouseDown(clickX, clickY, this)) return;
                }
                // Ưu tiên xử lý click trên bàn gọt đá Đá lớn nếu đang mở
                if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) {
                    const handled = RockCraftingUI.handleMouseDown(clickX, clickY, this);
                    if (handled) return;
                }

                // Kiểm tra click vào Hotbar
                const slotSize = 42;
                const totalW = 8 * (slotSize + 4);
                const startX = Math.floor((this.canvas.width - totalW) / 2);
                const startY = this.canvas.height - slotSize - 16;

                if (clickY >= startY && clickY <= startY + slotSize && clickX >= startX && clickX <= startX + totalW) {
                    const slotIdx = Math.floor((clickX - startX) / (slotSize + 4));
                    if (slotIdx >= 0 && slotIdx < 8) {
                        this.player.selectedSlot = slotIdx;
                        soundEngine.playPickup();
                        return;
                    }
                }

                // Kiểm tra click vào Minimap
                const mapW = 110;
                const mapH = 110;
                const mx = this.canvas.width - mapW - 16;
                const my = 16;
                if (clickX >= mx && clickX <= mx + mapW && clickY >= my && clickY <= my + mapH) {
                    this.toggleWorldMap();
                    return;
                }

                this.mouse.left = true;
                // Chuột trái: nhấn giữ & kéo để ngắm ném đá / bắn cung, hoặc đánh / khai thác
                if (typeof ProjectileSystem !== 'undefined' && ProjectileSystem.startAim(this, clickX, clickY)) {
                    return;
                }
                this.handleActionClick();
            } else if (e.button === 2) {
                if (typeof ProjectileSystem !== 'undefined' && ProjectileSystem.isAiming()) {
                    ProjectileSystem.cancelAim(this);
                    return;
                }
                if (typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen) {
                    AreaBuildUI.close();
                    return;
                }
                if (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen) {
                    SharpStoneUI.close();
                    return;
                }
                if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) {
                    RockCraftingUI.close(this);
                    return;
                }
                // Chuột phải lần 2 -> xác nhận & lưu vùng đang chọn
                if (typeof AreaBuild !== 'undefined' && AreaBuild.pendingConfirm) {
                    AreaBuild.confirmPending(this);
                    return;
                }
                if (e.shiftKey && typeof AreaBuild !== 'undefined') {
                    const sel = this.player?.getSelectedItem?.();
                    const def = sel && typeof ITEMS !== 'undefined' ? ITEMS[sel.id] : null;
                    const tx = Math.floor(this.mouse.worldX / TILE_SIZE);
                    const ty = Math.floor(this.mouse.worldY / TILE_SIZE);
                    if (AreaBuild.start(tx, ty, def, this)) return;
                }
                // Chuột phải ưu tiên: Nhặt vật phẩm dưới con trỏ (vật phẩm rơi, cành, nấm, đá nhỏ, đồ đặt trên đất)
                if (this.tryPickupAtMouse && this.tryPickupAtMouse()) return;
                // Chuột phải khi đang cầm đá và trỏ vào viên đá đặt dưới đất -> mở giao diện đập Đá Sắc
                if (this.tryOpenSharpStoneAtMouse && this.tryOpenSharpStoneAtMouse()) return;
                // Chuột phải vào nền đất trống trong tầm với -> đặt 1 vật phẩm đang cầm xuống đất
                if (this.tryPlaceHeldItemAtMouse && this.tryPlaceHeldItemAtMouse(false)) return;
                this.mouse.right = true;
            }
        });

        window.addEventListener('mousemove', (e) => {
            if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.dragState) {
                RockCraftingUI.updateHotbarDrag(e.clientX, e.clientY);
            }
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) {
                this.mouse.left = false;
                if (typeof ProjectileSystem !== 'undefined' && ProjectileSystem.isAiming()) {
                    ProjectileSystem.releaseAim(this);
                }
                if (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen) {
                    SharpStoneUI.handleMouseUp(this);
                }
                if (typeof RockCraftingUI !== 'undefined') {
                    if (RockCraftingUI.dragState) {
                        RockCraftingUI.endHotbarDrag(e.clientX, e.clientY, this);
                    }
                    if (RockCraftingUI.isOpen) {
                        RockCraftingUI.handleMouseUp(this);
                    }
                }
            }
            if (e.button === 2) {
                this.mouse.right = false;
                if (typeof AreaBuild !== 'undefined' && AreaBuild.active) {
                    AreaBuild.finishDrag(this);
                }
            }
        });

        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.mouse.x = e.clientX - rect.left;
            this.mouse.y = e.clientY - rect.top;
            this.mouse.moved = true;

            if (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen) {
                RockCraftingUI.handleMouseMove(this.mouse.x, this.mouse.y);
            }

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
            if (typeof AreaBuild !== 'undefined' && AreaBuild.active) {
                AreaBuild.update(this);
            }
        });

        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            if (this.state !== 'PLAYING' || !this.player) return;

            // Không đổi hotbar khi đang mở giao diện/modal (tránh xung đột cuộn UI hoặc kéo thả)
            const uiOpen = (typeof CraftingWorkspaceUI !== 'undefined' && CraftingWorkspaceUI.isOpen)
                || (typeof SurvivalStationsUI !== 'undefined' && SurvivalStationsUI.isOpen)
                || (typeof MenuSaveUI !== 'undefined' && MenuSaveUI.isOpen())
                || (typeof RockCraftingUI !== 'undefined' && RockCraftingUI.isOpen)
                || (typeof SharpStoneUI !== 'undefined' && SharpStoneUI.isOpen)
                || (typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen)
                || (this.inventoryManager && (this.inventoryManager.isOpen || this.inventoryManager.draggedItem))
                || (this.craftingModal && this.craftingModal.style.display === 'flex')
                || (this.chestModal && this.chestModal.style.display === 'flex')
                || (this.worldMapModal && this.worldMapModal.style.display === 'flex');
            if (uiOpen) return;

            const bindings = (typeof SURVIVAL_CONFIG !== 'undefined' && SURVIVAL_CONFIG.inputBindings)
                ? SURVIVAL_CONFIG.inputBindings
                : { wheelZoomEnabled: false, wheelUp: 'hotbar_next', wheelDown: 'hotbar_prev', wheelDebounceMs: 45, wheelMinDelta: 4 };

            const dy = e.deltaY;
            if (Math.abs(dy) < (bindings.wheelMinDelta || 4)) return;

            // Chống nhảy nhiều ô khi dùng trackpad/chuột cuộn độ nhạy cao
            const now = performance.now();
            if (now - (this._lastWheelSwitchAt || 0) < (bindings.wheelDebounceMs || 45)) return;
            this._lastWheelSwitchAt = now;

            const action = dy < 0 ? bindings.wheelUp : bindings.wheelDown;
            const slotCount = Array.isArray(this.player.hotbar) ? this.player.hotbar.length : 8;
            if (action === 'hotbar_next' || action === 'hotbar_prev') {
                const delta = action === 'hotbar_next' ? 1 : -1;
                if (typeof ProjectileSystem !== 'undefined') ProjectileSystem.cancelAim(this);
                this.player.selectedSlot = (this.player.selectedSlot + delta + slotCount) % slotCount;
                if (typeof soundEngine !== 'undefined' && soundEngine.playPickup) soundEngine.playPickup();
                this.uiPack?.renderHotbar(this);
            }
        }, { passive: false });
    }
});
