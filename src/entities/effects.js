/**
 * Island Adventure - Visual Particles & Floating Combat/Loot Text
 */

class Particle {
    constructor(x, y, vx, vy, color, size, life) {
        this.x = x; this.y = y; this.vx = vx; this.vy = vy;
        this.color = color; this.size = size; this.life = life; this.maxLife = life;
    }
    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vy += 40 * dt;
        this.life -= dt;
    }
    draw(ctx) {
        const alpha = Math.max(0, this.life / this.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = this.color;
        ctx.fillRect(Math.floor(this.x), Math.floor(this.y), this.size, this.size);
        ctx.restore();
    }
}

class FloatingText {
    constructor(x, y, text, color = '#ffffff', size = 12) {
        this.x = x; this.y = y; this.text = String(text);
        this.color = color; this.size = size;
        this.life = 0.8; this.maxLife = 0.8;
    }
    update(dt) { this.y -= 25 * dt; this.life -= dt; }
    draw(ctx) {
        const alpha = Math.max(0, this.life / this.maxLife);

        // Ưu tiên font pixel của pack UI; nếu có ký tự lạ (tiếng Việt) thì fallback monospace
        if (typeof PixelFonts !== 'undefined' && PixelFonts.big.ready) {
            const scale = this.size >= 18 ? 2 : 1;
            const ok = PixelFonts.big.draw(ctx, this.text, Math.floor(this.x), Math.floor(this.y), {
                scale: scale,
                color: this.color,
                shadow: '#14182e',
                align: 'center',
                alpha: alpha
            });
            if (ok) return;
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `bold ${this.size}px monospace`;
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.fillText(this.text, Math.floor(this.x) + 1, Math.floor(this.y) + 1);
        ctx.fillStyle = this.color;
        ctx.fillText(this.text, Math.floor(this.x), Math.floor(this.y));
        ctx.restore();
    }
}

window.Particle = Particle;
window.FloatingText = FloatingText;
