import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import DynamicFormField from '@/components/DynamicFormField';
import RoomCard, { createEmptyRoom, type Room } from '@/components/RoomCard';
import { type Answers, type Question, changeAttachment } from './entry';
import { RoomBatch } from './RoomBatch';
import { Facilities } from './Facilities';
import { Refunds } from './Refunds';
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
    const { rooms, specials } = answers;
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
    const instructions: Record<string, string> = {
        parlor: '객실별로 이름, 설명, 인원, 형태와 요금을 입력해 주세요. 비품은 선택 사항이에요.',
        special: '해당하는 항목을 모두 선택하면 홈페이지에 사용할 소개 문구가 만들어져요.',
        refund: '예시를 선택하거나 기존 규정을 붙여넣고, 실제 환불 비율에 맞게 수정해 주세요.',
    };
    const kind = q.questionType;
    return (
        <div
            id={`field-${q.id}`}
            tabIndex={-1}
            className={styles.field}
            data-invalid={!!error}
            data-multi-entry={instructions[kind] ? true : undefined}
        >
            {instructions[kind] && (
                <div className={styles.instructions}>
                    {!titleInHeading && !(kind === 'special' && ['스페셜 정보', '스페셜', '부대시설'].includes(q.title)) && (
                        <strong>
                            {q.title}
                            {q.isRequired && <span className="text-red-500"> *</span>}
                        </strong>
                    )}
                    {q.thumbnail && <Example src={q.thumbnail} />}
                    {(!readOnly || q.description) && <p>{q.description || instructions[kind]}</p>}
                </div>
            )}
            {kind === 'parlor' ? (
                <>
                    {!readOnly && (
                        <RoomBatch
                            rooms={rooms}
                            add={(rooms, first) => {
                                patch({ rooms });
                                setAdded(first);
                                requestAnimationFrame(() => document.getElementById(first)?.scrollIntoView({ block: 'start' }));
                            }}
                        />
                    )}
                    {rooms.map((room, index) => (
                        <RoomCard
                            key={room.id}
                            room={room}
                            index={index}
                            readOnly={readOnly}
                            canRemove={rooms.length > 1}
                            defaultOpen={readOnly || room.id === added ? true : rooms.length > 1 && index > 0 ? false : undefined}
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
                <Facilities
                    items={specials}
                    none={!!answers.noSpecials}
                    readOnly={readOnly}
                    change={(specials, noSpecials) => patch({ specials, noSpecials })}
                />
            ) : kind === 'refund' ? (
                <Refunds answers={answers} patch={patch} readOnly={readOnly} showError={!!error} />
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
