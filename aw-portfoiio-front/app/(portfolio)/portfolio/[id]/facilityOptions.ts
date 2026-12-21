export interface Special {
    id: string;
    name: string;
    desc: string;
    preset?: string;
    details?: Record<string, string>;
    manual?: boolean;
}

interface Detail {
    label: string;
    options?: string[];
    hint?: string;
    multiple?: boolean;
}
const barbecue = { label: '이용 방식', options: ['숯불', '전기그릴', '가스'], multiple: true };
const audience = { label: '이용 대상', options: ['투숙객 전용', '외부 이용 가능'] };
export const facilities: Record<string, Detail[]> = {
    '개별 바비큐': [barbecue],
    '공용 바비큐': [barbecue],
    수영장: [
        { label: '위치', options: ['실내', '야외', '실내·야외'] },
        { label: '온수', options: ['온수 이용 가능', '온수 미제공'] },
        { label: '운영 기간', hint: '예: 6월~9월' },
    ],
    스파: [
        { label: '스파 종류', options: ['월풀', '제트', '히노키', '노천탕'] },
        { label: '입욕제', options: ['사용 가능', '사용 불가', '제공 제품만 가능'] },
    ],
    불멍: [{ label: '장작', options: ['기본 제공', '별도 구매', '개별 준비'] }],
    조식: [{ label: '메뉴', hint: '예: 토스트, 샐러드, 커피' }],
    카페: [audience],
    매점: [audience],
    사우나: [{ label: '이용 방식', options: ['개별', '공용'] }],
    키즈존: [{ label: '이용 연령', hint: '예: 만 3세~10세' }],
    족구장: [{ label: '장비', options: ['대여 가능', '개별 준비'] }],
    '전기차 충전': [{ label: '충전 방식', options: ['급속', '완속'], multiple: true }],
    '반려견 동반': [
        { label: '허용 무게', hint: '예: 10kg 이하' },
        { label: '허용 마릿수', hint: '예: 객실당 2마리' },
    ],
    '반려견 놀이터': [{ label: '이용 조건', hint: '예: 소형견 전용' }],
    노래방: [{ label: '이용 방식', options: ['객실 내', '공용'] }],
    세미나실: [{ label: '수용 인원', hint: '예: 최대 30명' }],
};
export function describeFacility(name: string, details: Record<string, string>) {
    const { 비용, 금액, 기준, 시작, 종료 } = details;
    const parts = [name === '반려견 동반' ? '반려견과 함께 투숙하실 수 있습니다.' : name + ' 이용이 가능합니다.'];
    for (const { label } of facilities[name] || []) {
        const value = details[label]?.trim();
        if (value) parts.push(label + ' · ' + value);
    }
    if (시작 && 종료) parts.push('이용 시간 · ' + 시작 + ' ~ ' + 종료 + (종료 < 시작 ? ' (다음 날 종료)' : ''));
    if (비용 === '무료') parts.push('무료로 이용하실 수 있습니다.');
    if (비용 === '유료' && Number(금액) > 0) {
        const unit = 기준?.trim();
        const basis = unit ? unit + (/(당|기준)$/.test(unit) ? ' ' : ' 기준 ') : '';
        parts.push('이용 요금은 ' + basis + Number(금액).toLocaleString('ko-KR') + '원입니다.');
    }
    return parts.join('\n');
}
export function facilityIssue(s: Special) {
    if (!s.name.trim()) return '시설명을 입력해 주세요.';
    const d = s.details || {};
    if (s.preset && !s.manual) {
        if (d.비용 === '유료' && !Number(d.금액)) return s.name + ' 이용 금액을 입력해 주세요.';
        if (!!d.시작 !== !!d.종료) return s.name + ' 시작과 종료 시간을 모두 입력해 주세요.';
    }
    if (!s.desc.trim()) return '시설 설명을 입력해 주세요.';
}
