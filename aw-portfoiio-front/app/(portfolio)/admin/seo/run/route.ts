import { NextResponse } from "next/server";
import { schema } from "@/lib/seo/report";
import { audit } from "@/lib/seo/audit.cjs";

export const runtime = "nodejs";
const base =
  (process.env.SEO_SPRING_ORIGIN || "http://127.0.0.1:8080") + "/api/admin-seo";
const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status });
let active = 0;
let starts: number[] = [];
export async function POST(req: Request) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer "))
    return error(401, "관리자 로그인이 필요합니다.");
  const spring = (path: string, body?: string) =>
    fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: { authorization, "content-type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      body,
    });
  const access = await spring("/access").catch(() => null);
  if (access?.status !== 204)
    return access?.status === 401 || access?.status === 403
      ? error(access.status, "관리자 권한을 확인하세요.")
      : error(503, "관리자 인증 서버에 연결할 수 없습니다.");
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length") || Infinity) > 4096
  )
    return error(400, "주소를 확인하세요.");
  const data = await req.json().catch(() => null);
  if (typeof data?.url !== "string" || data.url.length > 1500)
    return error(400, "공개 홈페이지 주소를 입력하세요.");
  starts = starts.filter((t) => Date.now() - t < 60000);
  if (active >= 2 || starts.length >= 10)
    return error(429, "진단 요청이 많습니다. 잠시 후 다시 시도하세요.");
  active++;
  starts.push(Date.now());
  try {
    const report = schema.parse(await audit(data.url));
    const saved = await spring("/history", JSON.stringify(report))
      .then((r) => r.status === 204)
      .catch(() => false);
    return NextResponse.json(
      { report, saved },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    return error(
      422,
      /^(robots\.txt|HTML 본문|공개 홈페이지|주소 형식|연결 시간|페이지 크기)/.test(
        msg,
      )
        ? msg
        : "공개 페이지를 읽을 수 없습니다. 주소와 접속 허용 여부를 확인하세요.",
    );
  } finally {
    active--;
  }
}
