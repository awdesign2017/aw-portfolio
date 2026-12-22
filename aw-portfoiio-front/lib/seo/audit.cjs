const cheerio = require("cheerio"),
  robots = require("robots-parser"),
  ip = require("ipaddr.js"),
  { SaxesParser } = require("saxes");
const { resolveSite } = require("./connection.cjs");
const agent = "AlwaysDesignAudit";
function normalize(s) {
  if (
    !s ||
    s.length > 1500 ||
    /\s/.test(s) ||
    (/^[a-z]+:/i.test(s) && !/^https?:\/\//i.test(s))
  )
    throw Error("주소 형식 오류");
  let u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
  if (
    !/^https?:$/.test(u.protocol) ||
    u.username ||
    u.password ||
    u.port ||
    !u.hostname.includes(".") ||
    u.search
  )
    throw Error(
      "공개 홈페이지 주소를 입력하세요. 검색 매개변수와 포트는 제외하세요.",
    );
  u.hash = "";
  if (!u.search) u.search = "";
  return u;
}
async function get(u, signal) {
  let { address, family } = await require("dns").promises.lookup(u.hostname, {
    family: 4,
  });
  if (ip.parse(address).range() !== "unicast" || address === "168.63.129.16")
    throw Error("내부망 또는 예약 주소입니다.");
  return new Promise((resolve, reject) => {
    const req = (
      u.protocol === "https:" ? require("https") : require("http")
    ).get(
      u,
      {
        agent: false,
        signal,
        family: 4,
        lookup: (host, o, cb) => cb(null, address, family),
        headers: {
          "User-Agent": agent + "/1.0",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        let chunks = [],
          len = 0;
        res.on("error", reject);
        res.on("data", (b) => {
          if ((len += b.length) > 3000000)
            res.destroy(Error("페이지 크기 초과"));
          else chunks.push(b);
        });
        res.on("end", () => {
          let b = Buffer.concat(chunks),
            h = res.headers,
            enc = (
              h["content-type"] +
              " " +
              b.subarray(0, 1500).toString()
            ).match(/charset\s*=\s*["']?([\w-]+)/i)?.[1];
          resolve({
            status: res.statusCode,
            h,
            text: new TextDecoder(
              /euc-kr|ks_c|cp949/i.test(enc) ? "euc-kr" : "utf8",
            ).decode(b),
          });
        });
      },
    );
    req.setTimeout(7500, () => req.destroy(Error("연결 시간 초과")));
    req.on("error", reject);
  });
}
function sitemap(xml) {
  if (/<!doctype/i.test(xml)) return false;
  let root,
    count = 0,
    bad = false,
    buf = "",
    p = new SaxesParser({ xmlns: true });
  p.on("opentag", (n) => {
    root ??= n;
    buf = "";
  });
  p.on("text", (t) => (buf += t));
  p.on("cdata", (t) => (buf += t));
  p.on("closetag", (n) => {
    if (n.local === "loc" && n.uri === root.uri) {
      count++;
      if (!/^https?:\/\/\S+$/.test(buf.trim())) bad = true;
    }
  });
  try {
    p.write(xml).close();
    return !bad &&
      count > 0 &&
      ["urlset", "sitemapindex"].includes(root.local) &&
      root.uri === "http://www.sitemaps.org/schemas/sitemap/0.9"
      ? count
      : 0;
  } catch {
    return 0;
  }
}
async function audit(input, read = get) {
  let original = normalize(input.trim()),
    signal = AbortSignal.timeout(45000),
    rows = [],
    pages = [],
    notes = [];
  const fetch = (x) => {
      signal.throwIfAborted();
      return read(x, signal);
    },
    optional = async (x) => {
      try {
        return await fetch(x);
      } catch {
        return null;
      }
    };
  const { u, main, raw, rules, connection } = await resolveSite(
    original,
    async (start, allowed, seen) => {
      let u = start,
        main,
        raw,
        rules;
      const visited = new Set();
      for (let n = 0; n < 6; n++) {
        seen.add(u.href);
        visited.add(u.href);
        let r = new URL("/robots.txt", u);
        for (let j = 0; j < 4; j++) {
          raw = await fetch(r);
          if (!raw.h.location || raw.status < 300 || raw.status >= 400) break;
          r = normalize(new URL(raw.h.location, r).href);
          if (!allowed.has(r.hostname)) throw Error("리디렉션 제한");
        }
        if (![200, 404, 410].includes(raw.status))
          throw Error("robots.txt 확인 불가 · HTTP " + raw.status);
        rules = robots(
          u.origin + "/robots.txt",
          raw.status === 200 && !/^\s*</.test(raw.text) ? raw.text : "",
        );
        if (!rules.isAllowed(u.href, agent))
          throw Error("robots.txt에서 진단 로봇의 접근을 제한했습니다.");
        main = await fetch(u);
        if (main.status >= 300 && main.status < 400 && main.h.location) {
          u = normalize(new URL(main.h.location, u).href);
          if (!allowed.has(u.hostname)) throw Error("리디렉션 제한");
          continue;
        }
        break;
      }
      if (
        main.status !== 200 ||
        !/<(?:html|body|head|title|div|meta)\b/i.test(main.text)
      )
        throw Error("HTML 본문을 읽지 못했습니다 · HTTP " + main.status);
      return { u, main, raw, rules, visited };
    },
    signal,
  );
  if (connection.suggestion)
    notes.push(
      "등록 주소 " + original.href + " → 접속 후보 " + connection.suggestion,
    );
  if (connection.status === "HTTP 접속")
    notes.push(
      "HTTP로 연결됐습니다. HTTPS 인증서와 리디렉션 설정을 확인하세요.",
    );
  for (const a of connection.attempts) notes.push(a.url + " · " + a.reason);
  let add = (g, n, v, e, f) => rows.push({ g, n, v, e, f }),
    seo = (...a) => add("SEO", ...a);
  let $ = cheerio.load(main.text),
    meta = (k) =>
      $('meta[name="' + k + '" i]')
        .attr("content")
        ?.trim() || "",
    title = $("title").first().text().trim(),
    desc = meta("description"),
    canonical = $('link[rel="canonical" i]').attr("href");
  let robotOK = raw.status === 200 && !/^\s*</.test(raw.text);
  for (let b of ["Yeti", "Googlebot", "OAI-SearchBot"]) {
    let ok = rules.isAllowed(u.href, b);
    seo(
      b,
      raw.status === 200 && !robotOK ? null : ok,
      "robots.txt " +
        raw.status +
        " · " +
        (!robotOK && raw.status === 200
          ? "형식 확인 필요"
          : ok
            ? "명시적 차단 없음"
            : "경로 차단"),
      "공개 경로와 기존 차단 규칙을 대조하세요.",
    );
  }
  let directives = [meta("robots"), meta("googlebot"), main.h["x-robots-tag"]]
    .join(" ")
    .trim();
  seo(
    "색인 지시",
    !/\b(noindex|none|nosnippet)\b/i.test(directives),
    directives || "제한 지시 미발견",
    "의도하지 않은 색인·요약 제한을 확인하세요.",
  );
  seo(
    "페이지 제목",
    !!title && $("title").length === 1,
    title || "미발견",
    "페이지마다 고유한 제목을 하나 작성하세요.",
  );
  seo(
    "메타 설명",
    !!desc && $('meta[name="description" i]').length === 1,
    desc || "미발견",
    "지역·숙소명·특징을 한 문단으로 정리하세요.",
  );
  let same = false;
  try {
    same = !!canonical && new URL(canonical, u).href === u.href;
  } catch {}
  seo(
    "대표 URL",
    same,
    canonical || "미발견",
    "대표 주소를 확인하고 중복 페이지를 통합하세요.",
  );
  seo(
    "공유 정보",
    !!$('meta[property="og:title"]').attr("content") &&
      !!$('meta[property="og:image"]').attr("content"),
    $('meta[property="og:title"]').attr("content") || "OG 제목 미발견",
    "og:title과 og:image를 확인하세요.",
  );
  let links = [],
    base = u;
  try {
    base = new URL($("base").attr("href") || u, u);
  } catch {}
  $("a[href]").each((i, a) => {
    if (links.length >= 300) return false;
    try {
      let x = normalize(new URL($(a).attr("href"), base).href);
      if (
        x.origin === u.origin &&
        x.href !== u.href &&
        !/logout|delete|admin|login|download|\.pdf|\.zip|\.jpg/i.test(
          x.pathname,
        ) &&
        !links.includes(x.href) &&
        rules.isAllowed(x.href, agent)
      )
        links.push(x.href);
    } catch {}
  });
  seo(
    "내부 링크",
    links.length > 0,
    links.length + "개 · 같은 도메인 수집 후보",
    "객실·시설·예약 안내를 링크로 연결하세요.",
  );
  let pics = $("img"),
    alt = pics.filter(":not([alt])").length;
  seo(
    "이미지 대체 텍스트",
    pics.length ? !alt : null,
    alt + "개 누락 / 이미지 " + pics.length + "개",
    "정보성 이미지에 설명을 추가하세요.",
  );
  let map = new URL("/sitemap.xml", u);
  for (let x of rules.getSitemaps()) {
    try {
      let m = normalize(x);
      if (m.origin === u.origin) {
        map = m;
        break;
      }
    } catch {}
  }
  let s = rules.isAllowed(map.href, agent) ? await optional(map) : null,
    count = s?.status === 200 ? sitemap(s.text) : 0;
  seo(
    "사이트맵",
    !s || s.status >= 500 ? null : !!count,
    map.href + " · " + (s?.status || "미확인") + " · loc " + count + "개",
    "공개 대표 주소로 XML과 네임스페이스를 확인하세요.",
  );
  let types = [];
  $('script[type="application/ld+json"]').each((i, a) => {
    try {
      let obj = JSON.parse($(a).text());
      for (let item of [obj].flat())
        for (let t of item?.["@graph"] || [item])
          if (t?.["@type"]) types.push(String(t["@type"]));
    } catch {
      notes.push("JSON-LD 구문을 확인하세요.");
    }
  });
  add(
    "GEO",
    "숙박 구조화 데이터",
    types.some((t) =>
      /LodgingBusiness|Hotel|Resort|VacationRental|BedAndBreakfast|Accommodation/i.test(
        t,
      ),
    ),
    types.join(", ") || "미발견",
    "선택 사항입니다. 실제 숙소 유형과 화면 정보에 맞추세요.",
  );
  function collect(x, doc, h) {
    doc("script,style,noscript,template,[hidden],svg").remove();
    doc("br,p,li,td,div,h1,h2,h3").before(" ").after(" ");
    let body = doc("body").text().replace(/\s+/g, " ").trim();
    pages.push({
      url: x,
      body,
      eligible:
        ["Googlebot", "Yeti"].every((bot) => rules.isAllowed(x, bot)) &&
        !/\b(noindex|none)\b/i.test(
          [
            doc('meta[name="robots"]').attr("content"),
            doc('meta[name="googlebot"]').attr("content"),
            h["x-robots-tag"],
          ].join(" "),
        ),
    });
  }
  collect(u.href, $, main.h);
  let priority = (x) =>
    /room|about|facility|special|reserve|info|location|guide/i.test(x) ? 1 : 0;
  let sorted = links.sort((a, b) => priority(b) - priority(a)),
    pick = [];
  for (let re of [
    /room|sub2/i,
    /special|facility|sub3/i,
    /reserve|guide|sub5/i,
    /about|location|sub1/i,
  ]) {
    let x = sorted.find(
      (x) => re.test(new URL(x).pathname) && !pick.includes(x),
    );
    if (x) pick.push(x);
  }
  for (let x of [...new Set([...pick, ...sorted])].slice(0, 4)) {
    if (signal.aborted) break;
    let r = await optional(new URL(x));
    if (r?.status === 200 && /<(?:html|body|div)\b/i.test(r.text))
      collect(x, cheerio.load(r.text), r.h);
    else notes.push("수집 제외 · " + x + " · " + (r?.status || "연결 실패"));
  }
  for (let [n, re, f] of [
    [
      "소재지",
      /경주|제주|서울|부산|인천|여수|가평|포항|강릉|속초|양양|거제|남해|통영|대전|경기|경북|강원|(?:[가-힣]{2,6}(?:시|군|구|면|읍))\s+[가-힣]{2,8}(?:로|길|동|읍|면)/,
      "시·군과 상세 주소를 텍스트로 표시하세요.",
    ],
    [
      "숙소 유형",
      /풀빌라|펜션|호텔|리조트|독채|민박|캠핑|게스트하우스|pension|villa/i,
      "대여 단위와 숙소 유형을 명시하세요.",
    ],
    [
      "기준 인원",
      /기준.{0,12}?\d+\s*[인명]/,
      "기준 인원과 추가 비용을 구분하세요.",
    ],
    [
      "최대 인원",
      /최대.{0,12}?\d+\s*[인명]/,
      "최대 인원과 영유아 포함 기준을 적으세요.",
    ],
    [
      "침실 구성",
      /침실.{0,8}\d+|\d+\s*개.{0,4}침실|침대|베드/,
      "침실 수와 침대 구성을 안내하세요.",
    ],
    [
      "편의 시설",
      /수영장|트램폴린|바비큐|바베큐|스파|주차장|놀이터/,
      "시설의 이용 조건과 공용 여부를 기재하세요.",
    ],
    [
      "입실 시간",
      /(입실|체크인|check.in).{0,30}\d{1,2}[:시]/i,
      "입실과 퇴실 시각을 명시하세요.",
    ],
    [
      "예약 문의",
      /예약|문의|reservation|contact/i,
      "예약 및 문의 방법을 안내하세요.",
    ],
  ]) {
    let p = pages.find((p) => re.test(p.body)),
      i = p?.body.search(re);
    add(
      "GEO",
      n,
      !!p,
      p
        ? p.body.slice(Math.max(0, i - 18), i + 50) + " · " + p.url
        : "수집한 본문에서 미발견",
      f,
    );
  }
  if (pages[0].body.length < 100)
    notes.push("본문이 짧습니다. 동적 화면·이미지·프레임을 직접 확인하세요.");
  return {
    url: u.href,
    connection,
    title: title.slice(0, 160),
    desc: desc.slice(0, 500),
    rows: rows.map((r) => ({ ...r, e: r.e.slice(0, 360) })),
    notes,
    pages: pages.map(({ url, eligible }) => ({ url, eligible })),
    map: map.href,
    declared: rules.getSitemaps().includes(map.href),
    date: new Date().toISOString(),
  };
}
module.exports = { audit, normalize, sitemap };
