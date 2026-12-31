'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useRecoilValue } from 'recoil';
import { userState } from '@/store/user';
import { PortfolioService } from '@/services/portfolios.service';
import { QuestionService } from '@/services/question.service';
import { SubmissionService } from '@/services/submission.service';
import { type Answers, type Question, issueFor, restoreAnswers } from './entry';
import { useDraft } from './useDraft';
import { QuestionField } from './QuestionField';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import styles from './editor.module.css';

interface LoadedForm {
    portfolio: { id: string; title: string; thumbnail?: string };
    questions: Question[];
    initial: Answers;
    initialId: string | null;
    detail: boolean;
}

export default function PortfolioForm() {
    const { id } = useParams<{ id: string }>();
    const params = useSearchParams();
    const user = useRecoilValue(userState);
    const router = useRouter();
    const detail = params.get('detail') === 'true';
    const preview = !detail && params.get('preview') === 'true' && (user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN');
    const from = params.get('from');
    const list = from === 'super' ? '/admin/super?tab=submissions' : from === 'dashboard' ? '/admin/dashboard' : '/';
    const back = detail ? list : preview ? '/admin/super?tab=questions' : '/';

    useEffect(() => {
        if (!user && !localStorage.getItem('login')) router.replace('/');
    }, [user, router]);

    if (!user)
        return (
            <p role="status" className={styles.message}>
                로그인 정보를 확인하고 있어요.
            </p>
        );
    return <LoadForm key={`${user.id}-${id}-${detail}-${preview}`} {...{ id, detail, preview, back }} userId={user.id} />;
}

interface Route {
    id: string;
    userId: string;
    detail: boolean;
    preview: boolean;
    back: string;
}

function LoadForm({ id, userId, detail, preview, back }: Route) {
    const params = useSearchParams();
    // 첫 임시저장이 주소에 ID를 붙이더라도 작성 중인 화면을 다시 초기화하지 않습니다.
    const [initialId] = useState(params.get('submissionId'));
    const [loaded, setLoaded] = useState<LoadedForm>();
    const [failed, setFailed] = useState(false);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setFailed(false);
        Promise.all([PortfolioService.getOne(id), QuestionService.getPortfolios(id, initialId), initialId ? SubmissionService.get(initialId) : null])
            .then(([portfolio, list, submission]) => {
                if (cancelled) return;
                const data = submission?.data;
                if (
                    !portfolio.data ||
                    !Array.isArray(list.data) ||
                    (initialId && !data?.submissionJson) ||
                    (data?.portfolioId != null && String(data.portfolioId) !== id)
                )
                    throw new Error('Invalid form');
                const questions = list.data
                    .map((q: Question) => ({
                        ...q,
                        id: String(q.id),
                        questionType: q.questionType?.trim().toLowerCase() || 'text',
                    }))
                    .sort((a: Question, b: Question) => a.step - b.step || a.order - b.order);
                setLoaded({
                    portfolio: portfolio.data,
                    questions,
                    initialId,
                    initial: restoreAnswers(data ? JSON.parse(data.submissionJson) : {}),
                    detail: detail || data?.isDraft === false,
                });
            })
            .catch(() => {
                if (!cancelled) setFailed(true);
            });
        return () => {
            cancelled = true;
        };
    }, [id, initialId, detail, retry]);

    if (failed)
        return (
            <div role="alert" className={styles.message}>
                작성 정보를 불러오지 못했습니다.{' '}
                <button className="underline" onClick={() => setRetry((n) => n + 1)}>
                    다시 시도
                </button>
            </div>
        );
    if (!loaded)
        return (
            <p role="status" className={styles.message}>
                작성 정보를 불러오고 있어요.
            </p>
        );
    if (!loaded.questions.length)
        return (
            <p className={styles.message}>
                등록된 질문이 없습니다.{' '}
                <a href={back} className="underline">
                    돌아가기
                </a>
            </p>
        );
    return <Editor {...loaded} {...{ userId, preview, back }} />;
}

function stepTitle(step: number, fields: Question[]) {
    const names: Record<string, string> = { parlor: '객실 정보', special: '부대시설 및 서비스', refund: '취소 및 환불 규정', agreement: '안내 및 동의' };
    const special = fields.find((q) => names[q.questionType]);
    if (special) return names[special.questionType];
    const defaults: Record<number, string> = { 0: '작성 안내', 1: '숙소 기본 정보', 2: '계정 및 기술 정보', 3: '디자인 및 이미지' };
    return defaults[step] || fields[0].title || `단계 ${step}`;
}

function Editor({ userId, portfolio, questions, initial, initialId, detail, preview, back }: LoadedForm & Pick<Route, 'userId' | 'preview' | 'back'>) {
    const router = useRouter();
    const editable = !detail && !preview;
    const draft = useDraft({ portfolioId: String(portfolio.id), initialId, initial, questions, editable });
    const { answers, status, busy, dirty } = draft;
    const steps = Array.from(new Set(questions.map((q) => q.step))).map((number) => {
        const fields = questions.filter((q) => q.step === number);
        return { number, fields, title: stepTitle(number, fields) };
    });
    const issues = new Map(questions.map((q) => [q.id, issueFor(q, answers)]));
    const missing = questions.filter((q) => issues.get(q.id));
    const required = questions.filter((q) => q.isRequired);
    const remaining = missing.filter((q) => q.isRequired).length;
    const progress = required.length ? Math.round((100 * (required.length - remaining)) / required.length) : 100;
    const positionKey = `aw-step:${userId}:${portfolio.id}:${draft.id}`;
    const [index, setIndex] = useState(() => {
        if (!editable || !initialId || missing.some((q) => q.step === steps[0].number && q.questionType === 'agreement')) return 0;
        try {
            const last = localStorage.getItem(positionKey);
            const found = steps.findIndex((step) => String(step.number) === last);
            if (found >= 0) return found;
        } catch {
            /* 브라우저 저장소가 차단된 경우 미완료 단계로 이동 */
        }
        const firstIssue = missing.find((q) => q.isRequired) || missing[0];
        return Math.max(
            0,
            steps.findIndex((step) => step.number === firstIssue?.step)
        );
    });
    const [showAll, setShowAll] = useState(false);
    const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
    const [focusTarget, setFocusTarget] = useState<Question | null>(null);
    const [leaving, setLeaving] = useState(false);
    const editor = useRef<HTMLDivElement>(null);
    const step = steps[index];
    const last = index === steps.length - 1;
    const currentIssues = missing.filter((q) => q.step === step.number);
    const submitting = status === 'submitting' || status === 'done';
    const locked = submitting || leaving;
    const agreement = missing.find((q) => q.questionType === 'agreement' && q.step === steps[0].number);

    useEffect(() => {
        if (!editable || !draft.id) return;
        try {
            if (status === 'done') localStorage.removeItem(positionKey);
            else localStorage.setItem(positionKey, String(step.number));
        } catch {
            /* 답변 자체는 서버에서 복원합니다. */
        }
    }, [editable, draft.id, positionKey, step.number, status]);

    useEffect(() => {
        if (!focusTarget) return;
        const container = document.getElementById(`field-${focusTarget.id}`);
        if (!container) return;
        const room = container.querySelector<HTMLElement>('[data-incomplete="true"]');
        room?.querySelector<HTMLButtonElement>('button[data-room-toggle][aria-expanded="false"]')?.click();
        const frame = requestAnimationFrame(() => {
            const area = room || container;
            const inputs = Array.from(
                area.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
                    'input:not(:disabled):not([readonly]):not([type="file"]):not([data-optional]), textarea:not(:disabled):not([data-optional])'
                )
            );
            const action = area.querySelector<HTMLElement>('[aria-invalid="true"], [data-entry-action]:not(:disabled)');
            const target =
                action ||
                inputs.find((el) => el.type !== 'checkbox' && el.type !== 'radio' && !el.value.trim()) ||
                inputs[0] ||
                area.querySelector<HTMLElement>('button:not(:disabled)') ||
                container;
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: 'center' });
            setFocusTarget(null);
        });
        return () => cancelAnimationFrame(frame);
    }, [focusTarget]);

    function goTo(next: number) {
        if (next < 0 || next >= steps.length) return;
        if (editable && agreement && next > 0) return locate(agreement);
        setShowAll(false);
        setIndex(next);
        window.scrollTo(0, 0);
        editor.current?.focus({ preventScroll: true });
    }

    function locate(question: Question) {
        setIndex(steps.findIndex((s) => s.number === question.step));
        setShowAll(false);
        setCheckedSteps((previous) => (previous.includes(question.step) ? previous : [...previous, question.step]));
        setFocusTarget(question);
    }

    function next() {
        if (editable && currentIssues.length) return locate(currentIssues[0]);
        goTo(index + 1);
    }

    async function submit() {
        if (busy || detail) return;
        if (missing.length) {
            setCheckedSteps(steps.map((s) => s.number));
            locate(missing[0]);
            return;
        }
        if (preview) return alert('모든 필수 항목이 입력되었습니다. 미리보기에서는 제출하지 않습니다.');
        if (confirm('최종 제출 후에는 수정할 수 없습니다. 제출하시겠습니까?') && (await draft.save(true))) {
            router.push('/thank-you');
        }
    }

    async function exit() {
        if (busy) return;
        if (dirty) {
            setLeaving(true);
            if (!(await draft.save())) {
                setLeaving(false);
                return;
            }
        }
        router.push(back);
    }

    const saveText =
        status === 'submitError'
            ? '제출 실패'
            : status === 'error'
              ? '저장 실패'
              : submitting
                ? '제출 중…'
                : busy
                  ? '저장 중…'
                  : dirty
                    ? '저장 대기 중'
                    : draft.savedAt
                      ? `${draft.savedAt} 저장 완료`
                      : draft.id
                        ? '임시저장본'
                        : '자동저장 켜짐';

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <div>
                    <img src="/logo.png" alt="언제나 디자인" />
                    <span className={styles.headerTitle}>홈페이지 제작 자료</span>
                    <span role="status" className={styles.status} data-error={status === 'error' || status === 'submitError'}>
                        {detail ? '상세보기' : preview ? '관리자 미리보기' : saveText}
                    </span>
                    <button onClick={exit} disabled={busy || draft.syncingFiles || leaving}>
                        {back !== '/' ? '목록으로' : dirty ? '저장 후 나가기' : '나가기'}
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                            <path d="M12 4H4v16h8M9 12h12m-5-5 5 5-5 5" />
                        </svg>
                    </button>
                </div>
            </header>

            <div className={styles.layout}>
                <aside className={styles.sidebar}>
                    <div className={styles.portfolio}>
                        {portfolio.thumbnail && <img src={portfolio.thumbnail} alt="" />}
                        <div>
                            <span>선택한 디자인</span>
                            <strong>{portfolio.title}</strong>
                        </div>
                    </div>
                    <div className={styles.progress}>
                        <span>
                            {detail ? '작성 내역' : '필수 항목'}{' '}
                            <b>
                                {required.length - remaining} / {required.length}
                            </b>
                        </span>
                        <strong>{progress}%</strong>
                    </div>
                    <progress max="100" value={progress} aria-label="필수 항목 작성률" />
                    <nav aria-label="작성 단계">
                        {steps.map((s, i) => {
                            const incomplete = missing.some((q) => q.step === s.number);
                            const complete = !incomplete && s.fields.some((q) => q.isRequired);
                            return (
                                <button
                                    key={s.number}
                                    onClick={() => goTo(i)}
                                    disabled={locked}
                                    aria-current={index === i && !showAll ? 'step' : undefined}
                                >
                                    <span>{i + 1}</span>
                                    {s.title}
                                    {complete && <small>완료</small>}
                                    {checkedSteps.includes(s.number) && incomplete && <small data-error>확인 필요</small>}
                                </button>
                            );
                        })}
                    </nav>
                    <label className={styles.select}>
                        <select aria-label="작성 단계 선택" value={index} onChange={(e) => goTo(Number(e.target.value))} disabled={locked}>
                            {steps.map((s, i) => (
                                <option key={s.number} value={i}>
                                    {i + 1} / {steps.length}　{s.title}
                                </option>
                            ))}
                        </select>
                    </label>
                    {detail && (
                        <button className={styles.all} onClick={() => setShowAll(!showAll)}>
                            {showAll ? '단계별로 보기' : '한 페이지로 전체 보기'}
                        </button>
                    )}
                </aside>

                <main className={styles.main}>
                    {preview && <p className={styles.note}>미리보기에서는 입력한 내용이 저장되거나 제출되지 않습니다.</p>}
                    <div
                        ref={editor}
                        tabIndex={-1}
                        className={styles.paper}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229 || e.shiftKey || locked) return;
                            if (!(e.target instanceof HTMLInputElement) || !['text', 'number', 'password', 'tel', 'email'].includes(e.target.type)) return;
                            e.preventDefault();
                            if (!last && !showAll && !e.target.closest('[data-multi-entry]')) next();
                        }}
                    >
                        {(showAll ? steps : [step]).map((s) => (
                            <section key={s.number}>
                                <div className={styles.heading}>
                                    <h1>{s.title}</h1>
                                    {!detail && s.fields.some((q) => q.isRequired) && (
                                        <span>
                                            필수{' '}
                                            <b>
                                                {s.fields.filter((q) => q.isRequired && !issues.get(q.id)).length} / {s.fields.filter((q) => q.isRequired).length}
                                            </b>{' '}
                                            완료
                                        </span>
                                    )}
                                </div>
                                {!detail && checkedSteps.includes(s.number) && currentIssues.length > 0 && (
                                    <div role="alert" className={styles.issues}>
                                        <strong>아래 항목을 확인해 주세요.</strong>
                                        {currentIssues.map((q) => (
                                            <button key={q.id} onClick={() => locate(q)}>
                                                {q.title} · {issues.get(q.id)}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <fieldset disabled={locked} className={styles.fields}>
                                    {s.fields.map((q, i) => (
                                        <QuestionField
                                            key={q.id}
                                            question={q}
                                            number={s.fields.length > 1 ? i + 1 : undefined}
                                            titleInHeading={s.fields.length === 1 && q.title === s.title}
                                            answers={answers}
                                            setAnswers={draft.setAnswers}
                                            readOnly={detail}
                                            filesLocked={busy || draft.syncingFiles}
                                            error={checkedSteps.includes(s.number) ? issues.get(q.id) : undefined}
                                        />
                                    ))}
                                </fieldset>
                            </section>
                        ))}
                    </div>
                    {!showAll && (
                        <div className={styles.footer}>
                            {status === 'submitError' && (
                                <div role="alert" className={styles.failure}>
                                    제출하지 못했어요. 입력 내용을 확인하고 다시 제출해 주세요.
                                    <button onClick={submit}>다시 제출</button>
                                </div>
                            )}
                            {status === 'error' && (
                                <div role="alert" className={styles.failure}>
                                    {draft.syncingFiles ? '첨부파일 목록을 불러오지 못했습니다.' : '저장하지 못했어요. 입력 내용은 이 화면에 남아 있어요.'}
                                    <button onClick={() => draft.save()}>다시 시도</button>
                                </div>
                            )}
                            <div className={styles.actions}>
                                <button disabled={index === 0 || locked} onClick={() => goTo(index - 1)}>
                                    이전
                                </button>
                                {editable && missing.length > 0 && (
                                    <button
                                        className={styles.missing}
                                        disabled={locked}
                                        onClick={() =>
                                            locate(agreement || currentIssues.find((q) => q.isRequired) || missing.find((q) => q.isRequired) || missing[0])
                                        }
                                    >
                                        {remaining ? `남은 필수 항목 ${remaining}개` : '입력 확인'}
                                    </button>
                                )}
                                <span className="flex-1" />
                                {editable && (
                                    <button disabled={busy || draft.syncingFiles || leaving} onClick={() => draft.save()}>
                                        임시저장
                                    </button>
                                )}
                                {!last ? (
                                    <button className={styles.primary} disabled={locked} onClick={next}>
                                        {step.number === 0 ? '시작하기' : '다음'} <span aria-hidden="true">→</span>
                                    </button>
                                ) : (
                                    !detail && (
                                        <button className={styles.primary} disabled={busy || draft.syncingFiles || leaving} onClick={submit}>
                                            {preview ? '검증만 해보기' : submitting ? '제출 중…' : '제출하기'}
                                        </button>
                                    )
                                )}
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}
