'use client';

import { useTranslation } from '@/lib/useTranslation';
import LegalPageContent from '@/components/LegalPageContent';

export default function TermsOfServicePage() {
    const { t } = useTranslation();
    return <LegalPageContent title={t('tos')} content={t('tosContent')} />;
}
