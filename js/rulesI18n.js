/* =========================================================================
   rulesI18n.js — English ⇄ Burmese switch for rules.html
   Plain (non-module) script so the handbook also works when opened locally.
   Every visible string of the page has a Myanmar translation below.
   ========================================================================= */
(() => {
  'use strict';

  const STORAGE_KEY = 'of.lang';
  const SKIP = 'script, style, noscript, .lang-btn, [data-no-i18n]';

  const MY = {
    /* top bar */
    'COMPETITION HANDBOOK': 'ပြိုင်ပွဲ လက်စွဲ',
    'Portal': 'ပေါ်တယ်',
    'Rules': 'စည်းမျဉ်းများ',
    'Flight School': 'ပျံသန်းကျောင်း',
    'Practice': 'လေ့ကျင့်ရေး',
    'Enter Studio': 'စတူဒီယို ဝင်ရန်',

    /* hero */
    'Orbital Forge · Inter-school competition': 'Orbital Forge · ကျောင်းများအကြား ပြိုင်ပွဲ',
    'Competition': 'ပြိုင်ပွဲ',
    'Handbook': 'လက်စွဲ',
    'Everything a school team needs to know before launch day: eligibility, mission categories, submission format, scoring and fair play.':
      'လွှတ်တင်မည့်နေ့ မတိုင်မီ ကျောင်းအဖွဲ့ တစ်ဖွဲ့ သိထားရမည့် အရာအားလုံး- အရည်အချင်း၊ မစ်ရှင် အမျိုးအစားများ၊ တင်သွင်းမှု ပုံစံ၊ အမှတ်ပေးခြင်းနှင့် တရားမျှတမှု။',
    'Practice Sandbox': 'လေ့ကျင့်ရေး ခန်း',

    /* 1 · overview */
    'Overview': 'အကျဉ်းချုပ်',
    'Orbital Forge is a team engineering competition. Each school enters one or more teams that design a launch vehicle, program its autonomous flight computer, and fly a mission defined by the organisers.':
      'Orbital Forge သည် အဖွဲ့လိုက် အင်ဂျင်နီယာ ပြိုင်ပွဲ ဖြစ်သည်။ ကျောင်းတစ်ကျောင်းမှ အဖွဲ့ တစ်ဖွဲ့ သို့မဟုတ် ထို့ထက် ပိုယှဉ်ပြိုင်နိုင်ပြီး လွှတ်တင်ယာဉ် ဒီဇိုင်းဆွဲခြင်း၊ အလိုအလျောက် ပျံသန်းရေး ကွန်ပျူတာ ပရိုဂရမ်ရေးခြင်းနှင့် ကျင်းပသူများ သတ်မှတ်သည့် မစ်ရှင်ကို ပျံသန်းခြင်း ပြုကြသည်။',
    'All software runs locally and offline. Nothing is installed on the competition machines except this folder.':
      'ဆော့ဖ်ဝဲ အားလုံးသည် ဒေသတွင်း၌ အော့ဖ်လိုင်း လည်ပတ်သည်။ ဤဖိုလ်ဒါမှလွဲ၍ ပြိုင်ပွဲ ကွန်ပျူတာများတွင် မည်သည့်အရာမှ ထည့်သွင်းရန် မလိုပါ။',

    /* 2 · teams */
    'Eligibility & teams': 'အရည်အချင်းနှင့် အဖွဲ့များ',
    'Team size': 'အဖွဲ့ အရွယ်အစား',
    '2–4 students per team, all from the same school. Each team registers a unique team name and a school name.':
      'အဖွဲ့တစ်ဖွဲ့လျှင် ကျောင်းသား ၂–၄ ဦး၊ အားလုံး တူညီသော ကျောင်းမှ ဖြစ်ရမည်။ အဖွဲ့တိုင်း ထူးခြားသော အဖွဲ့အမည်နှင့် ကျောင်းအမည်ကို မှတ်ပုံတင်ရသည်။',
    'School identity': 'ကျောင်း ကိုယ်ပိုင်လက္ခဏာ',
    'The school name is printed in the submission and on the leaderboard, so results can be grouped per school.':
      'ကျောင်းအမည်ကို တင်သွင်းမှုတွင်လည်းကောင်း၊ အဆင့်စာရင်းတွင်လည်းကောင်း ဖော်ပြသဖြင့် ရလဒ်များကို ကျောင်းအလိုက် စုစည်းနိုင်သည်။',
    'Supervision': 'ကြီးကြပ်မှု',
    'Teams compete under a teacher or mentor who is responsible for the equipment and fair play.':
      'အဖွဲ့များသည် ကိရိယာနှင့် တရားမျှတမှုအတွက် တာဝန်ရှိသော ဆရာ သို့မဟုတ် လမ်းညွှန်သူအောက်တွင် ယှဉ်ပြိုင်ကြသည်။',

    /* 3 · categories */
    'Mission categories': 'မစ်ရှင် အမျိုးအစားများ',
    'Category': 'အမျိုးအစား',
    'Objective': 'ရည်မှန်းချက်',
    'Key skills': 'အဓိက ကျွမ်းကျင်မှုများ',
    'Orbit Insertion': 'ပတ်လမ်း ဝင်ရောက်မှု',
    'Reach the target orbit altitude around the assigned body.': 'သတ်မှတ်ထားသော ဂြိုဟ်ပတ်လမ်းအတွင်း ပစ်မှတ် အမြင့်သို့ ရောက်ရှိရန်။',
    'Δv budget, TWR, staging': 'Δv ဘတ်ဂျက်၊ TWR၊ အဆင့်ခွဲခြင်း',
    'Satellite Deployment': 'ဂြိုဟ်တု လွှတ်ထုတ်မှု',
    'Reach orbit and deploy the satellite inside the target window.': 'ပတ်လမ်းသို့ ရောက်ပြီး ပစ်မှတ် အကွင်းအဝန်းအတွင်း ဂြိုဟ်တုကို လွှတ်ထုတ်ရန်။',
    'Precision timing, sensors': 'တိကျသော အချိန်ကိုက်မှု၊ ဆင်ဆာများ',
    'Planetary Landing': 'ဂြိုဟ်ပေါ် ဆင်းသက်မှု',
    'Land softly (< 5 m/s) on the target body.': 'ပစ်မှတ်ဂြိုဟ်ပေါ်တွင် ညင်သာစွာ (၅ m/s အောက်) ဆင်းသက်ရန်။',
    'Descent guidance, legs': 'ဆင်းသက်မှု လမ်းညွှန်၊ ခြေထောက်များ',
    'Round-Trip Return': 'အသွားအပြန် ပြန်လည်ခြင်း',
    'Travel to the target, land or orbit, burn back and splash down on Earth.':
      'ပစ်မှတ်သို့ သွားပါ၊ ဆင်းသက်ပါ သို့မဟုတ် ပတ်လမ်းဝင်ပါ၊ ပြန်လောင်ပြီး ကမ္ဘာပေါ် ဆင်းသက်ရန်။',
    'Full mission planning, recovery': 'မစ်ရှင် အပြည့်အစုံ စီမံခြင်း၊ ပြန်လည်ထိန်းသိမ်းရေး',
    'The judge assigns one mission room per round. Rooms define gravity, pressure, distance and milestone thresholds.':
      'အကဲဖြတ်သူသည် တစ်ပတ်လျှင် မစ်ရှင်အခန်း တစ်ခန်း သတ်မှတ်သည်။ အခန်းများက ဆွဲငင်အား၊ ဖိအား၊ အကွာအဝေးနှင့် မှတ်တိုင် သတ်မှတ်ချက်များကို သတ်မှတ်သည်။',

    /* 4 · equipment */
    'Equipment & software': 'ကိရိယာနှင့် ဆော့ဖ်ဝဲ',
    'Machines': 'ကွန်ပျူတာများ',
    'Any laptop with a modern browser (Chrome, Edge, Firefox, Safari) and a mouse. Tablets work with touch.':
      'Chrome၊ Edge၊ Firefox၊ Safari ကဲ့သို့ ခေတ်မီ ဘရောက်ဇာနှင့် မောက်စ်ပါသော လက်တော့ပ်မည်သည့်ခုမဆို ရသည်။ တက်ဘလက်များကို ထိနှိပ်ဖြင့် အသုံးပြုနိုင်သည်။',
    'Offline': 'အော့ဖ်လိုင်း',
    'The simulator is fully offline: no internet is needed during the event.': 'သရုပ်ပြစနစ်သည် အပြည့်အဝ အော့ဖ်လိုင်း ဖြစ်သည်- ပွဲအတွင်း အင်တာနက် မလိုပါ။',
    'Submission files': 'တင်သွင်းမှု ဖိုင်များ',
    'Only JSON files are exchanged. Bring a USB drive or shared folder for the check-in desk.':
      'JSON ဖိုင်များသာ ဖလှယ်သည်။ စစ်ဆေးရေးခန်းအတွက် USB ဒရိုက် သို့မဟုတ် မျှဝေ ဖိုလ်ဒါ ယူလာပါ။',

    /* 5 · submission */
    'Submission rules': 'တင်သွင်းမှု စည်းမျဉ်းများ',
    'Export from the Studio as': 'စတူဒီယိုမှ',
    '. The file must contain:': 'အမည်ဖြင့် ထုတ်ယူပါ။ ဖိုင်တွင် ပါဝင်ရမည့်အရာများ-',
    'The official team name and school name (no placeholders).': 'တရားဝင် အဖွဲ့အမည်နှင့် ကျောင်းအမည် (အစားထိုး စာသား မပါရ)။',
    'The complete rocket parts stack and engine configuration.': 'ဒုံးပျံ အစိတ်အပိုင်း စုစည်းမှု အပြည့်အစုံနှင့် အင်ဂျင် တပ်ဆင်မှု။',
    'The Blockly flight program.': 'Blockly ပျံသန်းမှု ပရိုဂရမ်။',
    'The mission room the team worked against.': 'အဖွဲ့ လုပ်ကိုင်ခဲ့သော မစ်ရှင်အခန်း။',
    'Submissions are checked at the check-in desk. Files with a missing team name, invalid parts or a different mission room are returned for fixing before the deadline.':
      'တင်သွင်းမှုများကို စစ်ဆေးရေးခန်းတွင် စစ်ဆေးသည်။ အဖွဲ့အမည် မပါသော၊ အစိတ်အပိုင်း မမှန်သော သို့မဟုတ် မတူညီသော မစ်ရှင်အခန်း ပါသော ဖိုင်များကို သတ်မှတ်ချိန် မတိုင်မီ ပြင်ဆင်ရန် ပြန်ပေးသည်။',

    /* 6 · scoring */
    'Scoring': 'အမှတ်ပေးခြင်း',
    'Component': 'အစိတ်အပိုင်း',
    'Max': 'အမြင့်ဆုံး',
    'Notes': 'မှတ်ချက်',
    'Mission objectives': 'မစ်ရှင် ရည်မှန်းချက်များ',
    'Full mission success.': 'မစ်ရှင် အပြည့်အဝ အောင်မြင်မှု။',
    'Milestone accuracy': 'မှတ်တိုင် တိကျမှု',
    'Staging altitude, satellite zone, return corridor.': 'အဆင့်ခွဲ အမြင့်၊ ဂြိုဟ်တု အကွင်းအဝန်း၊ ပြန်လည်ဝင်ရောက်မှု လမ်းကြော။',
    'Remaining fuel': 'ကျန်ရှိ လောင်စာ',
    'Efficiency of the design and program.': 'ဒီဇိုင်းနှင့် ပရိုဂရမ်၏ ထိရောက်မှု။',
    'Safe landing / return': 'ဘေးကင်း ဆင်းသက်မှု / ပြန်လည်ခြင်း',
    'Touchdown speed and survival.': 'ဆင်းသက်မှု အလျင်နှင့် ရှင်သန်မှု။',
    'Penalties apply for exceeding the budget or burning up on Earth re-entry. Ties break on completion, fuel, flight time and touchdown speed.':
      'ဘတ်ဂျက် ကျော်လွန်ခြင်း သို့မဟုတ် ကမ္ဘာ့လေထု ပြန်ဝင်စဉ် မီးလောင်ခြင်းအတွက် ဒဏ်များ ကျသင့်သည်။ အမှတ်တူပါက အောင်မြင်မှု၊ လောင်စာ၊ ပျံသန်းချိန်နှင့် ဆင်းသက်မှု အလျင်ဖြင့် ဆုံးဖြတ်သည်။',

    /* 7 · fair play */
    'Fair play & integrity': 'တရားမျှတမှုနှင့် ရိုးသားမှု',
    'Own work': 'ကိုယ်ပိုင် လုပ်ဆောင်မှု',
    'Rockets and programs must be built by the team during the event or in supervised preparation sessions.':
      'ဒုံးပျံနှင့် ပရိုဂရမ်များကို အဖွဲ့ဝင်များက ပွဲအတွင်း သို့မဟုတ် ကြီးကြပ်မှုရှိသော ပြင်ဆင်မှု ကဏ္ဍများတွင် တည်ဆောက်ရမည်။',
    'No copying': 'ကူးယူခြင်း မပြုရ',
    'Sharing submission files between teams leads to disqualification of both teams.':
      'အဖွဲ့များကြား တင်သွင်းမှု ဖိုင်များ မျှဝေပါက အဖွဲ့နှစ်ဖွဲ့စလုံး အရည်အချင်း ပျက်စေသည်။',
    'Deadlines': 'သတ်မှတ်ချိန်များ',
    'Late submissions are not evaluated unless the judges grant an extension.':
      'အကဲဖြတ်သူများ သက်တမ်းတိုးခွင့် မပြုလျှင် နောက်ကျ တင်သွင်းမှုများကို အကဲမဖြတ်ပါ။',

    /* 8 · support */
    'Support': 'အကူအညီ',
    'Questions before the event: contact your regional organiser. During the event: raise your hand at the mission control desk.':
      'ပွဲ မတိုင်မီ မေးခွန်းများ- သင့်ဒေသဆိုင်ရာ ကျင်းပသူကို ဆက်သွယ်ပါ။ ပွဲအတွင်း- မစ်ရှင် ထိန်းချုပ်ရေး ကောင်တာတွင် လက်ထောင်ပါ။',
    'Read the Flight School': 'ပျံသန်းကျောင်း ဖတ်ရန်',
    'Practice first': 'ဦးစွာ လေ့ကျင့်ပါ'
  };

  /* ------------------------------------------------------------- engine */
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const hasLetters = (s) => /[\p{L}]/u.test(s);
  const lead = (s) => s.match(/^\s*/)[0];
  const trail = (s) => s.match(/\s*$/)[0];

  const originals = new Map();

  function collect() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!hasLetters(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent || parent.closest(SKIP)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) originals.set(walker.currentNode, walker.currentNode.nodeValue);
  }

  function apply(lang) {
    const my = lang === 'my';
    for (const [node, src] of originals) {
      if (my) {
        const t = MY[norm(src)];
        if (t != null) node.nodeValue = lead(src) + t + trail(src);
      } else {
        node.nodeValue = src;
      }
    }
    document.documentElement.lang = my ? 'my' : 'en';
    document.body.classList.toggle('lang-my', my);
  }

  function init() {
    const btn = document.getElementById('langToggle');
    if (!btn) return;
    const segments = [...btn.querySelectorAll('.lang-seg')];
    let lang = 'en';
    try { lang = localStorage.getItem(STORAGE_KEY) === 'my' ? 'my' : 'en'; } catch { /* storage unavailable */ }

    const paint = () => {
      const my = lang === 'my';
      segments.forEach((seg) => seg.classList.toggle('active', seg.dataset.lang === (my ? 'my' : 'en')));
      btn.setAttribute('aria-label', my ? 'Switch language to English' : 'Switch language to Burmese');
      btn.setAttribute('title', my ? 'Switch to English' : 'Switch to Burmese');
      btn.setAttribute('aria-pressed', String(my));
    };

    collect();
    apply(lang);
    paint();

    btn.addEventListener('click', () => {
      lang = lang === 'en' ? 'my' : 'en';
      apply(lang);
      paint();
      try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
