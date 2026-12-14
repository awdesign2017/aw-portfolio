import { describeFacility, facilities, type Special } from './facilityOptions';
import styles from './choices.module.css';

interface Props {
    items: Special[];
    none: boolean;
    readOnly: boolean;
    change: (items: Special[], none: boolean) => void;
}

function FacilityCard({ item, update, remove, readOnly }: { item: Special; update: (item: Special) => void; remove: () => void; readOnly: boolean }) {
    const d = item.details || {};
    const preset = item.preset;
    const auto = !!preset && !item.manual;
    function set(key: string, value: string) {
        const details = { ...d, [key]: value };
        if (key === '비용' && value !== '유료') {
            delete details.금액;
            delete details.기준;
        }
        update({ ...item, details, desc: describeFacility(item.name, details) });
    }
    function toggle(key: string, value: string, multiple = false) {
        const options = d[key]?.split(', ') || [];
        set(key, options.includes(value) ? options.filter((v) => v !== value).join(', ') : multiple ? [...options, value].join(', ') : value);
    }
    function reset() {
        if (!confirm('직접 작성한 설명을 선택한 조건으로 다시 만들까요?')) return;
        update({ ...item, manual: false, desc: describeFacility(item.name, d) });
    }
    if (readOnly)
        return (
            <article className={styles.card}>
                <strong>{item.name}</strong>
                <p className="whitespace-pre-wrap mt-2">{item.desc}</p>
            </article>
        );
    return (
        <article className={styles.card}>
            <div className={styles.line}>
                <h3>{preset || '직접 추가한 시설'}</h3>
                <button className={styles.delete} onClick={remove} aria-label={(item.name || '시설') + ' 삭제'}>
                    삭제
                </button>
            </div>
            {!preset && (
                <label className={styles.row}>
                    시설명
                    <input type="text" value={item.name} placeholder="예: 루프톱 정원" onChange={(e) => update({ ...item, name: e.target.value })} />
                </label>
            )}
            {auto && preset && (
                <>
                    {(facilities[preset] || []).map(({ label, options, multiple, hint }) =>
                        options ? (
                            <div key={label} className={styles.row}>
                                <span>{label}</span>
                                <div className={styles.chips} role="group" aria-label={label}>
                                    {options.map((v) => (
                                        <button
                                            key={v}
                                            aria-pressed={d[label]?.split(', ').includes(v) || false}
                                            onClick={() => toggle(label, v, multiple)}
                                        >
                                            {v}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <label key={label} className={styles.row}>
                                {label}
                                <input
                                    data-optional
                                    type="text"
                                    value={d[label] || ''}
                                    onChange={(e) => set(label, e.target.value)}
                                    placeholder={hint}
                                />
                            </label>
                        )
                    )}
                    <div className={styles.row}>
                        <span>이용 요금</span>
                        <div className={styles.chips}>
                            {['무료', '유료'].map((v) => (
                                <button key={v} aria-pressed={d.비용 === v} onClick={() => toggle('비용', v)}>
                                    {v}
                                </button>
                            ))}
                        </div>
                    </div>
                    {d.비용 === '유료' && (
                        <div className={styles.row}>
                            <span>금액과 기준</span>
                            <div className={styles.pair}>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="금액 (원)"
                                    aria-invalid={!Number(d.금액)}
                                    aria-label={item.name + ' 이용 금액'}
                                    value={d.금액 ? Number(d.금액).toLocaleString('ko-KR') : ''}
                                    onChange={(e) => set('금액', e.target.value.replace(/\D/g, '').slice(0, 10))}
                                />
                                <input
                                    type="text"
                                    data-optional
                                    list={'basis-' + item.id}
                                    placeholder="예: 2인"
                                    aria-label={item.name + ' 이용 기준'}
                                    value={d.기준 || ''}
                                    onChange={(e) => set('기준', e.target.value)}
                                />
                                <datalist id={'basis-' + item.id}>
                                    {['1인', '2인', '4인', '객실당', '1회', '1마리', '1시간'].map((b) => (
                                        <option key={b} value={b} />
                                    ))}
                                </datalist>
                            </div>
                        </div>
                    )}
                    <div className={styles.row}>
                        <span>이용 시간</span>
                        <div className={styles.pair}>
                            {['시작', '종료'].map((k) => (
                                <label className={styles.time} key={k}>
                                    {k}
                                    <input
                                        type="time"
                                        aria-invalid={!d[k] && !!(d.시작 || d.종료)}
                                        data-optional={(!d.시작 && !d.종료) || undefined}
                                        aria-label={item.name + ' ' + k + ' 시간'}
                                        value={d[k] || ''}
                                        onChange={(e) => set(k, e.target.value)}
                                    />
                                </label>
                            ))}
                        </div>
                    </div>
                </>
            )}
            <div className={styles.copy}>
                <div className={styles.line}>
                    <strong>{auto ? '자동으로 만든 소개 문구' : '홈페이지 소개 문구'}</strong>
                    {preset && (
                        <button className={styles.link} onClick={() => (auto ? update({ ...item, manual: true }) : reset())}>
                            {auto ? '직접 수정' : '자동 작성으로 복원'}
                        </button>
                    )}
                </div>
                {auto ? (
                    <p className="whitespace-pre-wrap">{item.desc}</p>
                ) : (
                    <textarea
                        aria-label={(item.name || '시설') + ' 소개 문구'}
                        rows={4}
                        placeholder="시설이나 서비스를 소개해 주세요."
                        value={item.desc}
                        onChange={(e) => update({ ...item, desc: e.target.value })}
                    />
                )}
            </div>
        </article>
    );
}

export function Facilities({ items, none, readOnly, change }: Props) {
    function remove(item: Special) {
        if ((item.name || item.desc) && !confirm((item.name || '시설') + ' 항목을 삭제할까요?')) return;
        change(
            items.filter((s) => s !== item),
            false
        );
    }
    function add(name: string) {
        const id = 'special-' + Date.now();
        change([...items, { id, name, desc: name ? describeFacility(name, {}) : '', manual: !name, preset: name || undefined }], false);
        if (!name) requestAnimationFrame(() => document.getElementById(id)?.querySelector('input')?.focus());
    }
    function toggleNone() {
        if (items.length && !confirm('추가한 시설 정보를 지우고 해당 없음으로 변경할까요?')) return;
        change([], !none);
    }
    return (
        <div className={styles.editor}>
            {!readOnly && (
                <>
                    <div className={styles.line}>
                        <h3>운영 중인 시설과 서비스</h3>
                        <span className={styles.count}>{items.length}개 선택</span>
                    </div>
                    <div className={styles.grid}>
                        {Object.keys(facilities).map((name) => {
                            const selected = items.find((s) => s.preset === name);
                            return (
                                <button key={name} aria-pressed={!!selected} onClick={() => (selected ? remove(selected) : add(name))}>
                                    <span aria-hidden="true">{selected ? '✓' : '+'}</span>
                                    {name}
                                </button>
                            );
                        })}
                    </div>
                    <div className={styles.line}>
                        <button className={styles.link} onClick={() => add('')}>
                            + 직접 추가
                        </button>
                        <label className={styles.check}>
                            <input type="checkbox" data-optional checked={none} onChange={toggleNone} />
                            해당 없음
                        </label>
                    </div>
                    {items.some((s) => s.preset && !s.manual) && (
                        <p className={styles.hint}>아래에서 선택한 조건만 소개 문구에 들어가요. 선택을 해제하려면 한 번 더 눌러 주세요.</p>
                    )}
                </>
            )}
            {readOnly && <p>{none ? '해당 없음' : !items.length ? '미입력' : ''}</p>}
            {items.map((item) => (
                <div id={item.id} key={item.id}>
                    <FacilityCard
                        item={item}
                        readOnly={readOnly}
                        remove={() => remove(item)}
                        update={(updated) =>
                            change(
                                items.map((s) => (s === item ? updated : s)),
                                false
                            )
                        }
                    />
                </div>
            ))}
        </div>
    );
}
