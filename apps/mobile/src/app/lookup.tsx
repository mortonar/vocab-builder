import { useLocalSearchParams } from 'expo-router';

import { QuickLookupScreen } from '@/screens/QuickLookupScreen';

/** Deep link target: vocabbuilder://lookup?word=…[&from=selection] */
export default function LookupRoute() {
  const { word, from } = useLocalSearchParams<{ word?: string; from?: string }>();
  return <QuickLookupScreen text={word} fromSelection={from === 'selection'} />;
}
