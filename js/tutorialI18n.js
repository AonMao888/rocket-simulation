/* =========================================================================
   tutorialI18n.js — English ⇄ Burmese switch for tutorial.html
   Plain (non-module) script so it also works when the page is opened locally.
   Translations are keyed by the exact English text in the page. Anything
   without a key simply stays in English, so the dictionary can be extended
   section by section without touching the markup.
   ========================================================================= */
(() => {
  'use strict';

  const STORAGE_KEY = 'of.lang';
  const SKIP = 'script, style, noscript, .lang-btn, [data-no-i18n]';

  /* ----------------------------------------------------- hero headline */
  const HTML_MY = {
    heroTitle: 'သင့်ဒုံးပျံကို <span>တည်ဆောက်</span>၊ <span>ကုဒ်ရေး</span> ပြီး <span>ပျံသန်း</span> ရန် သင်ယူပါ။',
    heroLead: 'Orbital Forge ပြိုင်ပွဲရှိ အရာအားလုံးကို တစ်နေရာတည်းတွင် ဖတ်ရှုနိုင်ပါသည်။ ပြိုင်ပွဲတစ်ပတ် လည်ပတ်ပုံ၊ VAB ထိန်းချုပ်မှုတိုင်း၊ Blockly အဘိဓာန် အပြည့်အစုံ၊ ပျံသန်းမှု HUD နှင့် ကင်မရာ ခလုတ်များ၊ အကဲဖြတ်သူ၏ ကွန်ဆိုးလ် ပါဝင်သည်။ မာတိကာမှ မည်သည့်အခန်းကိုမဆို ခုန်ကြည့်နိုင်သည် သို့မဟုတ် စတူဒီယိုထဲရှိ <b>?</b> ခလုတ်များကို နှိပ်ပါ။'
  };

  /* -------------------------------------------------- aria/title labels */
  const ATTR_MY = {
    'Table of contents': 'မာတိကာ',
    'Close contents': 'မာတိကာကို ပိတ်',
    'Primary': 'အဓိက'
  };

  /* --------------------------------------------------------- dictionary */
  const MY = {
    /* top bar */
    'FLIGHT SCHOOL · FIELD MANUAL': 'ပျံသန်းရေးလေ့ကျင့်ကျောင်း · ကွင်းဆင်းလက်စွဲ',
    'Studio': 'စတူဒီယို',
    'Console': 'ကွန်ဆိုးလ်',
    'Flight School': 'ပျံသန်းကျောင်း',
    'Portal': 'ပေါ်တယ်',
    'Launch': 'လွှတ်တင်',

    /* table of contents */
    'Field Manual': 'ကွင်းဆင်းလက်စွဲ',
    'A · Competition': 'A · ပြိုင်ပွဲ',
    'B · Vehicle Assembly': 'B · ယာဉ်တည်ဆောက်ရေး',
    'C · Flight Computer': 'C · ပျံသန်းမှုကွန်ပျူတာ',
    'D · Launch & Flight': 'D · လွှတ်တင်ခြင်းနှင့် ပျံသန်းခြင်း',
    'E · Judge Console': 'E · အကဲဖြတ်ကွန်ဆိုးလ်',
    'F · Reference': 'F · ရည်ညွှန်း',
    'Overview': 'အကျဉ်းချုပ်',
    'The competition loop': 'ပြိုင်ပွဲလည်ပတ်မှု',
    'Quick-start checklist': 'အမြန်စတင်စစ်ဆေးစာရင်း',
    'VAB overview': 'VAB အကျဉ်းချုပ်',
    'Drag & drop assembly': 'ဆွဲယူတပ်ဆင်ခြင်း',
    'Part catalog': 'အစိတ်အပိုင်းစာရင်း',
    'Engines & propellant': 'အင်ဂျင်နှင့် လောင်စာ',
    'Live engineering stats': 'တိုက်ရိုက်အင်ဂျင်နီယာစာရင်း',
    'Mission design tips': 'မစ်ရှင်ဒီဇိုင်းအကြံပြုချက်',
    'Blockly workspace': 'Blockly လုပ်ငန်းခွင်',
    'Block dictionary': 'ဘလောက်အဘိဓာန်',
    'Telemetry sensors': 'တယ်လီမီတာဆင်ဆာ',
    'Program examples': 'ပရိုဂရမ်နမူနာများ',
    'Gravity turn': 'ဆွဲငင်အားအသုံးချ လှည့်ခြင်း',
    'Powered landing': 'အင်ဂျင်ဖြင့် ဆင်းသက်ခြင်း',
    'Launch console': 'လွှတ်တင်ကွန်ဆိုးလ်',
    'Flight HUD': 'ပျံသန်းမှု HUD',
    'Time warp': 'အချိန်အရှိန်',
    'Camera controls': 'ကင်မရာထိန်းချုပ်မှု',
    'Running the field': 'အဖွဲ့များကို အကဲဖြတ်ခြင်း',
    'Scoring & leaderboard': 'အမှတ်ပေးခြင်းနှင့် အဆင့်စာရင်း',
    'Glossary': 'ဝေါဟာရ',

    /* hero */
    'Flight School · Interactive field manual': 'ပျံသန်းရေးလေ့ကျင့်ကျောင်း · အပြန်အလှန်ကွင်းဆင်းလက်စွဲ',
    'Everything in the Orbital Forge competition in one place: how a round works, every VAB control, the full Blockly dictionary, flight HUD and camera keys, and the judge\'s evaluation console. Jump to any chapter from the contents, or press the ? buttons inside the Studio.':
      'Orbital Forge ပြိုင်ပွဲရှိ အရာအားလုံးကို တစ်နေရာတည်းတွင် ဖတ်ရှုနိုင်ပါသည်။ ပြိုင်ပွဲတစ်ပတ် လည်ပတ်ပုံ၊ VAB ထိန်းချုပ်မှုတိုင်း၊ Blockly အဘိဓာန် အပြည့်အစုံ၊ ပျံသန်းမှု HUD နှင့် ကင်မရာ ခလုတ်များ၊ အကဲဖြတ်သူ၏ ကွန်ဆိုးလ် ပါဝင်သည်။ မာတိကာမှ မည်သည့်အခန်းကိုမဆို ခုန်ကြည့်နိုင်သည် သို့မဟုတ် စတူဒီယိုထဲရှိ ? ခလုတ်များကို နှိပ်ပါ။',
    'Open the Studio': 'စတူဒီယို ဖွင့်ရန်',
    'Judge Console': 'အကဲဖြတ် ကွန်ဆိုးလ်',
    'How a round works': 'ပြိုင်ပွဲတစ်ပတ် လည်ပတ်ပုံ',
    'Rocket parts': 'ဒုံးပျံအစိတ်အပိုင်း',
    'Propellants': 'လောင်စာအမျိုးအစား',
    'Max time warp': 'အမြင့်ဆုံး အချိန်အရှိန်',
    'Max score': 'အမြင့်ဆုံးအမှတ်',

    /* section A */
    'Competition overview': 'ပြိုင်ပွဲအကျဉ်းချုပ်',
    'Orbital Forge is a two-role competition. A judge defines a planetary mission room with its physics envelope and rules, teams engineer a launch vehicle and an autonomous flight program, and every submission is re-flown inside the same deterministic simulation so the leaderboard is comparable.':
      'Orbital Forge သည် အခန်းကဏ္ဍနှစ်ခုပါ ပြိုင်ပွဲ ဖြစ်သည်။ အကဲဖြတ်သူက ဂြိုဟ်မစ်ရှင် အခန်းကို ရူပဗေဒ သတ်မှတ်ချက်များနှင့် စည်းမျဉ်းများဖြင့် သတ်မှတ်သည်။ အဖွဲ့များက လွှတ်တင်ယာဉ်နှင့် အလိုအလျောက် ပျံသန်းရေး ပရိုဂရမ်ကို ဒီဇိုင်းဆွဲကြသည်။ တင်သွင်းမှုတိုင်းကို တူညီသော တိကျသည့် သရုပ်ပြ စနစ်ထဲတွင် ပြန်လည် ပျံသန်းစေသဖြင့် အဆင့်စာရင်းကို နှိုင်းယှဉ်နိုင်သည်။',
    'Student engineering': 'ကျောင်းသား အင်ဂျင်နီယာ',
    'Judge mission control': 'အကဲဖြတ် မစ်ရှင် ထိန်းချုပ်ရေး',
    'What wins': 'အနိုင်ရရန် အချက်',
    'Design the rocket in the 3D assembly bay, program the flight computer with aerospace blocks, test-fly the mission, then export a submission file.':
      '3D တပ်ဆင်ရေး ခန်းမထဲတွင် ဒုံးပျံကို ဒီဇိုင်းဆွဲပါ၊ အာကာသ ဘလောက်များဖြင့် ပျံသန်းမှု ကွန်ပျူတာကို ပရိုဂရမ်ရေးပါ၊ မစ်ရှင်ကို စမ်းသပ် ပျံသန်းပါ၊ ထို့နောက် တင်သွင်းမှု ဖိုင်ကို ထုတ်ယူပါ။',
    'Author the mission room, publish it to the field, import every team file, then run the evaluation arena and publish the leaderboard.':
      'မစ်ရှင် အခန်းကို ရေးဆွဲပါ၊ ကွင်းအတွက် ထုတ်ဝေပါ၊ အဖွဲ့ ဖိုင်အားလုံးကို တင်သွင်းပါ၊ ထို့နောက် အကဲဖြတ်ခန်းကို လည်ပတ်ပြီး အဆင့်စာရင်းကို ထုတ်ပြန်ပါ။',
    'Mission success first, then remaining propellant, touchdown speed, budget and mass efficiency, and flight time. Maximum score is 1000.':
      'မစ်ရှင် အောင်မြင်မှု ပထမ၊ ထို့နောက် ကျန်ရှိ လောင်စာ၊ ဆင်းသက်မှု အလျင်၊ ဘတ်ဂျက်နှင့် ထုထည် ထိရောက်မှု၊ ပျံသန်းချိန်။ အမြင့်ဆုံး အမှတ် 1000။',
    'Deterministic flights.': 'တိကျသော ပျံသန်းမှုများ။',
    'The judge re-flies your program against the same physics clock used in the Studio, so your test flights are representative of the scored run. Time warp speeds the physics and your program together.':
      'အကဲဖြတ်သူက သင့်ပရိုဂရမ်ကို စတူဒီယိုတွင် အသုံးပြုသည့် တူညီသော ရူပဗေဒ နာရီဖြင့် ပြန်လည် ပျံသန်းစေသဖြင့် သင့် စမ်းသပ် ပျံသန်းမှုများသည် အမှတ်ပေးမည့် ပြေးပွဲကို ကိုယ်စားပြုသည်။ အချိန်အရှိန်က ရူပဗေဒနှင့် သင့်ပရိုဂရမ်ကို အတူတကွ မြန်စေသည်။',

    /* workflow */
    'One round is a three-step loop between the Judge Console and the Student Studio.':
      'တစ်ပတ်လျှင် အကဲဖြတ်ကွန်ဆိုးလ်နှင့် ကျောင်းသားစတူဒီယိုကြား အဆင့်သုံးဆင့် လည်ပတ်မှု ဖြစ်သည်။',
    'Pick the destination (Moon, Mars, Saturn or Custom), tune gravity, pressure, distance, target radius, orbit altitude and transfer Δv. Add budget, mass and touchdown limits. Export':
      'ဂြိုဟ် (လ၊ အင်္ဂါ၊ စနေ သို့မဟုတ် ကိုယ်ပိုင်) ကို ရွေးပါ၊ ဆွဲငင်အား၊ လေထုဖိအား၊ အကွာအဝေး၊ ပတ်လမ်းအမြင့်နှင့် transfer Δv ကို ချိန်ညှိပါ။ ဘတ်ဂျက်၊ ထုထည်နှင့် ဆင်းသက်မှု ကန့်သတ်ချက်များ ထည့်ပါ။ ထုတ်ယူရန်',
    'and hand it to the teams.': 'ကို အဖွဲ့များထံ ပေးအပ်ပါ။',
    'Judge': 'အကဲဖြတ်သူ',
    'Student': 'ကျောင်းသား',
    'Running locally': 'ဒေသတွင်း လည်ပတ်ခြင်း',
    'Set the room physics + constraints': 'အခန်း၏ ရူပဗေဒနှင့် စည်းမျဉ်းများ သတ်မှတ်ပါ',
    'No build step. Any static server works:': 'ဘီယာ လုပ်ရန် မလိုပါ။ မည်သည့် static ဆာဗာမဆို အသုံးပြုနိုင်သည်။',
    'Export': 'ထုတ်ယူ',
    'Set the mission room': 'မစ်ရှင်အခန်း သတ်မှတ်ပါ',
    'Engineer & fly': 'တည်ဆောက်ပြီး ပျံသန်းပါ',
    'Evaluate the field': 'အဖွဲ့များကို အကဲဖြတ်ပါ',
    'Pick the destination (Moon, Mars, Saturn or Custom), tune gravity, pressure, distance, target radius, orbit altitude and transfer Δv. Add budget, mass and touchdown limits. Export mission_room.json and hand it to the teams.':
      'ပထမဆုံး ဂြိုဟ် (လ၊ အင်္ဂါ၊ စနေ သို့မဟုတ် ကိုယ်ပိုင်) ကို ရွေးပါ၊ ဆွဲငင်အား၊ လေထုဖိအား၊ အကွာအဝေး၊ ပတ်လမ်းအမြင့်နှင့် transfer Δv ကို ချိန်ညှိပါ။ ဘတ်ဂျက်၊ ထုထည်နှင့် ဆင်းသက်မှု ကန့်သတ်ချက်များကို ထည့်ပါ။ mission_room.json ကို ထုတ်ယူပြီး အဖွဲ့များကို ပေးပါ။',
    'Import the room, assemble the rocket, write the autonomous program, test-fly in 3D, iterate until the mission is reliable, then export [TeamName]_submission.json.':
      'မစ်ရှင်ကို တင်သွင်းပါ၊ ဒုံးပျံကို စုစည်းပါ၊ အလိုအလျောက် ပရိုဂရမ်ကို ရေးပါ၊ 3D ဖြင့် စမ်းသပ်ပျံသန်းပြီး ယုံကြည်ရလောက်သည်အထိ ပြင်ဆင်ပါ။ ထို့နောက် [TeamName]_submission.json ကို ထုတ်ယူပါ။',
    'Import every submission, run each flight in the arena (animated or headless), and read the leaderboard: success, fuel, time and touchdown speed.':
      'တင်သွင်းမှုအားလုံးကို တင်သွင်းပါ၊ ပြိုင်ပွဲဝင် တစ်ဦးချင်းစီ၏ ပျံသန်းမှုကို ကွင်းထဲတွင် (ရွေ့လျားစွာ သို့မဟုတ် နောက်ခံဖြင့်) လည်ပတ်ပြီး အဆင့်စာရင်းမှ အောင်မြင်မှု၊ လောင်စာ၊ အချိန်နှင့် ဆင်းသက်မှု အလျင်ကို ကြည့်ပါ။',
    'What travels between the roles': 'အခန်းကဏ္ဍများကြား ကူးပြောင်းသော အရာများ',
    'Judge → students. The planetary envelope and competition constraints.':
      'အကဲဖြတ်သူမှ ကျောင်းသားများထံ။ ဂြိုဟ်ဆိုင်ရာ သတ်မှတ်ချက်များနှင့် ပြိုင်ပွဲ စည်းမျဉ်းများ။',
    'Students → judge. Your parts stack, engine configuration, Blockly program and stats.':
      'ကျောင်းသားများမှ အကဲဖြတ်သူထံ။ သင့် အစိတ်အပိုင်းများ၊ အင်ဂျင် တပ်ဆင်မှု၊ Blockly ပရိုဂရမ်နှင့် စာရင်းအင်းများ။',
    'Keep the room in sync.': 'အခန်းနှင့် ကိုက်ညီအောင် ထားပါ။',
    'Submissions carry a copy of the room they were built against. If a team designed for a different planet, goal or orbit, the judge flags it as ⚠ other room in the roster.':
      'တင်သွင်းမှုများတွင် မိမိ တည်ဆောက်ခဲ့သည့် အခန်း၏ မိတ္တူ ပါဝင်သည်။ အဖွဲ့တစ်ဖွဲ့က မတူညီသော ဂြိုဟ်၊ ရည်မှန်းချက် သို့မဟုတ် ပတ်လမ်းအတွက် ဒီဇိုင်းဆွဲထားပါက အကဲဖြတ်သူက အဖွဲ့စာရင်းတွင် ⚠ အခြားအခန်း ဟု အလံပြသည်။',

    /* section B */
    'Vehicle Assembly Building (VAB)': 'ယာဉ်တည်ဆောက်ရေး အဆောက်အအုံ (VAB)',
    'The VAB is the left half of the Studio. Build the stack, tune the engine, and watch the engineering numbers update live before spending a single second in flight.':
      'VAB သည် စတူဒီယို၏ ဘယ်ဘက်တစ်ဝက်ဖြစ်သည်။ အစိတ်အပိုင်းများကို စုစည်းပါ၊ အင်ဂျင်ကို ချိန်ညှိပါ၊ ပျံသန်းရန် တစ်စက္ကန့်မျှ မကုန်မီ အင်ဂျင်နီယာ ကိန်းဂဏန်းများကို တိုက်ရိုက် ကြည့်ပါ။',
    'Left panel': 'ဘယ်ဘက် အကန့်',
    'Center 3D bay': 'အလယ် 3D ခန်း',
    'Right panel': 'ညာဘက် အကန့်',
    'Add a part': 'အစိတ်အပိုင်း ထည့်ရန်',
    'Reorder': 'အစီအစဉ် ပြောင်းရန်',
    'Row buttons': 'တန်းခလုတ်များ',
    'Propellant chemistry': 'လောင်စာ ဓာတုဗေဒ',
    'Nozzle type': 'နော်ဇယ် အမျိုးအစား',
    'Engine scale & chamber pressure': 'အင်ဂျင် အတိုင်းအတာနှင့် ချိန်ခွင်ဖိအား',
    'Mission-specific design tips': 'မစ်ရှင် အလိုက် ဒီဇိုင်း အကြံပြုချက်',
    'Moon': 'လ',
    'Mars': 'အင်္ဂါ',
    'Saturn': 'စနေ',
    'Round trip': 'အသွားအပြန်',

    /* section C */
    'Blockly flight computer': 'Blockly ပျံသန်းမှု ကွန်ပျူတာ',
    'Your program is the rocket\'s autopilot. It runs on the same simulation clock as the physics, so a wait 3 seconds block waits three simulated seconds, faster at time warp.':
      'သင့်ပရိုဂရမ်သည် ဒုံးပျံ၏ အော်တိုပြိုင်လော့ ဖြစ်သည်။ ရူပဗေဒနှင့် အတူ တူညီသော သရုပ်ပြ နာရီပေါ်တွင် လည်ပတ်သည်။ ထို့ကြောင့် wait 3 seconds ဘလောက်သည် သုံးစက္ကန့် စောင့်ပြီး အချိန်အရှိန်တွင် ပိုမြန်သည်။',
    'Toolbox': 'ကိရိယာဗူး',
    'Workspace': 'လုပ်ငန်းခွင်',
    'Starter program': 'အစပျိုး ပရိုဂရမ်',
    'Block-by-block dictionary': 'ဘလောက်တစ်ခုချင်း အဘိဓာန်',
    'How sensors behave': 'ဆင်ဆာများ မည်သို့ ပြုမူသည်',

    /* section D */
    'Launch & mission flight': 'လွှတ်တင်ခြင်းနှင့် မစ်ရှင် ပျံသန်းမှု',
    'The third Studio tab flies your rocket in 3D. The physics clock, your Blockly program and the HUD all run together, so what you see is exactly what the judge will re-run.':
      'စတူဒီယို၏ တတိယ တဘ်သည် သင့်ဒုံးပျံကို 3D ဖြင့် ပျံသန်းစေသည်။ ရူပဗေဒ နာရီ၊ သင့် Blockly ပရိုဂရမ်နှင့် HUD အားလုံး အတူ လည်ပတ်သဖြင့် သင်မြင်ရသည့်အတိုင်း အကဲဖြတ်သူလည်း ပြန်လည် လည်ပတ်မည် ဖြစ်သည်။',
    'Mission phases': 'မစ်ရှင် အဆင့်များ',
    'Reading the Flight HUD': 'ပျံသန်းမှု HUD ဖတ်ရှုပုံ',
    '3D camera controls': '3D ကင်မရာ ထိန်းချုပ်မှု',
    'Camera presets': 'ကင်မရာ ကြိုတင်ရွေးချယ်မှုများ',
    'Follow rocket': 'ဒုံးပျံကို လိုက်ကြည့်',
    'Planet / orbit overview': 'ဂြိုဟ် / ပတ်လမ်း မြင်ကွင်း',
    'Launchpad view': 'လွှတ်တင်စင် မြင်ကွင်း',

    /* advanced mission features */
    'Satellite Payload': 'ဂြိုဟ်တု တင်ဆောင်မှု',
    'Payload Fairing': 'ပါဝါယိုက် အကာအကွယ်',
    'Heat Shield': 'အပူကာဒိုင်း',
    'Parachute': 'ဆင်းသက်လေထီး',
    'deploy satellite payload': 'ဂြိုဟ်တု တင်ဆောင်မှုကို လွှတ်ထုတ်ရန်',
    'deploy heat shield / parachute': 'အပူကာဒိုင်း / လေထီး ဖြန့်ရန်',
    'set heading towards': 'ဦးတည်ချက် သတ်မှတ်ရန်',
    'distance to Earth': 'ကမ္ဘာနှင့် အကွာအဝေး',
    'distance to target planet': 'ပစ်မှတ်ဂြိုဟ်နှင့် အကွာအဝေး',
    'orbital altitude': 'ပတ်လမ်းအမြင့်',
    'is in target orbit?': 'ပစ်မှတ်ပတ်လမ်းထဲ ရောက်နေပြီလား?',
    'Example 3 · Satellite deployment': 'နမူနာ ၃ · ဂြိုဟ်တု လွှတ်ထုတ်ခြင်း',
    'Example 4 · Return to Earth': 'နမူနာ ၄ · ကမ္ဘာသို့ ပြန်လည်ခြင်း',
    'Earth view': 'ကမ္ဘာ မြင်ကွင်း',
    'Target planet view': 'ပစ်မှတ်ဂြိုဟ် မြင်ကွင်း',
    'Full system overview': 'စနစ်တစ်ခုလုံး မြင်ကွင်း',
    'Mission milestones': 'မစ်ရှင် အဆင့်မှတ်တိုင်များ',
    'Mission type': 'မစ်ရှင် အမျိုးအစား',
    'Milestone thresholds': 'အဆင့်မှတ်တိုင် သတ်မှတ်ချက်များ',

    /* flight safety */
    'Flight safety': 'ပျံသန်းမှု ဘေးကင်းရေး',
    'Flight safety & avoiding explosions': 'ပျံသန်းမှု ဘေးကင်းရေးနှင့် ပေါက်ကွဲမှု ရှောင်ကြဉ်ခြင်း',
    'TWR tip-over on the pad': 'TWR နည်းသဖြင့် ပြုတ်ကျခြင်း',
    'Max-Q structural breakup': 'Max-Q ဖွဲ့စည်းပုံ ပျက်စီးခြင်း',
    'Engine overheat & staging ignition': 'အင်ဂျင် အပူလွန်ခြင်းနှင့် အဆင့်ခွဲ မီးလောင်ခြင်း',
    'Re-entry burn-up': 'လေထုထဲ ပြန်ဝင်စဉ် မီးလောင်ခြင်း',
    'Hard landing': 'ခက်ခဲသော ဆင်းသက်မှု',
    'Stranded in space': 'အာကာသထဲ လမ်းပျောက်ခြင်း',

    /* common labels, table headers and block names */
    'Cause:': 'အကြောင်းရင်း:',
    'Fix:': 'ဖြေရှင်းချက်:',
    'Copy': 'ကူးယူ',
    'Meaning': 'အဓိပ္ပာယ်',
    'Term': 'ဝေါဟာရ',
    'Readout': 'ဖတ်ရှုချက်',
    'What to aim for': 'ရည်မှန်းရမည့်အရာ',
    'What happens': 'မည်သို့ ဖြစ်ပျက်သည်',
    'Component': 'အစိတ်အပိုင်း',
    'Max points': 'အမြင့်ဆုံးအမှတ်',
    'How it is earned': 'အမှတ်ရရှိပုံ',
    'Mission': 'မစ်ရှင်',
    'Open': 'ဖွင့်ရန်',
    'Phase': 'အဆင့်',
    'Required Δv': 'လိုအပ်သော Δv',
    'Center of mass': 'ဒြပ်ထုဗဟို',
    'Flight': 'ပျံသန်းမှု',
    'Sensors': 'ဆင်ဆာ',
    'Logic': 'ယုတ္တိ',
    'Math': 'သင်္ချာ',
    'vertical speed': 'ဒေါင်လိုက် အလျင်',
    'Thrust ×': 'တွန်းအား ×',
    'Evaluate all': 'အားလုံးကို အကဲဖြတ်ရန်',
    'activate next stage': 'နောက်အဆင့် စတင်ရန်',
    'set throttle to 100 %': 'throttle ကို 100% သတ်မှတ်',
    'set throttle to 0 %': 'throttle ကို 0% သတ်မှတ်',
    'wait until': 'စောင့်ရန် (အထိ)',

    /* Saturn round-trip worked example */
    'Saturn orbit & Earth return': 'စနေ ပတ်လမ်းနှင့် ကမ္ဘာသို့ ပြန်လည်ခြင်း',
    'Saturn Orbit & Earth Return': 'စနေ ပတ်လမ်းနှင့် ကမ္ဘာသို့ ပြန်လည်ခြင်း',
    'G · Worked Example': 'G · လေ့ကျင့်ခန်း နမူနာ',
    'Rocket assembly': 'ဒုံးပျံ စုစည်းခြင်း',
    'Flight program': 'ပျံသန်းမှု ပရိုဂရမ်',
    'Return & re-entry': 'ပြန်လည်ခြင်းနှင့် လေထုပြန်ဝင်မှု',
    'A complete round-trip worked example: assemble a heavy multi-stage rocket, fly to Saturn, capture into orbit, burn back and survive Earth re-entry.':
      'အသွားအပြန် လေ့ကျင့်ခန်း အပြည့်အစုံ- လေးလံသော အဆင့်များစွာ ဒုံးပျံကို စုစည်းပါ၊ စနေသို့ ပျံသန်းပါ၊ ပတ်လမ်းထဲ ဝင်ပါ၊ ပြန်လည် လောင်ကျွမ်းပြီး ကမ္ဘာ့လေထု ပြန်ဝင်မှုကို ရှင်သန်ပါ။',
    'Mission overview & physics challenge': 'မစ်ရှင် အကျဉ်းချုပ်နှင့် ရူပဗေဒ စိန်ခေါ်မှု',
    'Massive distance & Δv': 'ကြီးမားသော အကွာအဝေးနှင့် Δv',
    'Saturn is about 1.4 billion km away. You need a multi-stage heavy rocket to escape Earth, cruise, capture into Saturn orbit and burn back toward Earth.':
      'စနေသည် ကီလိုမီတာ ၁.၄ ဘီလီယံခန့် ကွာဝေးသည်။ ကမ္ဘာမှ လွတ်ထွက်ရန်၊ ခရီးသွားရန်၊ စနေ ပတ်လမ်းထဲ ဝင်ရန်နှင့် ကမ္ဘာသို့ ပြန်လောင်ရန် အဆင့်များစွာ လေးလံသော ဒုံးပျံ လိုအပ်သည်။',
    'Thick atmosphere & high gravity': 'ထူထပ်သော လေထုနှင့် ပြင်းထန်သော ဆွဲငင်အား',
    'Saturn pulls at 10.44 m/s² under 140 kPa of pressure. Stay in a high orbit instead of dipping into the dense atmosphere, and use high-efficiency vacuum upper stages.':
      'စနေသည် ၁၀.၄၄ m/s² ဆွဲငင်ပြီး ဖိအား ၁၄၀ kPa ရှိသည်။ ထူထပ်သော လေထုထဲ မဆင်းဘဲ မြင့်သော ပတ်လမ်းတွင် နေပါ၊ ထိရောက်မှုမြင့် လေဟာနယ် အပေါ်ပိုင်း အဆင့်များကို အသုံးပြုပါ။',
    'High-speed Earth re-entry': 'မြန်နှုန်းမြင့် ကမ္ဘာ့လေထု ပြန်ဝင်မှု',
    'Coming back from Saturn means hitting Earth\'s atmosphere at very high speed, so a Heat Shield and a Parachute are mandatory to avoid thermal burn-up.':
      'စနေမှ ပြန်လာခြင်းက ကမ္ဘာ့လေထုထဲသို့ အလွန်မြန်သော အလျင်ဖြင့် ဝင်ရမည် ဖြစ်သောကြောင့် အပူလောင်မှု မဖြစ်ရန် အပူကာဒိုင်းနှင့် လေထီး မရှိမဖြစ် လိုအပ်သည်။',
    'Never dive into Saturn\'s lower atmosphere: 140 kPa at 10.44 m/s² will crush the vehicle. Aim for orbit, not the surface.':
      'စနေ၏ အောက်လေထုထဲ ဘယ်တော့မှ မဆင်းပါနှင့်- ၁၄၀ kPa နှင့် ၁၀.၄၄ m/s² က ယာဉ်ကို ကြေမွစေမည်။ မျက်နှာပြင်မဟုတ်ဘဲ ပတ်လမ်းကို ဦးတည်ပါ။',
    'Step 1 · Multi-stage rocket assembly': 'အဆင့် ၁ · အဆင့်များစွာ ဒုံးပျံ စုစည်းခြင်း',
    'The table reads top → bottom like the rocket on the pad; the VAB stack list shows the same parts bottom → top.':
      'ဇယားကို ပြုတ်တင်စင်ပေါ်ရှိ ဒုံးပျံကဲ့သို့ အပေါ်မှ အောက်သို့ ဖတ်ပါ။ VAB အစုအပုံစာရင်းတွင်မူ အစိတ်အပိုင်းများကို အောက်မှ အပေါ်သို့ ပြသည်။',
    'Part': 'အစိတ်အပိုင်း',
    'Why': 'အကြောင်းရင်း',
    'Parachute + Nose Cone': 'လေထီး + ဦးထိပ်',
    'Top recovery system for the Earth landing.': 'ကမ္ဘာတွင် ဆင်းသက်ရန် အပေါ်ပိုင်း ပြန်လည်ထိန်းသိမ်းရေး စနစ်။',
    'Command Pod': 'ကွန်မန့်ပေါ့',
    'Crew capsule carrying your team-name decal.': 'သင့်အဖွဲ့အမည် ကပ်ပြားပါသော အမှုထမ်း ကက်ပ်ဆူး။',
    'Mounted directly under the pod to survive Earth re-entry.': 'ကမ္ဘာ့လေထု ပြန်ဝင်မှုကို ရှင်သန်ရန် pod အောက်တွင် တိုက်ရိုက် တပ်ဆင်ထားသည်။',
    'Upper Stage Tank (Hydrolox) + Vacuum Bell / Aerospike Engine': 'အပေါ်ပိုင်း အဆင့် တင့်ခ် (Hydrolox) + လေဟာနယ် ဘဲလ် / အာရိုစပိုက် အင်ဂျင်',
    'Saturn orbit insertion and the return burn.': 'စနေ ပတ်လမ်း ဝင်ရောက်မှုနှင့် ပြန်လည် လောင်ကျွမ်းမှု။',
    'Interstage Decoupler': 'အဆင့်ကြား ခွဲထုတ်စနစ်',
    'Separates the empty booster after the Earth ascent.': 'ကမ္ဘာမှ တက်ပြီးနောက် ကုန်ဆုံးသွားသော booster ကို ခွဲထုတ်သည်။',
    'Heavy First-Stage Booster Tank (Kerolox) + High-Thrust Engine': 'လေးလံသော ပထမအဆင့် booster တင့်ခ် (Kerolox) + တွန်းအားမြင့် အင်ဂျင်',
    'Keeps TWR above 1.3 for a heavy liftoff.': 'လေးလံသော လွှတ်တင်မှုအတွက် TWR ကို ၁.၃ အထက် ထိန်းထားသည်။',
    'Place the Heat Shield directly under the Command Pod: the simulator checks that exact position during Earth re-entry.':
      'အပူကာဒိုင်းကို ကွန်မန့်ပေါ့ အောက်တွင် တိုက်ရိုက် ထားပါ- ကမ္ဘာ့လေထု ပြန်ဝင်စဉ် ထိုအနေအထားကို စမ်းသပ်စစ်ဆေးသည်။',
    'Step 2 · Blockly flight program': 'အဆင့် ၂ · Blockly ပျံသန်းမှု ပရိုဂရမ်',
    'Use time warp 20×–100× during the long cruise, and drop to 1× for staging and re-entry.':
      'ရှည်လျားသော ခရီးအတွင်း အချိန်အရှိန် 20×–100× ကို အသုံးပြုပြီး အဆင့်ခွဲခြင်းနှင့် လေထုပြန်ဝင်မှုအတွက် 1× သို့ လျှော့ပါ။',
    'Phase 1 · Liftoff & stage separation': 'အဆင့် ၁ · လွှတ်တင်ခြင်းနှင့် အဆင့်ခွဲခြင်း',
    'target planet': 'ပစ်မှတ်ဂြိုဟ်',
    'drops the empty booster': 'ကုန်ဆုံးသော booster ကို ချပစ်သည်',
    'Phase 2 · Deep-space cruise & Saturn orbit insertion': 'အဆင့် ၂ · အာကာသ နက်ရှိုင်းခရီးနှင့် စနေ ပတ်လမ်းဝင်ရောက်မှု',
    'retrograde braking burn': 'ပြန်လှန်ဘက် ဘရိတ်လောင်ကျွမ်းမှု',
    'orbit milestone check': 'ပတ်လမ်း မှတ်တိုင် စစ်ဆေးမှု',
    'The is in target orbit? sensor turns true inside the room\'s target-orbit window, so the judge\'s deployment zone is what you are aiming for.':
      'is in target orbit? ဆင်ဆာသည် အခန်း၏ ပစ်မှတ်ပတ်လမ်း အတွင်းတွင် true ဖြစ်သည်။ ထို့ကြောင့် အကဲဖြတ်သူ သတ်မှတ်ထားသော အကွင်းအဝန်းကို ဦးတည်ရမည်။',
    'Step 3 · Return burn & re-entry': 'အဆင့် ၃ · ပြန်လည်လောင်ကျွမ်းမှုနှင့် လေထုပြန်ဝင်မှု',
    'Phase 3 · Return burn to Earth': 'အဆင့် ၃ · ကမ္ဘာသို့ ပြန်လည် လောင်ကျွမ်းမှု',
    'Earth': 'ကမ္ဘာ',
    'Phase 4 · Atmospheric re-entry & splashdown': 'အဆင့် ၄ · လေထုပြန်ဝင်မှုနှင့် ရေပြင်ဆင်းသက်မှု',
    'jettison the empty upper stage': 'ကုန်ဆုံးသော အပေါ်ပိုင်းအဆင့်ကို စွန့်ပစ်သည်',
    'touch down under 5 m/s': '၅ m/s အောက်ဖြင့် ဆင်းသက်သည်',
    'Simulator note: the return Δv burn is flown automatically when you leave Saturn. Your program controls staging, the recovery system and the re-entry altitude.':
      'သရုပ်ပြ မှတ်ချက်- စနေမှ ထွက်ခွာချိန်တွင် ပြန်လည် Δv လောင်ကျွမ်းမှုကို အလိုအလျောက် ပျံသန်းသည်။ သင့်ပရိုဂရမ်က အဆင့်ခွဲခြင်း၊ ပြန်လည်ထိန်းသိမ်းရေးစနစ်နှင့် လေထုပြန်ဝင်မှု အမြင့်ကို ထိန်းချုပ်သည်။',
    'With the heat shield and parachute deployed the capsule splashes down gently; without them the flight ends in a thermal burn-up or a crash landing.':
      'အပူကာဒိုင်းနှင့် လေထီး ဖြန့်ထားလျှင် ကက်ပ်ဆူးသည် ညင်သာစွာ ရေပြင်တွင် ဆင်းသက်မည်။ မရှိလျှင် အပူလောင်၍ သို့မဟုတ် ပြင်းထန်စွာ ဆင်းသက်၍ ပျံသန်းမှု ပြီးဆုံးမည်။',

    /* section E */
    'Judge console': 'အကဲဖြတ် ကွန်ဆိုးလ်',
    'The Judge Console authors the mission room, collects the field\'s submissions and runs the evaluation arena. Everything a team flies is re-simulated here.':
      'အကဲဖြတ် ကွန်ဆိုးလ်က မစ်ရှင်အခန်းကို ရေးဆွဲသည်၊ ကွင်း၏ တင်သွင်းမှုများကို စုဆောင်းပြီး အကဲဖြတ်ခန်းကို လည်ပတ်သည်။ အဖွဲ့တစ်ဖွဲ့ ပျံသန်းသမျှကို ဤနေရာတွင် ပြန်လည် သရုပ်ပြသည်။',
    'Mission room': 'မစ်ရှင်အခန်း',
    'Competition rules': 'ပြိုင်ပွဲစည်းမျဉ်းများ',
    'Field roster': 'ကွင်း အဖွဲ့စာရင်း',
    'The room builder, field by field': 'အခန်းတည်ဆောက်စနစ်၊ အကွက်တစ်ကွက်ချင်း',
    'Running the evaluation': 'အကဲဖြတ်မှု လည်ပတ်ခြင်း'
  };

  /* ------------------------------------------------------------- engine */
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const hasLetters = (s) => /[\p{L}]/u.test(s);
  const lead = (s) => s.match(/^\s*/)[0];
  const trail = (s) => s.match(/\s*$/)[0];

  const originals = new Map();
  const htmlOriginals = new Map();
  const attrOriginals = [];
  const myHTML = {};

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

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      htmlOriginals.set(el, el.innerHTML);
      if (HTML_MY[el.dataset.i18n]) myHTML[el] = HTML_MY[el.dataset.i18n];
    });

    document.querySelectorAll('[title], [aria-label]').forEach((el) => {
      if (el.closest(SKIP)) return;
      attrOriginals.push({ el, title: el.getAttribute('title'), aria: el.getAttribute('aria-label') });
    });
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
    for (const [el, src] of htmlOriginals) {
      el.innerHTML = my ? (myHTML[el] || src) : src;
    }
    for (const { el, title, aria } of attrOriginals) {
      if (title != null) el.setAttribute('title', my ? (ATTR_MY[title] || title) : title);
      if (aria != null) el.setAttribute('aria-label', my ? (ATTR_MY[aria] || aria) : aria);
    }
    document.documentElement.lang = my ? 'my' : 'en';
    document.body.classList.toggle('lang-my', my);
  }

  function save(lang) {
    try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* storage may be unavailable */ }
  }

  function saved() {
    try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
  }

  function init() {
    const btn = document.getElementById('langToggle');
    if (!btn) return;
    const segments = [...btn.querySelectorAll('.lang-seg')];
    let lang = saved() === 'my' ? 'my' : 'en';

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
      save(lang);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
