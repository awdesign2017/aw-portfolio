import type { Room } from '@/components/RoomCard';
export function emptyRoom(room: Room) {
    return ![
        room.name,
        room.desc,
        room.amenities,
        room.type,
        ...Object.values(room.capacity),
        ...Object.values(room.priceLow),
        ...Object.values(room.priceMid),
        ...Object.values(room.priceHigh),
    ].some(Boolean);
}
export function batchNames(input: string, rooms: Room[]) {
    const used = new Set(rooms.map((r) => r.name.trim()));
    const names: string[] = [];
    for (const name of input
        .split(/[,\n\t]/)
        .map((v) => v.trim())
        .filter(Boolean)) {
        const range = name.match(/^(.*?)(\d+)\s*~\s*(\d+)([^\d]*)$/);
        if (!range && name.includes('~')) return { names: [], error: '연속 번호는 101~105호처럼 입력해 주세요.' };
        const count = range ? Number(range[3]) - Number(range[2]) + 1 : 1;
        if (count < 1 || !Number.isSafeInteger(count) || (range && !Number.isSafeInteger(+range[3])))
            return { names: [], error: '시작 번호와 끝 번호를 확인해 주세요.' };
        if (names.length + count > 50) return { names: [], error: '한 번에 50개까지만 추가할 수 있습니다.' };
        for (let i = 0; i < count; i++) {
            const value = range ? range[1] + String(+range[2] + i).padStart(range[2].length, '0') + range[4] : name;
            if (used.has(value)) return { names: [], error: '이미 있는 객실명입니다. ' + value };
            used.add(value);
            names.push(value);
        }
    }
    return { names };
}
