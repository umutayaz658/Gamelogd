import { Text, TextInput, View } from 'react-native';

import { strings } from '@/lib/strings';
import type { CldrCategory } from '@/types';

interface PluralFormEditorProps {
  localeCode: string;
  categories: CldrCategory[];
  value: Partial<Record<CldrCategory, string>>;
  onChange: (value: Partial<Record<CldrCategory, string>>) => void;
  placeholderPrefix?: string;
}

const CATEGORY_LABEL: Record<CldrCategory, string> = {
  zero: 'Zero',
  one: 'One',
  two: 'Two',
  few: 'Few',
  many: 'Many',
  other: 'Other',
};

function exampleNumbersFor(localeCode: string, category: CldrCategory, limit = 3): number[] {
  try {
    const rules = new Intl.PluralRules(localeCode);
    const examples: number[] = [];
    for (let n = 0; n <= 200 && examples.length < limit; n++) {
      if (rules.select(n) === category) examples.push(n);
    }
    return examples;
  } catch {
    return [];
  }
}

// Port of frontend/src/components/localisation/PluralFormEditor.tsx — one input per CLDR
// plural category, shared by both the translation-suggestion box and (if base text is itself
// plural) the official-text display's editor equivalent on web; mobile only ever uses this in
// the suggestion-box role (no key/base-text editing here, see TranslationKeyCard.tsx).
export default function PluralFormEditor({ localeCode, categories, value, onChange, placeholderPrefix }: PluralFormEditorProps) {
  const handleChange = (category: CldrCategory, text: string) => {
    onChange({ ...value, [category]: text });
  };

  return (
    <View className="gap-2">
      {categories.map((category) => {
        const examples = exampleNumbersFor(localeCode, category);
        return (
          <View key={category}>
            <Text className="mb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              {CATEGORY_LABEL[category]}
              {examples.length > 0 && (
                <Text className="text-[10px] font-normal normal-case text-zinc-600"> {strings.exampleAbbrevPrefix} {examples.join(', ')}</Text>
              )}
            </Text>
            <TextInput
              value={value[category] ?? ''}
              onChangeText={(text) => handleChange(category, text)}
              placeholder={placeholderPrefix ? `${placeholderPrefix} (${CATEGORY_LABEL[category].toLowerCase()})...` : undefined}
              placeholderTextColor="#52525b"
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white"
            />
          </View>
        );
      })}
    </View>
  );
}
