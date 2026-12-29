'use client';

import { useEffect, useState } from 'react';
import { useRequest } from '@/hooks/useRequest';
import { QuestionSetService } from '@/services/questionSet.service';
import { isArchived, QuestionSet, QuestionSetCompare } from '@/tpyes/questionSet';

const BUTTON = 'px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:border-gray-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

interface Props {
    sets: QuestionSet[];
    selected: QuestionSet;
    onSelect: (id: string) => void;
    //질문지나 연결이 바뀐 뒤 목록 새로고침 (selectId: 새로고침 후 선택할 질문지)
    onChanged: (selectId?: string) => Promise<void>;
}

//질문지 선택·복제·이름 변경·삭제와 포트폴리오 연결
export default function QuestionSetPanel({ sets, selected, onSelect, onChanged }: Props) {
    const { request } = useRequest();
    const [connecting, setConnecting] = useState(false);
    const [rows, setRows] = useState<QuestionSetCompare[]>();
    const [checked, setChecked] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);
    const [showArchived, setShowArchived] = useState(false);
    const id = String(selected.id);

    //다른 질문지를 고르면 연결 화면을 닫음
    useEffect(() => {
        setConnecting(false);
    }, [id]);

    //오류 안내는 useRequest 가 표시하므로 여기서는 버튼 상태만 되돌림
    const run = async (action: () => Promise<unknown>) => {
        setBusy(true);
        try {
            await action();
        } catch (error) {
            console.error('Question set error:', error);
        } finally {
            setBusy(false);
        }
    };

    const openConnect = () =>
        run(async () => {
            setChecked([]);
            await request(
                () => QuestionSetService.compare(id),
                (res) => {
                    setRows(res.data);
                    setConnecting(true);
                },
                { ignoreErrorRedirect: true },
            );
        });

    const duplicate = () => {
        const name = prompt(`'${selected.name}'을(를) 복제합니다. 새 질문지 이름을 입력해 주세요.`, `${selected.name} 복사본`)?.trim();
        if (!name) return;
        run(async () => {
            const res = await request(() => QuestionSetService.create(name, id), undefined, { ignoreErrorRedirect: true });
            await onChanged(String(res?.data.id));
        });
    };

    const rename = () => {
        const name = prompt('질문지 이름을 입력해 주세요.', selected.name)?.trim();
        if (!name || name === selected.name) return;
        run(async () => {
            await request(() => QuestionSetService.rename(id, name), undefined, { ignoreErrorRedirect: true });
            await onChanged();
        });
    };

    const remove = () => {
        if (!confirm(`'${selected.name}' 질문지와 질문 ${selected.questionCount}개를 삭제하시겠습니까? 되돌릴 수 없습니다.`)) return;
        run(async () => {
            await request(() => QuestionSetService.delete(id), undefined, { ignoreErrorRedirect: true });
            await onChanged('');
        });
    };

    const candidates = rows?.filter((row) => String(row.questionSetId) !== id) ?? [];
    const same = candidates.filter((row) => row.differences.length === 0);

    const connect = () => {
        const different = candidates.filter((row) => checked.includes(row.portfolioId) && row.differences.length > 0);
        const warning = different.length ? `\n\n질문이 다른 포트폴리오 ${different.length}개가 포함되어 있습니다: ${different.map((row) => row.title).join(', ')}\n새로 작성하는 고객부터 '${selected.name}'의 질문이 보입니다.` : '';
        if (!confirm(`포트폴리오 ${checked.length}개를 '${selected.name}'에 연결하시겠습니까?${warning}\n\n이미 작성된 제출·임시저장은 예전 질문 그대로 유지됩니다.`)) return;
        run(async () => {
            await request(() => QuestionSetService.connect(id, checked), (res) => alert(res.data.message), { ignoreErrorRedirect: true });
            setConnecting(false);
            await onChanged();
        });
    };

    const used = sets.filter((set) => set.portfolios.length > 0);
    const unused = sets.filter((set) => set.portfolios.length === 0 && !isArchived(set));
    const archived = sets.filter(isArchived);
    const listedArchived = archived.filter((set) => showArchived || set.id === selected.id);
    const deletable = selected.portfolios.length === 0 && selected.submissionCount === 0;

    return (
        <div className="mb-8 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <label htmlFor="question-set" className="text-sm font-semibold text-gray-500 shrink-0">
                    질문지 선택
                </label>
                <select
                    id="question-set"
                    value={id}
                    onChange={(e) => onSelect(e.target.value)}
                    className="flex-1 lg:max-w-md px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-900 focus:outline-none focus:border-gray-900 transition-colors"
                >
                    <optgroup label="사용 중">
                        {used.map((set) => (
                            <option key={set.id} value={set.id}>
                                {set.name} (포트폴리오 {set.portfolios.length}개)
                            </option>
                        ))}
                    </optgroup>
                    {unused.length > 0 && (
                        <optgroup label="연결된 포트폴리오 없음">
                            {unused.map((set) => (
                                <option key={set.id} value={set.id}>
                                    {set.name}
                                </option>
                            ))}
                        </optgroup>
                    )}
                    {listedArchived.length > 0 && (
                        <optgroup label="예전 질문지 (제출 자료 보관용)">
                            {listedArchived.map((set) => (
                                <option key={set.id} value={set.id}>
                                    {set.name} (제출 {set.submissionCount}건)
                                </option>
                            ))}
                        </optgroup>
                    )}
                </select>
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={duplicate} disabled={busy} className={BUTTON}>
                        복제
                    </button>
                    <button type="button" onClick={rename} disabled={busy} className={BUTTON}>
                        이름 변경
                    </button>
                    <button type="button" onClick={remove} disabled={busy || !deletable} title={deletable ? undefined : '포트폴리오나 제출 자료가 사용 중이라 삭제할 수 없습니다'} className={`${BUTTON} text-red-500`}>
                        삭제
                    </button>
                </div>
            </div>

            {archived.length > 0 && (
                <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer w-fit">
                    <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="w-4 h-4 accent-black" />
                    예전 질문지 {archived.length}개도 목록에 표시 (기존 제출 자료 보관용)
                </label>
            )}

            <div className="bg-white rounded-2xl border border-gray-200 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-bold text-gray-900">
                        이 질문지를 쓰는 포트폴리오 <span className="ml-1 font-semibold text-gray-400">{selected.portfolios.length}</span>
                    </p>
                    <button type="button" onClick={connecting ? () => setConnecting(false) : openConnect} disabled={busy} className={BUTTON}>
                        {connecting ? '닫기' : '포트폴리오 연결'}
                    </button>
                </div>
                <p className="mt-2 text-sm text-gray-500">{selected.portfolios.length ? selected.portfolios.map((p) => p.title).join(', ') : '아직 없습니다.'}</p>

                {connecting && (
                    <div className="mt-5 pt-5 border-t border-gray-100">
                        {candidates.length === 0 ? (
                            <p className="text-sm text-gray-500">모든 포트폴리오가 이 질문지를 쓰고 있습니다.</p>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center gap-2 mb-3">
                                    <button type="button" onClick={() => setChecked(same.map((row) => row.portfolioId))} disabled={same.length === 0} className={BUTTON}>
                                        질문이 같은 {same.length}개 선택
                                    </button>
                                    <button type="button" onClick={() => setChecked(checked.length === candidates.length ? [] : candidates.map((row) => row.portfolioId))} className={BUTTON}>
                                        {checked.length === candidates.length ? '전체 해제' : '전체 선택'}
                                    </button>
                                </div>
                                <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl">
                                    {candidates.map((row) => (
                                        <li key={row.portfolioId} className="px-4 py-3">
                                            <label className="flex flex-wrap items-center gap-x-3 gap-y-1 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={checked.includes(row.portfolioId)}
                                                    onChange={() => setChecked((prev) => (prev.includes(row.portfolioId) ? prev.filter((v) => v !== row.portfolioId) : [...prev, row.portfolioId]))}
                                                    className="w-4 h-4 accent-black"
                                                />
                                                <span className="text-sm font-semibold text-gray-900">{row.title}</span>
                                                <span className="text-xs text-gray-400">현재: {row.questionSetName ?? '없음'}</span>
                                                <span className={`ml-auto text-xs font-semibold ${row.differences.length ? 'text-amber-600' : 'text-emerald-600'}`}>{row.differences.length ? `다른 점 ${row.differences.length}개` : '질문 같음'}</span>
                                            </label>
                                            {row.differences.length > 0 && (
                                                <details className="mt-2 ml-7 text-xs text-gray-500">
                                                    <summary className="cursor-pointer">다른 점 보기</summary>
                                                    <ul className="mt-2 space-y-1 list-disc pl-4">
                                                        {row.differences.map((text, index) => (
                                                            <li key={index}>{text}</li>
                                                        ))}
                                                    </ul>
                                                </details>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                                <button type="button" onClick={connect} disabled={busy || checked.length === 0} className="mt-4 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                                    선택한 {checked.length}개를 이 질문지에 연결
                                </button>
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
