import { createEmptyRoom, getMissingRoomFields, type Room } from '@/components/RoomCard';

import { facilityIssue, type Special } from './facilityOptions';
import { restoreRefunds, refundProblem, type Refund } from './refundRules';

export interface Question {
    id: string;
    questionSetId?: number | string;
    step: number;
    title: string;
    description?: string;
    thumbnail?: string;
    questionType: string;
    options?: string;
    minLength?: number;
    maxLength?: number;
    requireMinLength?: boolean;
    order: number;
    isRequired: boolean;
}

export interface Answers {
    [key: string]: unknown;
    rooms: Room[];
    specials: Special[];
    noSpecials?: boolean;
    refunds: Refund[];
    peakRefunds?: Refund[];
    refundNote?: string;
}

export function restoreAnswers(data: Partial<Answers> = {}): Answers {
    const { peakRefunds, ...base } = data;
    const rooms = data.rooms?.map((room, index) => {
        const empty = createEmptyRoom(String(room.id || `room-${index + 1}`));
        const prices = (key: 'priceLow' | 'priceMid' | 'priceHigh') => {
            const values = empty[key];
            for (const day of Object.keys(values) as (keyof typeof values)[]) {
                values[day] = String(room[key]?.[day] ?? '');
            }
            return values;
        };
        return {
            ...empty,
            ...room,
            id: empty.id,
            name: room.name ?? '',
            desc: room.desc ?? '',
            type: room.type ?? '',
            amenities: room.amenities ?? '',
            capacity: { standard: String(room.capacity?.standard ?? ''), max: String(room.capacity?.max ?? '') },
            priceLow: prices('priceLow'),
            priceMid: prices('priceMid'),
            priceHigh: prices('priceHigh'),
        };
    });
    return {
        ...base,
        rooms: rooms?.length ? rooms : [createEmptyRoom('room-1')],
        specials: (data.specials || [])
            .filter((s) => s.preset || s.name || s.desc || s.manual)
            .map((s, i) => ({ ...s, id: String(s.id || 'special-' + (i + 1)), name: s.name ?? '', desc: s.desc ?? '' })),
        refunds: restoreRefunds(data.refunds),
        ...(peakRefunds?.length ? { peakRefunds: restoreRefunds(peakRefunds) } : {}),
    };
}

const blank = (value: unknown) => !String(value ?? '').trim();

// 진행률, 단계 이동, 최종 제출에 동일한 기준을 적용합니다.
export function issueFor(q: Question, answers: Answers): string | undefined {
    const value = answers[q.id];
    if (q.requireMinLength && q.minLength && ['text', 'textarea', 'multi_text'].includes(q.questionType)) {
        const fields = Array.isArray(value) ? value : [value];
        if (fields.some((v) => !blank(v) && String(v).trim().length < q.minLength!)) {
            return `최소 ${q.minLength}자 이상 입력해 주세요.`;
        }
    }
    if (q.questionType === 'special') {
        if (!answers.specials.length && !answers.noSpecials && q.isRequired) return '운영 중인 시설 또는 해당 없음을 선택해 주세요.';
        for (const item of answers.specials) {
            const issue = facilityIssue(item);
            if (issue) return issue;
        }
        return;
    }
    if (q.questionType === 'refund') {
        if (!q.isRequired && !answers.peakRefunds && answers.refunds.length === 2 && !answers.refunds.some((r) => r.enabled || r.percent)) return;
        const base = refundProblem(answers.refunds);
        if (base) return '기본 · ' + base.message;
        const peak = answers.peakRefunds && refundProblem(answers.peakRefunds);
        if (peak) return '성수기 · ' + peak.message;
        return;
    }
    if (!q.isRequired) return;
    switch (q.questionType) {
        case 'parlor': {
            if (!answers.rooms.length) return '객실을 한 개 이상 추가해 주세요.';
            for (let i = 0; i < answers.rooms.length; i++) {
                const room = answers.rooms[i];
                const missing = getMissingRoomFields(room);
                if (missing.length) return `${room.name || `객실 ${i + 1}`} · ${missing.join(', ')} 항목을 확인해 주세요.`;
            }
            break;
        }
        case 'file':
            if (!Array.isArray(value) || !value.some((f) => f.fileId || f.file)) return '파일을 첨부해 주세요.';
            break;
        case 'agreement':
            if (!(value as { agreed?: boolean })?.agreed) return '안내사항에 동의해 주세요.';
            break;
        case 'addr': {
            const address = value as { address?: string; zonecode?: string };
            if (blank(address?.address) || blank(address?.zonecode)) return '주소 검색으로 우편번호와 주소를 입력해 주세요.';
            break;
        }
        case 'checkbox': {
            const selection = value as { checked?: string[]; selected?: string; inputs?: Record<string, string> };
            let options: { multiple?: boolean; checkboxes?: { label: string; hasInput?: boolean }[] };
            try {
                options = JSON.parse(q.options || '{}') || {};
            } catch {
                options = {};
            }
            const checked = options.multiple === false ? [selection?.selected].filter(Boolean) : selection?.checked;
            if (!checked?.length) return '항목을 선택해 주세요.';
            if (options.checkboxes?.some((opt) => opt.hasInput && checked.includes(opt.label) && blank(selection.inputs?.[opt.label]))) {
                return '선택한 항목의 내용을 입력해 주세요.';
            }
            break;
        }
        case 'checkbox_input': {
            const selection = value as { checked?: number[]; inputs?: string[] };
            if (!selection?.checked?.length) return '우리 숙소에 해당하는 안내를 하나 이상 선택해 주세요.';
            if (selection.checked.some((i) => blank(selection.inputs?.[i]))) return "'해당'으로 선택한 안내의 내용을 입력해 주세요.";
            break;
        }
        case 'multi_text':
            if (!Array.isArray(value) || value.length !== 2 || value.some(blank)) return '두 항목 모두 입력해 주세요.';
            break;
        case 'repeatable':
            if (Array.isArray(value) ? !value.length : blank(value)) return '최소 하나 이상 입력해 주세요.';
            break;
        default:
            if (blank(value)) return '필수 항목을 입력해 주세요.';
    }
}

type Attachment = { fileId?: number | string; file?: File; name: string };
const attachments = (value: unknown): Attachment[] => (Array.isArray(value) ? value : []);

export function changeAttachment(value: unknown, action: File | { removeTempFileIndex: number } | { deleteFileId: number | string }) {
    const files = attachments(value);
    if (action instanceof File) return [...files, { __temp: true, name: action.name, file: action }];
    if ('removeTempFileIndex' in action) return files.filter((_, i) => i !== action.removeTempFileIndex);
    return files.filter((file) => file.fileId !== action.deleteFileId);
}

// 첨부파일은 서버의 파일 목록과 비교해 추가 또는 삭제된 건만 multipart로 전송합니다.
export function buildPayload(portfolioId: string, submissionId: string | null, questions: Question[], answers: Answers, saved: Answers) {
    const body = new FormData();
    if (submissionId) body.append('submissionId', submissionId);
    body.append('portfolioId', portfolioId);
    // 작성 도중 관리자가 질문지 연결을 바꿔도 지금 보고 있는 질문지로 저장되게 합니다.
    if (!submissionId && questions[0]?.questionSetId) body.append('questionSetId', String(questions[0].questionSetId));
    const response = { ...answers };
    const fileKeys: string[] = [];
    let index = 0;
    for (const q of questions) {
        if (q.questionType !== 'file') continue;
        const files = attachments(answers[q.id]);
        const append = (change: File | number | string) => {
            const key = `optionFiles[${index++}]`;
            body.append(`${key}.optionsId`, String(q.id));
            body.append(`${key}.questionStep`, String(q.step));
            body.append(`${key}.questionOrder`, String(q.order));
            if (typeof change === 'number' || typeof change === 'string') body.append(`${key}.deleteFileId`, String(change));
            else body.append(`${key}.files`, change);
        };
        const before = index;
        for (const file of files) if (file.file) append(file.file);
        for (const old of attachments(saved[q.id])) {
            if (old.fileId && !files.some((file) => file.fileId === old.fileId)) append(old.fileId);
        }
        // 만료되는 다운로드 URL은 저장하지 않고 조회 시 서버가 발급하도록 합니다.
        if (files.length || before !== index) response[q.id] = null;
        if (before !== index) fileKeys.push(q.id);
    }
    body.append('response', JSON.stringify(response));
    return { body, fileKeys };
}
