import { useLocalSearchParams } from 'expo-router';

import { WordDetailScreen } from '@/screens/WordDetailScreen';

export default function WordDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WordDetailScreen id={id} />;
}
