const { test } = require("node:test");
const assert = require("node:assert/strict");
const { audit } = require("./audit.cjs");
const { reason } = require("./connection.cjs");
const ok = (u) => ({
  h: {},
  status: 200,
  text:
    u.pathname === "/robots.txt"
      ? "User-agent: *\nAllow: /"
      : "<html><title>숙소</title></html>",
});
const fail = (code) => {
  throw Object.assign(new Error("network"), { code });
};
test("www HTTPS가 열리면 하위 경로를 유지하고 HTTP는 요청하지 않는다", async () => {
  const requests = [];
  const d = await audit("example.org/room/", async (u) => {
    requests.push(u.href);
    if (u.hostname === "example.org") fail("ENOTFOUND");
    return ok(u);
  });
  assert.equal(d.connection.suggestion, "https://www.example.org/room/");
  assert.equal(d.connection.status, "주소 확인");
  assert.ok(requests.every((x) => x.startsWith("https:")));
  assert.equal(d.rows.length, 20);
});
test("HTTP만 열리는 사이트를 구분하고 진단한 원래 주소를 보존한다", async () => {
  const d = await audit("https://example.org", async (u) => {
    if (u.protocol === "https:") fail("CERT_HAS_EXPIRED");
    if (u.hostname === "example.org") fail("ECONNREFUSED");
    return ok(u);
  });
  assert.equal(d.connection.status, "HTTP 접속");
  assert.equal(d.connection.original, "https://example.org/");
  assert.equal(d.connection.suggestion, "http://www.example.org/");
  assert.match(d.connection.detail, /SSL 오류/);
});
test("기존 HTTP에서 HTTPS로 전환 가능한 경우", async () => {
  const d = await audit("http://example.org", async (u) => ok(u));
  assert.equal(d.connection.suggestion, "https://example.org/");
});
test("접근 차단 및 리디렉션 제한을 우회하지 않는다", async () => {
  for (const r of [
    { status: 403 },
    { status: 429 },
    { status: 200, text: "User-agent: *\nDisallow: /" },
    { status: 301, h: { location: "https://other.org" } },
  ]) {
    let count = 0;
    await assert.rejects(
      audit("example.org", async () => {
        count++;
        return { h: {}, ...r };
      }),
      /제한|이동/,
    );
    assert.equal(count, 1);
  }
});
test("실패 시 안전한 사유 표시 및 다른 도메인 차단", async () => {
  await assert.rejects(
    audit("example.org", async () => fail("ENOTFOUND")),
    /도메인 오류/,
  );
  await assert.rejects(
    audit("example.org", async () => ({ status: 503, h: {} })),
    /서버 오류/,
  );
  await assert.rejects(
    audit("example.org", async (u) =>
      u.pathname === "/"
        ? { status: 302, h: { location: "https://unrelated.org" } }
        : ok(u),
    ),
    /다른 도메인/,
  );
  assert.match(reason(new Error("연결 시간 초과")), /시간 초과/);
});
test("경로가 바뀐 리디렉션에서 추측한 주소는 제안하지 않는다", async () => {
  const d = await audit("example.org", async (u) =>
    u.hostname === "example.org" && u.pathname === "/"
      ? { status: 301, h: { location: "https://www.example.org/new/" } }
      : ok(u),
  );
  assert.equal(d.url, "https://www.example.org/new/");
  assert.equal(d.connection.suggestion, undefined);
});
