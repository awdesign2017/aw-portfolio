// 이용안내(questionType: checkbox_input) 질문의 옵션·응답 처리

//관리자가 정하는 옵션: inputs = 항목별 기본 문장, labels = 항목 제목(선택)
export interface UsageGuideOptions {
    multiple?: boolean;
    inputs: string[];
    labels?: string[];
}

//고객 응답 (엑셀·검증은 checked 번호로 inputs 를 읽음)
export interface UsageGuideValue {
    checked: number[]; // 우리 숙소에 해당하는 항목 번호
    inputs: string[]; // 항목별 문장 (기본 항목 뒤에 고객이 직접 추가한 항목)
    labels: string[]; // 제출 당시 항목 제목 (엑셀 표시용, 직접 추가 항목은 빈 값)
    defaultCount: number; // 기본 항목 개수 (이후 번호는 직접 추가 항목)
}

const unique = (numbers: number[]) => Array.from(new Set(numbers)).sort((a, b) => a - b);

/**
 * 저장된 응답을 현재 질문 설정에 맞춰 정리한다.
 * - 응답이 없으면 기본 문장으로 채운 빈 선택 상태
 * - 관리자가 기본 항목을 나중에 추가하면 새 항목은 기본 문장·미선택으로 들어가고, 고객이 직접 추가한 항목은 그 뒤로 밀린다
 * - 관리자가 기본 항목을 지웠는데 고객이 이미 해당으로 선택해 둔 경우, 내용이 사라지지 않게 직접 추가 항목으로 남긴다
 */
export function normalizeUsageGuide(value: unknown, options: UsageGuideOptions): UsageGuideValue {
    const defaults = options.inputs ?? [];
    const optionLabels = options.labels ?? [];
    const saved = (value && typeof value === 'object' ? value : {}) as Partial<UsageGuideValue>;
    const savedInputs = Array.isArray(saved.inputs) ? saved.inputs.map((v) => (v == null ? '' : String(v))) : null;
    const savedChecked = Array.isArray(saved.checked) ? saved.checked.filter((n): n is number => typeof n === 'number') : [];

    const withLabels = (inputs: string[], checked: number[]): UsageGuideValue => ({
        checked: unique(checked),
        inputs,
        labels: inputs.map((_, i) => (i < defaults.length ? optionLabels[i] ?? '' : '')),
        defaultCount: defaults.length,
    });

    if (!savedInputs) return withLabels([...defaults], []);

    // 예전 응답에는 defaultCount 가 없음 (직접 추가 기능 전이라 모두 기본 항목)
    const savedDefaultCount = typeof saved.defaultCount === 'number' ? Math.min(saved.defaultCount, savedInputs.length) : savedInputs.length;

    const inputs: string[] = [];
    const checked: number[] = [];

    defaults.forEach((text, i) => {
        const wasSaved = i < savedDefaultCount;
        inputs.push(wasSaved ? savedInputs[i] : text);
        if (wasSaved && savedChecked.includes(i)) checked.push(i);
    });

    // 지워진 기본 항목 중 선택돼 있던 것 + 직접 추가 항목은 기본 항목 뒤로
    savedInputs.forEach((text, i) => {
        const removedDefault = i >= defaults.length && i < savedDefaultCount;
        const custom = i >= savedDefaultCount;
        if (removedDefault && !savedChecked.includes(i)) return;
        if (!removedDefault && !custom) return;
        if (savedChecked.includes(i)) checked.push(inputs.length);
        inputs.push(text);
    });

    return withLabels(inputs, checked);
}

export const isCustomItem = (guide: UsageGuideValue, index: number) => index >= guide.defaultCount;

export function toggleUsageItem(guide: UsageGuideValue, index: number): UsageGuideValue {
    const checked = guide.checked.includes(index) ? guide.checked.filter((i) => i !== index) : unique([...guide.checked, index]);
    return { ...guide, checked };
}

export function changeUsageText(guide: UsageGuideValue, index: number, text: string): UsageGuideValue {
    const inputs = [...guide.inputs];
    inputs[index] = text;
    return { ...guide, inputs };
}

export function checkAllUsageItems(guide: UsageGuideValue): UsageGuideValue {
    return { ...guide, checked: guide.inputs.map((_, i) => i) };
}

//직접 추가 항목은 바로 '해당' 상태로 추가
export function addCustomUsageItem(guide: UsageGuideValue): UsageGuideValue {
    const index = guide.inputs.length;
    return { ...guide, inputs: [...guide.inputs, ''], labels: [...guide.labels, ''], checked: unique([...guide.checked, index]) };
}

//직접 추가 항목만 삭제 가능 (뒤 항목 번호를 하나씩 당김)
export function removeCustomUsageItem(guide: UsageGuideValue, index: number): UsageGuideValue {
    if (!isCustomItem(guide, index)) return guide;
    return {
        ...guide,
        inputs: guide.inputs.filter((_, i) => i !== index),
        labels: guide.labels.filter((_, i) => i !== index),
        checked: guide.checked.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)),
    };
}
