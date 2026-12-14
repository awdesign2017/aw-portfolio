import { useRef, useState, type ReactNode } from 'react';
import type { Swiper as SwiperInstance } from 'swiper';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, EffectFade } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-fade';
import styles from './HomeHero.module.css';

const slides = [
    {
        image: '/stay-villa.webp',
        label: 'Website Design',
        title: <>머물고 싶은 공간,<br />기억에 남는 디자인.</>,
        description: '우리 숙소의 분위기와 꼭 맞는 홈페이지를 찾아보세요.',
    },
    {
        image: '/slide2.jpg',
        label: 'AI Content',
        title: <>한 장의 사진에,<br />다양한 계절을 담다.</>,
        description: 'AI 콘텐츠로 계절마다 달라지는 숙소의 매력을 보여주세요.',
    },
    {
        image: '/slide3.jpg',
        label: 'Reservation System',
        title: <>예약부터 관리까지,<br />하나의 시스템으로.</>,
        description: '객실 예약과 숙소 운영을 한곳에서 관리하세요.',
    },
];

function Arrow() {
    return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M3 12h17m-7-7 7 7-7 7" />
        </svg>
    );
}

function Guide() {
    const dialog = useRef<HTMLDialogElement>(null);
    return (
        <>
            <button type="button" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">제작 안내</button>
            <dialog ref={dialog} className={styles.guide} aria-labelledby="guide-title">
                <form method="dialog" className="flex items-center justify-between">
                    <h2 id="guide-title" className="text-2xl font-bold">홈페이지 제작 안내</h2>
                    <button className="p-2" aria-label="닫기">
                        <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                            <path d="m3 3 14 14M3 17 17 3" />
                        </svg>
                    </button>
                </form>
                <ol>
                    <li><strong>디자인 고르기</strong>포트폴리오에서 원하는 디자인을 눌러 홈페이지를 미리 보세요.</li>
                    <li><strong>숙소 정보 입력하기</strong>미리보기에서 ‘정보입력’을 누르고, 안내받은 상호명과 비밀번호로 로그인하세요.</li>
                    <li><strong>자료 확인 후 제출하기</strong>숙소와 객실 정보를 입력하고 내용을 확인한 뒤 제출하세요. 작성 중에는 임시저장할 수 있어요.</li>
                </ol>
            </dialog>
        </>
    );
}

export default function HomeHero({ children }: { children: ReactNode }) {
    const carousel = useRef<SwiperInstance | null>(null);
    const [index, setIndex] = useState(0);
    const [playing, setPlaying] = useState(false);
    const current = slides[index];

    return (
        <section className={styles.hero} aria-label="홈페이지 제작 서비스">
            <Swiper
                className={styles.slider}
                modules={[Autoplay, EffectFade]}
                effect="fade"
                fadeEffect={{ crossFade: true }}
                rewind
                speed={800}
                autoplay={{ delay: 9000, disableOnInteraction: false }}
                onSwiper={(swiper) => {
                    carousel.current = swiper;
                    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                        swiper.params.speed = 0;
                        swiper.autoplay.stop();
                    }
                }}
                onAutoplayStart={() => setPlaying(true)}
                onAutoplayStop={() => setPlaying(false)}
                onSlideChange={(swiper) => setIndex(swiper.activeIndex)}
            >
                {slides.map((slide, i) => (
                    <SwiperSlide key={slide.label}>
                        <img src={slide.image} alt="" fetchPriority={i === 0 ? 'high' : 'low'} />
                    </SwiperSlide>
                ))}
            </Swiper>
            <header className={styles.header}>
                <a href="/" aria-label="언제나 디자인 홈">
                    <img className={styles.logo} src="/logo.png" alt="ALWAYS, design" />
                </a>
                <nav className={styles.nav} aria-label="메인 메뉴">
                    <a className="hidden md:inline" href="#portfolio">포트폴리오</a>
                    <Guide />
                    {children}
                </nav>
            </header>

            <div className={styles.intro}>
                <div key={index} className={styles.copy}>
                    <span className={styles.label}>{current.label}</span>
                    <h1>{current.title}</h1>
                    <p>{current.description}</p>
                </div>
                <a className={styles.browse} href="#portfolio">포트폴리오 보기 <Arrow /></a>
            </div>

            <div className={styles.controls}>
                <div className={styles.playback}>
                    <button type="button" aria-label="이전 슬라이드" onClick={() => carousel.current?.slidePrev()}><Arrow /></button>
                    <button type="button" aria-label="다음 슬라이드" onClick={() => carousel.current?.slideNext()}><Arrow /></button>
                    <span className="ml-3">{String(index + 1).padStart(2, '0')}</span>
                    <span className={styles.track}>
                        <span style={{ transform: `scaleX(${(index + 1) / slides.length})` }} />
                    </span>
                    <span className="text-white/75">{String(slides.length).padStart(2, '0')}</span>
                    <button
                        type="button"
                        aria-label={playing ? '자동 재생 정지' : '자동 재생 시작'}
                        onClick={() => playing ? carousel.current?.autoplay.stop() : carousel.current?.autoplay.start()}
                    >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                            <path d={playing ? 'M4 2h2.5v12H4zm5.5 0H12v12H9.5z' : 'M4 2l10 6-10 6z'} />
                        </svg>
                    </button>
                </div>
                <div className={styles.thumbs}>
                    {slides.map((slide, i) => (
                        <button type="button" key={slide.label} aria-label={slide.label} aria-pressed={index === i} onClick={() => carousel.current?.slideTo(i)}>
                            <img src={slide.image} alt="" fetchPriority="low" />
                        </button>
                    ))}
                </div>
            </div>
        </section>
    );
}
