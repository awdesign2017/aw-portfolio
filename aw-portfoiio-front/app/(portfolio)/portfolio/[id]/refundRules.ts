export interface Refund {
    id: string;
    day: string;
    percent: string;
    enabled?: boolean;
}

// 기존 제출 양식의 첫 행은 기본 수수료, 둘째 행은 방문 당일입니다.
export function restoreRefunds(rows: Refund[] | null = []): Refund[] {
    const list = (rows || []).map((r, i) => ({
        ...r,
        id: String(r.id || 'refund-' + (i + 1)),
        day: String(r.day ?? ''),
        percent: String(r.percent ?? ''),
    }));
    // 수수료 행이 없던 이전 양식도 구분합니다.
    if (list.length && (list.length === 1 || list[1].day !== '')) {
        list.unshift({ id: 'fee', day: '', percent: '' });
    }
    return list.length
        ? list
        : [
              { id: 'refund-1', day: '', percent: '' },
              { id: 'refund-2', day: '', percent: '' },
          ];
}
export function refundProblem(rows: Refund[]) {
    const days = new Set<number>();
    for (const [index, r] of Array.from(rows.entries())) {
        if (index === 0 && !r.enabled && r.percent === '') continue;
        if (index > 1) {
            if (!/^\d+$/.test(r.day) || !Number.isSafeInteger(+r.day) || +r.day < 1)
                return { index, key: 'day', message: '방문일 기준을 1일 이상으로 입력해 주세요.' };
            if (days.has(+r.day))
                return { index, key: 'day', message: '같은 날짜의 기준이 두 개 있어요. ' + Number(r.day) + '일 전 기준을 확인해 주세요.' };
            days.add(+r.day);
        }
        if (!/^\d+$/.test(r.percent) || +r.percent > 100)
            return {
                index,
                key: 'percent',
                message:
                    (index === 0 ? '기본 취소 수수료는' : index === 1 ? '방문 당일 환불률은' : r.day + '일 전 환불률은') + ' 0~100%로 입력해 주세요.',
            };
    }
}

function toRows(rates: Map<number, number>): Refund[] {
    const rows = restoreRefunds();
    rows[1].percent = String(rates.get(0));
    for (const day of Array.from(rates.keys()).sort((a, b) => b - a)) {
        if (day > 0) rows.push({ id: 'day-' + day, day: String(day), percent: String(rates.get(day)) });
    }
    return rows;
}
export function template(days: 7 | 10 | 14) {
    const rates = new Map<number, number>();
    for (let day = 0; day <= days; day++) rates.set(day, Math.round((100 * day) / days));
    return toRows(rates);
}

// 수수료와 환불률을 혼동하거나 해석하지 못한 줄이 사라지지 않도록 전체를 확인합니다.
export function parseRefunds(text: string): { rows?: Refund[]; error?: string } {
    const rates = new Map<number, number>();
    for (const [i, line] of Array.from(text.split(/\r?\n/).entries())) {
        if (!line.trim()) continue;
        const value = line.replace(/\s+/g, '');
        const match = value.match(
            /^(?:방문일?|이용일?|입실일?|체크인)?(?:(\d+)일전(?:까지)?|당일)[:：]?(?:(?:환불률|환불율|환불)?(\d+)%(?:환불)?|환불불가|전액환불)$/
        );
        const cells = line.trim().match(/^(\d+)\s*\t\s*(\d+)%?$/);
        if ((!match && !cells) || (match && /\d\s+\d/.test(line)))
            return { error: i + 1 + '번째 줄을 읽지 못했어요. 날짜와 환불률만 한 줄씩 입력해 주세요.' };
        const day = Number(match?.[1] ?? cells?.[1] ?? 0);
        const rate = Number(match?.[2] ?? cells?.[2] ?? (value.endsWith('전액환불') ? 100 : 0));
        if (!Number.isSafeInteger(day) || rate > 100) return { error: i + 1 + '번째 줄의 날짜와 환불률(0~100%)을 확인해 주세요.' };
        if (rates.has(day)) return { error: i + 1 + '번째 줄에 같은 날짜가 중복됐어요.' };
        rates.set(day, rate);
    }
    if (!rates.has(0)) return { error: '방문 당일 환불률도 입력해 주세요. 환불이 안 되면 ‘당일 환불불가’로 적어 주세요.' };
    return { rows: toRows(rates) };
}
