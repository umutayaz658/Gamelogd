import { Pressable, Text, TextInput, TextInputFocusEvent, View } from 'react-native';
import { Link2, Plus, X } from 'lucide-react-native';

import { strings } from '@/lib/strings';

export interface ExtraLink {
  label: string;
  url: string;
}

interface ExtraLinksEditorProps {
  value: ExtraLink[];
  onChange: (links: ExtraLink[]) => void;
  /** Forwarded to each input's onFocus — lets the screen scroll the focused row above the
   * keyboard, same as its own fields (see dashboard.tsx's handleFieldFocus). */
  onFieldFocus?: (event: TextInputFocusEvent) => void;
}

// Port of frontend/src/components/ui/ExtraLinksEditor.tsx — editor for the arbitrary
// "beyond the 3 standard socials" links stored on Organisation/Project's extra_links JSON
// field. Shared by both dashboard screens so add/remove/edit behavior never diverges.
export default function ExtraLinksEditor({ value, onChange, onFieldFocus }: ExtraLinksEditorProps) {
  const updateLink = (index: number, patch: Partial<ExtraLink>) => {
    onChange(value.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  };

  const removeLink = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  const addLink = () => {
    onChange([...value, { label: '', url: '' }]);
  };

  return (
    <View className="gap-2">
      {value.map((link, i) => (
        <View key={i} className="flex-row items-center gap-2">
          <View className="w-24 flex-shrink-0 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1">
            <TextInput
              value={link.label}
              onChangeText={(text) => updateLink(i, { label: text })}
              onFocus={onFieldFocus}
              placeholder={strings.linkLabelPlaceholder}
              placeholderTextColor="#52525b"
              className="py-1.5 text-xs text-white"
            />
          </View>
          <View className="flex-1 flex-row items-center rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1">
            <Link2 size={14} color="#71717a" style={{ marginRight: 8 }} />
            <TextInput
              value={link.url}
              onChangeText={(text) => updateLink(i, { url: text })}
              onFocus={onFieldFocus}
              placeholder={strings.linkUrlPlaceholder}
              placeholderTextColor="#52525b"
              autoCapitalize="none"
              className="flex-1 py-1.5 text-xs text-white"
            />
          </View>
          <Pressable onPress={() => removeLink(i)} className="flex-shrink-0 p-1.5">
            <X size={16} color="#71717a" />
          </Pressable>
        </View>
      ))}
      <Pressable onPress={addLink} className="flex-row items-center gap-1.5 self-start rounded-xl border border-dashed border-zinc-800 bg-zinc-950 px-3 py-2">
        <Plus size={14} color="#a1a1aa" />
        <Text className="text-xs font-bold text-zinc-400">{strings.addLink}</Text>
      </Pressable>
    </View>
  );
}
