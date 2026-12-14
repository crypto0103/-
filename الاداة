const fs = require("fs");

const GOV = ["نينوى","بغداد","البصرة","الأنبار","أربيل","دهوك","السليمانية","كركوك","صلاح الدين","ديالى","واسط","ميسان","ذي قار","المثنى","القادسية","بابل","كربلاء","النجف"];
const MON = {"كانون الثاني":1,"شباط":2,"آذار":3,"نيسان":4,"أيار":5,"حزيران":6,"تموز":7,"آب":8,"أيلول":9,"تشرين الأول":10,"تشرين الثاني":11,"كانون الأول":12};
const QUERIES = ["تعطيل الدوام الرسمي العراق","عطلة رسمية نينوى","تعطيل الدوام في نينوى"];
const DATE_RE = new RegExp("(\\d{1,2})\\s*(" + Object.keys(MON).join("|") + ")");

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

function parse(item) {
  if (!/تعطيل الدوام|عطلة رسمية/.test(item.title)) return null;
  const d = item.title.match(DATE_RE);
  if (!d) return null;
  let year = item.pub.getFullYear();
  let date = new Date(Date.UTC(year, MON[d[2]] - 1, +d[1]));
  if (date < item.pub - 30 * 864e5) date = new Date(Date.UTC(year + 1, MON[d[2]] - 1, +d[1]));
  const found = GOV.filter(g => item.title.includes(g));
  const reason = (item.title.match(/(بمناسبة|بذكرى)[^\-–|]*/) || [item.title])[0].trim();
  return {
    title: item.title,
    date: date.toISOString().slice(0, 10),
    scope: found.length ? found : "all",
    reason,
    source: item.link,
    verified: found.length > 0
  };
}

(async () => {
  const today = new Date().toISOString().slice(0, 10);
  const seen = {}, out = [];
  for (const q of QUERIES) {
    try {
      for (const it of await search(q)) {
        const h = parse(it);
        if (!h || h.date < today) continue;
        const key = h.date + JSON.stringify(h.scope);
        if (!seen[key]) { seen[key] = 1; out.push(h); }
      }
    } catch (e) { console.log("فشل البحث:", q, e.message); }
  }
  out.sort((a, b) => a.date < b.date ? -1 : 1);
  fs.writeFileSync("holidays.json", JSON.stringify(out, null, 2));
  console.log("عدد العطل القادمة:", out.length);
  console.log(JSON.stringify(out, null, 2));
})();
