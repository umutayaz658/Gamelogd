import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { AlertCircle, Check, ChevronDown, Heart, Pencil, RotateCcw, Send, Trash2 } from 'lucide-react-native';

import Avatar from '@/components/ui/Avatar';
import { getImageUrl, getRelativeTime, formatHandle } from '@/lib/utils';
import { strings } from '@/lib/strings';
import PluralFormEditor from './PluralFormEditor';
import { containsWholeWord, type GlossaryLockMatch } from '@/lib/glossaryMatch';
import type { CldrCategory, CommunityTranslation, TranslationKeyCatalogEntry } from '@/types';

type SuggestionPayload = { text?: string; plural_forms?: Partial<Record<CldrCategory, string>> };

interface TranslationKeyCardProps {
  entry: TranslationKeyCatalogEntry;
  language: string;
  pluralCategories: CldrCategory[];
  contributions: CommunityTranslation[];
  currentUserId: number | null;
  canApprove: boolean;
  canDeleteAny: boolean;
  busy?: boolean;
  onSubmit: (key: string, payload: SuggestionPayload) => Promise<void> | void;
  onUpdateOwn: (contribution: CommunityTranslation, payload: SuggestionPayload) => Promise<void> | void;
  onVote: (c: CommunityTranslation) => void;
  onApprove: (c: CommunityTranslation) => void;
  /** Demotes an approved translation back to pending. There's no separate "reject" concept —
   * a non-approved suggestion isn't acted on at all (delete is the only moderation action for
   * those); only an already-approved one can be demoted. */
  onUnapprove: (c: CommunityTranslation) => void;
  onDelete: (c: CommunityTranslation) => void;
  glossaryLocks?: GlossaryLockMatch[];
}

function TranslationText({ isPlural, text, pluralForms }: { isPlural: boolean; text: string; pluralForms?: Partial<Record<CldrCategory, string>> | null }) {
  if (isPlural && pluralForms && Object.keys(pluralForms).length > 0) {
    return (
      <View className="gap-0.5">
        {Object.entries(pluralForms).map(([category, value]) => (
          <Text key={category} className="text-sm text-white">
            <Text className="mr-1.5 text-[10px] font-bold uppercase text-zinc-600">{category} </Text>
            {value}
          </Text>
        ))}
      </View>
    );
  }
  return <Text className="text-sm text-white">{text}</Text>;
}

// Port of frontend/src/components/localisation/TranslationKeyCard.tsx — trimmed of its
// `manage` prop (Devs-only key rename/delete, never passed on the public project page either).
// Everything a contributor or moderator can actually do on the public page is here: suggest,
// vote, edit-your-own, approve/unapprove/delete.
export default function TranslationKeyCard({
  entry,
  language,
  pluralCategories,
  contributions,
  currentUserId,
  canApprove,
  canDeleteAny,
  busy = false,
  onSubmit,
  onUpdateOwn,
  onVote,
  onApprove,
  onUnapprove,
  onDelete,
  glossaryLocks = [],
}: TranslationKeyCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [suggestion, setSuggestion] = useState('');
  const [pluralDraft, setPluralDraft] = useState<Partial<Record<CldrCategory, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [editingContributionId, setEditingContributionId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [editPluralDraft, setEditPluralDraft] = useState<Partial<Record<CldrCategory, string>>>({});

  // Resetting every per-language draft when `language` changes (the card stays mounted
  // across language switches, keyed by the entry, not the language) is a pure state update,
  // done synchronously during render — same pattern as RolesManagerModal.tsx's own
  // visible-change reset. See https://react.dev/learn/you-might-not-need-an-effect
  const [prevLanguage, setPrevLanguage] = useState(language);
  if (language !== prevLanguage) {
    setPrevLanguage(language);
    setSuggestion('');
    setPluralDraft({});
    setEditingContributionId(null);
    setEditText('');
    setEditPluralDraft({});
  }

  const official = contributions.find((c) => c.status === 'approved');
  // A contributor can hold up to MAX_OWN_SUGGESTIONS suggestions for the same key+language at
  // once (matches the backend's own cap) — the compose form below hides once they've used all
  // of them, same as it always hid once they had any suggestion back when the limit was 1.
  const MAX_OWN_SUGGESTIONS = 3;
  const myCount = currentUserId ? contributions.filter((c) => c.author?.id === currentUserId).length : 0;

  const sorted = [...contributions].sort((a, b) => {
    const rank = (c: CommunityTranslation) => (c.status === 'approved' ? 0 : currentUserId && c.author?.id === currentUserId ? 1 : 2);
    const diff = rank(a) - rank(b);
    return diff !== 0 ? diff : b.votes_count - a.votes_count;
  });
  const handleSubmit = async () => {
    if (submitting) return;
    if (entry.is_plural) {
      const cleaned = Object.fromEntries(Object.entries(pluralDraft).filter(([, v]) => v?.trim()));
      if (Object.keys(cleaned).length === 0) return;
      setSubmitting(true);
      try {
        await onSubmit(entry.key, { plural_forms: cleaned });
        setPluralDraft({});
      } finally {
        setSubmitting(false);
      }
      return;
    }
    if (!suggestion.trim()) return;
    setSubmitting(true);
    try {
      await onSubmit(entry.key, { text: suggestion.trim() });
      setSuggestion('');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditingContribution = (c: CommunityTranslation) => {
    setEditingContributionId(c.id);
    setEditText(c.text);
    setEditPluralDraft(c.plural_forms ?? {});
  };

  const saveContributionEdit = async (c: CommunityTranslation) => {
    if (entry.is_plural) {
      const cleaned = Object.fromEntries(Object.entries(editPluralDraft).filter(([, v]) => v?.trim()));
      if (Object.keys(cleaned).length === 0) return;
      await onUpdateOwn(c, { plural_forms: cleaned });
    } else {
      if (!editText.trim()) return;
      await onUpdateOwn(c, { text: editText.trim() });
    }
    setEditingContributionId(null);
  };

  return (
    <Animated.View layout={LinearTransition.duration(250)} className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50">
      <Pressable onPress={() => setExpanded(!expanded)} className="flex-row items-center gap-3 p-3.5">
        <View className={`h-2 w-2 flex-shrink-0 rounded-full ${official ? 'bg-emerald-500' : contributions.length > 0 ? 'bg-amber-400' : 'bg-zinc-600'}`} />
        <Text numberOfLines={expanded ? undefined : 1} className="flex-1 text-xs text-zinc-300">
          {entry.base_text}
        </Text>
        {contributions.length > 0 && <Text className="flex-shrink-0 text-[10px] font-bold text-zinc-500">{contributions.length}</Text>}
        <ChevronDown size={16} color="#52525b" style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} />
      </Pressable>

      {expanded && (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(200)} className="gap-3 border-t border-zinc-800 bg-zinc-900/20 p-4">
          {glossaryLocks.length > 0 && (
            <View className="flex-row flex-wrap items-center gap-1.5">
              {glossaryLocks.map((l) => (
                <View key={l.term} className="flex-row items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5">
                  <Text className="text-[10px] text-amber-400">
                    {strings.glossaryLabel} &quot;{l.locked}&quot;
                  </Text>
                </View>
              ))}
            </View>
          )}

          {sorted.length > 0 && (
            <ScrollView style={{ maxHeight: 320 }} contentContainerClassName="gap-2" nestedScrollEnabled showsVerticalScrollIndicator>
              {sorted.map((c) => {
                const isMine = !!currentUserId && c.author?.id === currentUserId;
                const canDelete = isMine || canDeleteAny;
                const isEditing = editingContributionId === c.id;
                const missingLocks = glossaryLocks.filter((l) => !containsWholeWord(c.text, l.locked));
                return (
                  <View
                    key={c.id}
                    className={`rounded-lg border p-2.5 ${c.status === 'approved' ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-zinc-800 bg-zinc-900'}`}
                  >
                    <View className="flex-row items-start gap-2.5">
                      <Pressable onPress={() => c.author && router.push(`/${c.author.username}` as never)}>
                        <Avatar uri={getImageUrl(c.author?.avatar, c.author?.username)} className="h-7 w-7 rounded-full bg-zinc-800" />
                      </Pressable>
                      <View className="min-w-0 flex-1">
                        <View className="flex-row items-center gap-1.5">
                          {/* Nested Text, not separate flex siblings: numberOfLines on the
                              OUTER Text truncates the whole name+handle+time+badge run as one
                              line with an ellipsis — a long real_name/username can no longer
                              push "APPROVED"/the time onto a second line. */}
                          <Text numberOfLines={1} className="flex-1 text-xs">
                            <Text className="font-semibold text-zinc-300">{c.author?.real_name || c.author?.username || strings.unknownLabel}</Text>
                            {c.author && <Text className="text-zinc-600"> {formatHandle(c.author.username)}</Text>}
                            <Text className="text-zinc-700"> • </Text>
                            <Text className="text-zinc-600">{getRelativeTime(c.created_at)}</Text>
                            {c.status === 'approved' && <Text className="font-bold text-emerald-400"> {strings.approved.toUpperCase()}</Text>}
                          </Text>
                          {missingLocks.length > 0 && <AlertCircle size={12} color="#f59e0b" />}
                        </View>

                        {isEditing ? (
                          <View className="mt-1.5 gap-1.5">
                            {entry.is_plural ? (
                              <PluralFormEditor localeCode={language} categories={pluralCategories} value={editPluralDraft} onChange={setEditPluralDraft} />
                            ) : (
                              <TextInput
                                autoFocus
                                value={editText}
                                onChangeText={setEditText}
                                multiline
                                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
                              />
                            )}
                            <View className="flex-row justify-end gap-2">
                              <Pressable onPress={() => setEditingContributionId(null)} className="rounded-lg border border-zinc-700 px-2.5 py-1">
                                <Text className="text-xs text-zinc-400">{strings.cancel}</Text>
                              </Pressable>
                              <Pressable onPress={() => saveContributionEdit(c)} className="rounded-lg bg-blue-600 px-2.5 py-1">
                                <Text className="text-xs font-bold text-white">{strings.save}</Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : (
                          <>
                            <View className="mt-1">
                              <TranslationText isPlural={entry.is_plural} text={c.text} pluralForms={c.plural_forms} />
                            </View>
                            {/* Action icons live in their own row under the text now, same
                                place a normal post puts like/reply/repost — a single
                                left-packed group (not fixed slots), so a 1-button viewer and a
                                4-button moderator both lay out cleanly with no reserved gaps. */}
                            <View className="mt-2 flex-row items-center gap-3">
                              <Pressable onPress={() => onVote(c)} disabled={!currentUserId} className="flex-row items-center gap-1">
                                <Heart size={14} color={c.is_voted ? '#ec4899' : '#71717a'} fill={c.is_voted ? '#ec4899' : 'none'} />
                                <Text className={`text-xs ${c.is_voted ? 'text-pink-500' : 'text-zinc-500'}`}>{c.votes_count}</Text>
                              </Pressable>
                              {isMine && (c.status !== 'approved' || canApprove) && (
                                <Pressable onPress={() => startEditingContribution(c)}>
                                  <Pencil size={14} color="#71717a" />
                                </Pressable>
                              )}
                              {canApprove && c.status !== 'approved' && (
                                <Pressable onPress={() => onApprove(c)} disabled={busy}>
                                  <Check size={16} color="#71717a" />
                                </Pressable>
                              )}
                              {canApprove && c.status === 'approved' && (
                                <Pressable onPress={() => onUnapprove(c)} disabled={busy}>
                                  <RotateCcw size={15} color="#71717a" />
                                </Pressable>
                              )}
                              {canDelete && (
                                <Pressable onPress={() => onDelete(c)} disabled={busy}>
                                  <Trash2 size={16} color="#71717a" />
                                </Pressable>
                              )}
                            </View>
                          </>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}

          {myCount < MAX_OWN_SUGGESTIONS &&
            (currentUserId ? (
              entry.is_plural ? (
                <View className="gap-2 pt-1">
                  <PluralFormEditor
                    localeCode={language}
                    categories={pluralCategories}
                    value={pluralDraft}
                    onChange={setPluralDraft}
                    placeholderPrefix={strings.suggestTranslationPrefix.replace('{language}', language)}
                  />
                  <Pressable
                    onPress={handleSubmit}
                    disabled={submitting || !Object.values(pluralDraft).some((v) => v?.trim())}
                    className="items-center justify-center self-end rounded-lg bg-blue-600 p-2.5"
                  >
                    {submitting ? <ActivityIndicator size="small" color="#ffffff" /> : <Send size={14} color="#ffffff" />}
                  </Pressable>
                </View>
              ) : (
                <View className="flex-row gap-2 pt-1">
                  <TextInput
                    value={suggestion}
                    onChangeText={setSuggestion}
                    placeholder={strings.suggestTranslationPlaceholder.replace('{language}', language)}
                    placeholderTextColor="#52525b"
                    className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white"
                  />
                  <Pressable
                    onPress={handleSubmit}
                    disabled={!suggestion.trim() || submitting}
                    className="items-center justify-center rounded-lg bg-blue-600 p-2.5"
                  >
                    {submitting ? <ActivityIndicator size="small" color="#ffffff" /> : <Send size={14} color="#ffffff" />}
                  </Pressable>
                </View>
              )
            ) : (
              <Text className="pt-1 text-center text-xs text-zinc-600">{strings.signInToSuggestTranslation}</Text>
            ))}
        </Animated.View>
      )}
    </Animated.View>
  );
}
