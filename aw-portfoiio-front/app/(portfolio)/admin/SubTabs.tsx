import Link from 'next/link';

interface SubTab {
    label: string;
    active: boolean;
    href?: string;
    onClick?: () => void;
}

//상단 메뉴 바로 아래의 하위 메뉴 (주소 이동은 href, 화면 안 전환은 onClick)
export default function SubTabs({ items }: { items: SubTab[] }) {
    const style = (active: boolean) => `shrink-0 py-3 border-b-2 text-sm font-semibold transition-colors ${active ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-400 hover:text-gray-700'}`;

    return (
        <nav aria-label="하위 메뉴" className="bg-white border-b border-gray-200 print:hidden">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-6 overflow-x-auto">
                {items.map((item) =>
                    item.href ? (
                        <Link key={item.label} href={item.href} aria-current={item.active ? 'page' : undefined} className={style(item.active)}>
                            {item.label}
                        </Link>
                    ) : (
                        <button key={item.label} type="button" aria-pressed={item.active} onClick={item.onClick} className={style(item.active)}>
                            {item.label}
                        </button>
                    ),
                )}
            </div>
        </nav>
    );
}
