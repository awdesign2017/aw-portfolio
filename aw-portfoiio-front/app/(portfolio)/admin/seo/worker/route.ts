import { reason } from "@/lib/seo/connection.cjs";
import { NextResponse } from "next/server";
import { audit } from "@/lib/seo/audit.cjs";
import { schema, score } from "@/lib/seo/report";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const key = req.headers.get("x-job-key");
  if (!key || !/^[-a-f0-9]{36}$/.test(key))
    return new Response(null, { status: 403 });
  const claim = await fetch(
    (process.env.SEO_SPRING_ORIGIN || "http://127.0.0.1:8080") +
      "/api/admin-seo/claim",
    {
      method: "POST",
      headers: { "X-Job-Key": key },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (claim.status !== 200) return new Response(null, { status: 403 });
  const url = await claim.text();
  try {
    const report = schema.parse(await audit(url));
    return NextResponse.json({
      report,
      total: score(report),
      seo: score(report, "SEO"),
      geo: score(report, "GEO"),
    });
  } catch (error) {
    return NextResponse.json({ reason: reason(error) });
  }
}
