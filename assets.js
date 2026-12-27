// Asset preloader, pixel-exact sprite slicer, tile renderer, and seamless parallax drawer
(function (global) {
  'use strict';

  const CM = (global.CyberMaid = global.CyberMaid || {});

  const MANIFEST = {
    player_maid:        'assets/player_maid.png',
    enemy_light:        'assets/enemy_light.png',
    enemy_heavy:        'assets/enemy_heavy.png',
    enemy_drone:        'assets/enemy_drone.png',
    boss_commander:     'assets/boss_commander.png',
    bullets:            'assets/bullets.png',
    bg_city:            'assets/bg_city.jpeg',
    bg_streets_sunset:  'assets/bg_streets_sunset.jpeg',
    bg_streets_midnight:'assets/bg_streets_midnight.jpeg',
    bg_ship_hangar:     'assets/bg_ship_hangar.jpeg',
    bg_ship_corridor:   'assets/bg_ship_corridor.jpeg',
    bg_ship_reactor:    'assets/bg_ship_reactor.jpeg',
    bg_ship_bridge:     'assets/bg_ship_bridge.jpeg',
    tiles_rooftop:      'assets/tiles_rooftop.png',
    tiles_streets:      'assets/tiles_streets_v2.png',
    tiles_ship:         'assets/tiles_ship.png',
    vn_title:           'assets/vn/title_keyart.jpg',
    vn_safehouse:       'assets/vn/bg_safehouse.jpg',
    vn_cg_drop_pod:     'assets/vn/cg_drop_pod.jpg',
    vn_cg_ending_dawn:  'assets/vn/cg_ending_dawn.jpg',
    vn_maid_calm:       'assets/vn/portrait_maid_calm.png',
    vn_maid_combat:     'assets/vn/portrait_maid_combat.png',
    vn_maid_smug:       'assets/vn/portrait_maid_smug.png',
    vn_maid_damaged:    'assets/vn/portrait_maid_damaged.png',
    vn_kestrel:         'assets/vn/portrait_kestrel.png',
    vn_valiant:         'assets/vn/portrait_valiant.png',
    vn_valiant_cracked: 'assets/vn/portrait_valiant_cracked.png',
  };

  class AssetManager {
    constructor() {
      this.images = {};
      this.atlas = CM.ATLAS;
      this.loadedCount = 0;
      this.totalCount = Object.keys(MANIFEST).length;
    }

    loadAll(onProgress) {
      const entries = Object.entries(MANIFEST);
      let done = 0;
      return Promise.all(
        entries.map(([key, src]) => {
          return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              this.images[key] = img;
              done++;
              this.loadedCount = done;
              if (onProgress) onProgress(done, entries.length, key);
              resolve(img);
            };
            img.onerror = (err) => {
              console.error('Failed to load asset:', src, err);
              reject(new Error('Failed to load ' + src));
            };
            img.src = src + '?v=3';
          });
        })
      );
    }

    get(key) {
      return this.images[key];
    }

    getFrame(sheetKey, row, col) {
      const sheet = this.atlas.sheets[sheetKey];
      if (!sheet) return null;
      const r = Math.max(0, Math.min(sheet.rows.length - 1, row | 0));
      const rowArr = sheet.rows[r];
      const c = Math.max(0, Math.min(rowArr.length - 1, col | 0));
      return rowArr[c] || rowArr[0];
    }

    /**
     * Draw an anchored sprite from a 6x6 character sheet with pixel-crisp rendering.
     * (wx, wy) is the anchor point (foot center for humanoids, body center for drones).
     */
    drawSprite(ctx, sheetKey, row, col, wx, wy, scale, facing = 1, opts = {}) {
      const img = this.images[sheetKey];
      const frame = this.getFrame(sheetKey, row, col);
      if (!img || !frame) return null;

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(wx), Math.round(wy));
      if (opts.rotation) ctx.rotate(opts.rotation);
      if (facing < 0) ctx.scale(-1, 1);
      if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

      const dw = Math.round(frame.w * scale);
      const dh = Math.round(frame.h * scale);
      const dx = -Math.round(frame.ax * scale);
      const dy = -Math.round(frame.ay * scale);

      if (opts.flashWhite) {
        // Render bright hit flash using crisp additive tint pass
        ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, dx, dy, dw, dh);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (opts.alpha ?? 1) * 0.72;
        ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, dx, dy, dw, dh);
      } else {
        ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, dx, dy, dw, dh);
      }

      if (opts.debug) {
        // Draw sprite frame & sheet grid cell overlay for F1 tuning
        ctx.strokeStyle = 'rgba(72, 229, 255, 0.75)';
        ctx.lineWidth = 1;
        ctx.strokeRect(dx + 0.5, dy + 0.5, dw, dh);
        ctx.fillStyle = '#ff3db8';
        ctx.fillRect(-2, -2, 4, 4);
      }

      ctx.restore();
      return {
        x: Math.round(wx) + (facing >= 0 ? dx : -(dx + dw)),
        y: Math.round(wy) + dy,
        w: dw,
        h: dh,
        frame,
      };
    }

    /**
     * Draw a projectile or effect frame from assets/bullets.png centered on (wx, wy).
     */
    drawBullet(ctx, row, index, wx, wy, scale, facing = 1, opts = {}) {
      const img = this.images.bullets;
      const rowArr = this.atlas.bullets[row];
      if (!img || !rowArr || !rowArr.length) return;
      const idx = Math.max(0, Math.min(rowArr.length - 1, index | 0));
      const f = rowArr[idx];
      if (!f) return;

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(wx), Math.round(wy));
      if (opts.rotation) ctx.rotate(opts.rotation);
      if (facing < 0) ctx.scale(-1, 1);
      if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
      if (opts.additive) ctx.globalCompositeOperation = 'lighter';

      const sx = opts.scaleX ?? scale;
      const sy = opts.scaleY ?? scale;
      const dw = Math.round(f.w * sx);
      const dh = Math.round(f.h * sy);
      ctx.drawImage(img, f.x, f.y, f.w, f.h, -Math.round(dw * 0.5), -Math.round(dh * 0.5), dw, dh);
      ctx.restore();
    }

    /**
     * Draw a named slice from tiles_rooftop, tiles_streets, or tiles_ship.
     */
    drawTile(ctx, setName, sliceName, dx, dy, dw, dh, flipX = false) {
      const imgKey = setName === 'rooftop' ? 'tiles_rooftop'
        : setName === 'streets' ? 'tiles_streets'
        : 'tiles_ship';
      const img = this.images[imgKey];
      const slice = this.atlas.tiles[setName] && this.atlas.tiles[setName][sliceName];
      if (!img || !slice) return;

      const w = dw || slice.w;
      const h = dh || slice.h;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (flipX) {
        ctx.translate(Math.round(dx + w), Math.round(dy));
        ctx.scale(-1, 1);
        ctx.drawImage(img, slice.x, slice.y, slice.w, slice.h, 0, 0, Math.round(w), Math.round(h));
      } else {
        ctx.drawImage(img, slice.x, slice.y, slice.w, slice.h, Math.round(dx), Math.round(dy), Math.round(w), Math.round(h));
      }
      ctx.restore();
    }

    /**
     * Seamless horizontally-looping parallax renderer for stacked background bands.
     */
    drawParallaxBand(ctx, bgName, bandIndex, camX, viewW, viewH, parallaxFactor = 0.25, opts = {}) {
      const imgKey = 'bg_' + bgName;
      const img = this.images[imgKey];
      const meta = this.atlas.backgrounds[bgName];
      if (!img || !meta) return;

      const band = meta.bands[Math.max(0, Math.min(meta.bands.length - 1, bandIndex))];
      const drawY = opts.y ?? 0;
      const drawH = opts.h ?? viewH;
      const scale = drawH / band.h;
      const tileW = Math.ceil(meta.w * scale);
      let offset = -((camX * parallaxFactor) % tileW);
      if (offset > 0) offset -= tileW;

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
      for (let x = Math.floor(offset); x < viewW; x += tileW) {
        ctx.drawImage(img, 0, band.y, meta.w, band.h, x, drawY, tileW + 1, drawH);
      }
      if (opts.tint) {
        ctx.fillStyle = opts.tint;
        ctx.fillRect(0, drawY, viewW, drawH);
      }
      ctx.restore();
    }

    /**
     * Draw a bespoke symmetric 16:9 room backdrop cleanly framed to the viewport (e.g. Command Bridge).
     */
    drawBackdropFixed(ctx, bgName, viewW, viewH, opts = {}) {
      const img = this.images['bg_' + bgName];
      if (!img) return;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
      const drawY = opts.y ?? 0;
      const drawH = opts.h ?? viewH;
      ctx.drawImage(img, 0, 0, img.width, img.height, 0, drawY, viewW, drawH);
      ctx.restore();
    }
  }

  CM.AssetManager = AssetManager;
})(window);
