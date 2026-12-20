/**
 * Island Adventure - Pixel bitmap font (assets/UI/Fonts)
 * ------------------------------------------------------------------
 * Sheet: 576x48 = 36 cột x 3 hàng ô 16x16, glyph dồn đáy (baseline y=15).
 *   hàng 0: A..N (ô 0..13), ô 14 là "Ñ", O..Z (ô 15..26)
 *   hàng 1: a..n (ô 0..13), ô 14 là "ñ", o..z (ô 15..26)
 *   hàng 2: 1 2 3 4 5 6 7 8 9 0 ? ¡ ! ı " . : ; ; / \ ( ) [ ] _ < > ° # @ * + ÷ × =
 *
 * Bản `Font_*_big.png`: glyph ~9-11px (dùng cho chữ trong thế giới / tiêu đề).
 * Bản `Font_light.png`:  glyph ~5-7px  (dùng cho số trên HUD).
 *
 * Vị trí/kích thước từng glyph lấy từ src/ui_font_metrics.js (sinh bằng
 * tools/gen_ui_assets.py) để không phải getImageData() lúc chạy - file:// chặn
 * đọc pixel canvas. Nếu file metrics không có thì tự đo (chỉ đúng khi chạy http).
 *
 * Màu: sheet gốc 1 màu -> tô lại bằng composite 'source-in', cache theo màu.
 */

const PIXEL_FONT_SRC = 'assets/UI/Fonts/';
const PIXEL_FONT_COLS = 36;

/** char -> [col, row] */
const PIXEL_FONT_GLYPHS = (() => {
    const map = {};

    // A..N = 0..13, nhảy ô 14 (Ñ), O..Z = 15..26
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    for (let i = 0; i < 26; i++) {
        const col = i <= 13 ? i : i + 1;
        map[upper[i]] = [col, 0];
        map[lower[i]] = [col, 1];
    }

    const row2 = {
        '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6, '8': 7, '9': 8, '0': 9,
        '?': 10, '!': 12, '"': 14, '.': 15, ':': 16, ';': 17,
        '/': 19, '\\': 20, '(': 21, ')': 22, '[': 23, ']': 24, '_': 25,
        '<': 26, '>': 27, '°': 28, '#': 29, '@': 30, '*': 31, '+': 32,
        '÷': 33, '×': 34, '=': 35
    };
    for (const ch of Object.keys(row2)) map[ch] = [row2[ch], 2];

    map['-'] = [25, 2];  // dùng gạch dưới của font làm dấu trừ
    map[','] = [17, 2];
    return map;
})();

class PixelFont {
    /** @param {string} file tên file trong assets/UI/Fonts */
    constructor(file) {
        this.file = file;
        this.src = PIXEL_FONT_SRC + file;
        this.img = null;
        this.cellW = 16;
        this.cellH = 16;
        this._boxes = {};
        this._tints = {};
        this._maxH = 9;
    }

    get ready() {
        return Boolean(this.img);
    }

    load() {
        if (this._loading) return this._loading;
        this._loading = new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                this.img = img;
                this._prepMetrics();
                resolve(this);
            };
            img.onerror = () => {
                console.warn('[PixelFont] Không tải được:', this.src);
                resolve(null);
            };
            img.src = this.src;
        });
        return this._loading;
    }

    /** Nạp sẵn bbox từ bảng metrics (nếu không có -> đo runtime). */
    _prepMetrics() {
        const table = (typeof PIXEL_FONT_METRICS !== 'undefined') ? PIXEL_FONT_METRICS[this.file] : null;
        if (table) {
            for (const ch of Object.keys(PIXEL_FONT_GLYPHS)) {
                const [col, row] = PIXEL_FONT_GLYPHS[ch];
                const m = table[row * PIXEL_FONT_COLS + col];
                if (!m || m[2] <= 0) continue;
                this._boxes[ch] = {
                    sx: col * this.cellW + m[0],
                    sy: row * this.cellH + m[1],
                    w: m[2],
                    h: m[3]
                };
                if (m[3] > this._maxH) this._maxH = m[3];
            }
        }
    }

    /** bbox của glyph (đo runtime nếu chưa có metrics). */
    glyphBox(ch) {
        if (this._boxes[ch]) return this._boxes[ch];
        const cell = PIXEL_FONT_GLYPHS[ch];
        if (!cell || !this.img) return null;

        const [col, row] = cell;
        const sx = col * this.cellW;
        const sy = row * this.cellH;
        let box = null;

        try {
            const c = document.createElement('canvas');
            c.width = this.cellW;
            c.height = this.cellH;
            const g = c.getContext('2d');
            g.imageSmoothingEnabled = false;
            g.drawImage(this.img, sx, sy, this.cellW, this.cellH, 0, 0, this.cellW, this.cellH);
            const data = g.getImageData(0, 0, this.cellW, this.cellH).data;
            let minX = this.cellW, maxX = -1, minY = this.cellH, maxY = -1;
            for (let y = 0; y < this.cellH; y++) {
                for (let x = 0; x < this.cellW; x++) {
                    if (data[(y * this.cellW + x) * 4 + 3] > 0) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }
            if (maxX >= 0) {
                box = { sx: sx + minX, sy: sy + minY, w: maxX - minX + 1, h: maxY - minY + 1 };
            }
        } catch (e) {
            box = null;
        }

        // fallback cuối: dùng cả ô
        if (!box) box = { sx, sy, w: this.cellW, h: this.cellH };
        this._boxes[ch] = box;
        if (box.h > this._maxH) this._maxH = box.h;
        return box;
    }

    _tint(color) {
        if (!color) return this.img;
        if (this._tints[color]) return this._tints[color];
        const c = document.createElement('canvas');
        c.width = this.img.width;
        c.height = this.img.height;
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(this.img, 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = color;
        g.fillRect(0, 0, c.width, c.height);
        this._tints[color] = c;
        return c;
    }

    /** Text có vẽ được không (bỏ qua dấu cách). */
    supports(text) {
        for (const ch of String(text == null ? '' : text)) {
            if (ch === ' ' || ch === '\n') continue;
            if (!PIXEL_FONT_GLYPHS[ch]) return false;
        }
        return true;
    }

    measure(text, scale = 1) {
        let w = 0;
        for (const ch of String(text == null ? '' : text)) {
            if (ch === ' ') { w += 4; continue; }
            const box = this.glyphBox(ch);
            w += box ? Math.min(box.w, this.cellW) + 1 : 5;
        }
        return Math.max(0, w - 1) * scale;
    }

    glyphHeight(scale = 1) {
        return this._maxH * scale;
    }

    /**
     * Vẽ text. (x, y) = gốc dưới-trái.
     * @param {object} o {scale, color, align:'left'|'center'|'right', alpha, shadow}
     */
    draw(ctx, text, x, y, o) {
        if (!this.img || !ctx) return false;
        const opts = o || {};
        const scale = Math.max(1, Math.round(opts.scale || 1));
        const s = String(text == null ? '' : text);
        if (!this.supports(s)) return false;

        const width = this.measure(s, scale);
        let dx = x;
        if (opts.align === 'center') dx = x - width / 2;
        else if (opts.align === 'right') dx = x - width;
        dx = Math.round(dx);
        const baseY = Math.round(y);

        const prevAlpha = ctx.globalAlpha;
        const prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        if (opts.alpha != null) ctx.globalAlpha = prevAlpha * opts.alpha;

        const paint = (sheet, ox, oy) => {
            let cx = dx + ox;
            for (const ch of s) {
                if (ch === ' ') { cx += 4 * scale; continue; }
                const box = this.glyphBox(ch);
                if (!box) continue;
                ctx.drawImage(
                    sheet,
                    box.sx, box.sy, box.w, box.h,
                    cx, baseY - box.h * scale + oy, box.w * scale, box.h * scale
                );
                cx += (box.w + 1) * scale;
            }
        };

        if (opts.shadow) paint(this._tint(opts.shadow), scale, scale);
        paint(this._tint(opts.color), 0, 0);

        ctx.globalAlpha = prevAlpha;
        ctx.imageSmoothingEnabled = prevSmooth;
        return true;
    }
}

/** Bộ font dùng chung. */
const PixelFonts = {
    small: new PixelFont('Font_light.png'),
    big: new PixelFont('Font_light_big.png'),
    gold: new PixelFont('Font_gold_big.png'),

    loadAll() {
        return Promise.all([this.small.load(), this.big.load(), this.gold.load()]);
    }
};

if (typeof window !== 'undefined') {
    window.PixelFonts = PixelFonts;
    window.PixelFont = PixelFont;
}
