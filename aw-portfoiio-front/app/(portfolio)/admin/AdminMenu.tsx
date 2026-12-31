'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useRecoilState } from 'recoil';
import axios from 'axios';
import api from '@/lib/axiosInstance';
import { tokenStore } from '@/services/tokenStore';
import { userState } from '@/store/user';
import SubTabs from './SubTabs';

//관리자 메뉴 (메뉴를 추가하거나 이름을 바꿀 때는 아래 배열만 수정)
interface MenuItem {
    label: string;
    href: string;
    paths?: string[]; // 하위 화면 등 함께 선택 표시할 주소
}

const PORTFOLIO_TABS: MenuItem[] = [
    { label: '포트폴리오 관리', href: '/admin/super' },
    { label: '질문 관리', href: '/admin/super?tab=questions' },
    { label: '카테고리 관리', href: '/admin/super?tab=categories' },
];

const SHARED_MENU: MenuItem[] = [
    { label: '입점 신청', href: '/admin/hosting' },
    { label: 'SEO 진단', href: '/admin/seo' },
];

const SUPER_MENU: MenuItem[] = [
    { label: '포트폴리오', href: '/admin/super', paths: PORTFOLIO_TABS.map((tab) => tab.href) },
    { label: '제출 목록', href: '/admin/super?tab=submissions', paths: ['/admin/dashboard'] },
    SHARED_MENU[0],
    { label: '사용자', href: '/admin/super?tab=users' },
    SHARED_MENU[1],
];

const ADMIN_MENU: MenuItem[] = [{ label: '제출 목록', href: '/admin/dashboard' }, ...SHARED_MENU];

const LINK = 'shrink-0 text-sm text-gray-400 hover:text-white transition-colors';

export default function AdminMenu() {
    const router = useRouter();
    const pathname = usePathname();
    const tab = useSearchParams().get('tab');
    const [user, setUser] = useRecoilState(userState);

    if (pathname === '/admin/login' || (user?.role !== 'SUPER_ADMIN' && user?.role !== 'ADMIN')) return null;

    const current = pathname === '/admin/super' && tab ? `${pathname}?tab=${tab}` : pathname;
    const isActive = (item: MenuItem) => item.href === current || !!item.paths?.includes(current);
    const menu = user.role === 'SUPER_ADMIN' ? SUPER_MENU : ADMIN_MENU;

    const logout = async () => {
        await axios.delete('/api/refresh', { baseURL: api.defaults.baseURL, withCredentials: true });
        tokenStore.clear();
        setUser(null);
        localStorage.removeItem('login');
        router.push('/admin/login');
    };

    return (
        <>
            <header className="sticky top-0 z-30 bg-gray-900 text-white print:hidden">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center gap-x-8 lg:h-16">
                    <span className="py-3 text-base font-bold tracking-tight">관리자</span>
                    <nav aria-label="관리자 메뉴" className="order-last lg:order-none flex w-full lg:w-auto gap-6 overflow-x-auto lg:self-stretch">
                        {menu.map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={isActive(item) ? 'page' : undefined}
                                className={`inline-flex items-center shrink-0 py-3 border-b-2 text-[15px] font-semibold transition-colors ${isActive(item) ? 'border-white text-white' : 'border-transparent text-gray-400 hover:text-white'}`}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </nav>
                    <div className="ml-auto flex items-center gap-4">
                        {/* 고객이 보는 화면 (새 탭) */}
                        <a href="/" target="_blank" rel="noreferrer" className={LINK}>
                            메인 ↗
                        </a>
                        <a href="/stayseason" target="_blank" rel="noreferrer" className={LINK}>
                            스테이시즌 ↗
                        </a>
                        <button type="button" onClick={logout} title={user.name} className={LINK}>
                            로그아웃
                        </button>
                    </div>
                </div>
            </header>

            {user.role === 'SUPER_ADMIN' && PORTFOLIO_TABS.some(isActive) && <SubTabs items={PORTFOLIO_TABS.map((item) => ({ label: item.label, href: item.href, active: isActive(item) }))} />}
        </>
    );
}
