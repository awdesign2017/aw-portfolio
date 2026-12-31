"use client";
import { FormEvent, useEffect, useState } from "react";
import { Clients } from "./Clients";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import Link from "next/link";
import { useRecoilValue } from "recoil";
import { userState } from "@/store/user";
import api from "@/lib/axiosInstance";
import { isAxiosError } from "axios";
import { drafts, parseHistory, Report, score } from "@/lib/seo/report";
import SubTabs from "../SubTabs";
import s from "./audit.module.css";

function download(name: string, content: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
const stamp = (d: Report) =>
  new Date(d.date).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    dateStyle: "medium",
    timeStyle: "short",
  });
function Codes({ d }: { d: Report }) {
  const [name, setName] = useState(""),
    [title, setTitle] = useState(d.title),
    [desc, setDesc] = useState(d.desc);
  return (
    <div className={s.codes}>
      <p className={s.note}>
        숙소명과 본문 정보를 확인한 뒤 사용하세요. 사이트맵은 수집한 페이지
        일부만 담습니다. 원본과 비교 후 병합하세요.
      </p>
      <label>
        정식 숙소명
        <input
          value={name}
          placeholder="구조화 데이터 생성에 필요합니다"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        페이지 제목
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        검색 설명
        <textarea
          rows={3}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
        />
      </label>
      {drafts(d, name.trim(), title.trim(), desc.trim()).map(
        ([file, label, body]) => (
          <div key={file}>
            <div className={s.flex}>
              <b>{label}</b>
              <button disabled={!body} onClick={() => download(file, body)}>
                {file} ↓
              </button>
            </div>
            <textarea aria-label={label} readOnly rows={4} value={body} />
          </div>
        ),
      )}
    </div>
  );
}
function Results({ d, prev }: { d: Report; prev?: Report }) {
  const [tab, setTab] = useState("전체");
  const review = d.rows.filter((x) => x.v === false).length;
  const skip = d.rows.filter((x) => x.v === null).length;
  const delta = prev ? score(d) - score(prev) : 0;
  return (
    <article className={s.panel}>
      <div className={s.flex}>
        <div>
          <small>검색 진단 보고서 · {stamp(d)}</small>
          <h2>{d.title || new URL(d.url).hostname}</h2>
          <small>{d.url}</small>
        </div>
        <div className={s.actions}>
          <button
            onClick={() => download("audit.json", JSON.stringify(d, null, 2))}
          >
            JSON ↓
          </button>
          <button onClick={() => window.print()}>인쇄 / PDF 저장</button>
        </div>
      </div>
      <div className={s.cards}>
        {["종합", "SEO", "GEO"].map((g, i) => {
          const n = score(d, i ? g : undefined);
          return (
            <div key={g}>
              <b>{g}</b>
              <strong>
                {n}
                <small> / 100</small>
              </strong>
              <div className={s.track}>
                <div style={{ width: n + "%" }} />
              </div>
            </div>
          );
        })}
      </div>
      {prev && (
        <p>
          직전 {stamp(prev)} · {score(prev)}점 → 현재 {score(d)}점 (
          {delta > 0 ? "+" : ""}
          {delta}점)
        </p>
      )}
      <p className={s.note}>
        충족 {20 - review - skip}건 · 검토 {review}건 · 미판정 {skip}건　/　수집{" "}
        {d.pages.length}페이지
      </p>
      {d.notes.map((n, i) => (
        <p key={i}>{n}</p>
      ))}
      <small>
        판정 가능한 항목의 단순 충족률입니다. 메인 HTML과 최대 4개 하위
        페이지에서 표현을 찾습니다. 동적 화면, 사실 여부, 실제 검색 노출과 AI
        인용은 별도 확인하세요.
      </small>
      <nav>
        {["전체", "검토", "SEO", "GEO", "개선 코드"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      <div hidden={tab !== "개선 코드"}>
        <Codes d={d} />
      </div>
      {tab === "검토" && !review && !skip && (
        <p>추가로 검토할 항목이 없습니다.</p>
      )}
      {d.rows.map((r) => (
        <div
          className={s.check}
          hidden={!(tab === "전체" || tab === r.g || (tab === "검토" && !r.v))}
          key={r.n}
        >
          <b data-status={String(r.v)}>
            {r.v === null ? "미판정" : r.v ? "충족" : "검토"}
          </b>
          <b>
            {r.n}
            <small>{r.g}</small>
          </b>
          <div>
            {r.e}
            {!r.v && <small>{r.f}</small>}
          </div>
        </div>
      ))}
      <div className={s.sources}>
        <h3>수집 페이지</h3>
        {d.pages.map((p) => (
          <small key={p.url}>{p.url}</small>
        ))}
      </div>
    </article>
  );
}
export default function Seo() {
  const user = useRecoilValue(userState);
  const admin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  const [view, setView] = useState("업체 관리");
  const [previous, setPrevious] = useState<Report>();
  const [url, setUrl] = useState(""),
    [items, setItems] = useState<Report[]>([]),
    [result, setResult] = useState<Report>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [historyError, setHistoryError] = useState(false),
    [query, setQuery] = useState("");
  useEffect(() => {
    if (location.hash.startsWith("#url=")) setView("개별 진단");
    setUrl(new URLSearchParams(location.hash.slice(1)).get("url") || "");
    if (!admin) return;
    let live = true;
    api
      .get<string[]>("/api/admin-seo/history")
      .then(({ data }) => {
        if (live) setItems((old) => (old.length ? old : parseHistory(data)));
      })
      .catch(() => {
        if (live) setHistoryError(true);
      });
    return () => {
      live = false;
    };
  }, [admin]);
  if (!admin)
    return (
      <main className={s.wrap}>
        <div className={s.panel}>
          관리자 로그인이 필요합니다. <Link href="/admin/login">로그인 →</Link>
        </div>
      </main>
    );
  async function run(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    setResult(undefined);
    try {
      const { data } = await api.post<{ report: Report; saved: boolean }>(
        "/admin/seo/run",
        { url: url.trim() },
        { baseURL: "", timeout: 65000 },
      );
      setPrevious(undefined);
      setResult(data.report);
      if (data.saved) setItems((old) => [data.report, ...old].slice(0, 50));
      else
        setMessage(
          "진단은 완료했지만 서버 기록에 저장하지 못했습니다. PDF 또는 JSON을 저장하세요.",
        );
    } catch (e) {
      setMessage(
        (isAxiosError(e) && e.response?.data?.message) ||
          "진단을 완료하지 못했습니다. 로그인과 연결을 확인하세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  const visible = items.filter((d) =>
    (d.url + " " + d.title).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <SubTabs
        items={["업체 관리", "개별 진단", "진단 기록"].map((label) => ({
          label,
          active: view === label,
          onClick: () => setView(label),
        }))}
      />
      <main className={s.wrap}>
        <div className={s.inner}>
          {/* 인쇄한 보고서에만 표시 */}
          <img
            src="/logo.png"
            alt="언제나 디자인"
            className="mb-4 hidden w-[186px] print:block"
          />
          <div hidden={view !== "업체 관리"} className={s.manager}>
            <Clients
              open={(d, p) => {
                setResult(d);
                setPrevious(p);
                setUrl(d.url);
                setMessage("");
                setView("개별 진단");
                window.scrollTo(0, 0);
              }}
            />
          </div>
          <div hidden={view !== "개별 진단"}>
            <section className={s.hero}>
              <h1>숙소 홈페이지 검색 진단</h1>
              <form onSubmit={run}>
                <input
                  type="text"
                  inputMode="url"
                  required
                  maxLength={1000}
                  value={url}
                  disabled={busy}
                  aria-label="홈페이지 주소"
                  placeholder="www.example.com"
                  onChange={(e) => setUrl(e.target.value)}
                />
                <button disabled={busy}>
                  {busy ? "진단 중…" : "진단 시작　→"}
                </button>
              </form>
              <p role="status">
                {busy
                  ? "검색 설정과 숙소 정보를 확인하고 있습니다."
                  : message ||
                    "관리하는 숙소의 공식 홈페이지 주소를 확인하세요. SNS와 예약 링크는 제외하세요."}
              </p>
            </section>
            {result && (
              <Results
                key={result.date}
                d={result}
                prev={
                  previous ??
                  items.find(
                    (x) => x.url === result.url && x.date < result.date,
                  )
                }
              />
            )}
          </div>
          <section hidden={view !== "진단 기록"} className={s.panel}>
            <div className={s.flex}>
              <h2>
                개별 진단 기록 <small> {items.length} / 50</small>
              </h2>
              <input
                aria-label="진단 검색"
                placeholder="숙소명 또는 주소 검색"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {historyError && (
              <p role="alert">
                공유 기록을 불러오지 못했습니다. 서버 설정을 확인하세요.
              </p>
            )}
            {!visible.length && !historyError && (
              <p className={s.note}>
                {query
                  ? "검색 결과가 없습니다."
                  : "관리자가 저장한 진단 결과가 여기에 표시됩니다."}
              </p>
            )}
            {visible.map((d) => (
              <div key={d.date} className={s.entry}>
                <div>
                  <b>{d.title || d.url}</b>
                  <small>
                    {d.url} · {stamp(d)}
                  </small>
                </div>
                <b>{score(d)}점</b>
                <button
                  disabled={busy}
                  onClick={() => {
                    setPrevious(undefined);
                    setView("개별 진단");
                    setResult(d);
                    setUrl(d.url);
                    setMessage("");
                    window.scrollTo(0, 0);
                  }}
                >
                  보고서 보기
                </button>
              </div>
            ))}
          </section>
        </div>
      </main>
    </>
  );
}
