const fs = require("fs");

const SITE = "https://crypto0103.github.io/-/";
const GOV = ["نينوى","بغداد","البصرة","الأنبار","أربيل","دهوك","السليمانية","كركوك","صلاح الدين","ديالى","واسط","ميسان","ذي قار","المثنى","القادسية","بابل","كربلاء","النجف"];
const MON = {"كانون الثاني":1,"شباط":2,"آذار":3,"نيسان":4,"أيار":5,"حزيران":6,"تموز":7,"آب":8,"أيلول":9,"تشرين الأول":10,"تشرين الثاني":11,"كانون الأول":12};
const DAYS = {"الأحد":0,"الاثنين":1,"الإثنين":1,"الثلاثاء":2,"الأربعاء":3,"الخميس":4,"الجمعة":5,"السبت":6};
const QUERIES = ["تعطيل الدوام الرسمي العراق","عطلة رسمية نينوى","تعطيل الدوام في نينوى","مجلس الوزراء العراقي تعطيل الدوام","عطلة رسمية العراق"];
const FIXED = [["01-01","رأس السنة الميلادية","بداية السنة الميلادية الجديدة"],["01-06","عيد الجيش العراقي","ذكرى تأسيس الجيش العراقي"],["12-25","عيد الميلاد المجيد","ذكرى ميلاد السيد المسيح"]];
const DATE_RE = new RegExp("(\\d{1,2})\\s*(" + Object.keys(MON).join("|") + ")");
const ALL_RE = /مجلس الوزراء|الحكومة العراقية|عموم المحافظات|جميع المحافظات|عموم العراق/;
const COMPONENTS = [
  [/الإيزيدي|الايزيدي|الأيزيدي|الإيزيدية|الايزيدية/, "الإيزيدي"],
  [/المسيحي|المسيحيين|الكلداني|الكلدان|الآشوري|الاشوري|السرياني|السريان/, "المسيحي"],
  [/الصابئة|المندائي/, "الصابئي المندائي"],
  [/الشبك/, "الشبكي"],
  [/التركمان|التركماني/, "التركماني"],
  [/الكاكائي|الكاكائية/, "الكاكائي"],
  [/الكورد|الكرد/, "الكوردي"]
];
function componentOf(t) {
  const r = COMPONENTS.filter(c => c[0].test(t)).map(c => c[1]);
  return r.length ? r : null;
}
const FOREIGN = /إيران|ايران|الإيراني|الايراني|لبنان|اللبناني|سوريا|السوري|الأردن|الأردني|مصر|المصري|السعودية|السعودي|الكويت|الكويتي|الإمارات|الاماراتي|الإماراتي|تركيا|التركي|فلسطين|الفلسطيني|اليمن|اليمني|ليبيا|تونس|الجزائر|المغرب|السودان|قطر|القطري|البحرين|البحريني|عمان|باكستان|الهند|إسرائيل/;
const IRAQ = /العراق|عراقي/;
function tag(block, name) {
  const m = block.match(new RegExp("<" + name + ">([\\s\\S]*?)</" + name + ">"));
  return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : "";
}

async function search(q) {
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(q) + "&hl=ar&gl=IQ&ceid=IQ:ar";
  const res = await fetch(url);
  const xml = await res.text();
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(b => ({
    title: tag(b, "title"), link: tag(b, "link"), pub: new Date(tag(b, "pubDate"))
  }));
}

function parse(it) {
  const parts = it.title.split(" - ");
  const outlet = parts.length > 1 ? parts.pop() : "";
  const t = parts.join(" - ");
  if (!/تعطيل|عطلة/.test(t)) return null;
  const inIraq = IRAQ.test(t) || GOV.some(g => t.includes(g));
  if (!inIraq || (FOREIGN.test(t) && !IRAQ.test(t) && !GOV.some(g => t.includes(g)))) return null;
  let date = null, explicit = false;
  const d = t.match(DATE_RE);
  if (d) {
    explicit = true;
    const y = it.pub.getUTCFullYear();
    date = new Date(Date.UTC(y, MON[d[2]] - 1, +d[1]));
    if (date < it.pub - 30 * 864e5) date = new Date(Date.UTC(y + 1, MON[d[2]] - 1, +d[1]));
  } else if (/غدا|غداً/.test(t)) {
    date = new Date(it.pub.getTime() + 864e5);
  } else {
    for (const k in DAYS) {
      if (t.includes(k)) {
        const diff = (DAYS[k] - it.pub.getUTCDay() + 7) % 7;
        date = new Date(it.pub.getTime() + diff * 864e5);
        break;
      }
    }
  }
  if (!date || isNaN(date)) return null;
  if (!explicit && Date.now() - it.pub > 7 * 864e5) return null;

  const found = GOV.filter(g => t.includes(g));
    let scope = "unknown";
  if (found.length) scope = found;
  else if (ALL_RE.test(t)) scope = "all";
  const reason = (t.match(/(بمناسبة|بذكرى)[^\-–|]*/) || [t])[0].trim();

  return {
    title: t,
    date: date.toISOString().slice(0, 10),
    scope,
    reason,
    source: it.link,
    outlet,
    verified: true,
    component: componentOf(t)
  };
}

function isMine(h) {
  return h.scope === "all" || (Array.isArray(h.scope) && h.scope.includes("نينوى"));
}

async function notify(title, message, idx) {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) { console.log("لا يوجد NTFY_TOPIC، تم تخطي الاشعار"); return; }
    const body = { topic, title, message, click: SITE + "#h-" + (idx >= 0 ? idx : 0), tags: ["calendar"], priority: 4 };
  try {
    const r = await fetch("https://ntfy.sh/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    console.log("ntfy status:", r.status);
  } catch (e) { console.log("فشل الاشعار:", e.message); }
}

(async () => {
  const today = new Date().toISOString().slice(0, 10);
  let old = [];
  try { old = JSON.parse(fs.readFileSync("holidays.json", "utf8")); } catch (e) {}
  const oldKeys = new Set(old.map(h => h.date + "|" + h.title));

  const seen = {}, out = [];
  const add = h => {
    const key = h.date + JSON.stringify(h.scope) + h.title;
    if (!seen[key]) { seen[key] = 1; out.push(h); }
  };
  for (const q of QUERIES) {
    try {
      const items = await search(q);
      console.log("بحث:", q, "| عدد العناوين:", items.length);
      for (const it of items) {
        const h = parse(it);
        if (h && h.date >= today) add(h);
      }
    } catch (e) { console.log("فشل البحث:", q, e.message); }
  }
  const y = new Date().getUTCFullYear();
  for (const yr of [y, y + 1]) {
    for (const f of FIXED) {
      const date = yr + "-" + f[0];
      if (date >= today) add({ title: f[1], date, scope: "reason: "عطلة رسمية ثابتة"", source: "", outlet: "", verified: false });
    }
  }
  out.sort((a, b) => a.date < b.date ? -1 : 1);
  fs.writeFileSync("holidays.json", JSON.stringify(out, null, 2));
  console.log("عدد العطل القادمة:", out.length);

  if (process.env.TEST === "true") {
    await notify("🔔 اشعار تجريبي", "اذا وصلك هذا الاشعار فالربط شغال", -1);
  }
  for (let i = 0; i < out.length; i++) {
    const h = out[i];
    if (oldKeys.has(h.date + "|" + h.title)) continue;
    if (!h.verified || !isMine(h)) continue;
        const sp = h.component ? "لمكون " + h.component.join(" و") + ": " : "";
    await notify("🔔 عطلة: " + sp + h.title, (h.reason || "") + "\nالتاريخ: " + h.date, i);
  }
})();
