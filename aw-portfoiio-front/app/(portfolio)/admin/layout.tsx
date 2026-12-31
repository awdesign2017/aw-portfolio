import { Suspense } from 'react';
import AdminMenu from './AdminMenu';

//모든 관리자 화면이 같은 상단 메뉴를 사용
export default function AdminLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense>
            <AdminMenu />
            {children}
        </Suspense>
    );
}
