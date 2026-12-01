// js/doll_renderer.js — Reusable v25 Paper-Doll Renderer for 2D Side-View Raising & Battle
(function(global) {
  'use strict';

  const HAIR_COLORS = [
    { name: '原色金髮', filter: 'none' },
    { name: '櫻花粉',   filter: 'hue-rotate(295deg) saturate(1.15) brightness(1.02)' },
    { name: '薰衣草紫', filter: 'hue-rotate(225deg) saturate(1.05)' },
    { name: '鈷藍',     filter: 'hue-rotate(165deg) saturate(1.1) brightness(0.95)' },
    { name: '翡翠綠',   filter: 'hue-rotate(75deg) saturate(1.05)' },
    { name: '緋紅',     filter: 'hue-rotate(322deg) saturate(1.35) brightness(0.92)' },
    { name: '銀白',     filter: 'saturate(0.12) brightness(1.14)' },
    { name: '黑曜',     filter: 'saturate(0.15) brightness(0.38) contrast(1.2)' }
  ];

  class DollRenderer {
    constructor(kitData) {
      this.kit = kitData;
      this.imgs = {};
      this.weaponMap = {};
      if (kitData && kitData.weapons) {
        if (Array.isArray(kitData.weapons)) {
          kitData.weapons.forEach(w => { if (w && w.id) this.weaponMap[w.id] = w; });
        } else {
          Object.assign(this.weaponMap, kitData.weapons);
        }
      }
      this.readyCount = 0;
      this.totalCount = 0;
      if (kitData && kitData.assets) {
        const keys = Object.keys(kitData.assets);
        this.totalCount = keys.length;
        keys.forEach(k => {
          const srcUrl = kitData.assets[k];
          const im = new Image();
          let retries = 0;
          im.onload = () => { this.readyCount++; };
          im.onerror = () => {
            if (retries < 3 && srcUrl && !srcUrl.startsWith('data:')) {
              retries++;
              const sep = srcUrl.includes('?') ? '&' : '?';
              setTimeout(() => { im.src = `${srcUrl}${sep}r=${retries}`; }, 350 * retries);
            }
          };
          im.src = srcUrl;
          this.imgs[k] = im;
        });
      }
    }

    _ready(im) {
      return !!(im && im.complete && im.naturalWidth > 0);
    }

    draw(ctx, opts) {
      // opts: { x, groundY, scale, facing(1|-1), outfit, hair, hairColorIdx, pose, expr, weaponTag, animTime, hitFlash, showBed }
      const kit = this.kit;
      const dw = kit.w, dh = kit.h;
      const bodyPose = (opts.pose === 'stun' || opts.pose === 'happy') ? 'idle' : (opts.pose || 'idle');
      const anc = kit.anchors[bodyPose] || kit.anchors.idle;
      const hairFilter = (HAIR_COLORS[opts.hairColorIdx || 0] || HAIR_COLORS[0]).filter;
      const t = opts.animTime || 0;

      // Subtle procedural micro-motion
      let offX = 0, offY = 0, extraHeadRot = 0;
      if (opts.pose === 'idle') {
        offY = Math.sin(t * 3.2) * 2.0;
        extraHeadRot = Math.sin(t * 2.4) * 1.2;
      } else if (opts.pose === 'move') {
        offY = -Math.abs(Math.sin(t * 10.5)) * 10;
      } else if (opts.pose === 'stun') {
        offX = Math.sin(t * 6.0) * 6;
        extraHeadRot = Math.sin(t * 5.0) * 7;
      } else if (opts.pose === 'hurt') {
        offX = Math.sin(t * 26) * 3.2;
      } else if (opts.pose === 'ko') {
        offX = 18 * (opts.facing || 1);
        offY = (opts.showBed ? 116 : 136) * (opts.scale || 0.55);
      }

      // Ground shadow
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(opts.x + offX, opts.groundY + 3, opts.pose === 'ko' ? 78 * (opts.scale || 0.55) : 52 * (opts.scale || 0.55), 9 * (opts.scale || 0.55), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(opts.x + offX, opts.groundY + 10 * (opts.scale || 0.55) + offY);
      ctx.scale((opts.facing || 1) * (opts.scale || 0.55), (opts.scale || 0.55));
      ctx.translate(-dw / 2, -dh);

      const applyHead = () => {
        const nx = kit.neckIdle.x, ny = kit.neckIdle.y;
        ctx.translate(nx + anc.headX, ny + anc.headY);
        ctx.rotate(((anc.headRot + extraHeadRot) * Math.PI) / 180);
        ctx.translate(-nx, -ny);
      };

      const showBed = (bodyPose === 'ko' && !!opts.showBed);
      if (showBed && this._ready(this.imgs.bed_futon_base) && kit.bedProps) {
        const fm = kit.bedProps.futon;
        ctx.drawImage(this.imgs.bed_futon_base, fm.x, fm.y, fm.w, fm.h);
      }

      // 1. Back Hair
      const hb = this.imgs[`hair_${opts.hair}_back`];
      if (this._ready(hb)) {
        ctx.save(); applyHead(); ctx.filter = hairFilter;
        ctx.drawImage(hb, 0, 0, dw, dh);
        ctx.restore();
      }

      // 2. Dressed Outfit Body (or Base Body)
      const outImg = (opts.outfit && opts.outfit !== 'none') ? this.imgs[`outfit_${opts.outfit}_${bodyPose}`] : null;
      const bodyImg = this.imgs[`body_${bodyPose}`];
      const activeBody = (this._ready(outImg)) ? outImg : bodyImg;
      if (this._ready(activeBody)) {
        ctx.drawImage(activeBody, 0, 0, dw, dh);
      }

      // 3. Quilt Top (if sleep bed mode)
      if (showBed && this._ready(this.imgs.bed_quilt_top) && kit.bedProps) {
        const qm = kit.bedProps.quilt;
        ctx.drawImage(this.imgs.bed_quilt_top, qm.x, qm.y, qm.w, qm.h);
      }

      // 4. Master Head
      const _ek = (opts.expr === 'ko') ? 'stun' : (opts.expr || 'normal');
      const headImg = this.imgs[`head_${_ek}`] || this.imgs.head_stun || this.imgs.head_normal;
      if (this._ready(headImg)) {
        ctx.save(); applyHead();
        ctx.drawImage(headImg, 0, 0, dw, dh);
        ctx.restore();
      }

      // 5. Front Hair
      const hf = this.imgs[`hair_${opts.hair}_front`];
      if (this._ready(hf)) {
        ctx.save(); applyHead(); ctx.filter = hairFilter;
        ctx.drawImage(hf, 0, 0, dw, dh);
        ctx.restore();
      }

      // 6. Signature Trait Weapon (auto-hidden during punch, kick, ko!)
      const wepId = opts.weaponTag;
      const canShowWep = wepId && bodyPose !== 'ko' && bodyPose !== 'punch' && bodyPose !== 'kick';
      const wm = wepId ? (this.weaponMap[wepId] || (kit.weapons && !Array.isArray(kit.weapons) ? kit.weapons[wepId] : null)) : null;
      if (canShowWep && wm && this._ready(this.imgs[`weapon_${wepId}`])) {
        ctx.save();
        ctx.translate(anc.wepX, anc.wepY);
        ctx.rotate((anc.wepRot * Math.PI) / 180);
        ctx.drawImage(this.imgs[`weapon_${wepId}`], -wm.gripX, -wm.gripY, wm.w, wm.h);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  global.DollRenderer = DollRenderer;
  global.DOLL_HAIR_COLORS = HAIR_COLORS;
})(typeof window !== 'undefined' ? window : globalThis);
