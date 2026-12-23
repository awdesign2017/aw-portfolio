import assert from 'node:assert/strict';
import test from 'node:test';
import { addCustomUsageItem, checkAllUsageItems, normalizeUsageGuide, removeCustomUsageItem, toggleUsageItem } from '../components/usageGuide';
import { issueFor, restoreAnswers, type Question } from '../app/(portfolio)/portfolio/[id]/entry';

const options = { multiple: true, inputs: ['입실 15시 / 퇴실 11시', '반려동물 동반 불가'], labels: ['입실/퇴실', '반려동물'] };

test('응답이 없으면 기본 문장과 제목으로 채운 빈 선택 상태', () => {
    assert.deepEqual(normalizeUsageGuide(undefined, options), {
        checked: [],
        inputs: ['입실 15시 / 퇴실 11시', '반려동물 동반 불가'],
        labels: ['입실/퇴실', '반려동물'],
        defaultCount: 2,
    });
});

test('예전 응답(defaultCount 없음)은 그대로 기본 항목으로 읽고, 나중에 추가된 기본 항목은 미선택으로 붙인다', () => {
    const guide = normalizeUsageGuide({ checked: [0], inputs: ['입실 16시 / 퇴실 11시'] }, options);
    assert.deepEqual(guide.inputs, ['입실 16시 / 퇴실 11시', '반려동물 동반 불가']);
    assert.deepEqual(guide.checked, [0]);
});

test('기본 항목이 늘어나면 직접 추가한 항목은 뒤로 밀리고 선택 상태를 유지한다', () => {
    const saved = { checked: [0, 1], inputs: ['입실 16시', '흡연 구역 별도'], labels: ['입실/퇴실', ''], defaultCount: 1 };
    const guide = normalizeUsageGuide(saved, options);
    assert.deepEqual(guide.inputs, ['입실 16시', '반려동물 동반 불가', '흡연 구역 별도']);
    assert.deepEqual(guide.checked, [0, 2]);
    assert.deepEqual(guide.labels, ['입실/퇴실', '반려동물', '']);
});

test('지워진 기본 항목은 선택돼 있던 경우에만 직접 추가 항목으로 남긴다', () => {
    const one = { inputs: ['입실 15시'], labels: ['입실/퇴실'] };
    assert.deepEqual(normalizeUsageGuide({ checked: [0, 1], inputs: ['입실 15시', '반려동물 소형견 가능'], defaultCount: 2 }, one).inputs, ['입실 15시', '반려동물 소형견 가능']);
    assert.deepEqual(normalizeUsageGuide({ checked: [0], inputs: ['입실 15시', '반려동물 동반 불가'], defaultCount: 2 }, one).inputs, ['입실 15시']);
});

test('직접 추가·삭제·모두 해당 후에도 번호가 어긋나지 않는다', () => {
    let guide = normalizeUsageGuide(undefined, options);
    guide = addCustomUsageItem(addCustomUsageItem(guide));
    assert.deepEqual(guide.checked, [2, 3]);
    guide = toggleUsageItem(guide, 0);
    guide = removeCustomUsageItem(guide, 2);
    assert.deepEqual(guide.inputs.length, 3);
    assert.deepEqual(guide.checked, [0, 2]);
    assert.equal(removeCustomUsageItem(guide, 0), guide);
    assert.deepEqual(checkAllUsageItems(guide).checked, [0, 1, 2]);
});

test('해당으로 켠 항목의 문장이 비어 있으면 검증에 걸린다', () => {
    const q: Question = { id: '20', title: '이용안내', step: 3, order: 1, questionType: 'checkbox_input', isRequired: true, options: JSON.stringify(options) };
    const added = addCustomUsageItem(normalizeUsageGuide(undefined, options));
    assert.ok(issueFor(q, restoreAnswers({ 20: added })));
    assert.ok(issueFor(q, restoreAnswers({ 20: normalizeUsageGuide(undefined, options) })));
    assert.equal(issueFor(q, restoreAnswers({ 20: toggleUsageItem(normalizeUsageGuide(undefined, options), 1) })), undefined);
});
