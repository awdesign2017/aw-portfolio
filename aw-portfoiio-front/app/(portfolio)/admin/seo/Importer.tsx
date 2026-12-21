import { useMemo, useState } from "react";
import type { WorkBook } from "xlsx";
import { Entry, review, extract } from "@/lib/seo/clients";
import api from "@/lib/axiosInstance";
import s from "./audit.module.css";
export function Importer({
  clients,
  close,
  done,
}: {
  clients: Entry[];
  close: () => void;
  done: (text: string) => void;
}) {
  const [file, setFile] = useState<WorkBook>(),
    [sheet, setSheet] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [manual, setManual] = useState(false),
    [single, setSingle] = useState<Entry>({
      name: "",
      region: "",
      url: "",
      year: "",
    }),
    [entries, setEntries] = useState<Entry[]>([]),
    [exclude, setExclude] = useState<number[]>([]),
    [only, setOnly] = useState(false);
  const preview = useMemo(
    () => review(manual ? [single] : entries, clients),
    [manual, single, entries, clients],
  );
  const valid = preview.filter((x) => !x.reason).length,
    accepted = preview
      .filter((x, i) => !x.reason && !exclude.includes(i))
      .map((x) => x.item);
  async function readSheet(book: WorkBook, n: string) {
    setError("");
    setSheet(n);
    setEntries([]);
    setExclude([]);
    setOnly(false);
    try {
      const x = await import("xlsx");
      if (
        book.Sheets[n]["!fullref"] &&
        x.utils.decode_range(book.Sheets[n]["!fullref"]!).e.r >= 1050
      )
        throw Error("시트가 길어 일부 행만 읽혔습니다. 1,000행씩 나눠주세요.");
      const data = x.utils.sheet_to_json<string[]>(book.Sheets[n], {
        header: 1,
        raw: false,
        defval: "",
        blankrows: false,
      });
      setEntries(extract(data));
    } catch (e) {
      setError(e instanceof Error ? e.message : "시트 읽기 실패");
    }
  }
  async function load(f: File) {
    setError("");
    setBusy(true);
    setFile(undefined);
    setEntries([]);
    try {
      if (f.size > 16 * 1024 * 1024)
        throw Error("16MB 이하의 파일을 선택하세요.");
      const x = await import("xlsx");
      const book = x.read(await f.arrayBuffer(), {
        type: "array",
        codepage: 65001,
        cellHTML: false,
        cellFormula: false,
        sheetRows: 1050,
      });
      setFile(book);
      await readSheet(
        book,
        book.SheetNames.includes("기본리스트")
          ? "기본리스트"
          : book.SheetNames[0],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "파일을 확인하세요.");
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/api/admin-seo/clients", accepted, {
        timeout: 90000,
      });
      done(
        "등록 " +
          data.inserted +
          "곳 · 기존 중복 " +
          data.duplicates +
          "곳 · 정보 오류 " +
          data.invalid +
          "곳",
      );
    } catch {
      setError(
        "등록 상태를 확인하지 못했습니다. 목록을 새로고침한 후 다시 시도하세요. 중복 주소는 건너뜁니다.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.importer}>
      <div className={s.flex}>
        <h2>업체 등록</h2>
        <button disabled={busy} onClick={close}>
          목록으로
        </button>
      </div>
      <nav>
        {["엑셀 · CSV", "직접 입력"].map((n, i) => (
          <button
            key={n}
            aria-pressed={manual === !!i}
            disabled={busy}
            onClick={() => {
              setError("");
              setOnly(false);
              setExclude([]);
              setManual(!!i);
            }}
          >
            {n}
          </button>
        ))}
      </nav>
      {manual ? (
        <div className={s.fields}>
          {(["name", "region", "year", "url"] as const).map((k, i) => (
            <label key={k}>
              {["업체명 *", "지역", "제작연도", "홈페이지 주소 *"][i]}
              <input
                value={single[k]}
                onChange={(e) => setSingle({ ...single, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      ) : (
        <>
          <p>
            상호와 홈페이지 주소가 있는 시트를 선택하세요. 지역, 제작연도도 함께
            읽습니다. 기존 기록은 유지됩니다.
          </p>
          <div className={s.files}>
            <input
              type="file"
              disabled={busy}
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) load(f);
                e.target.value = "";
              }}
            />
            {file && (
              <select
                aria-label="시트 선택"
                value={sheet}
                disabled={busy}
                onChange={(e) => readSheet(file, e.target.value)}
              >
                {file.SheetNames.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            )}
          </div>
        </>
      )}
      {error && (
        <p className={s.alert} role="alert">
          {error}
        </p>
      )}
      {!!preview.length && (
        <>
          <div className={s.flex}>
            <b>
              등록 대상 {accepted.length}곳 · 중복 및 확인 필요{" "}
              {preview.length - valid}곳
            </b>
            {!manual && (
              <label>
                <input
                  type="checkbox"
                  checked={only}
                  onChange={(e) => setOnly(e.target.checked)}
                />{" "}
                제외 사유만 보기
              </label>
            )}
            <button
              className={s.primary}
              disabled={!accepted.length || busy}
              onClick={submit}
            >
              {busy ? "처리 중…" : accepted.length + "곳 등록"}
            </button>
          </div>
          <div className={s.scroll}>
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="등록 대상 전체 선택"
                      checked={!!valid && valid === accepted.length}
                      onChange={(e) =>
                        setExclude(
                          e.target.checked ? [] : preview.map((_, i) => i),
                        )
                      }
                    />
                  </th>
                  <th>상호</th>
                  <th>지역</th>
                  <th>제작연도</th>
                  <th>홈페이지</th>
                  <th>판정</th>
                </tr>
              </thead>
              <tbody>
                {preview.map(({ item: x, reason }, i) =>
                  only && !reason ? null : (
                    <tr key={i}>
                      <td>
                        <input
                          type="checkbox"
                          disabled={!!reason}
                          checked={!reason && !exclude.includes(i)}
                          onChange={(e) =>
                            setExclude(
                              e.target.checked
                                ? exclude.filter((n) => i !== n)
                                : [...exclude, i],
                            )
                          }
                        />
                      </td>
                      <td>{x.name}</td>
                      <td>{x.region}</td>
                      <td>{x.year}</td>
                      <td>{x.url}</td>
                      <td>
                        {reason ||
                          (exclude.includes(i) ? "선택 해제" : "등록 가능")}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
