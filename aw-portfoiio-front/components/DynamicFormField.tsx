'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SubmissionService } from '@/services/submission.service';
import { useRequest } from '@/hooks/useRequest';
import { addCustomUsageItem, changeUsageText, checkAllUsageItems, isCustomItem, normalizeUsageGuide, removeCustomUsageItem, toggleUsageItem, type UsageGuideOptions } from './usageGuide';

interface FieldOption {
    label: string;
    hasInput?: boolean;
}

interface RepeatableField {
    label: string;
    type: 'text' | 'file';
    placeholder?: string;
}

/** 옵션 스키마 (타입가드용) */
interface CheckboxOptions {
    checkboxes: FieldOption[];
    multiple?: boolean; // 기본 true
}

interface RepeatableOptions {
    fields: RepeatableField[];
}

interface AgreementOptions {
    agreementItems: string[];
}

//이용안내 옵션: inputs = 기본 문장, labels = 항목 제목
type CheckboxInputOptions = UsageGuideOptions;

type AnyOptions = CheckboxOptions | RepeatableOptions | AgreementOptions | CheckboxInputOptions | null;

interface DynamicFormFieldProps {
    question: {
        id: string;
        title: string;
        description?: string;
        thumbnail?: string;
        questionType: string; // 'notice' | 'text' | 'textarea' | 'file' | 'checkbox' | 'repeatable' ...
        options?: string;
        isRequired: boolean;
        minLength?: number;
        maxLength?: number;
    };
    value: any;
    onChange: (value: any) => void;
    error?: string;
    disabled?: boolean;
}

/** 안전 파싱 + 타입가드 */
function parseOptions(options?: string): AnyOptions {
    if (!options) return null;
    try {
        const parsed = JSON.parse(options);
        if (parsed && typeof parsed === 'object') {
            return parsed as AnyOptions;
        }
        return null;
    } catch (e) {
        console.error('Failed to parse options:', e);
        return null;
    }
}
function isCheckboxOptions(o: AnyOptions): o is CheckboxOptions {
    return !!o && Array.isArray((o as any).checkboxes);
}

function isAgreementOptions(o: AnyOptions): o is AgreementOptions {
    return !!o && Array.isArray((o as any).agreementItems);
}

function isCheckboxInputOptions(o: AnyOptions): o is CheckboxInputOptions {
    return !!o && Array.isArray((o as any).inputs);
}

export default function DynamicFormField({ question, value, onChange, error, disabled }: DynamicFormFieldProps) {
    //hooks
    const { request } = useRequest();

    //썸네일
    const [showPassword, setShowPassword] = useState(false);
    const [showPreview, setShowPreview] = useState(false);
    const previewRef = useRef<HTMLDivElement>(null);

    // 파일업로드 drag
    const inputRef = useRef<HTMLInputElement>(null);

    // 기본값
    const questionType = (question.questionType ?? 'text').toString().trim().toLowerCase();

    // 옵션 파싱 (메모)
    const parsedOptions = useMemo(() => parseOptions(question.options), [question.options]);

    //기존 파일 다운로드
    const downloadFile = async (value: { url: string; name: string }) => {
        const fullUrl = value.url;
        const parsedUrl = new URL(fullUrl);
        const filePath = parsedUrl.pathname.slice(1);

        await request(
            () => SubmissionService.fileGet(filePath),
            (res) => {
                const blob = new Blob([res.data]);

                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = value.name;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
            },
            { ignoreErrorRedirect: true }
        );
    };

    //이미지 외부 영역
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (previewRef.current && !previewRef.current.contains(e.target as Node)) {
                setShowPreview(false);
            }
        };
        if (showPreview) {
            document.addEventListener('mousedown', handleClickOutside);
        } else {
            document.removeEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showPreview]);

    // 텍스트 입력
    if (questionType === 'text') {
        const isNumber = (parsedOptions as any)?.isNumber === true;
        return (
            <div className="space-y-3">
                <label className="block">
                    <div className="flex items-center gap-1 text-lg font-semibold text-black">
                        <span>{question.title}</span>
                        {question.isRequired && <span className="text-red-500">*</span>}
                        {question.thumbnail && (
                            <div className="relative inline-flex items-center gap-1">
                                <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                    <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                        <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                    </svg>
                                </span>

                                {showPreview && (
                                    <div ref={previewRef} className="absolute top-[0.5rem] md:top-[-10.5rem] left-[-8rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                        <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {question.description && <span className="block text-sm text-gray-600 mt-1">{question.description}</span>}
                </label>
                <input
                    type="text"
                    inputMode={isNumber ? 'numeric' : 'text'}
                    value={value ?? ''}
                    aria-label={question.title}
                    onChange={(e) => onChange(isNumber ? e.target.value.replace(/[^0-9]/g, '') : e.target.value)}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-black transition-all ${error ? 'border-red-500 focus:ring-red-500' : 'border-gray-300'}`}
                    placeholder={(parsedOptions as any)?.placeholder || `${question.title} 입력`}
                    maxLength={question.maxLength}
                    disabled={disabled}
                />
                {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
        );
    }

    // 텍스트 영역
    if (questionType === 'textarea') {
        return (
            <div className="space-y-3">
                <label className="block">
                    <div className="flex items-center gap-1 text-lg font-semibold text-black">
                        <span>{question.title}</span>
                        {question.isRequired && <span className="text-red-500">*</span>}

                        {question.thumbnail && (
                            <div className="relative inline-flex items-center gap-1">
                                <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                    <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                        <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                    </svg>
                                </span>

                                {showPreview && (
                                    <div ref={previewRef} className="absolute top-[0.5rem] md:top-[-10.5rem] left-[-8rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                        <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {question.description && <span className="block text-sm text-gray-600 mt-1">{question.description}</span>}
                </label>
                <textarea
                    value={value ?? ''}
                    aria-label={question.title}
                    onChange={(e) => onChange(e.target.value)}
                    rows={6}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-black transition-all ${error ? 'border-red-500 focus:ring-red-500' : 'border-gray-300'}`}
                    placeholder={(parsedOptions as any)?.placeholder || `${question.title} 입력`}
                    maxLength={question.maxLength}
                    disabled={disabled}
                />
                {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
        );
    }

    // 멀티텍스트
    if (questionType === 'multi_text') {
        const isNumber = (parsedOptions as any)?.isNumber === true;
        const isIdPassword = (parsedOptions as any)?.isIdPassword === true;

        const placeholders = {
            placeholder1: (parsedOptions as any)?.placeholder1 || (isIdPassword ? '아이디를 입력하세요' : `${question.title} 을(를) 입력하세요`),
            placeholder2: (parsedOptions as any)?.placeholder2 || (isIdPassword ? '비밀번호를 입력하세요' : `${question.title} 을(를) 입력하세요`),
        };

        const values: [string, string] = Array.isArray(value) && value.length === 2 ? [value[0] ?? '', value[1] ?? ''] : ['', ''];

        return (
            <div className="space-y-3">
                <label className="block">
                    <div className="flex items-center gap-1 text-lg font-semibold text-black">
                        <span>{question.title}</span>
                        {question.isRequired && <span className="text-red-500">*</span>}
                        {question.thumbnail && (
                            <div className="relative inline-flex items-center gap-1">
                                <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                    <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                        <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                    </svg>
                                </span>

                                {showPreview && (
                                    <div ref={previewRef} className="absolute top-[0.5rem] md:top-[-10.5rem] left-[-8rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                        <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {question.description && <span className="block text-sm text-gray-600 mt-1">{question.description}</span>}
                </label>

                {/* 첫 번째 입력 */}
                <input
                    type="text"
                    inputMode={isNumber ? 'numeric' : 'text'}
                    value={values[0]}
                    aria-label={placeholders.placeholder1}
                    onChange={(e) => {
                        let filtered = e.target.value;
                        if (isNumber) {
                            // 숫자만 허용
                            filtered = filtered.replace(/[^0-9]/g, '');
                        } else if (isIdPassword) {
                            // 아이디: 한글 제거
                            filtered = filtered.replace(/[ㄱ-ㅎㅏ-ㅣ가-힣]/g, '');
                        }
                        const newValue: [string, string] = [filtered, values[1]];
                        onChange(newValue);
                    }}
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-black transition-all ${error ? 'border-red-500 focus:ring-red-500' : 'border-gray-300'}`}
                    placeholder={placeholders.placeholder1}
                    maxLength={question.maxLength}
                    disabled={disabled}
                />

                {/* 두 번째 입력 */}
                <div className="relative">
                    <input
                        type={isIdPassword && !showPassword ? 'password' : 'text'}
                        inputMode={isNumber ? 'numeric' : 'text'}
                        value={values[1]}
                        aria-label={placeholders.placeholder2}
                        onChange={(e) => {
                            let filtered = e.target.value;
                            if (isNumber) {
                                // 숫자만 허용
                                filtered = filtered.replace(/[^0-9]/g, '');
                            } else if (isIdPassword) {
                                // 비밀번호: 한글 제거
                                filtered = filtered.replace(/[ㄱ-ㅎㅏ-ㅣ가-힣]/g, '');
                            }
                            const newValue: [string, string] = [values[0], filtered];
                            onChange(newValue);
                        }}
                        className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-black transition-all ${isIdPassword ? 'pr-12' : ''} ${error ? 'border-red-500 focus:ring-red-500' : 'border-gray-300'}`}
                        placeholder={placeholders.placeholder2}
                        maxLength={question.maxLength}
                        disabled={disabled}
                    />
                    {isIdPassword && (
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-black transition-colors" title={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}>
                            {showPassword ? (
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
                                    />
                                </svg>
                            ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                            )}
                        </button>
                    )}
                </div>

                {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
        );
    }

    // 파일 업로드
    if (questionType === 'file') {
        const existingFiles = Array.isArray(value) ? value : [];
        return (
            <div className="space-y-3">
                <label className="block">
                    <div className="flex items-center gap-1 text-lg font-semibold text-black">
                        <span>{question.title}</span>
                        {question.isRequired && <span className="text-red-500">*</span>}

                        {question.thumbnail && (
                            <div className="relative inline-flex items-center gap-1">
                                <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                    <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                        <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                    </svg>
                                </span>

                                {showPreview && (
                                    <div ref={previewRef} className="absolute top-[0.5rem] md:top-[-10.5rem] left-[-8rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                        <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {question.description && <span className="block text-sm text-gray-600 mt-1">{question.description}</span>}
                </label>
                <div
                    role="button"
                    data-entry-action
                    aria-disabled={disabled}
                    aria-label={question.title + ' 파일 선택'}
                    tabIndex={disabled ? -1 : 0}
                    onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (!disabled) inputRef.current?.click();
                        }
                    }}
                    onClick={() => {
                        if (!disabled) inputRef.current?.click();
                    }}
                    onDragOver={(e) => {
                        e.preventDefault();
                    }}
                    onDrop={(e) => {
                        e.preventDefault();
                        if (disabled) return;
                        const files = Array.from(e.dataTransfer.files || []);
                        files.forEach((file) => onChange(file));
                    }}
                    className={`w-full px-4 py-8 border-2 rounded-lg text-center transition-all 
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer border-gray-300 hover:border-black'}`}
                >
                    <p className="text-sm text-gray-700 font-medium">{existingFiles.length + (value?.newFiles?.length || 0) > 0 ? '파일을 더 추가하려면 클릭하거나 드래그하세요.' : '클릭하거나 파일을 드래그하여 업로드할 수 있습니다.'}</p>
                    <input
                        ref={inputRef}
                        type="file"
                        multiple
                        accept="image/*,.pdf,.ai"
                        disabled={disabled}
                        onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            files.forEach((file) => onChange(file));
                            e.target.value = '';
                        }}
                        className="hidden"
                    />
                </div>
                {existingFiles.map((file: any, idx: number) => (
                    <div key={file.fileId ?? `temp-${idx}`} className="flex justify-between items-center gap-2">
                        {file.__temp ? (
                            <span className="text-sm text-gray-600">{file.name}</span>
                        ) : (
                            <button type="button" onClick={() => downloadFile(file)} className="underline text-sm text-left">
                                {file.name}
                            </button>
                        )}
                        {!disabled && (
                            <button type="button" onClick={() => (file.__temp ? onChange({ removeTempFileIndex: idx }) : onChange({ deleteFileId: file.fileId }))} className="text-xs text-red-500">
                                삭제
                            </button>
                        )}
                    </div>
                ))}

                {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
        );
    }

    // 체크박스 (조건부 입력)
    if (questionType === 'checkbox') {
        if (!isCheckboxOptions(parsedOptions)) {
            console.error('Invalid checkbox options:', parsedOptions);
            return (
                <div className="space-y-3">
                    <label className="block">
                        <div className="flex items-center gap-1 text-lg font-semibold text-black">
                            <span>{question.title}</span>
                            {question.isRequired && <span className="text-red-500">*</span>}

                            {question.thumbnail && (
                                <div className="relative inline-flex items-center gap-1">
                                    <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                        <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                            <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                        </svg>
                                    </span>

                                    {showPreview && (
                                        <div ref={previewRef} className="absolute top-[0.5rem] md:top-[-10.5rem] left-[-8rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                            <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        {question.description && <span className="block text-sm text-gray-600 mt-1">{question.description}</span>}
                    </label>
                    <p className="text-sm text-red-500">체크박스 설정 오류: 관리자에게 문의하세요.</p>
                    <textarea
                        value={typeof value === 'string' ? value : ''}
                        onChange={(e) => onChange(e.target.value)}
                        rows={3}
                        placeholder="여기에 답변을 입력하세요..."
                        className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                        disabled={disabled}
                    />
                </div>
            );
        }

        const isMultiple = parsedOptions.multiple !== false; // 기본 다중 선택
        const currentValue = value || (isMultiple ? { checked: [] as string[], inputs: {} as Record<string, string> } : { selected: '', inputs: {} as Record<string, string> });

        return (
            <div className="space-y-4 bg-white p-3 md:p-6 rounded-lg border-2 border-gray-200">
                <div>
                    <div className="flex items-center gap-1 text-lg font-semibold text-black">
                        <span>{question.title}</span>
                        {question.isRequired && <span className="text-red-500">*</span>}

                        {question.thumbnail && (
                            <div className="relative inline-flex items-center gap-1">
                                <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                    <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                        <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                    </svg>
                                </span>

                                {showPreview && (
                                    <div ref={previewRef} className="absolute top-[0.5rem] md:top-[-10.5rem] left-[-8rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                        <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {question.description && <p className="text-sm text-gray-600 mt-1">{question.description}</p>}
                    <p className="text-xs text-gray-500 mt-2">원하는 항목을 선택하고 정보를 입력해주세요</p>
                </div>

                <div className="space-y-3">
                    {parsedOptions.checkboxes.map((option, idx) => {
                        const isChecked = isMultiple ? currentValue.checked?.includes(option.label) : currentValue.selected === option.label;

                        return (
                            <div key={idx} className={`rounded-lg p-4 border-2 transition-all ${isChecked ? 'border-black' : 'border-gray-200'}`}>
                                <label className="flex items-start gap-3 cursor-pointer">
                                    <input
                                        type={isMultiple ? 'checkbox' : 'radio'}
                                        name={isMultiple ? undefined : `question-${question.id}-radio`}
                                        checked={!!isChecked}
                                        disabled={disabled}
                                        onChange={(e) => {
                                            if (isMultiple) {
                                                const newChecked = e.target.checked ? [...(currentValue.checked || []), option.label] : (currentValue.checked || []).filter((c: string) => c !== option.label);

                                                onChange({ ...currentValue, checked: newChecked });
                                            } else {
                                                const newInputs: Record<string, string> = {};
                                                if (option.hasInput && currentValue.inputs?.[option.label]) {
                                                    newInputs[option.label] = currentValue.inputs[option.label];
                                                }
                                                onChange({ selected: option.label, inputs: newInputs });
                                            }
                                        }}
                                        className="w-5 h-5 mt-0.5 text-black border-2 border-gray-400 rounded focus:ring-2 focus:ring-black cursor-pointer"
                                    />
                                    <span className="font-semibold text-black flex-1">{option.label}</span>
                                </label>

                                {option.hasInput && isChecked && (
                                    <input
                                        type="text"
                                        inputMode={(option as any).isPrice ? 'numeric' : 'text'}
                                        value={(() => {
                                            const rawValue = currentValue.inputs?.[option.label] || '';
                                            // 요금 입력일 때 천 단위 콤마 포맷팅
                                            if ((option as any).isPrice && rawValue) {
                                                const numStr = rawValue.replace(/,/g, '');
                                                if (numStr && !isNaN(Number(numStr))) {
                                                    return numStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
                                                }
                                            }
                                            return rawValue;
                                        })()}
                                        disabled={disabled}
                                        onChange={(e) => {
                                            let inputValue = e.target.value;

                                            // 요금 입력일 때 숫자만 허용
                                            if ((option as any).isPrice) {
                                                // 콤마 제거하고 숫자만 추출
                                                inputValue = inputValue.replace(/,/g, '');
                                                // 숫자가 아닌 문자 제거
                                                inputValue = inputValue.replace(/[^0-9]/g, '');
                                            }

                                            onChange({
                                                ...currentValue,
                                                inputs: {
                                                    ...currentValue.inputs,
                                                    [option.label]: inputValue,
                                                },
                                            });
                                        }}
                                        placeholder={(option as any)?.placeholder || `${option.label} 주소나 계정을 입력하세요`}
                                        className="mt-3 w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
                {error && <p className="text-sm text-red-500 mt-2">{error}</p>}
            </div>
        );
    }

    // 체크박스 input
    if (questionType === 'checkbox_input') {
        if (!isCheckboxInputOptions(parsedOptions)) {
            return <p className="text-sm text-red-500">입력형 체크박스 옵션 설정 오류</p>;
        }

        //저장된 응답을 현재 질문 설정(기본 항목 수·제목)에 맞춰 정리
        const guide = normalizeUsageGuide(value, parsedOptions);
        const allChecked = guide.inputs.length > 0 && guide.checked.length === guide.inputs.length;

        return (
            <div className="space-y-4">
                <div>
                    <div className="flex items-center gap-1 text-lg font-semibold text-black">
                        <span>{question.title}</span>
                        {question.isRequired && <span className="text-red-500">*</span>}

                        {question.thumbnail && (
                            <div className="relative inline-flex items-center gap-1">
                                <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                    <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                        <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                    </svg>
                                </span>

                                {showPreview && (
                                    <div ref={previewRef} className="absolute top-[-4.5rem] md:top-[-10.5rem] left-[-7rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                        <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {question.description && <p className="text-sm text-gray-600 mt-1">{question.description}</p>}
                    <p className="text-xs text-gray-500 mt-2">우리 숙소에 해당하는 안내를 &apos;해당&apos;으로 켜고, 필요하면 문장을 수정해 주세요.</p>
                </div>

                {!disabled && !allChecked && guide.inputs.length > 1 && (
                    <div className="flex justify-end">
                        <button type="button" onClick={() => onChange(checkAllUsageItems(guide))} className="text-xs font-semibold text-gray-600 underline underline-offset-2 hover:text-black">
                            모두 해당으로
                        </button>
                    </div>
                )}

                {/* 안내 항목 (해당 / 해당 없음) */}
                <ul className={`border-2 rounded-lg divide-y divide-gray-200 overflow-hidden ${error ? 'border-red-500' : 'border-gray-300'}`}>
                    {guide.inputs.map((text, idx) => {
                        const on = guide.checked.includes(idx);
                        const custom = isCustomItem(guide, idx);
                        const label = guide.labels[idx] || (custom ? '직접 추가한 안내' : '');

                        return (
                            <li key={idx} className={`flex items-start gap-3 p-3 md:p-4 ${on ? 'bg-white' : 'bg-gray-50'}`}>
                                <div className="flex-1 min-w-0 space-y-1.5">
                                    {label && <p className={`text-sm font-semibold ${on ? 'text-black' : 'text-gray-500'}`}>{label}</p>}
                                    {on ? (
                                        <textarea
                                            value={text}
                                            disabled={disabled}
                                            onChange={(e) => onChange(changeUsageText(guide, idx, e.target.value))}
                                            className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg resize-y text-sm focus:outline-none focus:ring-2 focus:ring-black"
                                            placeholder={custom ? '예: 객실 내 흡연은 금지되며, 지정된 흡연 구역을 이용해 주세요.' : '안내 문장을 입력해 주세요.'}
                                            rows={2}
                                        />
                                    ) : (
                                        <p className="text-sm text-gray-400 line-clamp-2">{text || '(문장 없음)'}</p>
                                    )}
                                </div>

                                <div className="flex items-center gap-3 shrink-0 pt-0.5">
                                    {custom && !disabled && (
                                        <button type="button" onClick={() => onChange(removeCustomUsageItem(guide, idx))} className="text-xs text-red-500 hover:text-red-700">
                                            삭제
                                        </button>
                                    )}
                                    <button type="button" role="switch" aria-checked={on} aria-label={`${label || text} ${on ? '해당' : '해당 없음'}`} disabled={disabled} onClick={() => onChange(toggleUsageItem(guide, idx))} className="inline-flex items-center gap-2 disabled:cursor-default">
                                        <span className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${on ? 'bg-black' : 'bg-gray-300'}`}>
                                            <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                                        </span>
                                        <span className={`hidden sm:inline w-14 text-left text-xs font-semibold ${on ? 'text-black' : 'text-gray-400'}`}>{on ? '해당' : '해당 없음'}</span>
                                    </button>
                                </div>
                            </li>
                        );
                    })}
                </ul>

                {!disabled && (
                    <button type="button" onClick={() => onChange(addCustomUsageItem(guide))} className="px-4 py-2 bg-gray-100 border-2 border-black rounded-lg text-sm font-semibold hover:bg-black hover:text-white transition-all">
                        + 우리 숙소 안내 직접 추가
                    </button>
                )}

                {/* 해당으로 선택한 안내만 모아 보기 */}
                {guide.checked.length > 0 && (
                    <details className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                        <summary className="cursor-pointer text-sm font-semibold text-gray-700">홈페이지에 안내될 내용 미리보기 · {guide.checked.length}개</summary>
                        <ul className="mt-3 list-disc pl-5 space-y-1 text-sm text-gray-700">
                            {guide.checked.map((i) => (
                                <li key={i} className="whitespace-pre-line">
                                    {guide.inputs[i]?.trim() || <span className="text-red-500">(내용을 입력해 주세요)</span>}
                                </li>
                            ))}
                        </ul>
                    </details>
                )}

                {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
        );
    }

    // 주소 검색 
    if (questionType === 'addr') {
        const fullAddress = value?.address ?? '';
        const detailAddress = value?.detail ?? '';
        const zonecode = value?.zonecode ?? '';

        // 주소 검색
        const handleSearchAddress = () => {
            if (!window.daum?.Postcode) {
                alert('주소 검색 서비스를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
                return;
            }
            new window.daum.Postcode({
                oncomplete: function (data: any) {
                    let fullAddr = data.address;
                    if (data.addressType === 'R') {
                        if (data.bname) fullAddr += ` (${data.bname})`;
                        if (data.buildingName) fullAddr += `, ${data.buildingName}`;
                    }
                    onChange({ address: fullAddr, detail: detailAddress, zonecode: data.zonecode });
                },
            }).open();
        };

        return (
            <div className="space-y-3">
                <label className="block">
                    <div className="flex items-center gap-1 text-lg font-semibold text-black">
                        <span>{question.title}</span>
                        {question.isRequired && <span className="text-red-500">*</span>}

                        {question.thumbnail && (
                            <div className="relative inline-flex items-center gap-1">
                                <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                    <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                        <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                    </svg>
                                </span>

                                {showPreview && (
                                    <div ref={previewRef} className="absolute top-[-4.5rem] md:top-[-10.5rem] left-[-7rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                        <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {question.description && <span className="block text-sm text-gray-600 mt-1">{question.description}</span>}
                </label>

                <div className="grid grid-cols-[1fr_auto] sm:grid-cols-[7rem_minmax(0,1fr)_auto] gap-2">
                    <input value={zonecode} readOnly aria-label="우편번호" className="min-w-0 px-3 py-3 border-1 rounded-lg border-gray-300 bg-gray-100" placeholder="우편번호" disabled={disabled} />
                    <input value={fullAddress} readOnly aria-label="주소" className="min-w-0 col-span-2 order-last sm:order-none sm:col-span-1 px-4 py-3 border-1 rounded-lg border-gray-300 bg-gray-100" placeholder="주소" disabled={disabled} />
                    <button type="button" data-entry-action onClick={handleSearchAddress} className="whitespace-nowrap px-4 py-2 bg-black text-white rounded-lg text-sm font-semibold hover:bg-gray-800 transition-all" disabled={disabled}>
                        주소 검색
                    </button>
                </div>

                <input
                    type="text"
                    data-optional
                    aria-label="상세주소"
                    value={detailAddress}
                    onChange={(e) => {
                        onChange({
                            address: fullAddress,
                            detail: e.target.value,
                            zonecode: zonecode,
                        });
                    }}
                    placeholder="상세주소를 입력하세요"
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-black transition-all ${error ? 'border-red-500 focus:ring-red-500' : 'border-gray-300'}`}
                    disabled={disabled}
                />

                {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
        );
    }

    // 동의 체크박스 (0단계 안내사항)
    if (questionType === 'agreement') {
        const agreementItems = isAgreementOptions(parsedOptions) ? parsedOptions.agreementItems : [];
        const currentValue = value || { agreed: false };

        return (
            <div className="space-y-6 bg-white rounded-lg border-gray-200">
                {question.thumbnail && (
                    <div className="w-full h-48 bg-gray-100 rounded-xl overflow-hidden">
                        <img src={question.thumbnail} alt={question.title} className="w-full h-full object-cover" loading="lazy" />
                    </div>
                )}

                <div className="text-left">
                    {/* <h2 className="text-2xl font-bold text-black mb-4">{question.title}</h2> */}
                    {question.description && <p className="text-gray-600 leading-relaxed mb-6">{question.description}</p>}
                </div>

                {/* 안내사항 리스트 */}
                {agreementItems.length > 0 && (
                    <div className="space-y-4">
                        {/* <h3 className="text-lg font-semibold text-black">안내사항</h3> */}
                        <div className="rounded-lg space-y-3">
                            {agreementItems.map((item: string, index: number) => (
                                <div key={index} className="flex items-start gap-3">
                                    <span className="flex-shrink-0 w-6 h-6 bg-black text-white rounded-full flex items-center justify-center text-sm font-semibold">{index + 1}</span>
                                    <p className="text-gray-700 leading-relaxed">{item}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* 동의 체크박스 */}
                <div className="border-gray-200 pt-2">
                    <label className="flex items-start gap-3 cursor-pointer">
                        <input type="checkbox" disabled={disabled} checked={currentValue.agreed || false} onChange={(e) => onChange({ agreed: e.target.checked })} className="w-5 h-5 mt-1 text-black border-2 border-gray-400 rounded focus:ring-2 focus:ring-black cursor-pointer" />
                        <div className="flex-1">
                            <span className="text-lg font-semibold text-black">
                                개인정보 수집·이용에 대해 동의합니다.
                                {question.isRequired && <span className="text-red-500 ml-1">*</span>}
                            </span>
                            <p className="text-sm text-gray-600 mt-1">동의하셔야 다음 단계로 진행하실 수 있습니다.</p>
                        </div>
                    </label>
                </div>

                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
            </div>
        );
    }

    // 기본: textarea (호환용)
    return (
        <div className="space-y-3">
            <label className="block">
                <div className="flex items-center gap-1 text-lg font-semibold text-black">
                    <span>{question.title}</span>
                    {question.isRequired && <span className="text-red-500">*</span>}

                    {question.thumbnail && (
                        <div className="relative inline-flex items-center gap-1">
                            <span className="text-xs text-gray-400 hover:text-black cursor-pointer" onClick={() => setShowPreview((prev) => !prev)}>
                                <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="30" height="30" viewBox="0 0 50 50">
                                    <path d="M25,2C12.318,2,2,12.318,2,25s10.318,23,23,23s23-10.318,23-23S37.682,2,25,2z M26.797,36.935 c0,0.216-0.144,0.358-0.358,0.358h-2.726c-0.217,0-0.359-0.143-0.359-0.358v-3.084c0-0.215,0.143-0.358,0.359-0.358h2.726 c0.215,0,0.358,0.144,0.358,0.358V36.935z M29.952,23.268l-2.403,3.3c-0.717,0.968-0.933,1.47-0.933,2.689v1.147 c0,0.215-0.143,0.358-0.358,0.358h-2.367c-0.215,0.004-0.358-0.14-0.358-0.355v-1.47c0-1.436,0.322-2.188,1.075-3.229l2.404-3.3 c1.254-1.721,1.684-2.546,1.684-3.766c0-2.044-1.434-3.335-3.479-3.335c-2.008,0-3.299,1.219-3.729,3.407 c-0.036,0.215-0.179,0.323-0.395,0.287l-2.259-0.395c-0.216-0.036-0.323-0.179-0.288-0.395c0.539-3.443,3.014-5.703,6.744-5.703 c3.872,0,6.49,2.546,6.49,6.097C31.78,20.327,31.172,21.582,29.952,23.268z"></path>
                                </svg>
                            </span>

                            {showPreview && (
                                <div ref={previewRef} className="absolute top-[-4.5rem] md:top-[-10.5rem] left-[-7rem] md:left-[4rem] z-50 w-[11rem] md:w-[22rem] border border-gray-300 shadow-lg bg-white rounded-lg p-2">
                                    <img src={question.thumbnail} alt={question.title} className="w-full h-auto object-cover rounded" />
                                </div>
                            )}
                        </div>
                    )}
                </div>
                {question.description && <span className="block text-sm text-gray-600 mt-1">{question.description}</span>}
            </label>
            <textarea
                value={value ?? ''}
                onChange={(e) => onChange(e.target.value)}
                rows={6}
                className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-black transition-all ${error ? 'border-red-500 focus:ring-red-500' : 'border-gray-300'}`}
                placeholder="여기에 답변을 입력하세요..."
                disabled={disabled}
            />
            {error && <p className="text-sm text-red-500">{error}</p>}
        </div>
    );
}
