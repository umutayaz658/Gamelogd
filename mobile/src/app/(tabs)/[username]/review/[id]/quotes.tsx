import { useLocalSearchParams } from 'expo-router';

import QuotesScreen from '@/components/feed/QuotesScreen';

export default function ReviewQuotesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <QuotesScreen targetType="review" targetId={id} />;
}
