/**
 * Island Adventure - Life Bar Painter (asset-driven status bars)
 * ------------------------------------------------------------------
 * Nguồn asset: assets/UI/LifeBars/Round_LBs_4x8.png  (+ bản _outline)
 *
 * Bố cục sheet (đã dò từng pixel):
 *   - 28 x 320 px, 2 cột sprite: cột trái (x=0..11) = phần bar ĐÃ ĐẦY (fill),
 *     cột phải (x=16..27) = RÃNH bar (track/empty), giữa là gutter 4px.
 *   - 40 slot xếp dọc, mỗi slot cao 8px. Sprite cao 6 / 5 / 4 / 3 px và được
 *     dồn xuống đáy slot (padding trên = 8 - chiều cao).
 *   - slot = nhóm * 20 + variant * 5 + màu
 *       nhóm 0 (y  0..159): fill CÓ VÂN SỌC (textured)
 *       nhóm 1 (y 160..319): fill PHẲNG (flat)
 *       variant 0..3 -> cao 6, 5, 4, 3 px
 *       màu 0..4    -> red, blue, orange, green, white
 *   - Mỗi sprite rộng 12px: 1px viền tối + 10px ruột, 4 góc bo 1px.
 *   - Bản _outline thêm 1px viền sáng quanh sprite => rộng 14px, cell bắt đầu x=0 và x=16.
 *
 * Cách vẽ: 3-slice theo chiều ngang (2 đầu giữ nguyên pixel gốc, phần ruột lặp lại
 * theo chu kỳ 3px của hoạ tiết) nên bar dài bao nhiêu cũng không bị kéo giãn/mờ.
 */

const LIFEBAR_PALETTE = ['red', 'blue', 'orange', 'green', 'white'];
const LIFEBAR_HEIGHTS = [6, 5, 4, 3];
const LIFEBAR_SLOT_PITCH = 8;
const LIFEBAR_GROUP_SLOTS = 20;
const LIFEBAR_PATTERN_PERIOD = 3; // chu kỳ vân sọc của phần ruột

const LIFEBAR_GEOMETRY = {
    round: {
        src: 'assets/UI/LifeBars/Round_LBs_4x8.png',
        cellW: 12,
        cap: 2,
        fillX: 0,
        trackX: 16
    },
    outline: {
        src: 'assets/UI/LifeBars/Round_LBs_outline.png',
        cellW: 14,
        cap: 3,
        fillX: 0,
        trackX: 16
    }
};

class LifeBarPainter {
    constructor() {
        this.images = {};
        this.ready = false;
        this._loading = null;
    }

    /** Tải trước 2 sheet. Idempotent - gọi nhiều lần vẫn an toàn. */
    preload() {
        if (this._loading) return this._loading;

        const jobs = Object.keys(LIFEBAR_GEOMETRY).map((key) => {
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    this.images[key] = img;
                    resolve();
                };
                img.onerror = () => {
                    console.warn('[LifeBars] Không tải được asset:', LIFEBAR_GEOMETRY[key].src);
                    resolve();
                };
                img.src = LIFEBAR_GEOMETRY[key].src;
            });
        });

        this._loading = Promise.all(jobs).then(() => {
            this.ready = Boolean(this.images.round);
            return this.ready;
        });
        return this._loading;
    }

    isReady(outline) {
        return Boolean(this.images[outline ? 'outline' : 'round']);
    }

    /** Chiều cao gốc (chưa scale) của một variant. */
    nativeHeight(variant) {
        return LIFEBAR_HEIGHTS[this._clampVariant(variant)];
    }

    _clampVariant(variant) {
        return Math.min(3, Math.max(0, variant | 0));
    }

    _colorIndex(color) {
        if (typeof color === 'number') return Math.min(4, Math.max(0, Math.round(color)));
        const idx = LIFEBAR_PALETTE.indexOf(String(color || '').toLowerCase());
        return idx < 0 ? 0 : idx;
    }

    /** Toạ độ Y của sprite trong sheet + chiều cao gốc. */
    _slot(colorIndex, variant, flat) {
        const slot = (flat ? LIFEBAR_GROUP_SLOTS : 0) + variant * 5 + colorIndex;
        const height = LIFEBAR_HEIGHTS[variant];
        return { sy: slot * LIFEBAR_SLOT_PITCH + (LIFEBAR_SLOT_PITCH - height), height };
    }

    /** Lấy sheet đã tải (null nếu chưa xong). */
    sheet(outline) {
        return this.images[outline ? 'outline' : 'round'] || null;
    }

    /**
     * Vẽ một thanh.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} o
     *   x, y            - góc trên trái (CSS px)
     *   width           - bề rộng thanh
     *   ratio           - 0..1 (phần đã đầy)
     *   color           - 'red' | 'blue' | 'orange' | 'green' | 'white' | index
     *   variant         - 0..3  => cao 6/5/4/3 px gốc
     *   flat            - true = hoạ tiết phẳng (nhóm 2 của sheet)
     *   outline         - true = dùng sheet có viền sáng
     *   scale           - phóng to nguyên lần (1,2,3...)
     *   ghost           - tỉ lệ "vệt máu mất" vẽ mờ phía sau (0..1)
     *   ghostAlpha      - độ đậm của vệt (mặc định 0.32)
     *   flash           - 0..1 nháy trắng khi vừa ăn đòn
     *   endCap          - true (mặc định): fill có núm tròn ở đầu phải.
     *                     false: cắt thẳng phần fill (hợp với bar nhỏ trên đầu quái)
     *   alpha           - độ đậm tổng thể
     * @returns {boolean} đã vẽ được hay chưa
     */
    draw(ctx, o) {
        if (!ctx) return false;
        const opts = o || {};
        const width = Math.round(opts.width || 0);
        if (width <= 0) return false;

        const outline = Boolean(opts.outline);
        const img = this.sheet(outline);
        if (!img) return false;
        const endCap = opts.endCap !== false;

        const geo = LIFEBAR_GEOMETRY[outline ? 'outline' : 'round'];
        const s = Math.max(1, Math.round(opts.scale || 1));
        const variant = this._clampVariant(opts.variant);
        const colorIndex = this._colorIndex(opts.color);
        const flat = Boolean(opts.flat);

        const fillSlot = this._slot(colorIndex, variant, flat);
        const trackSlot = this._slot(colorIndex, variant, false);
        const dh = fillSlot.height * s;
        const x = Math.round(opts.x || 0);
        const y = Math.round(opts.y || 0);
        const alpha = opts.alpha == null ? 1 : Math.max(0, Math.min(1, opts.alpha));
        if (alpha <= 0) return false;

        const ratio = Math.max(0, Math.min(1, opts.ratio == null ? 1 : opts.ratio));
        const fillW = ratio > 0 ? Math.max(1, Math.round(width * ratio)) : 0;
        const ghostRatio = opts.ghost == null ? null : Math.max(0, Math.min(1, opts.ghost));
        const ghostW = ghostRatio != null && ghostRatio > ratio + 0.005
            ? Math.max(1, Math.round(width * ghostRatio))
            : 0;
        const flash = Math.max(0, Math.min(1, opts.flash || 0));

        const prevAlpha = ctx.globalAlpha;
        const prevSmoothing = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;

        // 1. Rãnh (track) - ruột phẳng nên kéo giãn 1 lần là đủ, chỉ 2 đầu giữ pixel gốc.
        ctx.globalAlpha = prevAlpha * alpha;
        this._slice3(ctx, img, geo.trackX, trackSlot.sy, geo, trackSlot.height, x, y, width, dh, s, 0);

        // 2. Vệt máu vừa mất (mờ, phía sau phần fill hiện tại).
        if (ghostW > 0) {
            ctx.globalAlpha = prevAlpha * alpha * (opts.ghostAlpha == null ? 0.32 : opts.ghostAlpha);
            this._slice3(ctx, img, geo.fillX, fillSlot.sy, geo, fillSlot.height, x, y, ghostW, dh, s, 0, endCap);
        }

        // 3. Phần đã đầy.
        if (fillW > 0) {
            ctx.globalAlpha = prevAlpha * alpha;
            this._slice3(ctx, img, geo.fillX, fillSlot.sy, geo, fillSlot.height, x, y, fillW, dh, s, LIFEBAR_PATTERN_PERIOD, endCap);
        }

        // 4. Nháy trắng khi vừa nhận sát thương (dùng luôn sprite màu white của pack).
        if (flash > 0 && fillW > 0) {
            const white = this._slot(4, variant, flat);
            ctx.globalAlpha = prevAlpha * alpha * flash * 0.5;
            this._slice3(ctx, img, geo.fillX, white.sy, geo, white.height, x, y, fillW, dh, s, LIFEBAR_PATTERN_PERIOD, endCap);
        }

        ctx.globalAlpha = prevAlpha;
        ctx.imageSmoothingEnabled = prevSmoothing;
        return true;
    }

    /**
     * 3-slice: đầu trái + ruột (lặp hoặc kéo giãn) + đầu phải.
     * @param {number} period chu kỳ lặp của ruột (0 = kéo giãn một lần)
     * @param {boolean} endCap false = bỏ đầu phải, cắt thẳng phần fill
     */
    _slice3(ctx, img, cellX, sy, geo, nativeH, dx, dy, dw, dh, s, period, endCap) {
        const capW = geo.cap * s;

        // Thanh quá hẹp: ép nguyên cell cho gọn thay vì vẽ chồng.
        if (dw <= capW * 2) {
            ctx.drawImage(img, cellX, sy, geo.cellW, nativeH, dx, dy, dw, dh);
            return;
        }

        // Đầu trái
        ctx.drawImage(img, cellX, sy, geo.cap, nativeH, dx, dy, capW, dh);

        // Ruột
        const midSrcX = cellX + geo.cap;
        const midSrcW = geo.cellW - geo.cap * 2;
        const midDestW = endCap ? dw - capW * 2 : dw - capW;
        const tile = period > 0
            ? Math.max(1, Math.round(period * s))
            : midDestW;

        let done = 0;
        while (done < midDestW) {
            const w = Math.min(tile, midDestW - done);
            const srcW = Math.min(midSrcW, (w / s) + 0.001);
            ctx.drawImage(img, midSrcX, sy, srcW, nativeH, dx + capW + done, dy, w, dh);
            done += w;
        }

        // Đầu phải (bỏ qua khi endCap = false để fill cắt thẳng)
        if (endCap) {
            ctx.drawImage(img, cellX + geo.cellW - geo.cap, sy, geo.cap, nativeH, dx + dw - capW, dy, capW, dh);
        }
    }
}

// Singleton dùng chung cho HUD (ui_pack.js) và thế giới (renderer.js)
const LifeBars = new LifeBarPainter();
if (typeof window !== 'undefined') {
    window.LifeBars = LifeBars;
}
