import { ReactNode, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ChartNoAxesColumn, FaceGrinning, FileImage, ImagePlay, Minus, Plus, Send, Trash2, X } from 'lucide-react-native';

import { Image } from '@/components/ui/Image';
import Avatar from '@/components/ui/Avatar';
import { useAuth } from '@/context/AuthContext';
import { useAuthGate } from '@/context/AuthGateContext';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import { formatHandle, getImageUrl } from '@/lib/utils';
import { ComposerMediaItem, MAX_MEDIA_ITEMS, usePostComposer } from '@/lib/hooks/usePostComposer';
import { useMentionAutocomplete } from '@/lib/hooks/useMentionAutocomplete';
import PostMediaGrid from '@/components/feed/PostMediaGrid';
import GifPicker from '@/components/composer/GifPicker';
import EmojiPicker from '@/components/composer/EmojiPicker';
import ComposerPopover from '@/components/composer/ComposerPopover';
import { Post, User } from '@/types';

// Matches each popover's own fixed size (see GifPicker.tsx/EmojiPicker.tsx) — used to
// anchor it above the toolbar rather than needing a second measure pass after it mounts.
const GIF_POPOVER_HEIGHT = 360;
const EMOJI_POPOVER_HEIGHT = 320;
const POPOVER_GAP = 8;

interface PostComposerFormProps {
  replyingToUsername?: string;
  parentId?: number;
  parentType?: 'post' | 'review' | 'news';
  // 'quote' passes through to usePostComposer's own `mode` (repost_parent* fields, no
  // `type`) — see that hook for the full reasoning. Only ReplyQuoteModal ever sets this;
  // every other caller (inline reply box, PostModal) stays on the 'reply' default.
  mode?: 'reply' | 'quote';
  // Defaults to strings.post, matching web's own inline PostComposer.tsx (its submit
  // button always says "Post", even when replying) — ReplyQuoteModal overrides this to
  // strings.reply in reply mode specifically, matching its web counterpart's dedicated
  // "Reply"/"Post" button text (ReplyModal.tsx: `mode === 'quote' ? 'Post' : 'Reply'`).
  submitLabel?: string;
  // The embedded quoted-post/review mini-card (quote mode only) — rendered by
  // ReplyQuoteModal, not built here, since this form has no notion of "what's being
  // quoted" otherwise (Faz 3 decision 6: shared form body, mode-specific chrome stays
  // with the caller).
  quotedPreview?: ReactNode;
  // Defaults to strings.whatsHappening (web's top-level PostComposer.tsx placeholder) —
  // ReplyQuoteModal overrides this per-mode, matching its web counterpart's own
  // placeholder text ("Post your reply" / "Add a comment...", neither of which is
  // "What's happening?").
  placeholder?: string;
  onSuccess?: (post: Post) => void;
}

// Web's poll-length row uses three native <select> dropdowns — RN has no built-in
// equivalent, and pulling in a native picker library isn't worth it for three small
// bounded ranges (Faz 3's "no native equivalent → build a simple custom control"
// precedent, same reasoning as the emoji grid fallback). A plain -/value/+ stepper covers
// the same Days/Hours/Minutes inputs without a new dependency or leaving Expo Go.
function DurationStepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
}) {
  return (
    <View className="flex-1">
      <Text className="mb-1 text-[10px] text-zinc-500">{label}</Text>
      <View className="flex-row items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 px-1.5 py-1.5">
        <Pressable onPress={() => onChange(Math.max(min, value - step))} hitSlop={6} className="p-1">
          <Minus size={12} color="#a1a1aa" />
        </Pressable>
        <Text className="text-sm text-zinc-200">{value}</Text>
        <Pressable onPress={() => onChange(Math.min(max, value + step))} hitSlop={6} className="p-1">
          <Plus size={12} color="#a1a1aa" />
        </Pressable>
      </View>
    </View>
  );
}

// Real port of frontend/src/components/PostComposer.tsx's card — replaces
// ReplyComposerPlaceholder.tsx (Faz 2's visual-only stub) now that there's an actual
// submit path (Grup E step 14). Shared by the inline reply composer on the status/review
// detail screens, and (steps 20/21) PostModal/ReplyQuoteModal — Faz 3 decision 6. Media
// (15), mentions (16), polls (17), GIFs (18), and emoji (19) are all wired — Grup E's
// composer feature set is complete as of this component.
export default function PostComposerForm({
  replyingToUsername,
  parentId,
  parentType,
  mode = 'reply',
  submitLabel = strings.post,
  quotedPreview,
  placeholder = strings.whatsHappening,
  onSuccess,
}: PostComposerFormProps) {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const toast = useToast();
  const {
    content,
    setContent,
    mediaItems,
    addMedia,
    removeMedia,
    selectedGif,
    selectGif,
    clearGif,
    showPollCreator,
    togglePollCreator,
    pollOptions,
    setPollOption,
    addPollOption,
    removePollOption,
    pollDurationDays,
    setPollDurationDays,
    pollDurationHours,
    setPollDurationHours,
    pollDurationMinutes,
    setPollDurationMinutes,
    isPosting,
    canSubmit,
    submit,
    maxLength,
  } = usePostComposer({
    parentId,
    parentType,
    mode,
    onSuccess,
  });

  const remaining = maxLength - content.length;
  const mediaLimitReached = mediaItems.length >= MAX_MEDIA_ITEMS;
  // Gif/emoji panel visibility is pure UI state, unlike showPollCreator — closing either
  // doesn't need to clear any composer data (selecting a GIF already closes it, see
  // below). The two panels are mutually exclusive, same as web.
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [popoverAnchor, setPopoverAnchor] = useState({ top: 0, left: 0 });
  // RN 0.88's shipped type defs don't expose a ref type for View that's both assignable
  // to its own `ref` prop AND carries NativeMethods (measureInWindow etc.) — the host
  // component instance still supports it at runtime regardless, this is only a
  // type-coverage gap in this very new RN release. `any` here is a deliberate, narrow
  // escape hatch for that gap, not a sign of a loosely-typed ref in general.
  const toolbarRef = useRef<any>(null);

  // Both popovers render through a Modal (see ComposerPopover.tsx) rather than sitting
  // absolutely positioned inline, so they need real screen coordinates instead of a CSS
  // "bottom-full" anchor — measured from the toolbar row each time one opens.
  const measureToolbar = (popoverHeight: number) => {
    toolbarRef.current?.measureInWindow((x: number, y: number) => {
      setPopoverAnchor({ top: y - popoverHeight - POPOVER_GAP, left: x });
    });
  };

  const toggleGifPicker = () => {
    setShowEmojiPicker(false);
    setShowGifPicker((prev) => {
      if (!prev) measureToolbar(GIF_POPOVER_HEIGHT);
      return !prev;
    });
  };

  const toggleEmojiPicker = () => {
    setShowGifPicker(false);
    setShowEmojiPicker((prev) => {
      if (!prev) measureToolbar(EMOJI_POPOVER_HEIGHT);
      return !prev;
    });
  };

  const handleGifSelect = (url: string) => {
    selectGif(url);
    setShowGifPicker(false);
  };

  // RN has no textarea `selectionStart` to read on demand (web's MentionAutocomplete) —
  // TextInput reports it asynchronously via onSelectionChange instead, so it's tracked as
  // its own piece of state and fed into the hook below.
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const mention = useMentionAutocomplete({
    value: content,
    selection,
    onChange: (newValue, newSelection) => {
      setContent(newValue);
      setSelection(newSelection);
    },
  });

  // Anonymous visitors have no `user`, so getImageUrl(undefined, undefined) would fall
  // through to its generic "No Image" placeholder — reuses the same "?" ui-avatars fallback
  // web already uses for blocked-user avatars (MessagesDrawer.tsx), not a new asset.
  const avatarUri = user
    ? getImageUrl(user.avatar, user.real_name || user.username)
    : 'https://ui-avatars.com/api/?name=%3F&background=3f3f46&color=a1a1aa';

  const handleSubmit = async () => {
    if (requireAuth(parentId ? 'reply' : 'post')) return;
    try {
      await submit();
    } catch {
      toast.error(parentId ? strings.failedToReply : strings.failedToPost);
    }
  };

  const pickMedia = async () => {
    if (requireAuth(parentId ? 'reply' : 'post')) return;
    if (mediaLimitReached) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error(strings.mediaLibraryPermissionRequired);
      return;
    }

    // No allowsEditing here (unlike EditProfileModal's avatar/cover crop) — mutually
    // exclusive with allowsMultipleSelection on iOS, and web's own file input doesn't
    // crop post attachments either.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_MEDIA_ITEMS - mediaItems.length,
      quality: 0.9,
    });
    if (result.canceled) return;

    const picked: ComposerMediaItem[] = result.assets.map((asset, i) => {
      const kind: 'image' | 'video' = asset.type === 'video' ? 'video' : 'image';
      return {
        uri: asset.uri,
        name: asset.fileName || `media-${Date.now()}-${i}.${kind === 'video' ? 'mp4' : 'jpg'}`,
        mimeType: asset.mimeType || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
        kind,
      };
    });
    setShowGifPicker(false);
    addMedia(picked);
  };

  return (
    <View className="flex-row gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
      <Avatar uri={avatarUri} className="h-10 w-10 rounded-full bg-zinc-800" />
      <View className="flex-1">
        {replyingToUsername && (
          <View className="mb-2 flex-row items-center gap-1">
            <Text className="text-sm text-zinc-500">{strings.replyingTo} </Text>
            <Text className="text-sm font-medium text-emerald-500">{formatHandle(replyingToUsername)}</Text>
          </View>
        )}

        <View className="relative">
          <TextInput
            value={content}
            onChangeText={setContent}
            onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
            selection={selection}
            placeholder={placeholder}
            placeholderTextColor="#71717a"
            multiline
            editable={!isPosting}
            className="mb-2 min-h-9 text-lg text-zinc-200"
          />

          {mention.isActive && (
            <View className="absolute bottom-full left-0 mb-2 w-72 overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-900 shadow-2xl">
              <View className="flex-row items-center justify-between border-b border-zinc-800 px-3 py-1.5">
                <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{strings.mentionsLabel}</Text>
                {mention.isLoading && <Text className="text-xs text-emerald-500">{strings.searching}</Text>}
              </View>
              <View className="max-h-48">
                {mention.suggestions.map((suggestedUser: User, idx) => (
                  <Pressable
                    key={suggestedUser.id}
                    onPress={() => mention.insertMention(suggestedUser)}
                    className={`flex-row items-center gap-2.5 px-3 py-2 active:bg-zinc-800/60 ${
                      idx < mention.suggestions.length - 1 ? 'border-b border-zinc-800/40' : ''
                    }`}
                  >
                    <Avatar
                      uri={getImageUrl(suggestedUser.avatar, suggestedUser.real_name || suggestedUser.username)}
                      className="h-7 w-7 rounded-full bg-zinc-800"
                    />
                    <View className="min-w-0 flex-1">
                      <Text numberOfLines={1} className="text-xs font-semibold leading-tight text-zinc-200">
                        {suggestedUser.real_name || suggestedUser.username}
                      </Text>
                      <Text numberOfLines={1} className="text-[11px] text-zinc-400">
                        {formatHandle(suggestedUser.username)}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </View>

        {quotedPreview && <View className="mb-4">{quotedPreview}</View>}

        {mediaItems.length > 0 && (
          <View className="mb-4">
            <PostMediaGrid
              items={mediaItems.map((m) => ({ url: m.uri, type: m.kind }))}
              editable
              onRemove={removeMedia}
            />
          </View>
        )}

        {selectedGif && (
          <View className="relative mb-4 overflow-hidden rounded-xl border border-zinc-800 bg-black">
            <Pressable
              onPress={clearGif}
              hitSlop={8}
              className="absolute right-2 top-2 z-10 rounded-full bg-black/60 p-1.5"
            >
              <X size={16} color="#ffffff" />
            </Pressable>
            <Image source={{ uri: selectedGif }} style={{ width: '100%', height: 260 }} contentFit="contain" />
          </View>
        )}

        {showPollCreator && (
          <View className="mb-4 rounded-xl border border-zinc-800 bg-zinc-950/50 p-4">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="text-sm font-bold text-zinc-400">{strings.pollOptions}</Text>
              <Pressable onPress={togglePollCreator} hitSlop={8}>
                <X size={16} color="#71717a" />
              </Pressable>
            </View>

            <View className="gap-2">
              {pollOptions.map((option, index) => (
                <View key={index} className="flex-row items-center gap-2">
                  <TextInput
                    value={option}
                    onChangeText={(text) => setPollOption(index, text)}
                    placeholder={`Option ${index + 1}`}
                    placeholderTextColor="#71717a"
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
                  />
                  {pollOptions.length > 2 && (
                    <Pressable onPress={() => removePollOption(index)} hitSlop={8} className="p-2">
                      <Trash2 size={16} color="#71717a" />
                    </Pressable>
                  )}
                </View>
              ))}
            </View>

            {pollOptions.length < 4 && (
              <Pressable onPress={addPollOption} className="mt-3 flex-row items-center gap-1 self-start">
                <Plus size={12} color="#10b981" />
                <Text className="text-sm font-medium text-emerald-500">{strings.addOption}</Text>
              </Pressable>
            )}

            <View className="mt-4 border-t border-zinc-800 pt-3">
              <Text className="text-xs font-bold uppercase tracking-wide text-zinc-500">{strings.pollDuration}</Text>
              <View className="mt-2 flex-row gap-2">
                <DurationStepper label={strings.pollDays} value={pollDurationDays} onChange={setPollDurationDays} min={0} max={7} />
                <DurationStepper label={strings.hours} value={pollDurationHours} onChange={setPollDurationHours} min={0} max={23} />
                <DurationStepper
                  label={strings.pollMinutes}
                  value={pollDurationMinutes}
                  onChange={setPollDurationMinutes}
                  min={0}
                  max={55}
                  step={5}
                />
              </View>
            </View>
          </View>
        )}

        <View ref={toolbarRef} className="flex-row items-center justify-between border-t border-zinc-800 pt-3">
          <View className="flex-row items-center gap-1">
            <Pressable
              onPress={pickMedia}
              disabled={mediaLimitReached}
              className={`rounded-full p-2 ${mediaLimitReached ? 'opacity-40' : ''}`}
            >
              <ImagePlay size={16} color={mediaLimitReached ? '#52525b' : '#10b981'} />
            </Pressable>
            <Pressable onPress={toggleGifPicker} className={`rounded-full p-2 ${showGifPicker ? 'bg-zinc-800' : ''}`}>
              <FileImage size={16} color={showGifPicker ? '#ffffff' : '#a1a1aa'} />
            </Pressable>
            <Pressable onPress={toggleEmojiPicker} className={`rounded-full p-2 ${showEmojiPicker ? 'bg-zinc-800' : ''}`}>
              <FaceGrinning size={16} color={showEmojiPicker ? '#eab308' : '#a1a1aa'} />
            </Pressable>
            <Pressable onPress={togglePollCreator} className={`rounded-full p-2 ${showPollCreator ? 'bg-zinc-800' : ''}`}>
              <ChartNoAxesColumn size={16} color={showPollCreator ? '#3b82f6' : '#a1a1aa'} />
            </Pressable>
          </View>

          <View className="flex-row items-center gap-2">
            {content.length > 0 && (
              <Text
                className={`text-xs font-semibold ${
                  remaining <= 0 ? 'text-red-500' : remaining <= 30 ? 'text-amber-500' : 'text-zinc-500'
                }`}
              >
                {remaining}
              </Text>
            )}
            <Pressable
              onPress={handleSubmit}
              disabled={!canSubmit}
              className={`flex-row items-center gap-2 rounded-full px-4 py-1.5 ${canSubmit ? 'bg-emerald-600' : 'bg-zinc-700'}`}
            >
              {isPosting ? <ActivityIndicator size="small" color="#ffffff" /> : <Send size={16} color="#ffffff" />}
              <Text className="text-sm font-medium text-white">{submitLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <ComposerPopover visible={showGifPicker} onClose={() => setShowGifPicker(false)} top={popoverAnchor.top} left={popoverAnchor.left}>
        <GifPicker onSelected={handleGifSelect} />
      </ComposerPopover>

      <ComposerPopover visible={showEmojiPicker} onClose={() => setShowEmojiPicker(false)} top={popoverAnchor.top} left={popoverAnchor.left}>
        <EmojiPicker onSelected={(emoji) => setContent(content + emoji)} />
      </ComposerPopover>
    </View>
  );
}
