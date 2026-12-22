// Only vary the public origin. Never change a customer's path, or disable TLS verification.
const { isIP } = require("node:net");
function variants(u) {
  const host = u.hostname;
  if (isIP(host)) return [u];
  const alternate = host.startsWith("www.") ? host.slice(4) : "www." + host;
  const hosts = alternate.includes(".") ? [host, alternate] : [host];
  return ["https:", "http:"].flatMap((protocol) =>
    hosts.map((hostname) => {
      const candidate = new URL(u);
      candidate.protocol = protocol;
      candidate.hostname = hostname;
      return candidate;
    }),
  );
}
function classify(error) {
  const msg = error?.message || "";
  const code = String(error?.code || "");
  const http = Number(msg.match(/HTTP (\d{3})$/)?.[1]);
  const stage = msg.startsWith("robots.txt") ? "robots.txt" : "홈페이지";
  if (/내부망|예약 주소/.test(msg))
    return ["주소 제한", "내부망 또는 예약 주소", false];
  if (/로봇의 접근/.test(msg)) return ["접근 제한", "robots.txt 차단", false];
  if ([401, 403, 407, 429, 451].includes(http))
    return ["접근 제한", stage + " HTTP " + http, false];
  if (http >= 500) return ["서버 오류", stage + " HTTP " + http, true];
  if (http >= 400) return ["페이지 오류", stage + " HTTP " + http, true];
  if (http >= 300 || /리디렉션/.test(msg))
    return [
      "주소 이동 오류",
      http ? stage + " HTTP " + http : "다른 도메인으로 이동",
      false,
    ];
  if (http === 200) return ["본문 오류", "HTML 미확인", true];
  if (["ENOTFOUND", "EAI_AGAIN", "ENODATA"].includes(code))
    return ["도메인 오류", "DNS 조회 실패", true];
  if (
    /CERT|TLS|SSL|SELF_SIGNED|VERIFY_LEAF/.test(code) ||
    /certificate/i.test(msg)
  )
    return [
      "SSL 오류",
      code === "CERT_HAS_EXPIRED"
        ? "인증서 만료"
        : code === "ERR_TLS_CERT_ALTNAME_INVALID"
          ? "인증서 도메인 불일치"
          : "인증서 또는 TLS 연결 실패",
      true,
    ];
  if (
    ["TimeoutError", "AbortError"].includes(error?.name) ||
    /TIMEDOUT|ABORT/.test(code) ||
    msg.includes("시간 초과")
  )
    return ["시간 초과", "응답 지연", true];
  if (/ECONN|EHOST|ENET|EPIPE/.test(code))
    return [
      "연결 실패",
      code === "ECONNREFUSED" ? "연결 거부" : "연결 끊김 또는 네트워크 오류",
      true,
    ];
  if (msg.includes("페이지 크기")) return ["용량 초과", "응답 3MB 초과", false];
  if (/주소|Invalid URL/.test(msg))
    return ["주소 오류", "공개 주소 형식 확인", false];
  return ["분석 오류", "페이지 처리 실패", false];
}
function reason(error) {
  if (error?.auditReason) return error.auditReason;
  const [category, description] = classify(error);
  return category + " · " + description;
}
async function resolveSite(original, open, signal) {
  const attempts = [];
  const origins = variants(original);
  const seen = new Set();
  const allowed = new Set(origins.map((u) => u.hostname));
  for (const candidate of origins) {
    if (seen.has(candidate.href) || signal.aborted) continue;
    try {
      const result = await open(candidate, allowed, seen);
      const final = result.u;
      const recommendation = new URL(original);
      recommendation.protocol = final.protocol;
      recommendation.hostname = final.hostname;
      // Only recommend an entry URL that responded during this attempt, never an inferred path.
      const verified = result.visited.has(recommendation.href)
        ? recommendation.href
        : candidate.href;
      const suggestion = verified === original.href ? undefined : verified;
      const status =
        final.protocol === "http:" || verified.startsWith("http:")
          ? "HTTP 접속"
          : suggestion
            ? "주소 확인"
            : "접속 성공";
      const detail = attempts.length
        ? attempts[0].reason
        : status === "HTTP 접속"
          ? "HTTP 연결 · HTTPS 인증서 확인"
          : suggestion
            ? "대표 주소 이동"
            : "";
      return {
        ...result,
        connection: {
          status,
          detail,
          original: original.href,
          suggestion,
          attempts,
        },
      };
    } catch (e) {
      const [category, description, retry] = classify(e);
      attempts.push({
        url: candidate.href,
        reason: category + " · " + description,
      });
      if (!retry || signal.aborted) {
        const error = new Error(reason(e));
        error.auditReason = reason(e);
        throw error;
      }
      if (category === "도메인 오류")
        for (const o of origins)
          if (o.hostname === candidate.hostname) seen.add(o.href);
    }
  }
  const first = attempts[0]?.reason || "시간 초과 · 응답 지연";
  const more = [
    ...new Set(
      attempts
        .slice(1)
        .map((a) => a.reason)
        .filter((r) => r !== first),
    ),
  ];
  const error = new Error(first);
  error.auditReason = [first, ...more].join(" / ").slice(0, 140);
  throw error;
}
module.exports = { resolveSite, reason, variants };
