const fs = require("fs");

const GOV = ["نينوى","بغداد","البصرة","الأنبار","أربيل","دهوك","السليمانية","كركوك","صلاح الدين","ديالى","واسط","ميسان","ذي قار","المثنى","القادسية","بابل","كربلاء","النجف"];
const MON = {"كانون الثاني":1,"شباط":2,"آذار":3,"نيسان":4,"أيار":5,"حزيران":6,"تموز":7,"آب":8,"أيلول":9,"تشرين الأول":10,"تشرين الثاني":11,"كانون الأول":12};
const DAYS = {"الأحد":0,"الاثنين":1,"الإثنين":1,"الثلاثاء":2,"الأربعاء":3,"الخميس":4,"الجمعة":5,"السبت":6};
const QUERIES = ["تعطيل الدوام الرسمي العراق","عطلة رسمية نينوى","تعطيل الدوام في نينوى","مجلس الوزراء العراقي تعطيل الدوام","عطلة رسمية العراق"];
const FIXED = [["01-01","رأس السنة الميلادية"],["01-06","عيد الجيش العراقي"],["12-25","عيد الميلاد المجيد"]];
const DATE_RE = new RegExp("(\\d{1,2})\\s*(" + Object.keys(MON).join("|") + ")");
const ALL_RE = /مجلس الوزراء|الحكومة العراقية|عموم المحافظات|جميع المحافظات|عموم العراق/;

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
  const scope = found.length ? found : (ALL_RE.test(t) ? "all" : "unknown");
  const reason = (t.match(/(بمناسبة|بذكرى)[^\-–|]*/) || [t])[0].trim();

  return {
    title: t,
    date: date.toISOString().slice(0, 10),
    scope,
    reason,
    source: it.link,
    outlet,
    verified: true
  };
}

(async () => {
