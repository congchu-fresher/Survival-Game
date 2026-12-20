# 🏝️ Island Adventure - Infinite Horizons (Minecraft-Style Pixel RPG)

Một tựa game phiêu lưu nhập vai thế giới mở phong cách Pixel Top-Down kết hợp cơ chế sinh tồn, khai khoáng, xây dựng và thế giới vô tận được tạo bằng thuật toán **Simplex Noise & Fractal Brownian Motion (FBM)** dựa trên bộ tài nguyên **CraftPix Island Adventure Minigame Kit**.

---

## 🌟 Tính Năng Nổi Bật

### 1. 🌍 Thế Giới Vô Tận Được Tạo Bằng Thuật Toán Noise (Minecraft Style)
- **Hệ thống Chunk vô tận (Infinite Chunks)**: Bản đồ được chia thành các Chunk 16x16 tiles, tự động sinh ra và giải phóng bộ nhớ khi người chơi di chuyển theo thời gian thực.
- **Thuật toán 2D Simplex Noise & FBM đa tầng (Multi-octave)**:
  - **Độ cao (Elevation Noise)**: Kiến tạo biển sâu (Deep Ocean), bờ biển thoải có bọt sóng (Shallow Waters), bãi cát nhiệt đới (Sandy Beaches), đồng bằng xanh mướt (Grassland), rừng nhiệt đới rậm rạp (Dense Forest), vách đá cao nguyên hiểm trở (Highlands) và đỉnh núi đổ nát (Ruins).
  - **Độ ẩm (Moisture Noise)**: Tạo thảm thực vật đa dạng với hoa dại, bụi quả mọng, nấm rừng và vỏ sò biển.
  - **Quần đảo vô tận (Archipelago System)**: Các đảo lớn nhỏ cách nhau bởi đại dương xanh biếc, bãi cạn và rạn san hô tự nhiên.
  - **Đảo Chúa (Boss Island)**: Tọa độ đặc biệt `(180, 180)` với đền thờ cổ đại và Trùm Đảo Chúa!
- **Lưu trữ thay đổi thế giới (World Persistence)**: Mọi cây bị chặt, tảng đá bị đập vỡ, hoặc cầu gỗ/tường nhà/đuốc bạn đặt xuống đều được lưu tự động vào `LocalStorage`.

---

### 2. 👥 Đầy Đủ 9 Nhân Vật Trong Asset
| Nhân vật | Vai trò | Đặc điểm & Kỹ năng |
| :--- | :--- | :--- |
| **Character 1 (Hero Boy)** | Người hùng kiếm khiên | Lượng máu dồi dào, thành thạo khiên thủ và bê vạc đá hạng nặng. |
| **Character 2 (Hero Girl)** | Nữ thám hiểm nhanh nhẹn | Đòn đánh liên hoàn tốc độ cao, khả năng né tránh linh hoạt. |
| **Character 3 (Goblin Spearman)** | Yêu tinh thám báo | Đi tuần rừng, phát hiện người chơi và đâm giáo tầm xa. |
| **Character 4 (Wild Boar / Critter)** | Lợn rừng nhiệt đới | Ăn cỏ hiền lành; khi bị tấn công sẽ nổi giận ủi húc cực nhanh. Rơi thịt tươi. |
| **Character 5 (Shadow Bandit)** | Đạo tặc bóng đêm | Ẩn nấp trên cao nguyên và phế tích, chém đôi bằng dao găm. |
| **Character 6 (Cave Bat)** | Dơi quỷ đêm | Bay qua biển và vách đá không bị cản trở, xuất hiện nhiều vào ban đêm. |
| **Character 7 (Skeleton Warrior)** | Chiến binh xương | Lính gác di tích cổ, truy đuổi kiên trì và chém kiếm xương. |
| **Character 8 (Heavy Orc Berserker)** | Quái nhân Orc cuồng bạo | Thể hình khổng lồ, vung chùy gây chấn động màn hình, kháng văng lùi. |
| **Character 9 (Island Chieftain - Boss)** | Trùm Đảo Chúa | Ngự trị tại Đảo Chúa (180, 180) với thanh máu trùm khổng lồ, kỹ năng quét đao diện rộng và rơi Vương Miện Đảo Huyền Thoại! |

---

### 3. ⚔️ Hệ Thống Chiến Đấu & Kỹ Năng
- **Combo Tấn công liên hoàn (Attack 1 & 2)**: Nhấn liên tục để tung đòn chém combo với sát thương tăng cường.
- **Vừa đi vừa chém (Walk + Attack)**: Giữ nhịp độ chiến đấu mượt mà khi đang di chuyển.
- **Giơ khiên phòng ngự (Shield Block)**: Giữ Chuột Phải hoặc phím `C` để giơ khiên, hấp thụ 65% - 85% sát thương và hất văng quái vật.
- **Bê vạc & Ném vật thể (Lifting & Throwing)**: Phím `E` để nhấc bổng vạc gốm, đá tảng hoặc bom lên đầu (`Lift.png`), sau đó nhấn `Q` để ném văng vào kẻ thù gây nổ diện rộng!
- **Hiệu ứng sát thương**: Chớp đỏ khi trúng đòn, knockback văng lùi, hiệu ứng tóe tia lửa và chữ số sát thương bay (`-15`, `BLOCKED!`, `LEVEL UP!`).

---

### 4. 🪵 Khai Khoáng, Chế Tạo & Xây Dựng (Minecraft Mechanics)
- **Khai thác tài nguyên**:
  - Dùng Rìu chặt cây -> Gỗ khúc, Táo ngọt, Cành cây.
  - Dùng Cuốc khai mỏ đá -> Đá cuội, Than đá, Quặng sắt, Quặng vàng, Kim cương quý hiếm.
  - Cắt bụi cỏ -> Sợi cây, Quả mọng nhiệt đới.
  - Đập vạc & thùng gỗ -> Rơi đồng xu, bom thuốc súng, bình thuốc hồi phục.
- **Bàn chế tạo phong phú (Crafting Table [B])**:
  - **Công cụ & Vũ khí**: Rìu & Cuốc gỗ/đá/sắt; Kiếm gỗ/đá/sắt; Khiên gỗ và Khiên sắt hiệp sĩ.
  - **Xây dựng**: Ván gỗ, Tường gỗ bảo vệ, Hàng rào, Lửa trại hồi máu, Đuốc chiếu sáng, Rương chứa đồ 16 ngăn.
  - **Bắc cầu vượt biển (Wood Bridge / Floor)**: Đặt ván gỗ trực tiếp lên mặt nước biển để tạo cầu kết nối giữa các hòn đảo!
  - **Sinh tồn & Nấu nướng**: Nướng thịt chín thơm phức tại lửa trại, pha chế thuốc hồi máu và thuốc thể lực.

---

### 5. ☀️ Chu Kỳ Ngày / Đêm & Ánh Sáng Động (Dynamic Day/Night & Lighting)
- Chu kỳ chuyển đổi mượt mà giữa Bình minh 🌅 -> Ban ngày ☀️ -> Hoàng hôn 🌇 -> Đêm đen 🌙.
- Khi đêm xuống, thế giới chìm vào bóng tối. Đuốc cầm tay, đuốc cắm trên đất và lửa trại sẽ tỏa ra vầng sáng ấm áp soi rọi không gian.
- Ban đêm quái vật bóng tối (Dơi, Xương, Đạo tặc) sẽ xuất hiện hung hãn hơn!
- Thời tiết nhiệt đới: Ngày nắng ấm áp và những cơn mưa rào mùa hạ róc rách.

---

### 6. 🎵 Âm Thanh Chiptune & Nhạc Nền Bằng Web Audio API
- Tự động tổng hợp âm thanh bằng phần cứng âm thanh Web Audio (không cần tải file mp3 phụ):
  - Tiếng bước chân trên cỏ, cát, gỗ và bì bõm dưới nước.
  - Tiếng vung kiếm, tiếng đập trúng quái vật, tiếng keng kim loại khi chặn bằng khiên.
  - Tiếng bửa cây, tiếng cuốc đá, tiếng đập vỡ đồ vật.
  - Tiếng nhặt đồ pop, tiếng mở rương, tiếng chế tạo thành công.
  - Nhạc nền ban ngày vui tươi giai điệu ngũ cung đảo nhiệt đới, nhạc đêm ma mị và nhạc đánh trùm dồn dập kịch tính!

---

### 7. 🗺️ Radar Thu Nhỏ & Bản Đồ Thế Giới
- **Minimap góc phải trên**: Hiện địa hình thực, vị trí người chơi, chấm xanh thú lành, chấm đỏ quái vật và kim chỉ vương miện 👑 hướng về Đảo Chúa.
- **Bản đồ toàn cảnh [M]**: Bấm phím `M` để xem toàn bộ quần đảo xung quanh bạn.

---

## 🎮 Hướng Dẫn Điều Khiển

| Phím | Hành Động |
| :--- | :--- |
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> hoặc <kbd>Mũi tên</kbd> | Di chuyển nhân vật 4 hướng |
| <kbd>Chuột Trái</kbd> hoặc <kbd>Space</kbd> | Tấn công liên hoàn / Chặt cây / Đào mỏ / Đặt khối xây dựng |
| <kbd>Chuột Phải</kbd> hoặc <kbd>C</kbd> | Giơ khiên phòng thủ (Hấp thụ 65-85% sát thương) |
| <kbd>E</kbd> | Tương tác (Mở rương kho báu, nướng thịt tại lửa trại, bê vạc đá/bom) |
| <kbd>Q</kbd> | Vứt 1 vật phẩm đang cầm ra đất (giữ <kbd>Ctrl+Q</kbd> để vứt cả xấp) hoặc ném vạc/bom |
| <kbd>B</kbd> hoặc <kbd>Tab</kbd> hoặc <kbd>I</kbd> | Mở bảng Chế tạo, Túi đồ & Thanh Hotbar để đổi đồ tự do |
| <kbd>1</kbd> - <kbd>8</kbd> | Chọn nhanh ô trang bị trên thanh Hotbar |
| <kbd>Shift + Click</kbd> | Chuyển nhanh 1 chạm vật phẩm giữa Hotbar, Túi đồ và Rương kho báu |
| <kbd>M</kbd> | Bật / Tắt Bản đồ thế giới vô tận (World Map) |
| <kbd>F</kbd> | Bật / Tắt Toàn màn hình (Fullscreen) |
| <kbd>Cuộn chuột</kbd> | Phóng to / Thu nhỏ góc nhìn camera |
| <kbd>Esc</kbd> | Tạm dừng trò chơi / Lưu game / Điều chỉnh âm lượng |

---

## 🚀 Cách Khởi Chạy Game

### Cách 1: Chạy trực tiếp (Nhanh nhất)
1. Nhấp đúp chuột vào file **`start_game.bat`**.
2. Game sẽ tự động mở trong trình duyệt mặc định của bạn (Chrome, Edge, Firefox, Brave,...) và kích hoạt server cục bộ tại `http://localhost:8080/`.

### Cách 2: Mở trực tiếp file HTML
- Mở thư mục dự án và nhấp đúp trực tiếp vào file **`index.html`** để chơi ngay lập tức mà không cần cài đặt thêm bất kỳ phần mềm nào.

### Cách 3: Chạy qua PowerShell
Mở PowerShell tại thư mục game và gõ:
```powershell
powershell -ExecutionPolicy Bypass -File .\server.ps1
```
Sau đó truy cập trình duyệt tại: `http://localhost:8080/`

---

## 📂 Cấu Trúc Dự Án

Dự án được chia thành các thư mục phân lớp rõ ràng để mỗi file chỉ đảm nhiệm một trách nhiệm nhỏ (chi tiết quy ước mở rộng xem tại [ARCHITECTURE.md](ARCHITECTURE.md)):

```
island_adventure/
├── assets/                          # Tài nguyên hình ảnh (Characters, Items, Tiled, Tileset, UI)
├── styles/                          # Toàn bộ CSS giao diện (base, legacy_overlays, ui_pack)
├── src/
│   ├── main.js                      # Khởi tạo Game & callback nút HTML
│   ├── config/                      # Hằng số toàn cục (constants.js) & cấu hình địa hình (world_config.js)
│   ├── data/                        # Dữ liệu tĩnh: items, recipes, creatures, world_objects, tile_anims
│   ├── systems/                     # Hệ thống độc lập: audio.js, inventory.js
│   ├── world/                       # Thế giới vô tận: simplex_noise, generator, chunk, world, traversal, spawner
│   ├── entities/                    # Thực thể: player.js, monster.js, effects.js
│   ├── rendering/                   # Pipeline vẽ Canvas: renderer, terrain, world_object, entity, lighting_weather
│   ├── ui/                          # Giao diện & Minigame: knapping_ui, ui_controller, hud_status, inventory_craft_ui...
│   └── core/                        # Điều phối vòng lặp: game.js, input.js, player_actions.js, modals_map.js, save_manager.js
├── tools/                           # Công cụ phát triển (debug_tileset.html, gen_tile_data.py, gen_ui_assets.py)
├── index.html                       # Giao diện chính & thứ tự nạp module
├── server.ps1                       # Máy chủ HTTP cục bộ bằng PowerShell
├── start_game.bat                   # File khởi chạy 1-click trên Windows
├── ARCHITECTURE.md                  # Tài liệu kiến trúc & quy tắc thêm tính năng mới
└── README.md                        # Tài liệu hướng dẫn chi tiết
```

## Cliff system v7

- The elevated surface keeps its normal terrain tiles; cliff tiles are overlays only.
- South-facing cliff fronts are generated from high-to-low terrain boundaries.
- East and West boundaries are rendered as straight side walls rather than sloped transitions.
- Wall segments use the existing cliff atlas IDs (`67–70`, `184–187`, `223–226`, `262–265`, `301–304`).
- Tile art is never rotated, flipped, or scaled. North-facing cliff walls remain intentionally disabled for the South-facing camera.
- Cliff boundary sampling uses world coordinates, including neighboring chunks, to preserve continuity across chunk borders.
