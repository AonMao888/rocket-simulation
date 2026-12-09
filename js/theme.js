/* =========================================================================
   theme.js - dark/light mode with localStorage persistence
   Loaded as a classic script in <head> so the saved theme applies before
   the first paint (no flash). Injects the toggle button into the top bar.
   ========================================================================= */
(() => {
  'use strict';

  const STORAGE_KEY = 'of.theme';
  const root = document.documentElement;

  const saved = (() => {
    try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
  })();
  root.dataset.theme = saved === 'light' || saved === 'dark' ? saved : 'dark';

  function paint(btn) {
    const light = root.dataset.theme === 'light';
    btn.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
    btn.setAttribute('title', light ? 'Dark mode' : 'Light mode');
    btn.innerHTML = `<i data-lucide="${light ? 'moon' : 'sun'}"></i>`;
    try { window.lucide?.createIcons?.(); } catch { /* icons are optional */ }
  }

  function inject() {
    if (document.getElementById('themeToggle')) return;
    const bar = document.querySelector('.topbar');
    if (!bar) return;
    const btn = document.createElement('button');
    btn.id = 'themeToggle';
    btn.type = 'button';
    btn.className = 'btn btn-ghost btn-sm theme-btn';
    bar.appendChild(btn);
    paint(btn);
    btn.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      try { localStorage.setItem(STORAGE_KEY, root.dataset.theme); } catch { /* storage may be blocked */ }
      paint(btn);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject);
  else inject();
  window.addEventListener('load', () => {
    const btn = document.getElementById('themeToggle');
    if (btn) paint(btn);
  });
})();
