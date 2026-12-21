import { useRef, useState } from 'react';
import { createEmptyRoom, type Room } from '@/components/RoomCard';
import { batchNames, emptyRoom } from './roomNames';
import styles from './choices.module.css';

export function RoomBatch({ rooms, add }: { rooms: Room[]; add: (rooms: Room[], first: string) => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [text, setText] = useState('');
    const [copy, setCopy] = useState('');
    const source = rooms.find((r) => r.id === copy);
    const { names, error } = batchNames(text, rooms);
    function apply() {
        if (error || !names.length) return;
        const now = Date.now();
        const fresh = names.map((name, i) => ({ ...structuredClone(source || createEmptyRoom('')), id: 'room-' + now + '-' + i, name }));
        const keep = rooms.length === 1 && emptyRoom(rooms[0]) ? [] : rooms;
        add([...keep, ...fresh], fresh[0].id);
        setText('');
        setCopy('');
        dialog.current?.close();
    }
    return (
        <div className={styles.editor}>
            <div className={styles.line}>
                <h3>객실 {rooms.length === 1 && emptyRoom(rooms[0]) ? 0 : rooms.length}개</h3>
                <button className={styles.link} onClick={() => dialog.current?.showModal()}>
                    + 객실 일괄 추가
                </button>
            </div>
            <dialog ref={dialog} className={styles.dialog} aria-label="객실 일괄 추가">
                <div className={styles.line}>
                    <h3>객실 일괄 추가</h3>
                    <button className={styles.link} onClick={() => dialog.current?.close()}>
                        닫기
                    </button>
                </div>
                <p className={styles.hint}>
                    이름을 쉼표나 줄바꿈으로 구분해 주세요. 연속된 번호는 101~105호처럼 입력할 수 있어요. 한 번에 최대 50개까지 추가할 수 있습니다.
                </p>
                <textarea
                    data-optional
                    rows={4}
                    aria-label="추가할 객실명"
                    placeholder="101~105호, 별채, 독채"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                />
                <label>
                    복사할 객실 정보
                    <select className={styles.source} value={copy} onChange={(e) => setCopy(e.target.value)}>
                        <option value="">이름만 추가</option>
                        {rooms
                            .filter((r) => !emptyRoom(r))
                            .map((r, i) => (
                                <option key={r.id} value={r.id}>
                                    {r.name || '객실 ' + (i + 1)} 정보와 요금 복사
                                </option>
                            ))}
                    </select>
                </label>
                {error ? (
                    <p role="alert" className={styles.error}>
                        {error}
                    </p>
                ) : (
                    names.length > 0 && <p className={styles.preview}>{names.join(', ')}</p>
                )}
                <button className={styles.primary} onClick={apply} disabled={!!error || !names.length}>
                    {names.length}개 객실 추가
                </button>
            </dialog>
        </div>
    );
}
