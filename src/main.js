/**
 * Island Adventure - Entry Point & Legacy HTML Button Callbacks
 */

let selectedCharId = 1;
let game = null;

window.addEventListener('DOMContentLoaded', () => {
    game = new Game();
    window.game = game;
    game.start();
});

function confirmStartGame() {
    game.newGame(1);
}

function showCharSelect() {
    confirmStartGame();
}

function showControlsHelp() {
    alert(
        "=== HƯỚNG DẪN CHƠI ISLAND ADVENTURE ===\n\n" +
        "• WASD / Mũi tên: Di chuyển nhân vật\n" +
        "• Chuột Trái / Phím Space: Tấn công liên hoàn / Chặt cây / Đào đá / Đặt khối\n" +
        "• Chuột Phải / Phím C: Giơ khiên đỡ đòn quái vật (giảm 65-85% sát thương)\n" +
        "• Phím E: Tương tác (Mở rương kho báu, bê chậu vạc đá, nướng thịt tại lửa trại)\n" +
        "• Phím Q: Ném vạc/bom đang bê (gây nổ diện rộng) hoặc vứt đồ\n" +
        "• Phím B / Tab: Mở túi đồ & bàn chế tạo (chế rìu, cuốc, kiếm, cầu gỗ, tường, lửa trại)\n" +
        "• Phím 1-8: Đổi nhanh ô trang bị trên thanh Hotbar\n" +
        "• Phím M: Xem bản đồ thế giới\n" +
        "• Phím F: Toàn màn hình\n" +
        "• Phím Esc: Tạm dừng / Cài đặt âm thanh\n\n" +
        "MỤC TIÊU: Khám phá các đảo nhiệt đới, thu thập tài nguyên, chế tạo trang bị kim cương và tìm đến Đảo Chúa (180, 180) để tiêu diệt Trùm Chieftain đoạt Vương Miện Đảo!"
    );
}

function setCraftCategory(cat, btn) {
    game.inventoryManager.activeCategory = cat;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    game.renderCraftingUI();
}

function manualSave() {
    game.saveGame();
    alert("Đã lưu tiến trình trò chơi thành công vào trình duyệt!");
}

function toggleAudioHUD() {
    soundEngine.muted = !soundEngine.muted;
    const btn = document.getElementById('btnAudioToggle');
    if (btn) btn.textContent = soundEngine.muted ? '🔇 Muted' : '🔊 Sound';
}

function returnToTitle() {
    game.saveGame();
    soundEngine.stopMusic();
    document.getElementById('pauseModal').style.display = 'none';
    document.getElementById('gameOverModal').style.display = 'none';
    document.getElementById('titleScreen').style.display = 'flex';
    document.getElementById('btnContinue').style.display = 'inline-block';
    game.state = 'TITLE';
}

function respawnPlayer() {
    game.player.hp = game.player.maxHp;
    game.player.stamina = game.player.maxStamina;
    game.player.hunger = 80;
    game.player.state = 'idle';
    game.findSafeSpawn();
    document.getElementById('gameOverModal').style.display = 'none';
    game.state = 'PLAYING';
    soundEngine.startMusic('day');
}
