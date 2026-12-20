---
description: Quy tắc tổ chức thư mục và thêm tính năng mới cho Island Adventure (tránh nhồi nhét vào các file chính)
---

# Quy Tắc Kiến Trúc Mô-đun (Island Adventure)

1. **Tuyệt đối không nhồi nhét tính năng mới vào các file cốt lõi** (`src/core/game.js`, `src/rendering/renderer.js`, `src/world/world.js`, `src/ui/ui_controller.js`, `src/entities/player.js`).
2. **Mỗi chức năng mới phải tạo file hoặc thư mục riêng**:
   - Dữ liệu tĩnh (vật phẩm, công thức, quái, vật thể): đặt trong `src/data/`.
   - Cơ chế / hệ thống mới (câu cá, trồng trọt, nấu ăn, nhiệm vụ, thương nhân...): tạo file trong `src/systems/<ten>.js` (hoặc tạo thư mục `src/features/<ten>/` nếu gồm nhiều file).
   - Cửa sổ giao diện hoặc minigame UI mới: tạo file riêng trong `src/ui/<ten>_ui.js` và đặt CSS trong `styles/<ten>.css` (lưu ý đường dẫn ảnh trong CSS dùng `../assets/...`).
   - Lớp vẽ Canvas mới: tạo file trong `src/rendering/` và mở rộng `Renderer` qua `extendClass(Renderer, class { ... })`.
3. **Giữ kích thước file gọn gàng** (mục tiêu dưới 400–600 dòng/file). Khi một file phình to, tách ngay thành các module con.
4. **Đăng ký script/style mới trong `index.html`** đúng theo thứ tự phân tầng (`config` -> `data` -> `systems` -> `world` -> `entities` -> `ui` primitives -> `rendering` -> `ui` screens -> `core` & `main.js`). Tham khảo chi tiết tại `ARCHITECTURE.md`.
