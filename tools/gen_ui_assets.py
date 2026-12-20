"""
Island Adventure - UI asset generator
=====================================================================
Cắt các sprite con từ bộ UI pixel (assets/UI) thành file PNG riêng để dùng
trực tiếp bằng CSS/JS (cursor, button màu, ...). Nhờ vậy game chạy được cả
khi mở bằng file:// (canvas bị "taint" nên không thể toDataURL).

Chạy lại khi thay đổi sheet gốc:
    python tools/gen_ui_assets.py

Sinh ra:
    assets/UI/Generated/cursors/cursor_<name>.png       (32x32 = 2x)
    assets/UI/Generated/buttons/btn_<color>.png         (48x16)
    assets/UI/Generated/buttons/btn_<color>_press.png   (48x16)
"""

from PIL import Image
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
UI = os.path.join(ROOT, 'assets', 'UI')
OUT = os.path.join(UI, 'Generated')

# ---------------------------------------------------------------------------
# CURSORS: cursors.png là lưới 6x9 ô 16x16.
#   col, row  : ô nguồn
#   mode      : 'tip'    -> hotspot ở pixel đậm nhất phía trên-trái (đầu mũi)
#               'center' -> hotspot ở giữa hộp bao (crosshair / kính lúp)
# ---------------------------------------------------------------------------
CURSORS = {
    'default': (1, 0, 'tip'),      # mũi tên viền sáng (bản lớn, dễ thấy)
    'pointer': (2, 1, 'tip'),      # bàn tay chỉ
    'sword':   (4, 3, 'tip'),      # kiếm đỏ (tấn công cận chiến)
    'bow':     (3, 2, 'center'),   # crosshair (bắn xa)
    'pickaxe': (4, 7, 'tip'),      # cuốc chim
    'axe':     (4, 6, 'tip'),      # búa / rìu
    'hammer':  (3, 6, 'tip'),      # búa xây dựng (đặt khối)
    'examine': (4, 8, 'center'),   # kính lúp (tương tác / xem)
    'blocked': (5, 0, 'center'),   # X trong khung (không dùng được)
}

# ---------------------------------------------------------------------------
# BUTTONS: Rectangle_Buttons_48x16px.png = 2 cột x 11 hàng ô 48x16.
#   cột 0 = màu gốc, cột 1 = bản đậm (trạng thái nhấn)
# ---------------------------------------------------------------------------
BUTTON_ROWS = {
    'white': 0,
    'gold': 5,
    'green': 6,
    'blue': 7,
    'red': 10,
}

CURSOR_CELL = 16
CURSOR_SCALE = 2

# ---------------------------------------------------------------------------
# FONT: Font_*.png là lưới 36x3 ô 16x16, glyph dồn đáy.
# Sinh bảng metrics (bbox từng ô) để JS không phải getImageData() lúc chạy
# (file:// chặn đọc pixel của canvas -> chữ sẽ bị giãn nếu đo runtime).
# ---------------------------------------------------------------------------
FONT_SHEETS = ['Font_light.png', 'Font_light_big.png', 'Font_gold_big.png']
FONT_COLS = 36
FONT_ROWS = 3


def cell_to_image(img, col, row, w, h):
    return img.crop((col * w, row * h, col * w + w, row * h + h))


def glyph_metrics(im, cell=16, cols=36, rows=3):
    from PIL import Image as _I
    out = []
    for row in range(rows):
        for col in range(cols):
            box = im.crop((col * cell, row * cell, col * cell + cell, row * cell + cell))
            bbox = box.getbbox()  # (l, t, r, b) hoặc None
            if not bbox:
                out.append([0, 0, 0, 0])
            else:
                l, t, r, b = bbox
                out.append([l, t, r - l, b - t])
    return out


def write_font_metrics():
    js = [
        '/**',
        ' * Island Adventure - Bang metrics font pixel (tu dong sinh boi tools/gen_ui_assets.py).',
        ' * Moi mang = [x, y, w, h] cua 1 o 16x16, thu tu: row*36 + col.',
        ' */',
        'const PIXEL_FONT_METRICS = {'
    ]
    for name in FONT_SHEETS:
        im = Image.open(os.path.join(UI, 'Fonts', name)).convert('RGBA')
        data = glyph_metrics(im)
        pairs = ','.join('[%d,%d,%d,%d]' % tuple(b) for b in data)
        js.append("    '%s': [%s]," % (name, pairs))
    js.append('};')
    js.append('')
    path = os.path.join(ROOT, 'src', 'data', 'ui_font_metrics.js')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(js))
    print('font metrics ->', path)


def hotspot(im, mode):
    """Trả về (x, y) hotspot trong ảnh đã phóng to."""
    w, h = im.size
    px = im.load()
    xs, ys = [], []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0:
                xs.append(x)
                ys.append(y)
    if not xs:
        return (0, 0)

    if mode == 'center':
        hx = (min(xs) + max(xs) + 1) // 2
        hy = (min(ys) + max(ys) + 1) // 2
    else:  # tip: pixel trên cùng, trái nhất
        hy = min(ys)
        hx = min(x for x, y in zip(xs, ys) if y == hy)

    return (hx * CURSOR_SCALE, hy * CURSOR_SCALE)


def main():
    cur_dir = os.path.join(OUT, 'cursors')
    btn_dir = os.path.join(OUT, 'buttons')
    os.makedirs(cur_dir, exist_ok=True)
    os.makedirs(btn_dir, exist_ok=True)

    # --- cursors
    sheet = Image.open(os.path.join(UI, 'Cursors', 'cursors.png')).convert('RGBA')
    print('cursors (CSS: url(path) hx hy):')
    for name, (col, row, mode) in CURSORS.items():
        cell = cell_to_image(sheet, col, row, CURSOR_CELL, CURSOR_CELL)
        big = cell.resize(
            (CURSOR_CELL * CURSOR_SCALE, CURSOR_CELL * CURSOR_SCALE), Image.NEAREST
        )
        big.save(os.path.join(cur_dir, 'cursor_{0}.png'.format(name)))
        hx, hy = hotspot(cell, mode)
        print('  {0:8s} cell=({1},{2})  hotspot={3},{4}'.format(name, col, row, hx, hy))

    # --- buttons
    bsheet = Image.open(
        os.path.join(UI, 'Buttons', 'Rectangle_Buttons_48x16px.png')
    ).convert('RGBA')
    print('buttons:')
    for color, row in BUTTON_ROWS.items():
        normal = cell_to_image(bsheet, 0, row, 48, 16)
        press = cell_to_image(bsheet, 1, row, 48, 16)
        normal.save(os.path.join(btn_dir, 'btn_{0}.png'.format(color)))
        press.save(os.path.join(btn_dir, 'btn_{0}_press.png'.format(color)))
        print('  {0:6s} row={1}'.format(color, row))

    # --- font metrics (để JS không cần đọc pixel lúc chạy)
    write_font_metrics()

    print('done ->', OUT)


if __name__ == '__main__':
    main()
