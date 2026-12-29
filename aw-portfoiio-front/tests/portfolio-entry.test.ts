import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPayload, changeAttachment, issueFor, restoreAnswers, type Question } from '../app/(portfolio)/portfolio/[id]/entry';

function question(questionType: string, extra: Partial<Question> = {}): Question {
    return { id: '20', title: '질문', step: 3, order: 2, questionType, isRequired: true, ...extra };
}

test('기존 임시저장본의 숫자 요금과 환불률 0, 기존 답변을 유지한다', () => {
    const price = { weekday: 0, fri: 100000, sat: 120000, sun: 90000 };
    const data = {
        10: 'A-101',
        rooms: [{ name: 'A동', desc: '바다 전망', capacity: { standard: 2, max: 4 }, type: '독채', priceLow: price, priceMid: price, priceHigh: price }],
        refunds: [{ percent: '' }, { percent: 0 }],
    };
    const answers = restoreAnswers(JSON.parse(JSON.stringify(data)));
    assert.equal(answers['10'], 'A-101');
    assert.equal(answers.rooms[0].priceLow.weekday, '0');
    assert.equal(answers.rooms[0].capacity.standard, '2');
    assert.equal(answers.rooms[0].amenities, '');
    assert.equal(issueFor(question('parlor'), answers), undefined);
    assert.equal(issueFor(question('refund'), answers), undefined);
    answers.rooms[0].priceMid.sat = '';
    assert.match(issueFor(question('parlor'), answers)!, /A동.*요금/);
    assert.equal(answers.rooms[0].priceLow.sat, '120000');
    answers.refunds.push({ id: 'refund-3', day: '', percent: '30' });
    assert.ok(issueFor(question('refund'), answers));
});

test('선택한 항목과 연결된 입력란만 검사한다', () => {
    const q = question('checkbox', { options: JSON.stringify({ multiple: false, checkboxes: [{ label: '기타', hasInput: true }, { label: '없음' }] }) });
    assert.ok(issueFor(q, restoreAnswers({ 20: { selected: '기타' } })));
    assert.equal(issueFor(q, restoreAnswers({ 20: { selected: '없음' } })), undefined);
    assert.ok(issueFor(question('checkbox_input'), restoreAnswers({ 20: { checked: [1], inputs: ['내용', ' '] } })));
    assert.equal(issueFor(question('checkbox_input'), restoreAnswers({ 20: { checked: [0], inputs: ['내용', ' '] } })), undefined);
});

test('동의, 주소, 두 칸 입력과 선택 질문의 최소 길이를 검사한다', () => {
    assert.ok(issueFor(question('agreement'), restoreAnswers({ 20: { agreed: false } })));
    assert.ok(issueFor(question('addr'), restoreAnswers({ 20: { address: '제주' } })));
    assert.equal(issueFor(question('addr'), restoreAnswers({ 20: { address: '제주', zonecode: '12345' } })), undefined);
    assert.ok(issueFor(question('multi_text'), restoreAnswers({ 20: ['계정', ' '] })));
    const q = question('textarea', { isRequired: false, requireMinLength: true, minLength: 3 });
    assert.equal(issueFor(q, restoreAnswers()), undefined);
    assert.ok(issueFor(q, restoreAnswers({ 20: '한글' })));
    assert.equal(issueFor(q, restoreAnswers({ 20: '한글명' })), undefined);
});

test('첨부 변경분만 전송하고 서버에서 발급한 파일은 다시 전송하지 않는다', () => {
    const q = question('file');
    const saved = restoreAnswers({ 20: [{ fileId: 77, name: 'old.png' }] });
    const removed = changeAttachment(saved[20], { deleteFileId: 77 });
    assert.ok(issueFor(q, { ...saved, 20: removed }));
    const uploaded = changeAttachment(removed, new File(['test'], 'new.png'));
    const answers = { ...saved, 20: uploaded, 21: 'A-101' };
    assert.equal(issueFor(q, answers), undefined);
    assert.deepEqual(changeAttachment(uploaded, { removeTempFileIndex: 0 }), []);
    const { body, fileKeys } = buildPayload('62', '1', [q], answers, saved);
    assert.deepEqual(fileKeys, ['20']);
    assert.equal(body.get('portfolioId'), '62');
    assert.equal(body.get('submissionId'), '1');
    assert.equal(body.get('optionFiles[0].optionsId'), '20');
    assert.equal(body.get('optionFiles[0].questionStep'), '3');
    assert.equal(body.get('optionFiles[0].questionOrder'), '2');
    assert.equal((body.get('optionFiles[0].files') as File).name, 'new.png');
    assert.equal(body.get('optionFiles[1].deleteFileId'), '77');
    assert.deepEqual(JSON.parse(String(body.get('response'))), { ...answers, 20: null });
    const confirmed = { ...answers, 20: [{ fileId: 78, name: 'new.png' }] };
    const next = buildPayload('62', '1', [q], { ...confirmed, 21: 'B-102' }, confirmed);
    assert.deepEqual(next.fileKeys, []);
    assert.equal(JSON.parse(String(next.body.get('response')))[20], null);
    assert.equal(next.body.has('optionFiles[0].files'), false);
});

test('처음 저장할 때만 보고 있는 질문지를 함께 보낸다', () => {
    const q = question('text', { questionSetId: 7 });
    const answers = restoreAnswers({ 20: 'A' });
    assert.equal(buildPayload('62', null, [q], answers, answers).body.get('questionSetId'), '7');
    assert.equal(buildPayload('62', '1', [q], answers, answers).body.has('questionSetId'), false);
});
