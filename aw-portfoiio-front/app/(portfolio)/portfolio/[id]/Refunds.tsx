import { useRef, useState } from 'react';
import type { Answers } from './entry';
import { parseRefunds, template, refundProblem, type Refund } from './refundRules';
import styles from './choices.module.css';

function Policy({
    title,
    rows,
    readOnly,
    change,
    showError,
}: {
    title: string;
    rows: Refund[];
    readOnly: boolean;
    change: (v: Refund[]) => void;
    showError: boolean;
}) {
    const [days, setDays] = useState<7 | 10 | 14 | null>(null);
    const [text, setText] = useState('');
    const dialog = useRef<HTMLDialogElement>(null);
    const result = days ? { rows: template(days) } : parseRefunds(text);
    const hasFee = !!rows[0].enabled || rows[0].percent !== '';
    const problem = refundProblem(rows);
    const hasRates = !!rows[1].percent || rows.length > 2;
    const update = (index: number, patch: Partial<Refund>) => change(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
    function apply() {
        if (!result.rows) return;
        change([rows[0], ...result.rows.slice(1)]);
        dialog.current?.close();
        setText('');
    }
    function amount(index: number, key: 'day' | 'percent', label: string) {
        const invalid = showError && problem?.index === index && problem.key === key;
        return (
            <input
                type="text"
                value={rows[index][key]}
                inputMode="numeric"
                aria-label={title === '기본' && index === 1 ? label : title + ' ' + label}
                aria-invalid={invalid}
                placeholder="입력"
                disabled={readOnly}
                onChange={(e) => {
                    const value = e.target.value;
                    if (/^\d*$/.test(value)) update(index, { [key]: value });
                }}
            />
        );
    }
    function add() {
        change([...rows, { id: 'refund-' + Date.now(), day: '', percent: '' }]);
        requestAnimationFrame(() =>
            document
                .getElementById(title + '-rates')
                ?.querySelector<HTMLInputElement>('tbody tr:nth-last-child(2) input')
                ?.focus()
        );
    }
    const ordered = [...rows.slice(2), rows[1]];
    return (
        <section className={styles.policy}>
            <h3>{title} 환불규정</h3>
            {!readOnly && (
                <>
                    <div className={styles.templates}>
                        {([7, 10, 14] as const).map((n) => (
                            <button
                                key={n}
                                onClick={() => {
                                    setDays(n);
                                    dialog.current?.showModal();
                                }}
                            >
                                <strong>{n}일 기준</strong>
                                <span>{n}일 전 100%</span>
                            </button>
                        ))}
                    </div>
                    <div className={styles.line}>
                        <button
                            className={styles.link}
                            onClick={() => {
                                setDays(null);
                                dialog.current?.showModal();
                            }}
                        >
                            기존 규정 붙여넣기
                        </button>
                        <button
                            className={styles.link}
                            onClick={() =>
                                document
                                    .getElementById(title + '-rates')
                                    ?.querySelector('input')
                                    ?.focus()
                            }
                        >
                            직접 입력 ↓
                        </button>
                    </div>
                    <dialog ref={dialog} className={styles.dialog} aria-label={title + ' 환불규정 미리보기'}>
                        <div className={styles.line}>
                            <h3>{days ? days + '일 기준 예시' : '기존 규정 붙여넣기'}</h3>
                            <button className={styles.link} onClick={() => dialog.current?.close()}>
                                닫기
                            </button>
                        </div>
                        {days ? (
                            <p className={styles.hint}>
                                남은 일수에 비례해 환불률을 정수로 반올림한 예시입니다. 숙소의 실제 규정과 맞는지 확인해 주세요.
                            </p>
                        ) : (
                            <>
                                <p className={styles.hint}>
                                    취소 수수료를 제외한 환불률을 한 줄씩 입력해 주세요. 엑셀의 일수와 비율 두 열도 붙여넣을 수 있어요. 당일은
                                    0일입니다.
                                </p>
                                <textarea
                                    aria-label="기존 환불규정"
                                    rows={5}
                                    value={text}
                                    onChange={(e) => setText(e.target.value)}
                                    placeholder={'방문 7일 전 100% 환불\n방문 3일 전 50% 환불\n당일 환불불가'}
                                />
                                {text && result.error && (
                                    <p role="alert" className={styles.error}>
                                        {result.error}
                                    </p>
                                )}
                            </>
                        )}
                        {result.rows && (
                            <div className={styles.preview}>
                                {[...result.rows.slice(2), result.rows[1]].map((r) => (
                                    <div className={styles.line} key={r.id}>
                                        <span>{r.day ? r.day + '일 전' : '방문 당일'}</span>
                                        <strong>{r.percent}% 환불</strong>
                                    </div>
                                ))}
                            </div>
                        )}
                        {hasRates && <p className={styles.hint}>적용하면 {title} 환불률 표가 교체됩니다. 기본 수수료는 유지돼요.</p>}
                        <button disabled={!result.rows} className={styles.primary} onClick={apply}>
                            {title} 규정에 적용
                        </button>
                    </dialog>
                </>
            )}
            <div className={styles.line}>
                <strong>기본 취소 수수료</strong>
                {readOnly ? (
                    <span>{hasFee ? (rows[0].percent ? rows[0].percent + '%' : '미입력') : '없음'}</span>
                ) : (
                    <div className={styles.chips}>
                        <button
                            aria-pressed={!hasFee}
                            onClick={() => {
                                if (!rows[0].percent || confirm('입력한 취소 수수료를 지울까요?')) update(0, { enabled: false, percent: '' });
                            }}
                        >
                            없음
                        </button>
                        <button aria-pressed={hasFee} onClick={() => update(0, { enabled: true })}>
                            있음
                        </button>
                    </div>
                )}
            </div>
            {hasFee && !readOnly && (
                <div className={styles.line}>
                    <span>수수료 비율</span>
                    <label className={styles.rate}>{amount(0, 'percent', '취소 수수료')} %</label>
                </div>
            )}
            <table id={title + '-rates'} className={styles.rates}>
                <thead>
                    <tr>
                        <th>취소 시점</th>
                        <th>환불 비율</th>
                        {!readOnly && <th aria-label="삭제" />}
                    </tr>
                </thead>
                <tbody>
                    {ordered.map((r, i) => {
                        const index = r === rows[1] ? 1 : i + 2;
                        const when = index === 1 ? '방문 당일' : i + 1 + '번째 기준';
                        return (
                            <tr key={r.id}>
                                <td>
                                    {index === 1 ? (
                                        '방문 당일'
                                    ) : readOnly ? (
                                        r.day + '일 전'
                                    ) : (
                                        <label className={styles.rate}>{amount(index, 'day', when + ' 일수')}일 전</label>
                                    )}
                                </td>
                                <td>
                                    {readOnly ? (
                                        r.percent ? (
                                            r.percent + '%'
                                        ) : (
                                            '미입력'
                                        )
                                    ) : (
                                        <label className={styles.rate}>{amount(index, 'percent', when + ' 환불 비율')}%</label>
                                    )}
                                </td>
                                {!readOnly && (
                                    <td>
                                        {index !== 1 && (
                                            <button
                                                className={styles.delete}
                                                aria-label={title + ' ' + when + ' 삭제'}
                                                onClick={() => change(rows.filter((v) => v !== r))}
                                            >
                                                삭제
                                            </button>
                                        )}
                                    </td>
                                )}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {!readOnly && (
                <button className={styles.add} onClick={add}>
                    + 환불 기준 추가
                </button>
            )}
        </section>
    );
}

export function Refunds({
    answers,
    patch,
    readOnly,
    showError,
}: {
    answers: Answers;
    patch: (p: Partial<Answers>) => void;
    readOnly: boolean;
    showError: boolean;
}) {
    const { refunds, peakRefunds, refundNote } = answers;
    return (
        <div className={styles.editor}>
            <Policy title="기본" rows={refunds} readOnly={readOnly} change={(v) => patch({ refunds: v })} showError={showError} />
            {!readOnly && (
                <label className={styles.check}>
                    <input
                        type="checkbox"
                        checked={!!peakRefunds}
                        onChange={(e) => {
                            if (e.target.checked) patch({ peakRefunds: refunds.map((r) => ({ ...r })) });
                            else if (confirm('성수기 별도 규정을 지우고 기본 규정과 동일하게 적용할까요?')) patch({ peakRefunds: undefined });
                        }}
                    />
                    성수기 규정 별도 설정
                </label>
            )}
            {peakRefunds && (
                <Policy title="성수기" rows={peakRefunds} readOnly={readOnly} change={(v) => patch({ peakRefunds: v })} showError={showError} />
            )}
            {(!readOnly || refundNote) && (
                <label className={styles.note}>
                    추가 안내사항 {readOnly ? '' : '(선택)'}
                    <textarea
                        rows={3}
                        data-optional
                        value={refundNote || ''}
                        disabled={readOnly}
                        onChange={(e) => patch({ refundNote: e.target.value })}
                        placeholder="성수기 적용 기간이나 취소 수수료 적용 조건 등을 입력해 주세요."
                    />
                </label>
            )}
        </div>
    );
}
