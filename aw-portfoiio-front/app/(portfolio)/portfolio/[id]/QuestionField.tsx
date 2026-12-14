import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import DynamicFormField from '@/components/DynamicFormField';
import RoomCard, { createEmptyRoom, type Room } from '@/components/RoomCard';
import { type Answers, type Question, changeAttachment } from './entry';
import styles from './editor.module.css';

interface Props {
    question: Question;
    titleInHeading: boolean;
    answers: Answers;
    setAnswers: Dispatch<SetStateAction<Answers>>;
    readOnly: boolean;
    filesLocked: boolean;
    error?: string;
}

function Example({ src }: { src: string }) {
    const dialog = useRef<HTMLDialogElement>(null);
    return (
        <>
            <button type="button" className="ml-3 underline text-sm" onClick={() => dialog.current?.showModal()}>
                예시 보기
            </button>
            <dialog className={styles.example} ref={dialog} aria-label="입력 예시">
                <button onClick={() => dialog.current?.close()}>닫기</button>
                <img src={src} alt="입력 예시" />
            </dialog>
        </>
    );
}

export function QuestionField({ question: q, titleInHeading, answers, setAnswers, readOnly, filesLocked, error }: Props) {
    const [added, setAdded] = useState('');
    const { rooms, specials, refunds } = answers;
    const patch = (data: Partial<Answers>) => setAnswers((previous) => ({ ...previous, ...data }));
    const appendRoom = (source?: Room) => {
        const id = `room-${Date.now()}`;
        const base = source || rooms[rooms.length - 1];
        const copy = base ? { ...base, id, name: source?.name ? `${source.name} (복사)` : base.name } : createEmptyRoom(id);
        const next = [...rooms];
        next.splice(source ? rooms.indexOf(source) + 1 : rooms.length, 0, copy);
        patch({ rooms: next });
        setAdded(id);
        requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
    };
    const updateRefund = (i: number, key: 'percent' | 'day', value: string) => {
        if (value && (!/^\d+$/.test(value) || (key === 'day' ? Number(value) < 1 : Number(value) > 100))) return;
        patch({ refunds: refunds.map((row, index) => (index === i ? { ...row, [key]: value } : row)) });
    };

    const instructions: Record<string, string> = {
        parlor: '객실별로 이름, 설명, 인원, 형태와 요금을 입력해 주세요. 비품은 선택 사항이에요.',
        special: '숙소만의 특별한 공간이나 서비스를 한 가지씩 소개해 주세요.',
        refund: '취소 시 방문일까지 남은 날짜에 따라 돌려드릴 금액의 비율을 입력해 주세요.',
    };
    const kind = q.questionType;
    return (
        <div id={`field-${q.id}`} tabIndex={-1} className={styles.field} data-invalid={!!error}>
            {instructions[kind] && (
                <div className={styles.instructions}>
                    {!titleInHeading && (
                        <strong>
                            {q.title}
                            {q.isRequired && <span className="text-red-500"> *</span>}
                        </strong>
                    )}
                    {q.thumbnail && <Example src={q.thumbnail} />}
                    <p>{q.description || instructions[kind]}</p>
                </div>
            )}
            {kind === 'parlor' ? (
                <>
                    {rooms.map((room, index) => (
                        <RoomCard
                            key={room.id}
                            room={room}
                            index={index}
                            readOnly={readOnly}
                            canRemove={rooms.length > 1}
                            defaultOpen={readOnly || room.id === added ? true : undefined}
                            onChange={(updated) => patch({ rooms: rooms.map((r) => (r.id === room.id ? updated : r)) })}
                            onDuplicate={() => appendRoom(room)}
                            onRemove={() => {
                                if (confirm('이 객실을 삭제할까요?')) patch({ rooms: rooms.filter((r) => r.id !== room.id) });
                            }}
                        />
                    ))}
                    {!readOnly && (
                        <>
                            <button type="button" className={styles.add} onClick={() => appendRoom()}>
                                + 객실 추가
                            </button>
                            <p className={styles.help}>마지막 객실의 정보가 복사돼요. 다른 객실을 복제하려면 해당 객실의 ‘복사’를 눌러 주세요.</p>
                        </>
                    )}
                </>
            ) : kind === 'special' ? (
                <>
                    {specials.map((item, i) => (
                        <div className={styles.special} key={item.id}>
                            <div className="flex justify-between">
                                <strong>스페셜 {i + 1}</strong>
                                {!readOnly && specials.length > 1 && (
                                    <button
                                        className="text-sm text-red-700"
                                        onClick={() => {
                                            if (confirm('이 스페셜을 삭제할까요?')) patch({ specials: specials.filter((s) => s.id !== item.id) });
                                        }}
                                    >
                                        삭제
                                    </button>
                                )}
                            </div>
                            <label>
                                스페셜명
                                <input
                                    type="text"
                                    disabled={readOnly}
                                    placeholder="예: 프라이빗 바비큐"
                                    value={item.name}
                                    onChange={(e) => patch({ specials: specials.map((s) => (s.id === item.id ? { ...s, name: e.target.value } : s)) })}
                                />
                            </label>
                            <label>
                                스페셜 설명
                                <textarea
                                    disabled={readOnly}
                                    rows={3}
                                    value={item.desc}
                                    placeholder="예: 객실 전용 테라스에서 바다를 보며 저녁 식사를 즐길 수 있어요."
                                    onChange={(e) => patch({ specials: specials.map((s) => (s.id === item.id ? { ...s, desc: e.target.value } : s)) })}
                                />
                            </label>
                        </div>
                    ))}
                    {!readOnly && (
                        <button className={styles.add} onClick={() => patch({ specials: [...specials, { id: `special-${Date.now()}`, name: '', desc: '' }] })}>
                            + 스페셜 추가
                        </button>
                    )}
                </>
            ) : kind === 'refund' ? (
                <>
                    {refunds.map((item, i) => (
                        <div className={styles.refund} key={item.id}>
                            {i === 0 ? (
                                '기본 취소 수수료 (선택)'
                            ) : i === 1 ? (
                                '방문 당일'
                            ) : (
                                <label>
                                    방문{' '}
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`환불 기준 ${i - 1} 방문일 전`}
                                        value={item.day}
                                        onChange={(e) => updateRefund(i, 'day', e.target.value)}
                                        disabled={readOnly}
                                    />{' '}
                                    일 전
                                </label>
                            )}
                            <label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    data-optional={i === 0 ? true : undefined}
                                    value={item.percent}
                                    placeholder="0"
                                    aria-label={i === 0 ? '기본 취소 수수료' : i === 1 ? '방문 당일 환불 비율' : `환불 기준 ${i - 1} 환불 비율`}
                                    onChange={(e) => updateRefund(i, 'percent', e.target.value)}
                                    disabled={readOnly}
                                />
                                {i === 0 ? '%' : '% 환불'}
                            </label>
                            {!readOnly && i > 1 && <button onClick={() => patch({ refunds: refunds.filter((r) => r.id !== item.id) })}>삭제</button>}
                        </div>
                    ))}
                    {!readOnly && (
                        <button className={styles.add} onClick={() => patch({ refunds: [...refunds, { id: `refund-${Date.now()}`, day: '', percent: '' }] })}>
                            + 환불 기준 추가
                        </button>
                    )}
                </>
            ) : (
                <DynamicFormField
                    question={q}
                    value={answers[q.id]}
                    error={error}
                    disabled={readOnly || (kind === 'file' && filesLocked)}
                    onChange={(value) =>
                        setAnswers((previous) => ({
                            ...previous,
                            [q.id]: kind === 'file' ? changeAttachment(previous[q.id], value) : value,
                        }))
                    }
                />
            )}
            {instructions[kind] && error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </div>
    );
}
