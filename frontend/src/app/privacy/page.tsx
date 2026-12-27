'use client';

import { useTranslation } from '@/lib/useTranslation';
import LegalPageContent from '@/components/LegalPageContent';

export default function PrivacyPolicyPage() {
    const { t } = useTranslation();
    return <LegalPageContent title={t('privacyPolicy')} content={t('privacyContent')} />;
}
