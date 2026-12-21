import HomePageClient from '@/components/HomePageClient';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';

export default function Page() {
    return (
        <HomePageClient
            preset={{
                autoSelectCategoryName: '독채형',
                hiddenCategoryNames: ['컬렉션'],
                excludePortfolioCategoryNames: ['컬렉션'],
            }}
        />
    );
}
