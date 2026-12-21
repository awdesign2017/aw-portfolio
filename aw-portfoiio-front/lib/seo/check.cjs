const { audit, sitemap } = require("./audit.cjs"),
  assert = require("node:assert/strict");
const xml =
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc></url></urlset>';
assert.throws(() => require("./audit.cjs").normalize("file:///private"));
assert(!sitemap("<bad>"));
assert.equal(sitemap(xml), 1);
async function run() {
  await assert.rejects(audit("127.0.0.1"), /내부망/);
  await assert.rejects(
    audit("https://example.com", async (u) => ({
      status: 200,
      h: {},
      text: "User-agent: *\nDisallow: /",
    })),
    /robots.txt/,
  );
  let d = await audit("example.com", async (u) => ({
    status: 200,
    h: {},
    text:
      u.pathname === "/robots.txt"
        ? "User-agent: Yeti\nDisallow: /"
        : u.pathname === "/sitemap.xml"
          ? xml
          : '<html><head><meta name="robots" content="noindex"></head><body>최대 12명</body></html>',
  }));
  for (let [n, v] of [
    ["Yeti", false],
    ["Googlebot", true],
    ["색인 지시", false],
    ["사이트맵", true],
    ["최대 인원", true],
  ])
    assert.equal(d.rows.find((r) => r.n === n).v, v);
  assert.equal(d.pages[0].eligible, false);
  console.log("PASS");
}
run();
