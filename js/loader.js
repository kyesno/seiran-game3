// js/loader.js — v5.3 External Data & Asset Manifest Bootstrapper (GitHub Pages Ready)
(function() {
  'use strict';

  function updateBootProgress(pct, msg) {
    const bar = document.getElementById('bootBarFill');
    const txt = document.getElementById('bootStatusText');
    if (bar) bar.style.width = Math.max(5, Math.min(100, pct)) + '%';
    if (txt && msg) txt.textContent = msg;
  }
  window.__updateBootProgress__ = updateBootProgress;

  const isOnline = (typeof navigator === 'undefined') ? true : navigator.onLine !== false;
  const isLocal = (typeof location !== 'undefined') && (
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    location.hostname === '[::1]'
  );
  const bootTs = String(Date.now());

  async function fetchJson(url) {
    const reqUrl = isOnline
      ? `${url}${url.includes('?') ? '&' : '?'}t=${bootTs}`
      : url;
    const res = await fetch(reqUrl, { cache: isOnline ? 'no-cache' : 'default' });
    if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
    return res.json();
  }

  async function bootstrap() {
    try {
      updateBootProgress(10, '載入學園資料設定檔...');
      const [
        anchors,
        facilities,
        mealsShop,
        tournaments,
        expeditions,
        rivals,
        skills,
        assetsManifest,
        bgmManifest,
        dialogues,
        shopkeeper
      ] = await Promise.all([
        fetchJson('data/anchors.json'),
        fetchJson('data/facilities.json'),
        fetchJson('data/meals_shop.json'),
        fetchJson('data/tournaments.json'),
        fetchJson('data/expeditions.json'),
        fetchJson('data/rivals.json'),
        fetchJson('data/skills.json'),
        fetchJson('data/assets_manifest.json'),
        fetchJson('data/bgm_manifest.json').catch(() => ({ defaultVolume: 0.45, fadeMs: 400, tracks: {} })),
        fetchJson('data/dialogues.json').catch(() => ({})),
        fetchJson('data/shopkeeper.json').catch(() => null)
      ]);

      const assets = {};
      const assetVer = (isOnline && (isLocal || assetsManifest.alwaysFreshAssets === true))
        ? bootTs
        : (assetsManifest.assetVersion || assetsManifest.version || '');
      const assetSuffix = assetVer ? `?v=${encodeURIComponent(String(assetVer))}` : '';
      (assetsManifest.assets || []).forEach((rel) => {
        assets[rel] = `assets/${rel}${assetSuffix}`;
      });

      window.__GAME_BUNDLE__ = {
        anchors,
        facilities,
        mealsShop,
        tournaments,
        expeditions,
        rivals,
        skills,
        assets,
        bgmManifest,
        dialogues,
        shopkeeper
      };

      updateBootProgress(25, '初始化紙娃娃與戰場引擎...');
      if (typeof window.__startAcademyRaiserApp__ === 'function') {
        window.__startAcademyRaiserApp__();
      } else {
        throw new Error('找不到主介面初始化函式 __startAcademyRaiserApp__');
      }
    } catch (err) {
      console.error('Bootstrap failed:', err);
      const txt = document.getElementById('bootStatusText');
      const hint = document.getElementById('bootErrorHint');
      if (txt) txt.textContent = '⚠️ 無法載入外部資料檔';
      if (hint) {
        const isFileProto = location.protocol === 'file:';
        hint.style.display = 'block';
        hint.innerHTML = isFileProto
          ? '瀏覽器安全限制禁止在 <code>file://</code> 下直接讀取 JSON。<br>請上傳至 <b>GitHub Pages</b>，或於專案資料夾執行 <code>python3 -m http.server 8000</code> 後開啟 <code>http://localhost:8000</code>。'
          : `錯誤詳情：<code>${String(err.message || err)}</code><br>請確認 <code>data/</code> 與 <code>assets/</code> 資料夾完整上傳。`;
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
