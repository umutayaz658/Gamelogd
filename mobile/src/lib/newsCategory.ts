import { strings } from '@/lib/strings';

// Port of NewsListClient.tsx/NewsDetailClient.tsx's getTranslatedCategory — shared by the
// list, hero cards, and detail screen so the mapping never drifts between them.
export function getTranslatedCategory(category: string): string {
  const lower = category.toLowerCase();
  if (lower === 'invest') return strings.catIndustryInvest;
  if (lower === 'devs') return strings.catDevelopment;
  if (lower === 'hardware') return strings.catHardware;
  if (lower === 'general') return strings.catGeneral;
  return category;
}
