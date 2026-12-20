/**
 * Island Adventure - Title Screen Logo, Animated Backdrop & Character Picker (UIPackController mixin)
 */

extendClass(UIPackController, class {
    /** Logo màn hình chính vẽ bằng font pixel của pack. */
    drawTitleLogo() {
        const canvas = document.getElementById('uiTitleLogo');
        if (!canvas) return;

        const paint = () => {
            if (typeof PixelFonts === 'undefined' || !PixelFonts.gold || !PixelFonts.gold.ready) return false;
            const text = 'ISLAND ADVENTURE';
            const scale = 2;
            const w = Math.ceil(PixelFonts.gold.measure(text, scale)) + 8;
            const h = Math.ceil(PixelFonts.gold.glyphHeight(scale)) + 8;
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            PixelFonts.gold.draw(ctx, text, canvas.width / 2, canvas.height - 3, {
                scale, color: '#f0b541', shadow: '#3b2027', align: 'center'
            });
            return true;
        };

        if (!paint() && typeof PixelFonts !== 'undefined') {
            PixelFonts.gold.load().then(() => paint());
        }
    }

    startNewGameAction() {
        if (!this.game) return;
        this.setTitleVisible(false);
        this.closeModal();
        if (typeof this.game.newGame === 'function') {
            this.game.newGame(1);
        }
        this.game.state = 'PLAYING';
        this.setTitleVisible(false);
        this.syncHUD(this.game);
    }

    async continueGameAction() {
        if (!this.game) return;
        this.closeModal();
        if (typeof this.game.continueGame === 'function') {
            const ok = await this.game.continueGame();
            if (!ok) return;
        }
        this.setTitleVisible(false);
        this.game.state = 'PLAYING';
        this.syncHUD(this.game);
    }

    startBackgroundLoop() {
        const step = (now) => {
            const dt = Math.min(0.1, (now - this.lastBgTime) / 1000);
            this.lastBgTime = now;
            this.renderTitleBackground(dt);
            this.rafId = requestAnimationFrame(step);
        };
        this.rafId = requestAnimationFrame(step);
    }

    renderTitleBackground(dt) {
        const titleScreen = document.getElementById('titleScreen');
        if (!this.bgCanvas || !this.bgCtx || !titleScreen || titleScreen.style.display === 'none') {
            return;
        }

        const w = titleScreen.clientWidth || window.innerWidth;
        const h = titleScreen.clientHeight || window.innerHeight;
        if (this.bgCanvas.width !== w || this.bgCanvas.height !== h) {
            this.bgCanvas.width = w;
            this.bgCanvas.height = h;
        }

        this.bgScroll = (this.bgScroll + dt * 22) % 4096;
        const ctx = this.bgCtx;
        ctx.imageSmoothingEnabled = false;

        const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
        skyGrad.addColorStop(0, '#1b4973');
        skyGrad.addColorStop(0.55, '#3a8ea6');
        skyGrad.addColorStop(0.56, '#1f6f8b');
        skyGrad.addColorStop(1, '#10354a');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = '#ffe89e';
        ctx.fillRect(Math.floor(w * 0.78), Math.floor(h * 0.16), 36, 36);

        ctx.fillStyle = 'rgba(255, 250, 235, 0.72)';
        for (let i = 0; i < 6; i++) {
            const cx = (((i * 290 - this.bgScroll * (0.4 + (i % 3) * 0.15)) % (w + 180)) + (w + 180)) % (w + 180) - 90;
            const cy = 60 + (i % 3) * 48;
            ctx.fillRect(Math.floor(cx), Math.floor(cy), 76, 16);
            ctx.fillRect(Math.floor(cx + 14), Math.floor(cy - 10), 46, 12);
        }

        const islandX = Math.floor(w * 0.5 - 70);
        const islandY = Math.floor(h * 0.56 - 10);
        ctx.fillStyle = '#e3c786';
        ctx.fillRect(islandX, islandY + 8, 140, 14);
        ctx.fillStyle = '#4a9c46';
        ctx.fillRect(islandX + 16, islandY, 108, 10);

        const seaY = Math.floor(h * 0.62);
        ctx.fillStyle = 'rgba(155, 228, 245, 0.25)';
        for (let x = -40; x < w + 40; x += 48) {
            const waveX = Math.floor(x - (this.bgScroll % 48));
            const waveY = seaY + Math.floor(Math.sin((x + this.bgScroll) * 0.03) * 4);
            ctx.fillRect(waveX, waveY, 28, 3);
        }
    }
});
