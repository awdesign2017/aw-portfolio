import { useState, useEffect, useCallback, useRef } from "react";
import api from "@/lib/axiosInstance";
import { Client, band, bands, sales } from "@/lib/seo/clients";
import { parseHistory, Report } from "@/lib/seo/report";
import { Importer } from "./Importer";
import s from "./audit.module.css";

const path = "/api/admin-seo/clients";
function statusOf(r: Client) {
  return r.job !== "idle" ? "진단 진행" : r.operating;
}
function failureOf(r: Client) {
  if (r.operating !== "확인 필요") return "";
  if (r.detail === "도메인 조회 실패") return "도메인 오류";
  if (r.detail === "인증서 확인 필요") return "SSL 오류";
  if (r.detail.startsWith("robots.txt")) return "robots.txt 확인";
  return r.detail.split(" · ")[0] || "기타";
}
function Status({ row }: { row: Client }) {
  const t =
    row.job === "waiting"
      ? "대기 중"
      : row.job === "running"
        ? "진단 중"
        : row.operating;
  return (
    <span className={s.status} data-state={t}>
      {t}
    </span>
  );
}
function Filter({
  name,
  values,
  value,
  onChange,
}: {
  name: string;
  values: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <select
      aria-label={name}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{name}</option>
      {values.map((n) => (
        <option key={n}>{n}</option>
      ))}
    </select>
  );
}
type Metric = "total" | "seo" | "geo";
export function Clients({
  open,
}: {
  open: (d: Report, prev?: Report) => void;
}) {
  const [rows, setRows] = useState<Client[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false);
  const [register, setRegister] = useState(false),
    [selection, setSelection] = useState<number[]>([]),
    [query, setQuery] = useState(""),
    [state, setState] = useState(""),
    [stage, setStage] = useState(""),
    [failure, setFailure] = useState(""),
    [candidate, setCandidate] = useState(""),
    [tier, setTier] = useState(""),
    [sort, setSort] = useState<Metric>(),
    [asc, setAsc] = useState(true),
    [page, setPage] = useState(0),
    [detail, setDetail] = useState<number>(),
    [note, setNote] = useState("");
  const version = useRef(0);
  const fetchAll = useCallback(async () => {
    const n = ++version.current;
    try {
      const { data } = await api.get<Client[]>(path);
      if (n === version.current) {
        if (!Array.isArray(data)) throw Error();
        setRows(data);
        setError("");
      }
    } catch {
      if (n === version.current)
        setError(
          "업체 목록을 불러오지 못했습니다. 로그인과 DB 연결을 확인하세요.",
        );
    } finally {
      if (n === version.current) setLoading(false);
    }
  }, []);
  const jobs = rows.filter((x) => x.job !== "idle");
  useEffect(() => {
    fetchAll();
    return () => {
      version.current++;
    };
  }, [fetchAll]);
  useEffect(() => {
    const t = setInterval(fetchAll, jobs.length ? 5000 : 45000);
    return () => clearInterval(t);
  }, [jobs.length, fetchAll]);
  const reasons = Array.from(
    new Set(
      rows
        .filter((r) => r.job === "idle")
        .map(failureOf)
        .filter(Boolean),
    ),
  );
  const filtered = rows.filter(
    (r) =>
      (!query ||
        [r.name, r.url, r.region, r.year]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())) &&
      (!stage || stage === r.sales) &&
      (!failure || failureOf(r) === failure) &&
      (!tier || band(r.total) === tier) &&
      (!state || statusOf(r) === state),
  );
  if (sort)
    filtered.sort((a, b) =>
      a[sort] === b[sort]
        ? 0
        : a[sort] == null
          ? 1
          : b[sort] == null
            ? -1
            : (a[sort]! - b[sort]!) * (asc ? 1 : -1),
    );
  const max = Math.max(0, Math.ceil(filtered.length / 30) - 1),
    cur = Math.min(page, max);
  const list = filtered.slice(cur * 30, cur * 30 + 30);
  const active = filtered.filter((x) => selection.includes(x.id)),
    ids = active.map((x) => x.id);
  const queue = active
    .filter((x) => x.job === "idle" && x.operating !== "운영 중단")
    .map((x) => x.id);
  const waiting = active.filter((x) => x.job === "waiting").map((x) => x.id);
  const selected = rows.find((x) => x.id === detail);
  const current = selected?.checked;
  const currentState = selected && statusOf(selected);
  const registered = selected?.url;
  useEffect(() => {
    setCandidate("");
    if (!detail || !["주소 확인", "HTTP 접속"].includes(currentState || ""))
      return;
    let live = true;
    api
      .get<string[]>(path + "/" + detail + "/reports")
      .then(({ data }) => {
        const c = parseHistory(data)[0]?.connection;
        if (live && c?.suggestion && c.original === registered)
          setCandidate(c.suggestion);
      })
      .catch(() => {
        if (live) setNotice("접속 후보를 불러오지 못했습니다.");
      });
    return () => {
      live = false;
    };
  }, [detail, current, currentState, registered]);
  async function applyAddress() {
    if (
      !selected ||
      saving ||
      !candidate ||
      !confirm(
        "이 주소가 같은 업체의 공식 홈페이지인지 확인하셨나요?\n" +
          selected.url +
          " → " +
          candidate +
          (candidate.startsWith("http:")
            ? "\nHTTP는 암호화되지 않습니다."
            : ""),
      )
    )
      return;
    setSaving(true);
    try {
      await api.post(path + "/" + selected.id + "/address", {
        address: candidate,
      });
      setCandidate("");
      setNotice("홈페이지 주소를 반영했습니다.");
      await fetchAll();
    } catch {
      setNotice("최신 진단 결과와 주소를 다시 확인하세요.");
    } finally {
      setSaving(false);
    }
  }
  const reset = () => {
    setPage(0);
    setSelection([]);
    setNotice("");
  };
  async function change(action: string, value: string, targets: number[]) {
    if (!targets.length || saving) return;
    if (
      (action === "queue" || targets.length > 1 || value === "운영 중단") &&
      !confirm(
        targets.length +
          "곳 " +
          (action === "queue"
            ? "진단을 예약할까요? 서버에서 순차적으로 처리합니다."
            : action === "cancel"
              ? "대기 중인 진단을 취소할까요?"
              : value + " 상태로 변경할까요?"),
      )
    )
      return;
    setSaving(true);
    try {
      const { data } = await api.post(path + "/change", {
        action,
        value,
        ids: targets,
      });
      setNotice(
        data.changed +
          "곳 " +
          (action === "queue"
            ? "진단 대기열에 추가했습니다."
            : "반영했습니다."),
      );
      if (action === "queue" || action === "cancel" || targets.length > 1)
        setSelection([]);
      if (action === "note") setDetail(undefined);
      await fetchAll();
    } catch {
      setNotice("변경에 실패했습니다. 잠시 후 다시 시도하세요.");
    } finally {
      setSaving(false);
    }
  }
  async function reports(id: number) {
    try {
      const { data } = await api.get<string[]>(path + "/" + id + "/reports");
      const [d, prev] = parseHistory(data);
      if (!d) throw Error();
      setDetail(undefined);
      open(d, prev);
    } catch {
      setNotice("저장된 보고서를 읽을 수 없습니다. 다시 진단하세요.");
    }
  }
  async function exportRows() {
    try {
      const x = await import("xlsx");
      const book = x.utils.book_new();
      const output = (active.length ? active : filtered).map((c) => ({
        상호: c.name,
        지역: c.region,
        제작연도: c.year,
        "홈페이지 주소": c.url,
        "운영 상태": c.operating,
        "진단 상태":
          c.job === "idle" ? "" : c.job === "running" ? "진단 중" : "대기 중",
        사유: c.detail,
        종합: c.total,
        SEO: c.seo,
        GEO: c.geo,
        "영업 상태": c.sales,
        메모: c.note,
        "최근 확인": c.checked
          ? new Date(c.checked).toLocaleString("ko-KR", {
              timeZone: "Asia/Seoul",
            })
          : "",
      }));
      const sheet = x.utils.json_to_sheet(output);
      sheet["!cols"] = [26, 14, 12, 38, 16, 14, 32, 9, 9, 9, 16, 36, 25].map(
        (wch) => ({ wch }),
      );
      sheet["!autofilter"] = { ref: sheet["!ref"]! };
      x.utils.book_append_sheet(book, sheet, "업체관리");
      x.writeFile(book, "업체관리_" + output.length + "곳.xlsx");
    } catch {
      setNotice("엑셀 파일을 만들 수 없습니다. 다시 시도하세요.");
    }
  }
  if (register)
    return (
      <Importer
        clients={rows}
        close={() => setRegister(false)}
        done={(msg) => {
          setRegister(false);
          reset();
          setQuery("");
          setStage("");
          setFailure("");
          setState("");
          setTier("");
          setNotice(msg);
          fetchAll();
        }}
      />
    );
  const metrics = [
    ["total", "종합"],
    ["seo", "SEO"],
    ["geo", "GEO"],
  ] as const;
  return (
    <>
      <div className={s.title}>
        <h1>
          업체 관리<sup>{rows.length}</sup>
        </h1>
        <div className={s.actions}>
          <button disabled={!filtered.length} onClick={exportRows}>
            {active.length ? "선택 엑셀 저장" : "엑셀 저장"}
          </button>
          <button
            disabled={loading || !!error}
            className={s.primary}
            onClick={() => setRegister(true)}
          >
            ＋ 업체 일괄 등록
          </button>
        </div>
      </div>
      <div className={s.overview}>
        {[
          "",
          "미확인",
          "진단 진행",
          "접속 성공",
          "주소 확인",
          "HTTP 접속",
          "운영 중",
          "확인 필요",
          "운영 중단",
        ].map((n) => (
          <button
            key={n}
            aria-pressed={state === n}
            onClick={() => {
              reset();
              setFailure("");
              setState(n);
            }}
          >
            {n || "전체"}{" "}
            <b>
              {n === "진단 진행"
                ? jobs.length
                : n
                  ? rows.filter((r) => statusOf(r) === n).length
                  : rows.length}
            </b>
          </button>
        ))}
      </div>
      {!!jobs.length && (
        <p className={s.note} role="status">
          서버에서 순차 진단 중 · 진행{" "}
          {jobs.filter((x) => x.job === "running").length}곳 / 대기{" "}
          {jobs.filter((x) => x.job === "waiting").length}곳　이 화면을 닫아도
          계속 진행됩니다.
        </p>
      )}
      <div className={s.tools}>
        <input
          aria-label="업체 검색"
          placeholder="업체명, 도메인, 지역 검색"
          value={query}
          onChange={(e) => {
            reset();
            setQuery(e.target.value);
          }}
        />
        {state === "확인 필요" && (
          <Filter
            name="실패 사유"
            values={Array.from(
              new Set([...reasons, ...(failure ? [failure] : [])]),
            )}
            value={failure}
            onChange={(v) => {
              reset();
              setFailure(v);
            }}
          />
        )}
        <Filter
          name="종합 점수"
          values={bands}
          value={tier}
          onChange={(v) => {
            reset();
            setTier(v);
          }}
        />
        <Filter
          name="영업 상태"
          values={sales}
          value={stage}
          onChange={(v) => {
            reset();
            setStage(v);
          }}
        />
        <button
          onClick={() => {
            reset();
            setQuery("");
            setFailure("");
            setState("");
            setStage("");
            setTier("");
            setSort(undefined);
          }}
        >
          초기화
        </button>
      </div>
      <div className={s.flex}>
        <span>
          <button
            className={s.reload}
            aria-label="새로고침"
            title="새로고침"
            onClick={fetchAll}
          >
            ↻
          </button>{" "}
          검색 결과 <b>{filtered.length}</b>곳　·　선택 <b>{ids.length}</b>곳
        </span>
        <div className={s.actions}>
          {!!ids.length && (
            <Filter
              name="영업 일괄 변경"
              values={sales}
              value=""
              onChange={(v) => v && change("sales", v, ids)}
            />
          )}
          {!!waiting.length && (
            <button
              disabled={saving}
              onClick={() => change("cancel", "", waiting)}
            >
              대기 취소
            </button>
          )}
          <button
            disabled={saving || !queue.length}
            className={s.primary}
            onClick={() => change("queue", "", queue)}
          >
            선택 진단 {queue.length || ""}
          </button>
        </div>
      </div>
      {error && <p className={s.alert}>{error}</p>}
      {notice && (
        <p role="status" className={s.note}>
          {notice}
        </p>
      )}
      <div className={s.scroll}>
        <table className={s.directory}>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="검색 결과 전체 선택"
                  title="모든 페이지의 검색 결과 선택"
                  checked={!!ids.length && ids.length === filtered.length}
                  onChange={(e) =>
                    setSelection(
                      e.target.checked ? filtered.map((r) => r.id) : [],
                    )
                  }
                />
              </th>
              <th>업체명 / 홈페이지</th>
              <th>지역</th>
              <th>운영 상태</th>
              {metrics.map(([k, label]) => (
                <th key={k}>
                  <button
                    onClick={() => {
                      setAsc(sort === k ? !asc : true);
                      setSort(k);
                      setPage(0);
                    }}
                  >
                    {label} {sort === k ? (asc ? "↑" : "↓") : "↕"}
                  </button>
                </th>
              ))}
              <th>영업 상태</th>
              <th>최근 확인</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} data-checked={ids.includes(r.id)}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={r.name + " 선택"}
                    checked={ids.includes(r.id)}
                    onChange={(e) =>
                      setSelection(
                        e.target.checked
                          ? [...ids, r.id]
                          : ids.filter((v) => r.id !== v),
                      )
                    }
                  />
                </td>
                <td>
                  <button
                    className={s.name}
                    onClick={() => {
                      setCandidate("");
                      setDetail(r.id);
                      setNote(r.note);
                      setNotice("");
                    }}
                  >
                    {r.name}
                  </button>
                  <small>
                    <a
                      className={s.visit}
                      target="_blank"
                      rel="noopener noreferrer"
                      href={r.url}
                      title={r.url}
                    >
                      {r.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}↗
                    </a>
                  </small>
                </td>
                <td>{r.region || "—"}</td>
                <td>
                  <Status row={r} />
                  {r.job === "idle" && r.detail && r.detail !== "직접 확인" && (
                    <small className={s.cause}>{r.detail}</small>
                  )}
                </td>
                {metrics.map(([k]) => (
                  <td key={k}>
                    {r[k] === null ? (
                      "—"
                    ) : (
                      <button
                        className={s.point}
                        title="최근 성공 보고서 열기"
                        onClick={() => reports(r.id)}
                      >
                        {r[k]}
                      </button>
                    )}
                  </td>
                ))}
                <td>
                  <select
                    aria-label={r.name + " 영업 상태"}
                    value={r.sales}
                    disabled={saving}
                    onChange={(e) => change("sales", e.target.value, [r.id])}
                  >
                    {sales.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </td>
                <td>
                  {r.checked
                    ? new Date(r.checked).toLocaleDateString("ko-KR", {
                        timeZone: "Asia/Seoul",
                      })
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <div className={s.empty}>
            {loading
              ? "불러오는 중…"
              : error
                ? "업체 목록을 확인해 주세요."
                : rows.length
                  ? "조건에 맞는 업체가 없습니다."
                  : "엑셀에서 업체를 등록하면 이곳에서 진단과 영업을 관리할 수 있습니다."}
          </div>
        )}
      </div>
      <div className={s.footer}>
        <small>
          전체 선택은 검색 결과 모든 페이지에 적용됩니다. 점수는 마지막 성공
          기준입니다. 업체명을 눌러 운영 상태와 메모를 수정하세요.
        </small>
        <div className={s.actions}>
          <button disabled={!cur} onClick={() => setPage(cur - 1)}>
            이전
          </button>
          {cur + 1} / {max + 1}
          <button disabled={cur === max} onClick={() => setPage(cur + 1)}>
            다음
          </button>
        </div>
      </div>
      {selected && (
        <div
          className={s.shade}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetail(undefined);
          }}
        >
          <div role="dialog" aria-modal="true" className={s.side}>
            <div className={s.flex}>
              <h2>{selected.name}</h2>
              <button onClick={() => setDetail(undefined)}>닫기</button>
            </div>
            <p>
              {selected.region}　{selected.year}
            </p>
            <a href={selected.url} target="_blank" rel="noreferrer">
              {selected.url} ↗
            </a>
            {candidate && (
              <div className={s.recommendation}>
                <b>접속이 확인된 주소</b>
                <a href={candidate} target="_blank" rel="noopener noreferrer">
                  {candidate} ↗
                </a>
                <p>
                  같은 업체의 홈페이지인지 확인한 후 반영하세요.{" "}
                  {candidate.startsWith("http:") &&
                    "HTTP는 암호화되지 않습니다. SSL 설정 확인을 권장합니다."}
                </p>
                <button
                  disabled={saving}
                  className={s.primary}
                  onClick={applyAddress}
                >
                  등록 주소 변경
                </button>
              </div>
            )}
            <h3>운영 상태</h3>
            <Status row={selected} /> {selected.detail}
            <p>
              접속 실패만으로 운영 중단을 확정하지 않습니다. 중단으로 표시하면
              일괄 진단에서 제외됩니다.
            </p>
            <div className={s.actions}>
              {["운영 중", "운영 중단", "미확인"].map((v) => (
                <button
                  key={v}
                  disabled={saving || selected.job !== "idle"}
                  onClick={() => change("operating", v, [selected.id])}
                >
                  {v}
                </button>
              ))}
            </div>
            <h3>영업 메모 · {selected.sales}</h3>
            <textarea
              rows={6}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className={s.actions}>
              <button
                disabled={saving}
                className={s.primary}
                onClick={() => change("note", note, [selected.id])}
              >
                메모 저장
              </button>
              {selected.total != null && (
                <button onClick={() => reports(selected.id)}>
                  보고서 보기
                </button>
              )}
            </div>
            {notice && <p role="status">{notice}</p>}
          </div>
        </div>
      )}
    </>
  );
}
