export type Entry = { name: string; region: string; year: string; url: string };
export type Client = Entry & {
  id: number;
  sales: string;
  note: string;
  operating: string;
  detail: string;
  job: "idle" | "running" | "waiting";
  checked: number | null;
  total: number | null;
  seo: number | null;
  geo: number | null;
};
export const sales = [
  "미안내",
  "안내 완료",
  "상담 중",
  "견적 발송",
  "계약 완료",
  "작업 중",
  "작업 완료",
  "보류",
];
export const bands = ["90~100", "80~89", "60~79", "40~59", "0~39", "미진단"];
export function band(n: number | null) {
  return bands[
    n == null ? 5 : n >= 90 ? 0 : n >= 80 ? 1 : n >= 60 ? 2 : n >= 40 ? 3 : 4
  ];
}
const fields = [
  ["상호", "상호명", "업체명", "숙소명", "펜션명", "회사명"],
  [
    "홈페이지주소",
    "홈페이지",
    "기본도메인",
    "도메인",
    "웹사이트",
    "url",
    "홈페이지url",
    "사이트주소",
  ],
  ["지역", "소재지"],
  ["제작연도", "제작년도", "연도", "년도", "상대경로"],
];
export function extract(rows: string[][]) {
  const find = (r: string[]) =>
    fields.map((names) =>
      r.findIndex((v) =>
        names.includes(
          String(v ?? "")
            .replace(/\s/g, "")
            .toLowerCase(),
        ),
      ),
    );
  const header = rows.slice(0, 30).findIndex((r) =>
    find(r)
      .slice(0, 2)
      .every((v) => v >= 0),
  );
  if (header === -1)
    throw Error(
      "상호와 홈페이지 주소 열을 찾지 못했습니다. 다른 시트를 선택하세요.",
    );
  const cols = find(rows[header]);
  const entries = rows
    .slice(header + 1)
    .map((r) => {
      const [name, url, region, y] = cols.map((i) => String(r[i] ?? "").trim());
      return { name, url, region, year: y.match(/(?:19|20)\d\d/)?.[0] || "" };
    })
    .filter((x) => x.name || x.url);
  if (entries.length > 1000) throw Error("시트당 최대 1,000행까지 지원합니다.");
  return entries;
}
function site(v: string) {
  if (!v || /\s/.test(v)) return;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : "https://" + v);
    if (
      u.port ||
      u.search ||
      u.hash ||
      u.username ||
      u.password ||
      !/\.(?:[a-z]{2,}|xn--[a-z0-9-]+)$/i.test(u.hostname) ||
      u.href.length > 700
    )
      return;
    return {
      url: u.href,
      key: u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/$/, ""),
    };
  } catch {
    return;
  }
}
export function review(entries: Entry[], registered: Entry[]) {
  const existing = new Set(registered.map((x) => site(x.url)?.key)),
    seen = new Set<string>();
  return entries.map((x) => {
    const parsed = site(x.url);
    const reason =
      !x.name || x.name.length > 150 || x.region.length > 80
        ? "업체 정보 확인"
        : !parsed
          ? "주소 확인"
          : existing.has(parsed.key)
            ? "이미 등록"
            : seen.has(parsed.key)
              ? "시트 내 중복"
              : "";
    if (!reason && parsed) seen.add(parsed.key);
    return { item: { ...x, url: parsed?.url || x.url }, reason };
  });
}
