/**
 * Island Adventure - Debug World Seed & Traversal Shortcut Panel (Renderer mixin)
 */

extendClass(Renderer, class {
    ensureSeedPanel(game) {
        if (this._seedPanelCreated || !game || !game.world || typeof document === 'undefined') return;
        this._seedPanelCreated = true;

        const panel = document.createElement('div');
        panel.id = 'world-seed-panel';
        panel.style.cssText = [
            'position: fixed', 'top: 16px', 'right: 142px', 'z-index: 999',
            'display: none', 'align-items: center', 'gap: 6px',
            'padding: 6px 8px', 'background: rgba(15, 20, 30, 0.88)',
            'border: 1px solid #556677', 'border-radius: 6px',
            'color: #eef4ff', 'font: 12px monospace'
        ].join(';');

        const input = document.createElement('input');
        input.type = 'number';
        input.value = game.world.seed;
        input.style.cssText = [
            'width: 82px', 'padding: 3px 6px', 'background: #0c1018',
            'color: #ffdd44', 'border: 1px solid #445566',
            'border-radius: 4px', 'font: 12px monospace'
        ].join(';');

        const applyBtn = document.createElement('button');
        applyBtn.textContent = 'Gen Seed';
        applyBtn.style.cssText = [
            'padding: 3px 8px', 'background: #2b5b84', 'color: #fff',
            'border: none', 'border-radius: 4px', 'cursor: pointer',
            'font: 12px monospace'
        ].join(';');

        const randomBtn = document.createElement('button');
        randomBtn.textContent = '🎲 Random';
        randomBtn.style.cssText = [
            'padding: 3px 8px', 'background: #3a7d44', 'color: #fff',
            'border: none', 'border-radius: 4px', 'cursor: pointer',
            'font: 12px monospace'
        ].join(';');

        const applyNewSeed = (seedValue) => {
            if (typeof game.world.regenerateWithSeed !== 'function') return;
            const activeSeed = game.world.regenerateWithSeed(seedValue, { clearMods: true });
            input.value = activeSeed;

            if (game.player && game.world.generator) {
                const tileX = Math.floor(game.player.x / TILE_SIZE);
                const tileY = Math.floor(game.player.y / TILE_SIZE);
                const elev = game.world.generator.getElevation(tileX, tileY);
                if (elev < -0.05) {
                    game.player.x = 0;
                    game.player.y = 0;
                }
            }

            const centerX = game.player ? game.player.x : 0;
            const centerY = game.player ? game.player.y : 0;
            game.world.update(centerX, centerY, 0);
        };

        applyBtn.addEventListener('click', () => applyNewSeed(input.value));
        randomBtn.addEventListener('click', () => {
            const randSeed = Math.floor(Math.random() * 900000) + 100000;
            applyNewSeed(randSeed);
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') applyNewSeed(input.value);
        });

        window.addEventListener('keydown', (e) => {
            if (document.activeElement === input || !game.player) return;
            const key = e.key.toLowerCase();
            if (key !== 'l' && key !== 'r') return;

            const pWx = Math.floor(game.player.x / TILE_SIZE);
            const pWy = Math.floor((game.player.y + 8) / TILE_SIZE);
            const dirX = game.player.facing || 1;

            const candidates = [
                { wx: pWx + dirX, wy: pWy },
                { wx: pWx, wy: pWy + 1 },
                { wx: pWx, wy: pWy - 1 },
                { wx: pWx - dirX, wy: pWy },
                { wx: pWx, wy: pWy }
            ];

            let target = candidates[0];
            const zHere = game.world.getEffectiveTileZ(pWx, pWy);
            for (const c of candidates) {
                const zC = game.world.getEffectiveTileZ(c.wx, c.wy);
                const info = game.world.getCliffEdgeInfo(c.wx, c.wy);
                if ((zC >= 1 && zC !== zHere) || (info && info.edgeMask !== 0)) {
                    target = c;
                    break;
                }
            }

            if (key === 'l') {
                game.world.placeTraversalTool(target.wx, target.wy, 'ladder');
            } else if (key === 'r') {
                game.world.placeTraversalTool(target.wx, target.wy, 'rope');
            }
        });

        panel.appendChild(input);
        panel.appendChild(applyBtn);
        panel.appendChild(randomBtn);
        document.body.appendChild(panel);
    }
});
