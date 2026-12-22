import { z } from "zod";
const link = z
  .string()
  .max(2000)
  .url()
  .regex(/^https?:\/\//);
export const schema = z.object({
  url: link,
  connection: z
    .object({
      status: z.enum(["주소 확인", "HTTP 접속", "접속 성공"]),
      original: link,
      suggestion: link.optional(),
      detail: z.string(),
      attempts: z.array(z.object({ url: link, reason: z.string() })),
    })
    .optional(),
  title: z.string(),
  desc: z.string(),
  date: z.string().datetime(),
  pages: z.array(z.object({ url: link, eligible: z.boolean() })).max(5),
  rows: z
    .array(
      z.object({
        g: z.enum(["SEO", "GEO"]),
        n: z.string(),
        v: z.boolean().nullable(),
        e: z.string(),
        f: z.string(),
      }),
    )
    .length(20),
  notes: z.array(z.string()),
  map: link,
  declared: z.boolean(),
});
export type Report = z.infer<typeof schema>;
export function score(d: Report, g?: string) {
  const rows = d.rows.filter((r) => (!g || r.g === g) && r.v !== null);
  return rows.length
    ? Math.round((100 * rows.filter((r) => r.v).length) / rows.length)
    : 0;
}
export function parseHistory(data: string[]) {
  return data.flatMap((text) => {
    try {
      return [schema.parse(JSON.parse(text))];
    } catch {
      return [];
    }
  });
}
function escape(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
export function drafts(
  d: Report,
  name: string,
  title: string,
  description: string,
) {
  const pages = d.pages.filter((p) => p.eligible);
  return [
    [
      "head.html",
      "제목과 검색 설명",
      [
        title && "<title>" + escape(title) + "</title>",
        description &&
          '<meta name="description" content="' + escape(description) + '">',
      ]
        .filter(Boolean)
        .join("\n"),
    ],
    [
      "lodging.html",
      "숙소 구조화 데이터",
      name
        ? '<script type="application/ld+json">\n' +
          JSON.stringify(
            {
              "@context": "https://schema.org",
              "@type": "LodgingBusiness",
              name,
              url: d.url,
              description: description || undefined,
            },
            null,
            2,
          ).replaceAll("<", "\\u003c") +
          "\n</script>"
        : "",
    ],
    [
      "sitemap.xml",
      "수집한 공개 주소만 포함한 사이트맵",
      pages.length
        ? '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          pages
            .map((p) => "  <url><loc>" + escape(p.url) + "</loc></url>")
            .join("\n") +
          "\n</urlset>"
        : "",
    ],
    [
      "robots-note.txt",
      "robots.txt 병합 메모",
      d.declared
        ? "# 이미 사이트맵이 선언되어 있습니다."
        : "# XML 게시 후 기존 접근 규칙을 유지하고 아래 줄을 추가하세요.\nSitemap: " +
          d.map,
    ],
  ];
}
