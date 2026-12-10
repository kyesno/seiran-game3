// js/bgm_manager.js — v5.3 Scene-Based HTML5 BGM Manager (Zero-Dependency, Mobile Autoplay Safe)
(function(global) {
  'use strict';

  class BGMManager {
    constructor(manifest) {
      this.manifest = manifest || { defaultVolume: 0.45, fadeMs: 400, tracks: {} };
      this.enabled = false;
      this.volume = typeof this.manifest.defaultVolume === 'number' ? this.manifest.defaultVolume : 0.45;
      this.fadeMs = typeof this.manifest.fadeMs === 'number' ? this.manifest.fadeMs : 400;
      this.unlocked = false;
      this.currentKey = null;
      this.currentFile = null;
      this.desiredKey = null;
      this.currentAudio = null;
      this.missingFiles = new Set();
      this.audioCache = new Map();
      this._fadingOutAudio = null;
      this._fadeTimer = null;
      this._bindUnlockAndVisibility();
    }

    _bindUnlockAndVisibility() {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      const unlock = () => {
        if (this.unlocked) return;
        this.unlocked = true;
        if (this.enabled && this.desiredKey) {
          this.play(this.desiredKey, true);
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });

      document.addEventListener('visibilitychange', () => {
        if (!this.currentAudio) return;
        if (document.hidden) {
          try { this.currentAudio.pause(); } catch (e) {}
        } else if (this.enabled && this.unlocked) {
          try {
            const p = this.currentAudio.play();
            if (p && p.catch) p.catch(() => {});
          } catch (e) {}
        }
      });
    }

    setEnabled(flag) {
      this.enabled = !!flag;
      if (!this.enabled) {
        this.stop();
      } else if (this.desiredKey && this.unlocked) {
        this.play(this.desiredKey, true);
      }
    }

    setVolume(vol) {
      const v = Math.max(0, Math.min(1, Number(vol)));
      if (!Number.isFinite(v)) return;
      this.volume = v;
      if (this.currentAudio && !this.currentAudio.paused) {
        this.currentAudio.volume = this.volume;
      }
    }

    _resolveTrack(sceneKey, visited) {
      const seen = visited || new Set();
      if (!sceneKey || seen.has(sceneKey)) return null;
      seen.add(sceneKey);
      const tracks = this.manifest.tracks || {};
      const entry = tracks[sceneKey];
      if (!entry) return null;
      if (entry.file && !this.missingFiles.has(entry.file)) {
        return { key: sceneKey, file: entry.file, fallback: entry.fallback };
      }
      if (entry.fallback) return this._resolveTrack(entry.fallback, seen);
      return null;
    }

    play(sceneKey, forceRestart) {
      this.desiredKey = sceneKey;
      if (!this.enabled) return;
      const resolved = this._resolveTrack(sceneKey);
      if (!resolved) {
        this.stop();
        return;
      }
      if (!forceRestart && this.currentFile === resolved.file && this.currentAudio && !this.currentAudio.paused) {
        this.currentKey = resolved.key;
        return;
      }
      if (!this.unlocked) {
        // Wait for first user gesture on mobile/desktop browsers
        return;
      }
      this._switchTo(resolved);
    }

    _switchTo(resolved) {
      if (this._fadeTimer) {
        clearInterval(this._fadeTimer);
        this._fadeTimer = null;
      }
      if (this._fadingOutAudio && this._fadingOutAudio !== this.currentAudio) {
        try { this._fadingOutAudio.pause(); } catch (e) {}
        this._fadingOutAudio = null;
      }
      const prevAudio = this.currentAudio;
      this._fadingOutAudio = prevAudio;
      this.currentKey = resolved.key;
      this.currentFile = resolved.file;

      let nextAudio = this.audioCache.get(resolved.file);
      if (!nextAudio) {
        nextAudio = new Audio();
        nextAudio.loop = true;
        nextAudio.preload = 'auto';
        nextAudio.src = resolved.file;
        nextAudio.addEventListener('error', () => {
          const errCode = nextAudio.error && nextAudio.error.code;
          this.audioCache.delete(resolved.file);
          if (errCode === 4) this.missingFiles.add(resolved.file);
          if (this.currentAudio === nextAudio) {
            this.currentAudio = null;
            this.currentKey = null;
            this.currentFile = null;
          }
          if (resolved.fallback) {
            const fb = this._resolveTrack(resolved.fallback);
            if (fb) this._switchTo(fb);
          }
        }, { once: true });
        this.audioCache.set(resolved.file, nextAudio);
      }

      nextAudio.volume = 0;
      this.currentAudio = nextAudio;
      if (prevAudio === nextAudio) {
        this._fadingOutAudio = null;
      }
      const playPromise = nextAudio.play();
      if (playPromise && playPromise.catch) {
        playPromise.catch(() => {
          // Autoplay blocked or file missing; keep desiredKey ready for next gesture
        });
      }

      const steps = 10;
      const stepMs = Math.max(16, Math.round(this.fadeMs / steps));
      let tick = 0;
      const startPrevVol = (prevAudio && prevAudio !== nextAudio) ? prevAudio.volume : 0;

      this._fadeTimer = setInterval(() => {
        tick++;
        const ratio = Math.min(1, tick / steps);
        if (prevAudio && prevAudio !== nextAudio) {
          prevAudio.volume = Math.max(0, startPrevVol * (1 - ratio));
        }
        if (this.currentAudio === nextAudio) {
          nextAudio.volume = Math.min(1, this.volume * ratio);
        }
        if (tick >= steps) {
          clearInterval(this._fadeTimer);
          this._fadeTimer = null;
          if (prevAudio && prevAudio !== nextAudio) {
            try { prevAudio.pause(); } catch (e) {}
          }
          if (this._fadingOutAudio === prevAudio) this._fadingOutAudio = null;
        }
      }, stepMs);
    }

    stop() {
      if (this._fadeTimer) {
        clearInterval(this._fadeTimer);
        this._fadeTimer = null;
      }
      if (this._fadingOutAudio) {
        try { this._fadingOutAudio.pause(); } catch (e) {}
        this._fadingOutAudio = null;
      }
      if (this.currentAudio) {
        try { this.currentAudio.pause(); this.currentAudio.currentTime = 0; } catch (e) {}
        this.currentAudio = null;
      }
      this.currentKey = null;
      this.currentFile = null;
    }
  }

  global.BGMManager = BGMManager;
})(typeof window !== 'undefined' ? window : globalThis);
