'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import HomeHero from './HomeHero';
import styles from './HomePageClient.module.css';
import { useRouter } from 'next/navigation';
import { tokenStore } from '@/services/tokenStore';
import { userState } from '@/store/user';
import { useRecoilValue, useSetRecoilState } from 'recoil';
import axios from 'axios';
import api from '@/lib/axiosInstance';
import { PortfolioService } from '@/services/portfolios.service';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination, Autoplay } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

interface Category {
    id: string;
    name: string;
    slug: string | number;
    order: number;
    _count?: { portfolios: number };
}

interface Portfolio {
    id: string;
    title: string;
    description: string;
    slug: string;
    thumbnail?: string;
    domain?: string; // 미리보기용 도메인 URL
    categoryId?: string;
    mood?: string; // 분위기
    category?: Category;
    isActive: boolean;
    order: number;
    _count: {
        questions: number;
        submissions: number;
    };
}

export type HomeSlide = {
    imageSrc: string;
    imageAlt: string;
    title: React.ReactNode;
    subtitle: React.ReactNode;
};

export type HomePagePreset = {
    /**
     * 특정 카테고리만 노출/선택(예: 컬렉션 slug=6).
     * slug는 백엔드 응답이 number/string 섞여도 안전하게 비교하기 위해 number 기준으로 받습니다.
     */
    lockedCategorySlug?: number;
    lockedCategoryName?: string;

    /** 초기 자동 선택 카테고리명(기존 메인: 독채형) */
    autoSelectCategoryName?: string;

    /** "전체" 버튼 숨김(locked 페이지는 true 권장) */
    hideAllButton?: boolean;

    /** lockedCategorySlug/Name을 찾았으면 해당 카테고리만 노출 */
    hideOtherCategories?: boolean;

    /** selectedCategory가 정해지기 전엔 포트폴리오를 호출하지 않음(locked 페이지는 true 권장) */
    requireSelectedCategory?: boolean;

    /** 메인 등에서 숨길 카테고리명 목록 */
    hiddenCategoryNames?: string[];

    /** 포트폴리오 목록에서 제외할 카테고리명 목록 */
    excludePortfolioCategoryNames?: string[];
};

export default function HomePageClient({
    collectionSlides,
    preset,
    className,
}: {
    collectionSlides?: HomeSlide[];
    preset?: HomePagePreset;
    className?: string;
}) {
    const router = useRouter();

    const isHome = !collectionSlides;

    // 설명 텍스트 포맷팅 (bold, #태그 처리)
    const renderDescriptionWithBold = (text: string) => {
        // **텍스트** 형태와 #태그를 찾아서 변환
        const parts = text.split(/(\*\*.*?\*\*|#[^\s#.,!?;:)\]}]+)/g);

        const tagClassMap: Record<string, string> = {
            '#독채': 'bg-[#3F3A36] text-white',
            '#오션뷰': 'bg-[#1F4E79] text-white',
            '#료칸': 'bg-orange-700 text-white',
            '#모던': 'bg-[#8A8F98] text-white',
            '#풀빌라': 'bg-[#2F6F73] text-white',
            '#호텔': 'bg-[#5F5F5F] text-white',
            '#한옥': 'bg-[#C6B39E] text-white',
        };

        return parts.map((part, index) => {
            if (part.startsWith('**') && part.endsWith('**')) {
                const boldText = part.slice(2, -2);
                return (
                    <strong key={index} className="font-bold text-gray-900">
                        {boldText}
                    </strong>
                );
            }
            if (part.startsWith('#') && part.length > 1) {
                const colorClass = isHome ? styles.tag : tagClassMap[part] ?? 'bg-gray-100 text-gray-700';
                return (
                    <span key={index} className={`inline-flex items-center px-2 py-0.5 mr-1 text-xs rounded-full ${colorClass}`}>
                        {part}
                    </span>
                );
            }
            return <span key={index}>{part}</span>;
        });
    };

    //유저정보
    const currentUser = useRecoilValue(userState);
    const setUser = useSetRecoilState(userState);

    // 일반 상태
    const [allCategories, setAllCategories] = useState<Category[]>([]);
    const categories = allCategories.filter((cat) => !preset?.hiddenCategoryNames?.includes(cat.name));
    const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [retry, setRetry] = useState(0);
    const [categoriesLoaded, setCategoriesLoaded] = useState(false);

    // 미리보기 팝업 상태
    const [showPreview, setShowPreview] = useState(false);
    // 포토폴리오 아이디
    const [previewPortfolioId, setPreviewPortfolioId] = useState<string>('');
    const [previewUrl, setPreviewUrl] = useState<string>('');
    const [previewTitle, setPreviewTitle] = useState<string>('');
    const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop'); // ⬅ 추가
    const [proxyError, setProxyError] = useState<string>(''); // 프록시 오류 상태
    const [isPreviewLoading, setIsPreviewLoading] = useState<boolean>(false); // 미리보기 로딩 상태

    // ESC 키로 팝업 닫기 + 스크롤 잠금/복원
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && showPreview) setShowPreview(false);
        };
        const prevOverflow = document.body.style.overflow;

        if (showPreview) {
            document.addEventListener('keydown', handleKeyDown);
            document.body.style.overflow = 'hidden';
        }
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = prevOverflow || '';
        };
    }, [showPreview]);

    // 초기 카테고리가 결정된 뒤에만 목록을 요청합니다.
    useEffect(() => {
        let cancelled = false;
        setCategoriesLoaded(false);
        setLoadError(false);
        setLoading(true);
        PortfolioService.getCategorySelect()
            .then(({ data }: { data: Category[] }) => {
                if (cancelled) return;
                if (preset?.lockedCategorySlug != null || preset?.lockedCategoryName) {
                    const locked = data.find((cat) => Number(cat.slug) === preset.lockedCategorySlug)
                        ?? data.find((cat) => cat.name === preset.lockedCategoryName);
                    setAllCategories(locked ? (preset.hideOtherCategories ? [locked] : data) : []);
                    setSelectedCategory(locked?.id ?? null);
                } else {
                    const visible = data.filter((cat) => !preset?.hiddenCategoryNames?.includes(cat.name));
                    setAllCategories(data);
                    setSelectedCategory(visible.find((cat) => cat.name === preset?.autoSelectCategoryName)?.id ?? null);
                }
                setCategoriesLoaded(true);
            })
            .catch(() => {
                if (!cancelled) setLoadError(true);
            });
        return () => { cancelled = true; };
    }, [preset, retry]);

    useEffect(() => {
        if (!categoriesLoaded) return;
        if (preset?.requireSelectedCategory && !selectedCategory) {
            setPortfolios([]);
            setLoading(false);
            return;
        }

        // 빠르게 필터를 전환해도 이전 응답이 새 결과를 덮어쓰지 않도록 합니다.
        let cancelled = false;
        setLoadError(false);
        setLoading(true);
        PortfolioService.getUser(true, selectedCategory)
            .then(({ data }: { data: Portfolio[] }) => {
                if (cancelled) return;
                const excluded = allCategories.filter((cat) => preset?.excludePortfolioCategoryNames?.includes(cat.name));
                setPortfolios(data.filter((item) => !preset?.excludePortfolioCategoryNames?.includes(item.category?.name ?? '')
                    && !excluded.some((cat) => String(cat.id) === String(item.categoryId))));
            })
            .catch(() => {
                if (!cancelled) setLoadError(true);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, [categoriesLoaded, allCategories, selectedCategory, preset]);

    // 인증 초기화
    const handleClearAuth = async () => {
        await axios.delete('/api/refresh', {
            baseURL: api.defaults.baseURL,
            withCredentials: true,
        });

        tokenStore.clear();
        setUser(null);
        localStorage.removeItem('login');

        localStorage.removeItem('portfolio_auth');
    };

    // 프록시 URL 생성 함수
    const getProxyUrl = (originalUrl: string) => {
        const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL;

        try {
            const url = new URL(originalUrl);
            // HTTPS 사이트는 직접 사용
            if (url.protocol === 'https:') {
                return originalUrl;
            }
            // HTTP 사이트는 프록시를 통해 사용
            return `${API_BASE}/api/proxy?url=${encodeURIComponent(originalUrl)}`;
        } catch (error) {
            console.error('Invalid URL:', originalUrl);
            return originalUrl;
        }
    };

    // 미리보기 열기 함수
    const handlePreviewOpen = async (domain: string, title: string, id: string) => {
        setProxyError('');
        setIsPreviewLoading(true);
        setPreviewPortfolioId(id);
        const proxyUrl = getProxyUrl(domain);
        setPreviewUrl(proxyUrl);
        setPreviewTitle(title);
        setPreviewMode('desktop');
        setShowPreview(true);

        setIsPreviewLoading(false);
    };

    const categoryCallouts: Record<string, { title: string; description: string }> = {
        표준형: { title: '표준형', description: '깔끔하고 정돈된 구성으로 숙소의 규모나 분위기에 관계없이 두루 어울려요.' },
        테마형: { title: '테마형', description: '숙소만의 뚜렷한 콘셉트를 색상과 사진 배치로 강조해요.' },
        무드형: { title: '무드형', description: '짙은 색감과 차분한 화면 구성으로 공간의 깊이를 살려요.' },
        컨셉형: { title: '컨셉형', description: '독특한 레이아웃과 움직임으로 강렬한 첫인상을 남겨요.' },
        고급형: { title: '고급형 · 주문 제작', description: '숙소의 브랜드에 맞춰 화면 구성과 기능을 개별 설계한 사례예요.' },
    };

    const selectedCategoryName = selectedCategory ? categories.find((cat) => cat.id === selectedCategory)?.name : null;
    const selectedCategoryCallout = selectedCategoryName ? categoryCallouts[selectedCategoryName] : null;

    // 탭 버튼 스타일
    const tabButtonClass = (active: boolean) =>
        isHome ? styles.filter : `rounded-full border-2 px-4 md:px-6 py-1.5 md:py-2 text-sm md:text-base font-semibold transition-all ${active ? 'bg-[#1C1C1E] text-white border-[#1C1C1E] shadow-md' : 'bg-white text-gray-700 border-gray-300 hover:border-black hover:text-black'}`;

    // 고급형은 탭과 동일하게 맨 뒤로
    const orderedCategories = [...categories.filter((cat) => cat.name !== '고급형'), ...categories.filter((cat) => cat.name === '고급형')];

    // "전체" 선택 시 타입별로 묶어서 노출
    const categoryOrder = new Map(orderedCategories.map((cat, index) => [String(cat.id), index]));
    const getOrder = (item: Portfolio) => categoryOrder.get(String(item.categoryId)) ?? orderedCategories.length;
    const visiblePortfolios = selectedCategory === null ? [...portfolios].sort((a, b) => getOrder(a) - getOrder(b)) : portfolios;

    const renderPortfolioCard = (portfolio: Portfolio) => (
        <button
            key={portfolio.id}
            type="button"
            disabled={!portfolio.domain}
            onClick={() => portfolio.domain && handlePreviewOpen(portfolio.domain, portfolio.title, portfolio.id)}
            aria-label={`${portfolio.title} 미리보기`}
            className={isHome ? styles.card : 'group block h-[400px] overflow-hidden text-left'}
        >
            {portfolio.thumbnail && (
                <span className={isHome ? styles.thumbnail : 'portfolio-list block w-full h-48 bg-gray-200 overflow-hidden'}>
                    <img src={portfolio.thumbnail} alt="" className="w-full h-full object-cover motion-safe:group-hover:scale-105 transition-transform duration-300" loading="lazy" />
                </span>
            )}
            <span className={isHome ? styles.caption : 'block p-2 pt-6'}>
                <strong className="block text-2xl font-bold mb-3 group-hover:text-gray-700">
                    {portfolio.title}
                    {isHome && portfolio.domain && (
                        <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true">
                            <path d="M5 19 19 5M6 5h13v13" />
                        </svg>
                    )}
                </strong>
                {portfolio.description && <span className="block text-gray-600 mb-2 whitespace-pre-line">{renderDescriptionWithBold(portfolio.description)}</span>}
                {portfolio.mood && <span className="inline-block px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded-full">#{portfolio.mood}</span>}
            </span>
        </button>
    );

    const accountLink = !currentUser
        ? { href: '/login?redirect=%2Fmy-submissions', label: '로그인' }
        : currentUser.role === 'USER'
            ? { href: '/my-submissions', label: '작성 내역 불러오기' }
            : { href: currentUser.role === 'SUPER_ADMIN' ? '/admin/super' : '/admin/dashboard', label: '관리자 페이지' };

    const account = (
        <div data-signed-in={currentUser ? true : undefined} className={isHome ? styles.account : 'flex flex-wrap items-center justify-center gap-3'}>
            {currentUser && (
                <span className="text-sm">
                    {currentUser.role === 'USER' ? `상호명: ${currentUser.email}` : `${currentUser.name}님 (${currentUser.role === 'SUPER_ADMIN' ? '최고 관리자' : '관리자'})`}
                </span>
            )}
            <Link
                href={accountLink.href}
                className={isHome ? styles.login : 'px-4 py-2 border border-gray-300 rounded-lg font-semibold hover:bg-black hover:text-white transition-all'}
            >
                {isHome && (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 21a8 7 0 0 1 16 0" />
                    </svg>
                )}
                {accountLink.label}
            </Link>
            {currentUser && <button onClick={handleClearAuth} className="text-sm underline">로그아웃</button>}
        </div>
    );

    return (
        <div className={isHome ? styles.home : `min-h-screen bg-white ${className ?? ''}`}>
            {isHome ? (
                <HomeHero>{account}</HomeHero>
            ) : (
                <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center gap-2 flex-col md:flex-row">
                    <a href="/"><img src="/logo.png" alt="언제나 디자인 홈" className="h-8" /></a>
                    {account}
                </header>
            )}

            <main id="portfolio" className={isHome ? styles.gallery : 'max-w-7xl mx-auto px-4 sm:px-6 py-12'}>
                {collectionSlides && (
                    <div className="mb-10 md:mb-18">
                        <Swiper modules={[Navigation, Pagination, Autoplay]} navigation pagination={{ clickable: true }} autoplay={{ delay: 8000, disableOnInteraction: false }} loop={true} className="w-full rounded-md h-[200px] md:h-[400px] lg:h-[500px]">
                            {collectionSlides.map((slide, idx) => (
                                <SwiperSlide key={idx} className="relative">
                                    <img src={slide.imageSrc} alt={slide.imageAlt} className="w-full h-full object-cover" />
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 bg-black/30">
                                        <h3 className="text-white text-xl md:text-4xl lg:text-4xl line-height-1.5 font-bold mb-3 md:mb-4">{slide.title}</h3>
                                        <p className="text-white text-sm md:text-lg">{slide.subtitle}</p>
                                    </div>
                                </SwiperSlide>
                            ))}
                        </Swiper>
                    </div>
                )}

                <div className={isHome ? styles.toolbar : 'mb-8 mt-12'}>
                    {isHome && (
                        <h2 lang="en">Portfolio<sup aria-live="polite">{!loading && !loadError && `(${portfolios.length})`}</sup></h2>
                    )}
                    {categories.length > 0 && (
                        <div className={isHome ? styles.filters : 'flex gap-2 flex-wrap'} role="group" aria-label="디자인 유형">
                            {!preset?.hideAllButton && (
                                <button type="button" aria-pressed={selectedCategory === null} onClick={() => setSelectedCategory(null)} className={tabButtonClass(selectedCategory === null)}>
                                    전체
                                </button>
                            )}
                            {orderedCategories.map((category) => (
                                <button type="button" key={category.id} aria-pressed={selectedCategory === category.id} onClick={() => setSelectedCategory(category.id)} className={tabButtonClass(selectedCategory === category.id)}>
                                    {category.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {selectedCategoryCallout && (
                    <div className={styles.callout}>
                        <h3>{selectedCategoryCallout.title}</h3>
                        <p>{selectedCategoryCallout.description}</p>
                    </div>
                )}

                {loadError ? (
                    <div role="alert" className="text-center min-h-[60vh] py-12 text-gray-600">
                        디자인 목록을 불러오지 못했습니다.
                        <button className="ml-3 underline" onClick={() => setRetry((value) => value + 1)}>다시 시도</button>
                    </div>
                ) : loading ? (
                    <div role="status" className="text-center min-h-[60vh] py-12 text-gray-600">불러오는 중입니다</div>
                ) : portfolios.length === 0 ? (
                    <div className="text-center min-h-[60vh] py-12 text-gray-600">등록된 타입이 존재하지 않습니다.</div>
                ) : (
                    <div className={isHome ? styles.grid : 'grid min-h-[65vh] grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'}>
                        {visiblePortfolios.map(renderPortfolioCard)}
                    </div>
                )}

                {!currentUser && (
                    <div className="text-center mt-16 pt-8 border-t border-gray-200">
                        <Link href="/admin/login" className="text-sm text-gray-500 hover:text-gray-700 transition-colors">
                            관리자 로그인
                        </Link>
                    </div>
                )}
            </main>

            {/* 미리보기 팝업 모달 */}
            {showPreview && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowPreview(false)}>
                    <div className="bg-white rounded-lg shadow-2xl w-full max-w-10xl h-full max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${previewTitle} 미리보기`}>
                        {/* 상단 바 */}
                        <div className="bg-gray-100 px-4 py-3 rounded-t-lg border-b flex items-center gap-4">
                            {/* 주소창 */}
                            <div className="flex-1 min-w-0 md:px-3 py-2 text-sm text-gray-700 truncate">{previewTitle}</div>

                            {/* 모드 토글 */}
                            <div className="hidden md:flex flex-1 justify-center">
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setPreviewMode('desktop')}
                                        className={`hidden md:block px-3 py-2 rounded-md border text-sm transition-all ${previewMode === 'desktop' ? 'bg-black text-white border-black' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                                        title="데스크톱 미리보기"
                                    >
                                        PC
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPreviewMode('mobile')}
                                        className={`hidden md:block px-3 py-2 rounded-md border text-sm transition-all ${previewMode === 'mobile' ? 'bg-black text-white border-black' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                                        title="모바일 미리보기(500px)"
                                    >
                                        모바일
                                    </button>
                                </div>
                            </div>

                            <div className="shrink-0 md:flex-1 flex justify-end items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const targetPath = `/portfolio/${previewPortfolioId}`;

                                        // 비로그인시
                                        if (!currentUser) {
                                            router.push(`/login?redirect=${encodeURIComponent(targetPath)}`);
                                            return;
                                        }

                                        // 로그인 상태면 바로 이동
                                        router.push(targetPath);
                                    }}
                                    className="px-4 py-2 w-[100px] bg-black text-white rounded-md hover:bg-gray-800 transition-all"
                                >
                                    정보입력
                                </button>

                                {/* 닫기 */}
                                <button onClick={() => setShowPreview(false)} className="w-8 h-8 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center text-gray-600 font-bold text-lg transition-colors" title="닫기 (ESC)">
                                    ×
                                </button>
                            </div>
                        </div>

                        {/* iframe 컨텐츠 */}
                        <div className="flex-1 bg-white rounded-b-lg flex items-start justify-center">
                            {isPreviewLoading ? (
                                <div className="mt-8 p-6 text-center">
                                    <div className="inline-flex items-center gap-3 px-6 py-4 bg-blue-50 border border-blue-200 rounded-lg">
                                        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                                        <div>
                                            <p className="text-blue-800 font-medium">사이트를 불러오는 중입니다...</p>
                                            <p className="text-blue-600 text-sm mt-1">스타일과 리소스를 프록시를 통해 로드하고 있습니다.</p>
                                        </div>
                                    </div>
                                </div>
                            ) : proxyError ? (
                                <div className="mt-8 p-6 bg-red-50 border border-red-200 rounded-lg max-w-lg mx-auto">
                                    <div className="flex items-start gap-3">
                                        <div className="flex-shrink-0 w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                                            <svg className="w-5 h-5 text-red-600" fill="currentColor" viewBox="0 0 20 20">
                                                <path
                                                    fillRule="evenodd"
                                                    d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                                                    clipRule="evenodd"
                                                />
                                            </svg>
                                        </div>
                                        <div className="flex-1">
                                            <h3 className="text-lg font-semibold text-red-800 mb-2">미리보기를 불러올 수 없습니다</h3>
                                            <p className="text-red-700 mb-4 leading-relaxed">{proxyError}</p>
                                            <div className="flex gap-3">
                                                <button
                                                    onClick={() => {
                                                        // 원본 URL로 새 창에서 열기
                                                        const originalUrl = new URLSearchParams(previewUrl.split('?')[1] || '').get('url') || previewUrl;
                                                        window.open(originalUrl, '_blank');
                                                    }}
                                                    className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-all text-sm font-medium"
                                                >
                                                    새 창에서 열기
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setProxyError('');
                                                        // 다시 시도
                                                        const originalUrl = new URLSearchParams(previewUrl.split('?')[1] || '').get('url') || previewUrl;
                                                        handlePreviewOpen(originalUrl, previewTitle, previewPortfolioId);
                                                    }}
                                                    className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-all text-sm font-medium"
                                                >
                                                    다시 시도
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div
                                    className={`mt-4 mb-6 rounded-[12px] border border-gray-200 shadow-md overflow-hidden bg-white`}
                                    style={{
                                        width: '100%',
                                        maxWidth: previewMode === 'mobile' ? '500px' : '100%',
                                        height: 'calc(100% - 2rem)',
                                        transition: 'all 0.6s ease-in-out',
                                        transform: previewMode === 'mobile' ? 'scale(1)' : 'scale(1)',
                                    }}
                                >
                                    <iframe
                                        key={`${previewMode}-${previewUrl}`} // 모드 전환 시 레이아웃 재계산
                                        src={previewUrl}
                                        className="w-full h-full border-0"
                                        title={`${previewTitle} 미리보기`}
                                        sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                                        onError={() => {
                                            setIsPreviewLoading(false);
                                            setProxyError('사이트를 불러올 수 없습니다.');
                                        }}
                                        onLoad={(e) => {
                                            const iframe = e.target as HTMLIFrameElement;
                                            try {
                                                // iframe 로드 성공 확인
                                                if (iframe.contentWindow) {
                                                    setProxyError('');
                                                    setIsPreviewLoading(false);
                                                }
                                            } catch (error) {
                                                // Cross-origin 오류는 정상적인 경우
                                                setProxyError('이 사이트는 미리보기를 허용하지 않습니다.');
                                                setIsPreviewLoading(false);
                                            }
                                        }}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

