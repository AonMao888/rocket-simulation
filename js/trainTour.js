/* =========================================================================
   trainTour.js - guided spotlight tour for the Practice Sandbox (train.html)
   Highlights the real Studio controls one at a time. Every explanation is
   bilingual (English + Myanmar). No dependencies, no build step.
   ========================================================================= */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /* --------------------------------------------------------------- steps */
  const STEPS = [
    {
      target: '#teamName', mode: 'vab',
      title: 'Team Name',
      titleMy: 'အဖွဲ့အမည်',
      body: 'Type your team name here. It is painted on the rocket hull in 3D and used for your exported file.',
      bodyMy: 'သင့်အဖွဲ့အမည်ကို ဤနေရာတွင် ရိုက်ထည့်ပါ။ 3D ဒုံးပျံကိုယ်ထည်ပေါ် ပုံနှိပ်ပြီး ထုတ်ယူသည့် ဖိုင်အမည်တွင်လည်း အသုံးပြုသည်။'
    },
    {
      target: '#importMissionBtn', mode: 'vab',
      title: 'Load a Practice Mission',
      titleMy: 'လေ့ကျင့် မစ်ရှင် တင်ရန်',
      body: 'Import a mission_room.json from your teacher. A Mission Brief tab appears with the planet, limits and objectives.',
      bodyMy: 'ဆရာထံမှ mission_room.json ကို တင်သွင်းပါ။ ဂြိုဟ်၊ ကန့်သတ်ချက်နှင့် ရည်မှန်းချက်များ ပါသော Mission Brief တဘ် ပေါ်လာမည်။'
    },
    {
      target: '#catalog', mode: 'vab',
      title: 'VAB Parts Catalog',
      titleMy: 'VAB အစိတ်အပိုင်း စာရင်း',
      body: 'Drag any part onto the stack (or click to add). Drag installed parts up and down to reorder the stages.',
      bodyMy: 'အစိတ်အပိုင်း တစ်ခုကို အစုအပုံပေါ်သို့ ဆွဲထည့်ပါ (သို့) နှိပ်ပြီး ထည့်ပါ။ တပ်ဆင်ပြီးသား အပိုင်းများကို အပေါ်အောက် ဆွဲရွှေ့၍ အစီအစဉ် ပြောင်းနိုင်သည်။'
    },
    {
      target: '#fuelSegmented', mode: 'vab',
      title: 'Engine & Fuel Properties',
      titleMy: 'အင်ဂျင်နှင့် လောင်စာ ဂုဏ်သတ္တိ',
      body: 'Pick a propellant, nozzle, engine scale and chamber pressure. Watch the trade-offs in the stats panel.',
      bodyMy: 'လောင်စာ၊ နော်ဇယ်၊ အင်ဂျင် အတိုင်းအတာနှင့် ချိန်ခွင် ဖိအားကို ရွေးပါ။ အားသာချက်/အားနည်းချက်များကို စာရင်း အကန့်တွင် ကြည့်ပါ။'
    },
    {
      target: '#statsPanel', mode: 'vab',
      title: 'Live Δv & TWR Stats',
      titleMy: 'တိုက်ရိုက် Δv နှင့် TWR စာရင်း',
      body: 'Δv must beat the mission requirement and TWR must be above 1.0 to lift off. Warnings explain what to fix.',
      bodyMy: 'Δv သည် မစ်ရှင် လိုအပ်ချက်ထက် မနည်းရ၊ TWR သည် ၁.၀ ထက် ကြီးမှ လွှတ်တင်နိုင်သည်။ သတိပေးချက်များက ပြင်ဆင်ရမည့်အရာကို ရှင်းပြသည်။'
    },
    {
      target: '.blockly-bar', mode: 'blocks',
      title: 'Blockly Flight Computer',
      titleMy: 'Blockly ပျံသန်းမှု ကွန်ပျူတာ',
      body: 'Snap aerospace blocks together to program throttle, pitch, staging, legs, satellite deployment and recovery.',
      bodyMy: 'အာကာသ ဘလောက်များကို ဆက်စပ်၍ throttle၊ pitch၊ အဆင့်ခွဲ၊ ခြေထောက်၊ ဂြိုဟ်တု လွှတ်ထုတ်မှုနှင့် recovery ကို ပရိုဂရမ် ရေးပါ။'
    },
    {
      target: '.hud-warp', mode: 'launch',
      title: '3D Launch & Time Warp',
      titleMy: '3D လွှတ်တင်ခြင်းနှင့် အချိန်အရှိန်',
      body: 'Press Launch, then use time warp (1×–100×) to fast-forward. Camera: drag to orbit, scroll to zoom, right-drag to pan.',
      bodyMy: 'Launch ကို နှိပ်ပြီး အချိန်အရှိန် (1×–100×) ဖြင့် မြန်စေပါ။ ကင်မရာ- ဆွဲ၍ လှည့်ပါ၊ လှိမ့်၍ ချဲ့ပါ၊ ညာဘက်ဆွဲ၍ ရွှေ့ပါ။'
    },
    {
      target: '#exportBtn', mode: 'vab',
      title: 'Export Practice File',
      titleMy: 'လေ့ကျင့်ခန်း ဖိုင် ထုတ်ယူရန်',
      body: 'Export your practice submission. Remember to enter a real team name first!',
      bodyMy: 'သင့် လေ့ကျင့်ခန်း တင်သွင်းမှုကို ထုတ်ယူပါ။ မတိုင်မီ စစ်မှန်သော အဖွဲ့အမည် ထည့်ရန် မမေ့ပါနှင့်။'
    }
  ];

  /* --------------------------------------------------------------- state */
  let layer = null;
  let spot = null;
  let tip = null;
  let index = 0;
  let currentEl = null;
  let active = false;
  let placeRaf = 0;

  /* ---------------------------------------------------------------- DOM */
  function build() {
    if (layer) return;
    layer = document.createElement('div');
    layer.className = 'tour-layer';
    layer.innerHTML = `
      <div class="tour-spot" id="tourSpot"></div>
      <div class="tour-tip" id="tourTip" role="dialog" aria-live="polite" aria-label="Guided tour">
        <div class="tour-tip-head">
          <span class="tour-step" id="tourStep">Step 1 / 8</span>
          <button class="tour-x" id="tourSkip" type="button" aria-label="Skip tour">×</button>
        </div>
        <h3 id="tourTitle"></h3>
        <h4 id="tourTitleMy" lang="my"></h4>
        <p id="tourBody"></p>
        <p class="tour-body-my" id="tourBodyMy" lang="my"></p>
        <div class="tour-actions">
          <button class="btn btn-ghost btn-sm" id="tourPrev" type="button">Previous</button>
          <button class="btn btn-primary btn-sm" id="tourNext" type="button">Next</button>
        </div>
      </div>`;
    document.body.appendChild(layer);
    spot = $('#tourSpot', layer);
    tip = $('#tourTip', layer);

    $('#tourSkip', layer).addEventListener('click', end);
    $('#tourPrev', layer).addEventListener('click', () => showStep(index - 1));
    $('#tourNext', layer).addEventListener('click', () => {
      if (index >= STEPS.length - 1) end();
      else showStep(index + 1);
    });
    window.addEventListener('resize', schedulePlace);
    window.addEventListener('scroll', schedulePlace, true);
    document.addEventListener('keydown', (e) => {
      if (!active) return;
      if (e.key === 'Escape') end();
      else if (e.key === 'ArrowRight') $('#tourNext', layer).click();
      else if (e.key === 'ArrowLeft') $('#tourPrev', layer).click();
    });
  }

  /* ------------------------------------------------------------- helpers */
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  async function ensureMode(mode) {
    closeDrawers();
    const tab = document.querySelector(`.mode-tab[data-mode="${mode}"]`);
    if (!tab || tab.classList.contains('active')) return;
    tab.click();
    await sleep(340);
  }

  function closeDrawers() {
    const backdrop = $('#drawerBackdrop');
    if (backdrop && backdrop.classList.contains('show')) backdrop.click();
  }

  async function ensureDrawer(el) {
    if (window.innerWidth > 1024) return;
    const panel = el.closest('.parts-panel, .stats-panel');
    if (!panel || panel.classList.contains('open')) return;
    document.querySelector(`.drawer-toggle[data-drawer="${panel.id}"]`)?.click();
    await sleep(340);
  }

  async function waitFor(selector, timeout = 2200) {
    const start = performance.now();
    while (performance.now() - start < timeout) {
      const el = document.querySelector(selector);
      if (el && visible(el)) return el;
      await sleep(60);
    }
    return document.querySelector(selector);
  }

  function schedulePlace() {
    if (!active || !currentEl) return;
    cancelAnimationFrame(placeRaf);
    placeRaf = requestAnimationFrame(place);
  }

  function place() {
    if (!currentEl || !spot || !tip) return;
    const r = currentEl.getBoundingClientRect();
    const pad = 8;
    spot.style.top = `${r.top - pad}px`;
    spot.style.left = `${r.left - pad}px`;
    spot.style.width = `${r.width + pad * 2}px`;
    spot.style.height = `${r.height + pad * 2}px`;

    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    let left = clamp(r.left + r.width / 2 - tw / 2, 12, window.innerWidth - tw - 12);
    let top = r.bottom + 16;
    let placement = 'below';
    // Very tall targets (whole panels): dock the tip near the bottom instead.
    if (r.height > window.innerHeight * 0.6) {
      top = Math.max(12, window.innerHeight - th - 16);
      left = clamp(r.left + 16, 12, window.innerWidth - tw - 12);
    } else if (top + th > window.innerHeight - 12) {
      top = Math.max(12, r.top - th - 16);
      placement = 'above';
    }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    tip.dataset.placement = placement;
    tip.style.setProperty('--arrow-x', `${clamp(r.left + r.width / 2 - left, 18, tw - 18)}px`);
  }

  /* ---------------------------------------------------------------- flow */
  async function showStep(i) {
    if (!active) return;
    index = clamp(i, 0, STEPS.length - 1);
    const step = STEPS[index];
    if (step.mode) await ensureMode(step.mode);
    currentEl = await waitFor(step.target);
    if (!currentEl) {
      if (index < STEPS.length - 1) showStep(index + 1);
      else end();
      return;
    }
    await ensureDrawer(currentEl);
    currentEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    await sleep(330);
    place();

    $('#tourStep', layer).textContent = `Step ${index + 1} / ${STEPS.length}`;
    $('#tourTitle', layer).textContent = step.title;
    $('#tourTitleMy', layer).textContent = step.titleMy;
    $('#tourBody', layer).textContent = step.body;
    $('#tourBodyMy', layer).textContent = step.bodyMy;
    $('#tourPrev', layer).disabled = index === 0;
    $('#tourNext', layer).textContent = index === STEPS.length - 1 ? 'Finish' : 'Next';
  }

  async function start() {
    build();
    active = true;
    layer.classList.add('show');
    document.body.classList.add('tour-open');
    await showStep(0);
  }

  function end() {
    if (!active) return;
    active = false;
    layer?.classList.remove('show');
    document.body.classList.remove('tour-open');
    currentEl = null;
    closeDrawers();
    document.querySelector('.mode-tab[data-mode="vab"]')?.click();
  }

  /* ------------------------------------------------------------ welcome */
  const welcome = document.getElementById('welcomeModal');
  const closeWelcome = () => welcome?.classList.add('is-hidden');
  document.getElementById('welcomeExploreBtn')?.addEventListener('click', closeWelcome);
  document.getElementById('welcomeTourBtn')?.addEventListener('click', () => { closeWelcome(); start(); });
  document.getElementById('tourReplayBtn')?.addEventListener('click', () => { closeWelcome(); start(); });
})();
