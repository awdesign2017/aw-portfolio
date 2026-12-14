import { useCallback, useEffect, useRef, useState } from 'react';
import { SubmissionService } from '@/services/submission.service';
import { type Answers, type Question, buildPayload } from './entry';

interface DraftOptions {
    portfolioId: string;
    initialId: string | null;
    initial: Answers;
    questions: Question[];
    editable: boolean;
}

interface PendingFiles {
    id: string;
    snapshot: Answers;
    keys: string[];
}

const IDLE_MS = 4000;
const MAX_WAIT_MS = 30000;

export function useDraft({ portfolioId, initialId, initial, questions, editable }: DraftOptions) {
    const [answers, setAnswers] = useState(initial);
    const [saved, setSaved] = useState(initial);
    const [id, setId] = useState(initialId);
    const [savedAt, setSavedAt] = useState('');
    const [status, setStatus] = useState<'idle' | 'saving' | 'error' | 'submitError' | 'submitting' | 'done'>('idle');
    const [pendingFiles, setPendingFiles] = useState<PendingFiles | null>(null);
    const locked = useRef(false);
    const mounted = useRef(false);
    const dirtySince = useRef(0);
    const dirty = editable && answers !== saved && status !== 'done';
    const busy = status === 'saving' || status === 'submitting' || status === 'done';

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    const save = useCallback(
        async (final = false) => {
            if (!editable || locked.current || (final && pendingFiles)) return false;
            locked.current = true;
            setStatus(final ? 'submitting' : 'saving');
            try {
                // 파일 업로드는 성공하고 목록 조회만 실패했다면 재업로드하지 않습니다.
                let pending = pendingFiles;
                if (!pending) {
                    const { body, fileKeys } = buildPayload(portfolioId, id, questions, answers, saved);
                    const { data } = final ? await SubmissionService.post(body) : await SubmissionService.temporaryPost(body);
                    if (!mounted.current) return false;
                    if (!data || data.success === false) throw new Error('Save failed');
                    if (final) {
                        setStatus('done');
                        return true;
                    }
                    const draftId = id || String(data?.submissionId ?? '');
                    if (!draftId) throw new Error('Missing draft ID');
                    if (!id) {
                        setId(draftId);
                        const url = new URL(window.location.href);
                        url.searchParams.set('submissionId', draftId);
                        window.history.replaceState(null, '', url);
                    }
                    if (fileKeys.length) {
                        pending = { id: draftId, snapshot: answers, keys: fileKeys };
                        setPendingFiles(pending);
                    }
                }

                // 응답 대기 중 입력된 값은 그대로 두고 서버가 발급한 파일 정보만 반영합니다.
                if (pending) {
                    const { data } = await SubmissionService.get(pending.id);
                    if (!mounted.current) return false;
                    const remote = JSON.parse(data.submissionJson);
                    const files = Object.fromEntries(pending.keys.map((key) => [key, remote[key] ?? []]));
                    const snapshot = pending.snapshot;
                    const confirmed = { ...snapshot, ...files };
                    setSaved(confirmed);
                    setAnswers((current) => (current === snapshot ? confirmed : { ...current, ...files }));
                    setPendingFiles(null);
                } else {
                    setSaved(answers);
                }
                dirtySince.current = 0;
                setSavedAt(new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }));
                setStatus('idle');
                return true;
            } catch {
                if (mounted.current) setStatus(final ? 'submitError' : 'error');
                return false;
            } finally {
                locked.current = false;
            }
        },
        [answers, editable, id, pendingFiles, portfolioId, questions, saved]
    );

    useEffect(() => {
        if (!dirty || status !== 'idle') return;
        if (!dirtySince.current) dirtySince.current = Date.now();
        const remaining = MAX_WAIT_MS - (Date.now() - dirtySince.current);
        const timer = window.setTimeout(() => save(), Math.min(IDLE_MS, Math.max(0, remaining)));
        const saveOnHide = () => {
            if (document.visibilityState === 'hidden') void save();
        };
        document.addEventListener('visibilitychange', saveOnHide);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', saveOnHide);
        };
    }, [dirty, status, save]);

    return { answers, setAnswers, id, save, dirty, savedAt, status, busy, syncingFiles: !!pendingFiles };
}
