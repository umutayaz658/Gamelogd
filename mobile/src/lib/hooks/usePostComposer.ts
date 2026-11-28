import { useState } from 'react';

import api from '@/lib/api';
import { Post } from '@/types';

export const COMPOSER_MAX_LENGTH = 350;
// Grid display still caps at 4 visible cells (Twitter standard) — this only bounds how
// many files a single post can attach, mirrors web's PostComposer.tsx MAX_MEDIA_ITEMS.
export const MAX_MEDIA_ITEMS = 10;

export interface ComposerMediaItem {
  uri: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'video';
}

// Mirrors web's PostComposer.tsx/ReplyModal.tsx poll bounds exactly (both duplicate the
// same constants) — 2-4 options, 5 minutes to 7 days.
const MIN_POLL_DURATION_MINUTES = 5;
const MAX_POLL_DURATION_MINUTES = 10080;

interface UsePostComposerOptions {
  parentId?: number;
  parentType?: 'post' | 'review' | 'news';
  // 'quote' sends repost_parent/repost_parent_review (no `type` field) instead of
  // parent/review_parent + type:'reply' — mirrors web's ReplyModal.tsx handleSubmit,
  // which branches the same way on its own `mode`. Only meaningful with parentType
  // 'post'/'review' (there's no news-quoting UI on either platform).
  mode?: 'reply' | 'quote';
  onSuccess?: (post: Post) => void;
}

interface UsePostComposerResult {
  content: string;
  setContent: (text: string) => void;
  mediaItems: ComposerMediaItem[];
  addMedia: (items: ComposerMediaItem[]) => void;
  removeMedia: (index: number) => void;
  selectedGif: string | null;
  selectGif: (url: string) => void;
  clearGif: () => void;
  showPollCreator: boolean;
  togglePollCreator: () => void;
  pollOptions: string[];
  setPollOption: (index: number, value: string) => void;
  addPollOption: () => void;
  removePollOption: (index: number) => void;
  pollDurationDays: number;
  setPollDurationDays: (days: number) => void;
  pollDurationHours: number;
  setPollDurationHours: (hours: number) => void;
  pollDurationMinutes: number;
  setPollDurationMinutes: (minutes: number) => void;
  isPollDurationValid: boolean;
  isPosting: boolean;
  canSubmit: boolean;
  submit: () => Promise<void>;
  maxLength: number;
}

// Consolidates the state+submit half of web's PostComposer.tsx (content, FormData
// build, /posts/ call) behind one hook shared by every composer surface (inline reply on
// the detail screens, the standalone PostModal, and ReplyQuoteModal — Faz 3 decision 6).
// Poll/mention/GIF/emoji fields land here as this hook grows through Grup E steps 16-19.
export function usePostComposer({ parentId, parentType = 'post', mode = 'reply', onSuccess }: UsePostComposerOptions = {}): UsePostComposerResult {
  const [content, setContentRaw] = useState('');
  const [mediaItems, setMediaItems] = useState<ComposerMediaItem[]>([]);
  const [selectedGif, setSelectedGif] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);

  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollDurationDays, setPollDurationDays] = useState(1);
  const [pollDurationHours, setPollDurationHours] = useState(0);
  const [pollDurationMinutes, setPollDurationMinutes] = useState(0);

  const setContent = (text: string) => setContentRaw(text.slice(0, COMPOSER_MAX_LENGTH));

  // A GIF and regular image/video attachments are mutually exclusive, same as web —
  // picking one clears the other instead of trying to post both.
  const addMedia = (items: ComposerMediaItem[]) => {
    setSelectedGif(null);
    setMediaItems((prev) => [...prev, ...items].slice(0, MAX_MEDIA_ITEMS));
  };

  const removeMedia = (index: number) => {
    setMediaItems((prev) => prev.filter((_, i) => i !== index));
  };

  const selectGif = (url: string) => {
    setMediaItems([]);
    setSelectedGif(url);
  };

  const clearGif = () => setSelectedGif(null);

  const resetPoll = () => {
    setShowPollCreator(false);
    setPollOptions(['', '']);
    setPollDurationDays(1);
    setPollDurationHours(0);
    setPollDurationMinutes(0);
  };

  // Toggling off clears the draft too (mirrors web) — reopening the picker should never
  // surface half-filled options from a poll the user already dismissed.
  const togglePollCreator = () => {
    if (showPollCreator) {
      resetPoll();
    } else {
      setShowPollCreator(true);
    }
  };

  const setPollOption = (index: number, value: string) => {
    setPollOptions((prev) => prev.map((o, i) => (i === index ? value : o)));
  };

  const addPollOption = () => {
    setPollOptions((prev) => (prev.length < 4 ? [...prev, ''] : prev));
  };

  const removePollOption = (index: number) => {
    setPollOptions((prev) => (prev.length > 2 ? prev.filter((_, i) => i !== index) : prev));
  };

  const pollTotalMinutes = pollDurationDays * 1440 + pollDurationHours * 60 + pollDurationMinutes;
  const isPollDurationValid = pollTotalMinutes >= MIN_POLL_DURATION_MINUTES && pollTotalMinutes <= MAX_POLL_DURATION_MINUTES;
  const hasValidPollOptions = showPollCreator && pollOptions.filter((o) => o.trim()).length >= 2;

  // A poll with an out-of-range duration blocks submission entirely, even if there's also
  // real text/media — matches web exactly rather than silently dropping the half-built poll.
  const canSubmit =
    !isPosting &&
    (content.trim().length > 0 || mediaItems.length > 0 || !!selectedGif || hasValidPollOptions) &&
    !(showPollCreator && !isPollDurationValid);

  const submit = async () => {
    if (!canSubmit) return;
    setIsPosting(true);
    try {
      const formData = new FormData();
      formData.append('content', content);

      mediaItems.forEach((item) => {
        formData.append('uploaded_media', { uri: item.uri, name: item.name, type: item.mimeType } as unknown as Blob);
      });

      if (selectedGif) {
        formData.append('gif_url', selectedGif);
      }

      if (hasValidPollOptions) {
        formData.append('poll_options', JSON.stringify(pollOptions.filter((o) => o.trim())));
        formData.append('poll_duration_minutes', String(pollTotalMinutes));
      }

      if (parentId) {
        if (mode === 'quote') {
          if (parentType === 'review') {
            formData.append('repost_parent_review', String(parentId));
          } else {
            formData.append('repost_parent', String(parentId));
          }
        } else if (parentType === 'review') {
          formData.append('review_parent', String(parentId));
          formData.append('type', 'reply');
        } else if (parentType === 'news') {
          formData.append('news_parent', String(parentId));
        } else {
          formData.append('parent', String(parentId));
          formData.append('type', 'reply');
        }
      }

      const { data } = await api.post<Post>('/posts/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setContentRaw('');
      setMediaItems([]);
      setSelectedGif(null);
      resetPoll();
      onSuccess?.(data);
    } finally {
      setIsPosting(false);
    }
  };

  return {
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
    isPollDurationValid,
    isPosting,
    canSubmit,
    submit,
    maxLength: COMPOSER_MAX_LENGTH,
  };
}
