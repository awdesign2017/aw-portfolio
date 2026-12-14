import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPayload, issueFor, restoreAnswers, type Question } from '../app/(portfolio)/portfolio/[id]/entry';
import { describeFacility, facilityIssue } from '../app/(portfolio)/portfolio/[id]/facilityOptions';
import { parseRefunds, refundProblem, restoreRefunds, template } from '../app/(portfolio)/portfolio/[id]/refundRules';
import { batchNames, emptyRoom } from '../app/(portfolio)/portfolio/[id]/roomNames';

const special: Question = { id: '10', questionType: 'special', title: '시설', step: 5, order: 1, isRequired: true };
const refund: Question = { ...special, questionType: 'refund', id: '11', title: '취소 및 환불 규정', step: 6 };

test('부대시설 미선택, 해당 없음, 기존 직접 입력을 구분한다', () => {
    assert.ok(issueFor(special, restoreAnswers()));
    assert.equal(issueFor(special, restoreAnswers({ noSpecials: true })), undefined);
    const old = { id: 'special-1', name: '수영장', desc: '별도 예약 후 이용해 주세요.' };
    assert.deepEqual(restoreAnswers({ specials: [old] }).specials, [old]);
    assert.deepEqual(restoreAnswers({ specials: [{ id: 'special-1', name: '', desc: '' }] }).specials, []);
});
test('선택한 조건만 소개하고 유료 금액과 이용 시간을 확인한다', () => {
    const item = { id: '1', name: '개별 바비큐', preset: '개별 바비큐', desc: '바비큐' };
    assert.ok(facilityIssue({ ...item, details: { 비용: '유료' } }));
    assert.ok(facilityIssue({ ...item, details: { 시작: '17:00' } }));
    const desc = describeFacility(item.name, { 비용: '유료', 금액: '20000', 기준: '2인', 시작: '17:00', 종료: '22:00', '이용 방식': '숯불' });
    assert.match(desc, /숯불/);
    assert.match(desc, /17:00 ~ 22:00/);
    assert.match(desc, /2인 기준 20,000원/);
    assert.doesNotMatch(describeFacility('수영장', {}), /무료|온수/);
    assert.match(describeFacility('수영장', { 온수: '온수 미제공' }), /온수 미제공/);
});
test('7·10·14일 예시의 기본 수수료와 당일 환불률의 위치를 유지한다', () => {
    for (const n of [7, 10, 14] as const) {
        const rows = template(n);
        assert.equal(rows.length, n + 2);
        assert.equal(rows[0].percent, '');
        assert.equal(rows[1].percent, '0');
        assert.equal(rows[2].day, String(n));
        assert.equal(rows[2].percent, '100');
        assert.equal(refundProblem(rows), undefined);
    }
    assert.equal(template(10)[3].percent, '90');
});
test('엑셀 두 열과 한국어 환불규정은 같은 표로 변환된다', () => {
    const a = parseRefunds('방문 7일전 100% 환불\r\n방문 3일 전 50% 환불\n당일 환불불가');
    const b = parseRefunds('0\t0%\n3\t50\n7\t100%');
    assert.deepEqual(a.rows, b.rows);
    assert.equal(a.rows?.[3].percent, '50');
    assert.equal(a.rows?.[1].percent, '0');
    assert.equal(parseRefunds('방문 당일 전액환불').rows?.[1].percent, '100');
});
test('불분명한 줄, 누락된 당일, 수수료, 중복 날짜, 범위 밖 비율은 표를 덮어쓰지 않는다', () => {
    for (const raw of [
        '당일 환불불가\n설명',
        '7일 전 100%',
        '당일 취소 수수료 90%',
        '당일 20%\n당일 0%',
        '당일 101%',
        '당일 -10%',
        '1일전 50%\n01일전 0%\n당일 0%',
    ]) {
        assert.ok(parseRefunds(raw).error);
        assert.equal(parseRefunds(raw).rows, undefined);
    }
    const rows = template(7);
    rows[3].day = '07';
    assert.equal(refundProblem(rows)?.index, 3);
    rows[0].enabled = true;
    assert.equal(refundProblem(rows)?.index, 0);
});
test('구형 당일 우선 양식과 시즌별 규정, 직접 편집한 소개 문구를 보존한다', () => {
    const old = restoreRefunds([
        { id: 'refund-1', day: '', percent: '0' },
        { id: 'refund-2', day: '3', percent: '50' },
    ]);
    assert.equal(old[1].percent, '0');
    assert.deepEqual(restoreRefunds(old), old);
    const answers = restoreAnswers({
        refunds: template(10),
        peakRefunds: template(14),
        refundNote: '7~8월 성수기',
        specials: [{ id: '1', name: '조식', preset: '조식', details: { 비용: '무료' }, manual: true, desc: '아침 8시 조식' }],
    });
    answers.refunds[0].percent = '10';
    const body = buildPayload('62', '1', [special, refund], answers, answers).body;
    const back = restoreAnswers(JSON.parse(String(body.get('response'))));
    assert.deepEqual(back, answers);
    back.peakRefunds![1].percent = '110';
    assert.match(issueFor(refund, back)!, /성수기/);
    assert.equal(back.refunds[1].percent, '0');
});
test('여러 객실의 접두어와 앞자리 0을 유지하고 중복·역순·과다 추가를 막는다', () => {
    const rooms = restoreAnswers().rooms;
    assert.ok(emptyRoom(rooms[0]));
    rooms[0].name = '독채';
    assert.deepEqual(batchNames('A-01~03호, 별채\n정원', rooms).names, ['A-01호', 'A-02호', 'A-03호', '별채', '정원']);
    for (const input of ['독채', '1,1', '105~101호', '1~51', '1~99999999999']) assert.ok(batchNames(input, rooms).error);
});
