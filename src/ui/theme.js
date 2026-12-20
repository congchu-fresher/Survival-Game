/**
 * Island Adventure - Pixel UI Theme (assets/UI)
 * ------------------------------------------------------------------
 * Quản lý:
 *   - Con trỏ chuột pixel (assets/UI/Generated/cursors/*.png).
 *   - Con trỏ theo ngữ cảnh: đang cầm kiếm/cuốc/rìu/cung thì đổi con trỏ.
 *   - Khai báo icon 16x16 (Menu_icons) dùng qua class CSS.
 *
 * Các sprite con được sinh sẵn bằng tools/gen_ui_assets.py (xem file đó),
 * nên ở đây chỉ cần URL tĩnh - chạy tốt cả khi mở game bằng file://.
 */

const UI_CURSOR_DIR = 'assets/UI/Generated/cursors/';

/**
 * hotspot = toạ độ (x, y) của điểm "ăn" chuột trong ảnh 32x32 (đã phóng 2x).
 * Sinh tự động bởi tools/gen_ui_assets.py.
 */
const UI_CURSOR_DEFS = {
    default: { file: 'cursor_default.png', hot: [8, 10] },
    pointer: { file: 'cursor_pointer.png', hot: [10, 0] },
    sword:   { file: 'cursor_sword.png',   hot: [4, 6] },
    bow:     { file: 'cursor_bow.png',     hot: [14, 16] },
    pickaxe: { file: 'cursor_pickaxe.png', hot: [4, 6] },
    axe:     { file: 'cursor_axe.png',     hot: [4, 6] },
    hammer:  { file: 'cursor_hammer.png',  hot: [6, 8] },
    examine: { file: 'cursor_examine.png', hot: [14, 16] },
    blocked: { file: 'cursor_blocked.png', hot: [16, 18] }
};

/** Phần tử nào thì hiện bàn tay chỉ */
const UI_POINTER_SELECTOR = [
    'button',
    '.ui-slot',
    '.ui-menu-btn',
    '.ui-craft-btn',
    '.ui-close-btn',
    '.ui-mini-bag-btn',
    '.ui-char-card',
    '.ui-recipe-card',
    'label[for]',
    'select'
].join(', ');

class UIThemeController {
    constructor() {
        this._inited = false;
        this._canvasCursor = '';
        this._cursorStyles = {};
    }

    /** Chuỗi giá trị cho thuộc tính CSS `cursor`. */
    cursor(name) {
        const key = UI_CURSOR_DEFS[name] ? name : 'default';
        if (!this._cursorStyles[key]) {
            const def = UI_CURSOR_DEFS[key];
            this._cursorStyles[key] = `url("${UI_CURSOR_DIR}${def.file}") ${def.hot[0]} ${def.hot[1]}, auto`;
        }
        return this._cursorStyles[key];
    }

    /** Gắn con trỏ mặc định + bàn tay cho các phần tử bấm được. */
    init() {
        if (this._inited || typeof document === 'undefined') return;
        this._inited = true;

        const style = document.createElement('style');
        style.id = 'uiThemeCursorStyles';
        style.textContent = `
            html, body {
                cursor: ${this.cursor('default')};
            }
            ${UI_POINTER_SELECTOR} {
                cursor: ${this.cursor('pointer')};
            }
            button:disabled {
                cursor: ${this.cursor('blocked')};
            }
            #gameCanvas {
                cursor: ${this.cursor('default')};
            }
        `;
        document.head.appendChild(style);
    }

    /**
     * Đổi con trỏ canvas theo ngữ cảnh: ô đang hover > vật phẩm đang cầm.
     * Gọi mỗi frame (hàm tự so sánh để không set style liên tục).
     */
    updateCanvasCursor(game) {
        const canvas = game && game.renderer && game.renderer.canvas;
        if (!canvas || !game.player) return;

        // Bàn gọt đá hoặc giữ Shift chọn vùng tile: ẩn con trỏ chuột để hiện tay/khung 4 góc
        const hideForKnap = typeof RockCraftingUI !== 'undefined' && RockCraftingUI.wantsHiddenCursor && RockCraftingUI.wantsHiddenCursor();
        const hideForShift = typeof AreaBuild !== 'undefined'
            && !(typeof AreaBuildUI !== 'undefined' && AreaBuildUI.isOpen)
            && (AreaBuild.active || AreaBuild.isShiftHeld(game));
        if (hideForKnap || hideForShift) {
            if (this._canvasCursor !== '__knap_none') {
                this._canvasCursor = '__knap_none';
                canvas.style.cursor = 'none';
            }
            return;
        }

        const state = this.cursorForHover(game) || this.cursorForHotbar(game.player);

        if (state === this._canvasCursor) return;
        this._canvasCursor = state;
        canvas.style.cursor = this.cursor(state);
    }

    /** Con trỏ theo ô đang trỏ tới (không có thì trả về null). */
    cursorForHover(game) {
        const hover = game && game.hover;
        if (!hover) return null;

        if (hover.state === 'blocked') return 'blocked';
        if (hover.state === 'gather') {
            const tool = hover.requiredTool;
            if (tool === 'axe') return 'axe';
            if (tool === 'pickaxe') return 'pickaxe';
            return 'pointer';
        }
        if (hover.state === 'mine') return 'pickaxe';
        if (hover.state === 'interact') return 'examine';
        return null;
    }

    /** Con trỏ theo vật phẩm đang chọn trong hotbar. */
    cursorForHotbar(player) {
        if (!player || !player.hotbar) return 'default';
        const slot = player.hotbar[player.selectedSlot];
        return this.cursorForItem(slot && slot.id);
    }

    /** Vật phẩm -> trạng thái con trỏ. */
    cursorForItem(id) {
        if (!id || typeof ITEMS === 'undefined' || !ITEMS[id]) return 'default';
        const def = ITEMS[id];

        if (def.type === 'weapon') {
            return def.weaponType === 'ranged' ? 'bow' : 'sword';
        }
        if (def.type === 'tool') {
            if (def.toolType === 'pickaxe') return 'pickaxe';
            if (def.toolType === 'axe') return 'axe';
            return 'hammer';
        }
        if (def.type === 'placeable') return 'hammer';
        if (def.type === 'shield') return 'sword';
        if (id === 'bomb') return 'bow';
        return 'default';
    }

    /** Đặt nhanh con trỏ canvas (dùng cho trạng thái đặc biệt). */
    setCanvasCursor(name) {
        const canvas = document.getElementById('gameCanvas');
        if (!canvas) return;
        this._canvasCursor = name;
        canvas.style.cursor = this.cursor(name);
    }
}

const UITheme = new UIThemeController();
if (typeof window !== 'undefined') {
    window.UITheme = UITheme;
}
