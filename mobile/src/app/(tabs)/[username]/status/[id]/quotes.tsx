import { useLocalSearchParams } from 'expo-router';

import QuotesScreen from '@/components/feed/QuotesScreen';

export default function StatusQuotesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <QuotesScreen targetType="post" targetId={id} />;
}
