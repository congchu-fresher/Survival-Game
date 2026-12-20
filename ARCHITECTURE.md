# Kiến Trúc & Quy Ước Tổ Chức Thư Mục (`Island Adventure`)

Tài liệu này mô tả cấu trúc phân lớp hiện tại của dự án và **quy tắc bắt buộc khi thêm tính năng mới** để tránh tình trạng nhồi nhét hàng nghìn dòng vào một vài file chính.

---

## 1. Nguyên tắc cốt lõi

1. **Mỗi file một trách nhiệm rõ ràng** — cố gắng giữ mỗi file dưới **400–600 dòng**. Khi một tính năng mới (minigame, hệ thống câu cá, nông trại, nhiệm vụ, thương nhân, v.v.) bắt đầu vượt ~150 dòng, **tạo file mới hoặc thư mục con riêng** thay vì viết nối vào `game.js`, `renderer.js`, `world.js` hay `ui_controller.js`.
2. **Tách biệt Dữ liệu (`src/data`), Logic/Hệ thống (`src/systems`, `src/world`, `src/entities`), Hiển thị (`src/rendering`), Giao diện (`src/ui` + `styles/`) và Điều phối (`src/core`)**.
3. **Không cần bundler** — game chạy trực tiếp bằng thẻ `<script>` trong `index.html` (hỗ trợ cả `start_game.bat` lẫn mở trực tiếp `index.html`). Khi cần chia một class lớn thành nhiều file theo mảng chức năng, sử dụng hàm tiện ích `extendClass(TargetClass, class { ... })` định nghĩa sẵn trong `src/config/constants.js`.
4. **CSS để trong `styles/`**, không nhúng hàng trăm dòng CSS vào chuỗi JavaScript hay thẻ `<style>` trong `index.html`. Lưu ý đường dẫn ảnh trong file `styles/*.css` dùng `url('../assets/...')`.

---

## 2. Sơ đồ thư mục hiện tại

```text
island_adventure/
├── index.html                        # Khung HTML & danh sách nạp <link> / <script> theo tầng
├── start_game.bat                    # Khởi chạy nhanh trên Windows
├── server.ps1                        # Local HTTP server (cổng 8080)
├── ARCHITECTURE.md                   # Quy ước kiến trúc & hướng dẫn mở rộng (file này)
├── README.md                         # Giới thiệu tính năng & điều khiển
│
├── assets/                           # Tài nguyên hình ảnh (Characters, Items, Tiled, Tileset, UI)
│
├── styles/                           # Toàn bộ CSS giao diện
│   ├── base.css                      # Reset, layout canvas, kiểu cơ bản
│   ├── legacy_overlays.css           # Style các modal HTML (bản đồ, rương, loading)
│   └── ui_pack.css                   # Skin Pixel UI (HUD, thanh máu, túi đồ, cài đặt, menu)
│
├── src/
│   ├── main.js                       # Điểm khởi động `new Game()` & hàm callback nút HTML
│   │
│   ├── config/                       # Hằng số & tham số cấu hình toàn cục
│   │   ├── constants.js              # CHUNK_SIZE, TILE_SIZE, helper góc/hướng, extendClass()
│   │   └── world_config.js           # DEFAULT_WORLD_CONFIG (tỉ lệ noise, ngưỡng biome/núi)
│   │
│   ├── data/                         # Bảng dữ liệu tĩnh & dữ liệu sinh tự động
│   │   ├── items.js                  # ITEM_TYPES, ITEMS & helper tải icon vật phẩm
│   │   ├── recipes.js                # RECIPES (bàn chế tạo) & ROCK_RECIPES (bàn gọt đá)
│   │   ├── creatures.js              # CREATURE_BEHAVIORS (chỉ số/AI thú & quái), CREATURE_ALIASES
│   │   ├── world_objects.js          # GATHER_REQUIREMENTS, OBJECT_PROPERTIES, OBJECT_VISUALS, PICKUP_ITEMS
│   │   ├── tile_anims.js             # (Auto-gen) Bảng frame animation tile nước/lửa/đuốc
│   │   └── ui_font_metrics.js        # (Auto-gen) Độ rộng từng ký tự của font pixel
│   │
│   ├── systems/                      # Các hệ thống độc lập dùng chung
│   │   ├── audio.js                  # SoundEngine (hiệu ứng âm thanh & nhạc nền Web Audio)
│   │   └── inventory.js              # InventoryManager (thêm/xoá vật phẩm, kiểm tra chế tạo, rương)
│   │
│   ├── world/                        # Thế giới vô tận, địa hình, va chạm & sinh thực thể
│   │   ├── simplex_noise.js          # Thuật toán SimplexNoise 2D (FBM, Ridged)
│   │   ├── generator.js              # WorldGenerator (độ cao, độ ẩm, chất liệu núi, biome)
│   │   ├── chunk.js                  # Cấu trúc dữ liệu WorldChunk 16x16
│   │   ├── world.js                  # Class World: streaming chunk, vật phẩm rơi, đạn, lưu/tải mod
│   │   ├── world_traversal.js        # Mixin World: độ cao Z, va chạm vách núi, thang/dây leo
│   │   └── world_spawner.js          # Mixin World: sinh tile chunk, cây/quặng/đá biển/thú
│   │
│   ├── entities/                     # Thực thể sống & hiệu ứng trong thế giới
│   │   ├── effects.js                # Particle & FloatingText
│   │   ├── player.js                 # Class Player (di chuyển, chiến đấu, khai thác, kỹ năng)
│   │   └── monster.js                # Class Monster (AI thú hiền, trung lập, quái & trùm)
│   │
│   ├── rendering/                    # Pipeline vẽ Canvas 2D
│   │   ├── renderer.js               # Class Renderer gốc: tải asset, camera, khung trỏ ô, FPS
│   │   ├── seed_panel.js             # Mixin Renderer: khung đổi Seed nhanh
│   │   ├── terrain_renderer.js       # Mixin Renderer: vẽ mặt đất, sóng nước, autotile bờ/cỏ, vách núi
│   │   ├── world_object_renderer.js  # Mixin Renderer: sàn đặt thêm, Y-sort cây/đá/công trình & gió đung đưa
│   │   ├── entity_renderer.js        # Mixin Renderer: vẽ Player, vũ khí cầm tay, vệt chém, Monster, đạn
│   │   └── lighting_weather.js       # Mixin Renderer: ánh sáng ngày/đêm, mưa, minimap
│   │
│   ├── ui/                           # Giao diện người dùng & Minigame UI
│   │   ├── life_bars.js              # LifeBarPainter (vẽ thanh máu từ sprite 9-slice)
│   │   ├── pixel_font.js             # PixelFont / PixelFonts (vẽ chữ bitmap)
│   │   ├── theme.js                  # UITheme (quản lý con trỏ chuột pixel theo ngữ cảnh)
│   │   ├── knapping_ui.js            # RockCraftingUI (minigame bàn gọt đá chân thực & kỹ năng gọt đá)
│   │   ├── ui_controller.js          # Class UIPackController gốc: tạo khung DOM, sự kiện chung, syncHUD
│   │   ├── settings_ui.js            # Mixin UIPackController: cài đặt âm thanh/hiển thị/toàn màn hình
│   │   ├── title_ui.js               # Mixin UIPackController: màn hình chính, cảnh nền trôi, chọn nhân vật
│   │   ├── hud_status.js             # Mixin UIPackController: thanh máu/thể lực/đói/XP, đồng hồ, thanh Boss, Hotbar
│   │   └── inventory_craft_ui.js     # Mixin UIPackController: modal Túi đồ & Chế tạo
│   │
│   └── core/                         # Bộ điều phối vòng lặp Game
│       ├── game.js                   # Class Game gốc: khởi tạo, vòng lặp update/render, đồng bộ quái
│       ├── input.js                  # Mixin Game: bàn phím, chuột, con lăn zoom
│       ├── player_actions.js         # Mixin Game: tính ô hover, click hành động, ăn uống, đặt khối, mở rương
│       ├── modals_map.js             # Mixin Game: bản đồ thế giới [M] & giao diện rương kho báu
│       └── save_manager.js           # Mixin Game: lưu & tải tiến trình LocalStorage
│
└── tools/                            # Công cụ phát triển & script sinh dữ liệu
    ├── debug_tileset.html            # Công cụ tra cứu Tile ID trực quan trên trình duyệt
    ├── gen_tile_data.py              # Đọc Tile.tsx -> sinh src/data/tile_anims.js
    └── gen_ui_assets.py              # Cắt sprite nút/cursor & sinh src/data/ui_font_metrics.js
```

---

## 3. Hướng dẫn thêm tính năng mới đúng chỗ

| Khi bạn muốn thêm... | Nơi cần đặt code |
| :--- | :--- |
| **Vật phẩm mới / công thức mới** | Khai báo item trong `src/data/items.js`, công thức trong `src/data/recipes.js`. |
| **Loài thú / quái / Boss mới** | Thêm cấu hình vào `src/data/creatures.js`; nếu có hành vi AI rất riêng (ví dụ Boss mới nhiều pha), tạo `src/entities/boss_<ten>.js`. |
| **Cây cối / quặng / công trình mới trên bản đồ** | Khai báo thông số đào/hitbox/sprite ở `src/data/world_objects.js`. |
| **Cơ chế gameplay hoặc minigame mới** (ví dụ: câu cá, nấu ăn, rèn sắt, trồng trọt, nhiệm vụ) | Tạo file mới trong `src/systems/<ten_he_thong>.js` (logic) và `src/ui/<ten>_ui.js` (giao diện), kèm CSS riêng ở `styles/<ten>.css` nếu dùng DOM. Nếu phức tạp (3+ file), tạo hẳn thư mục `src/features/<ten_tinh_nang>/`. |
| **Hiệu ứng hình ảnh / thời tiết mới** (sương mù, bão cát, đom đóm đêm) | Tạo file mới trong `src/rendering/` và gắn vào `Renderer` bằng `extendClass(Renderer, class { ... })`. |
| **Cửa sổ giao diện / HUD mới** | Tạo file mới trong `src/ui/` (hoặc mixin `extendClass(UIPackController, ...)`), style đặt trong `styles/`. |

### Nhớ đăng ký trong `index.html`
Mỗi khi tạo thêm file `.js` hoặc `.css` mới, hãy thêm thẻ `<script src="...">` (hoặc `<link rel="stylesheet" href="...">`) vào đúng nhóm phân tầng ở cuối `index.html`:
1. `config` -> 2. `data` -> 3. `systems` -> 4. `world` -> 5. `entities` -> 6. `ui` (primitives) -> 7. `rendering` -> 8. `ui` (screens) -> 9. `core` & `main.js`.
