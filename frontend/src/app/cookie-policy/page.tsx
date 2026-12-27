'use client';

import { useTranslation } from '@/lib/useTranslation';
import LegalPageContent from '@/components/LegalPageContent';

export default function CookiePolicyPage() {
    const { t } = useTranslation();
    return <LegalPageContent title={t('cookiePolicy')} content={t('cookieContent')} />;
}
