import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams, useIsFocused } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  CornerUpLeft,
  Edit2,
  FaceGrinning,
  FileImage,
  ImagePlay,
  Info,
  MailQuestion,
  MoreHorizontal,
  Pin,
  PinOff,
  Send,
  Trash2,
  X,
} from 'lucide-react-native';

import api from '@/lib/api';
import Avatar from '@/components/ui/Avatar';
import { Image } from '@/components/ui/Image';
import ImageViewerModal from '@/components/ui/ImageViewerModal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import GifPicker from '@/components/composer/GifPicker';
import EmojiPicker from '@/components/composer/EmojiPicker';
import ConversationDetailsModal from '@/components/messaging/ConversationDetailsModal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useNotifications } from '@/context/NotificationContext';
import { useRealtimeSocket } from '@/lib/realtimeSocket';
import { getImageUrl, formatHandle } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { Conversation, Message } from '@/types';
import { getChatName, getChatAvatarUrl } from '@/components/messaging/ConversationRow';

function formatHHMM(timestamp: string): string {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function attachmentPreviewText(msg: { content?: string; image?: string | null; gif_url?: string | null }): string {
  if (msg.content) return msg.content;
  if (msg.image) return strings.photoAttachment;
  if (msg.gif_url) return strings.gifAttachment;
  return strings.attachmentLabel;
}

const canEditMessage = (msg: Message) => {
  const fifteenMinutes = 15 * 60 * 1000;
  return msg.is_me && !msg.is_deleted && Date.now() - new Date(msg.created_at).getTime() < fifteenMinutes;
};

// Port of frontend/src/app/messages/page.tsx's chat-window half (Faz 5 Grup D/E/G) — the
// conversation-list half lives in (main)/messages.tsx, this is the pushed thread screen
// reached by tapping a row there (mirrors how status/review detail sit outside (main)).
export default function ConversationThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = Number(id);
  const { user } = useAuth();
  const toast = useToast();
  const { setChatFullscreen } = useNotifications();
  const { send, subscribe } = useRealtimeSocket();
  const insets = useSafeAreaInsets();

  // Single shared value for "how much space is reserved below the composer input row
  // right now" — real keyboard height, GIF/emoji panel height, or (idle) just the safe-
  // area floor. There is exactly ONE box at the bottom of the composer whose height this
  // drives (see the render below); earlier this number was ALSO applied as the root
  // screen's own paddingBottom in addition to that box growing, which reserved the same
  // space twice — the composer row visibly floated up near the header with an empty gap
  // opening above the real keyboard. `behavior="height"` on <KeyboardAvoidingView> did
  // nothing here either way (this screen sits nested several navigator layers deep, a
  // known trouble spot for that component), hence tracking this by hand.
  const bottomReserve = useSharedValue(0);
  const [keyboardHeight, setKeyboardHeight] = useState(300);
  const safeAreaFloor = Math.max(insets.bottom, 12);
  // `Math.max` against the constant safe-area floor instead of a conditional swap
  // between two different formulas — a swap would itself snap right at the threshold;
  // `max()` against a tiny constant is continuous the whole way down since `bottomReserve`
  // only dips below it for the last few px of the close animation.
  const bottomBoxStyle = useAnimatedStyle(() => ({ height: Math.max(bottomReserve.value, safeAreaFloor) }));

  // Mirrors web's own effect exactly (frontend/src/app/messages/page.tsx:451) — hides the
  // tab bar/banner/FAB (BottomBarStack.tsx) for the lifetime of this screen so the
  // composer's image/GIF/emoji row has room at the bottom, same as web's mobile view.
  // Keyed on FOCUS, not mount/unmount — Expo Router's Stack keeps this screen mounted
  // (just covered) when something is pushed on top of it (tapping the header avatar to
  // open the other user's profile, say), so an unmount-based cleanup never ran: the tab
  // bar stayed hidden on that profile screen too, since this one was still "mounted."
  // `useIsFocused` is the same primitive (tabs)/_layout.tsx already uses for its own
  // focus-sensitive chrome logic.
  const isFocused = useIsFocused();
  useEffect(() => {
    setChatFullscreen(isFocused);
  }, [isFocused, setChatFullscreen]);

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [pinnedMessages, setPinnedMessages] = useState<Message[]>([]);
  const [activePinIndex, setActivePinIndex] = useState(0);

  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);

  // Composer attachments — a single image XOR a GIF, mirroring the backend Message
  // model's own fields (one `image` ImageField + one `gif_url` URLField, no multi-image
  // support the way posts have via PostMediaGrid) and web's own mutually-exclusive
  // selectedFile/selectedGif state.
  const [mediaItem, setMediaItem] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [selectedGif, setSelectedGif] = useState<string | null>(null);
  // WhatsApp-style: a single panel slot that takes the keyboard's place rather than two
  // independently-floating popovers (ComposerPopover.tsx) — the previous version left a
  // visible seam (the popover was measured/anchored just above the toolbar, not actually
  // docked flush against it) and never closed the real keyboard, so both could end up
  // open/fighting for space at once.
  const [activePanel, setActivePanel] = useState<'gif' | 'emoji' | null>(null);
  // Tracks `activePanel` only on the way in, never clears back to null itself — see the
  // panel's render JSX for why (adjusted during render, not an effect, see
  // https://react.dev/learn/you-might-not-need-an-effect).
  const [renderedPanel, setRenderedPanel] = useState<'gif' | 'emoji' | null>(null);
  if (activePanel !== null && activePanel !== renderedPanel) {
    setRenderedPanel(activePanel);
  }

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    // iOS's `keyboardWillShow/Hide` fire BEFORE the native slide starts, with the real
    // animation duration attached (`e.duration`) — starting our own animation there with
    // that same duration tracks the real keyboard closely. Android has no such event: `
    // keyboardDidShow/Hide` only fire AFTER the native slide has already finished, so
    // animating our own composer rise from scratch at that point just reads as a
    // separate, delayed "pop" happening after the keyboard already settled — instant is
    // closer to "in sync" there than a late catch-up animation would be.
    const transitionDuration = (e: { duration?: number }) => (Platform.OS === 'ios' ? e.duration || 250 : 0);
    const showSub = Keyboard.addListener(showEvent, (e) => {
      // On Android, `endCoordinates.height` is measured excluding the 3-button nav bar/
      // gesture area — this screen's root is edge-to-edge, so a plain RN box using that
      // number as-is for its own height (anchored to the literal screen bottom) landed
      // short of where the real keyboard's top edge actually is by exactly that amount,
      // leaving the composer poking out from UNDER the keyboard instead of sitting flush
      // above it. iOS's own reported height already accounts for its home-indicator area.
      const height = Platform.OS === 'android' ? e.endCoordinates.height + insets.bottom : e.endCoordinates.height;
      setKeyboardHeight(height);
      bottomReserve.value = withTiming(height, { duration: transitionDuration(e) });
    });
    const hideSub = Keyboard.addListener(hideEvent, (e) => {
      // Dismissing the keyboard to open a panel fires this same native hide event — skip
      // collapsing the reserve in that case, since the panel needs to keep holding that
      // exact same space, not release it and have the panel regrow it a moment later.
      if (!activePanel) {
        bottomReserve.value = withTiming(0, { duration: transitionDuration(e) });
        // Otherwise, whichever panel was last opened this session (renderedPanel never
        // clears itself — see its own comment) would flash into view for the instant the
        // real keyboard's own closing slide reveals whatever's sitting behind it.
        setRenderedPanel(null);
      }
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [bottomReserve, activePanel, insets.bottom]);

  const togglePanel = (panel: 'gif' | 'emoji') => {
    setActivePanel((prev) => {
      if (prev === panel) {
        bottomReserve.value = withTiming(0, { duration: 250 });
        return null;
      }
      Keyboard.dismiss();
      bottomReserve.value = withTiming(keyboardHeight, { duration: 250 });
      return panel;
    });
  };

  const [editingMessage, setEditingMessage] = useState<Message | null>(null);

  const [actionSheetMsg, setActionSheetMsg] = useState<Message | null>(null);
  const [reactionTargetId, setReactionTargetId] = useState<number | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [confirmBlockGroupVisible, setConfirmBlockGroupVisible] = useState(false);
  const [viewerImage, setViewerImage] = useState<string | null>(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState<number | null>(null);
  const flatListRef = useRef<FlatList<Message>>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [typingUsername, setTypingUsername] = useState<string | null>(null);
  const typingClearTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const fetchConversation = useCallback(async () => {
    try {
      const { data } = await api.get<Conversation>(`/conversations/${conversationId}/`);
      setConversation(data);
    } catch (error) {
      console.error('Failed to fetch conversation:', error);
    }
  }, [conversationId]);

  const fetchPinnedMessages = useCallback(async () => {
    try {
      const { data } = await api.get(`/messages/?conversation_id=${conversationId}&pinned=true`);
      setPinnedMessages(data.results);
      setActivePinIndex(0);
    } catch (error) {
      console.error('Failed to fetch pinned messages:', error);
    }
  }, [conversationId]);

  // Deferred via setTimeout — same precedent as explore.tsx/bookmarks.tsx: the body
  // below's own setIsLoading(true) is a synchronous setState call, which the
  // set-state-in-effect lint rule flags if reachable straight from the effect body.
  useEffect(() => {
    if (!conversationId) return undefined;
    const timeout = setTimeout(async () => {
      setIsLoading(true);
      fetchConversation();
      fetchPinnedMessages();
      try {
        const { data } = await api.get(`/messages/?conversation_id=${conversationId}`);
        setMessages(data.results);
        setHasMoreMessages(data.has_more);
      } catch (error) {
        console.error('Failed to fetch messages:', error);
      } finally {
        setIsLoading(false);
      }
    }, 0);
    return () => clearTimeout(timeout);
  }, [conversationId, fetchConversation, fetchPinnedMessages]);

  useEffect(() => {
    if (!conversationId) return undefined;
    send({ action: 'join_conversation', conversation_id: conversationId });
    return () => {
      send({ action: 'leave_conversation', conversation_id: conversationId });
    };
  }, [conversationId, send]);

  useEffect(() => {
    const unsubscribe = subscribe((event) => {
      if (event.conversation_id !== conversationId) return;

      switch (event.type) {
        case 'message.new': {
          const incoming = event.message as Message;
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
          if (!incoming.is_me) {
            api.post(`/conversations/${conversationId}/mark-read/`).catch(() => {});
          }
          break;
        }
        case 'message.edited':
        case 'message.reaction': {
          const updated = event.message as Message;
          setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
          break;
        }
        case 'message.deleted': {
          const deletedId = event.message_id as number;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === deletedId
                ? { ...m, is_deleted: true, content: '', image: null, gif_url: null, shared_post_details: null, shared_review_details: null, shared_news_details: null }
                : m
            )
          );
          break;
        }
        case 'message.pinned':
        case 'message.unpinned': {
          const updated = event.message as Message;
          setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
          fetchPinnedMessages();
          break;
        }
        case 'message.read': {
          const readIds = event.message_ids as number[];
          setMessages((prev) => prev.map((m) => (readIds.includes(m.id) ? { ...m, is_read: true } : m)));
          break;
        }
        case 'typing': {
          const typingUserId = event.user_id as number;
          const isTyping = event.is_typing as boolean;
          if (!isTyping) {
            setTypingUsername(null);
            break;
          }
          const member = conversation?.memberships?.find((m) => m.user.id === typingUserId);
          setTypingUsername(member?.user.username ?? null);
          if (typingClearTimeoutRef.current) clearTimeout(typingClearTimeoutRef.current);
          typingClearTimeoutRef.current = setTimeout(() => setTypingUsername(null), 5000);
          break;
        }
        default:
          break;
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, subscribe, fetchPinnedMessages]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/messages' as never));

  const loadEarlierMessages = useCallback(async () => {
    if (messages.length === 0 || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const oldestId = messages[0].id;
      const { data } = await api.get(`/messages/?conversation_id=${conversationId}&before_id=${oldestId}`);
      setMessages((prev) => [...data.results, ...prev]);
      setHasMoreMessages(data.has_more);
    } catch (error) {
      console.error('Failed to load earlier messages:', error);
    } finally {
      setIsLoadingMore(false);
    }
  }, [messages, isLoadingMore, conversationId]);

  const flashHighlight = (messageId: number) => {
    setHighlightedMessageId(messageId);
    if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    highlightTimeoutRef.current = setTimeout(() => setHighlightedMessageId(null), 1200);
  };

  // Port of web's jumpToMessage (used by both search results and the pinned-message
  // banner) — WhatsApp-style: scroll to it directly if already loaded, otherwise fetch a
  // window around it first and replace the whole list, like tapping a search hit there.
  const jumpToMessage = async (messageId: number) => {
    const existingIndex = messages.findIndex((m) => m.id === messageId);
    if (existingIndex !== -1) {
      flatListRef.current?.scrollToIndex({ index: existingIndex, animated: true, viewPosition: 0.5 });
      flashHighlight(messageId);
      return;
    }
    try {
      const { data } = await api.get(`/messages/?conversation_id=${conversationId}&around_id=${messageId}`);
      setMessages(data.results);
      setHasMoreMessages(data.has_more);
      requestAnimationFrame(() => {
        const idx: number = data.results.findIndex((m: Message) => m.id === messageId);
        if (idx !== -1) flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
        flashHighlight(messageId);
      });
    } catch (error) {
      console.error('Failed to jump to message:', error);
    }
  };

  // scrollToIndex can fail if the target hasn't been measured yet (variable-height
  // bubbles, no getItemLayout) — falls back to an offset estimate, then the index retry
  // above/below only needs one more layout pass to land correctly in practice.
  const handleScrollToIndexFailed = (info: { index: number; averageItemLength: number }) => {
    flatListRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
    setTimeout(() => flatListRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 }), 150);
  };

  const pickMedia = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error(strings.mediaLibraryPermissionRequired);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (result.canceled) return;
    const asset = result.assets[0];
    setSelectedGif(null);
    setMediaItem({ uri: asset.uri, name: asset.fileName || `message-${Date.now()}.jpg`, type: asset.mimeType || 'image/jpeg' });
    setActivePanel(() => {
      bottomReserve.value = withTiming(0, { duration: 250 });
      return null;
    });
  };

  const handleGifSelect = (url: string) => {
    setMediaItem(null);
    setSelectedGif(url);
    setActivePanel(() => {
      bottomReserve.value = withTiming(0, { duration: 250 });
      return null;
    });
  };

  const clearMedia = () => {
    setMediaItem(null);
    setSelectedGif(null);
  };

  const handleInputChange = (value: string) => {
    setInputText(value);
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      send({ action: 'typing', conversation_id: conversationId, is_typing: true });
    }
    if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);
    typingStopTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false;
      send({ action: 'typing', conversation_id: conversationId, is_typing: false });
    }, 3000);
  };

  const handleSend = async () => {
    if (editingMessage) {
      const trimmed = inputText.trim();
      if (!trimmed || isSending) return;
      setIsSending(true);
      try {
        await handleEdit(editingMessage.id, trimmed);
      } finally {
        setIsSending(false);
      }
      return;
    }

    const content = inputText.trim();
    const hasMedia = !!mediaItem || !!selectedGif;
    if ((!content && !hasMedia) || isSending) return;
    setIsSending(true);
    try {
      const formData = new FormData();
      formData.append('conversation', String(conversationId));
      formData.append('content', content);
      if (replyingTo) formData.append('reply_to', String(replyingTo.id));
      if (mediaItem) formData.append('image', mediaItem as unknown as Blob);
      if (selectedGif) formData.append('gif_url', selectedGif);

      const { data } = await api.post<Message>('/messages/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
      setInputText('');
      setReplyingTo(null);
      clearMedia();

      if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);
      if (isTypingRef.current) {
        isTypingRef.current = false;
        send({ action: 'typing', conversation_id: conversationId, is_typing: false });
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      toast.error(strings.somethingWentWrong);
    } finally {
      setIsSending(false);
    }
  };

  const handleReact = useCallback(async (messageId: number, emoji: string) => {
    try {
      const { data } = await api.post(`/messages/${messageId}/react/`, { emoji });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions: data.message.reactions } : m)));
    } catch (error) {
      console.error('Failed to toggle reaction:', error);
    }
  }, []);

  const handlePin = async (messageId: number) => {
    try {
      const { data } = await api.post(`/messages/${messageId}/pin/`);
      const evictedId: number | null = data.evicted_message_id;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === messageId) return { ...m, is_pinned: data.is_pinned };
          if (evictedId && m.id === evictedId) return { ...m, is_pinned: false };
          return m;
        })
      );
      // Updates the banner from what's already known locally, instead of only from
      // fetchPinnedMessages()'s round-trip below — waiting on that left the banner
      // appearing/disappearing visibly later than the "Pinned" label above the message
      // bubble (which follows `messages`, above, instantly), reading as a stutter even
      // though each individual animation was fine on its own. Still re-fetches
      // afterward for eventual consistency with pinned messages outside this screen's
      // currently-loaded window.
      setPinnedMessages((prev) => {
        const withoutEvicted = evictedId ? prev.filter((m) => m.id !== evictedId) : prev;
        if (!data.is_pinned) return withoutEvicted.filter((m) => m.id !== messageId);
        if (withoutEvicted.some((m) => m.id === messageId)) return withoutEvicted;
        const pinnedMsg = messages.find((m) => m.id === messageId);
        return pinnedMsg ? [...withoutEvicted, { ...pinnedMsg, is_pinned: true }] : withoutEvicted;
      });
      fetchPinnedMessages();
    } catch (error) {
      console.error('Failed to pin message:', error);
    }
  };

  const handleEdit = async (messageId: number, newContent: string) => {
    try {
      const { data } = await api.patch(`/messages/${messageId}/`, { content: newContent });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: data.content, is_edited: true } : m)));
      setEditingMessage(null);
      setInputText('');
    } catch (error) {
      console.error('Failed to edit message:', error);
      toast.error(strings.failedToEditMessage);
    }
  };

  const handleDelete = async (messageId: number) => {
    try {
      await api.delete(`/messages/${messageId}/`);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, is_deleted: true, content: '' } : m)));
    } catch (error) {
      console.error('Failed to delete message:', error);
      toast.error(strings.failedToDeleteMessage);
    }
  };

  const handleAcceptInvite = async () => {
    try {
      await api.post(`/conversations/${conversationId}/accept-invite/`);
      fetchConversation();
    } catch (error) {
      console.error('Failed to accept invite:', error);
      toast.error(strings.failedToAcceptInvitation);
    }
  };

  const handleDeclineInvite = async () => {
    try {
      await api.post(`/conversations/${conversationId}/decline-invite/`);
      goBack();
    } catch (error) {
      console.error('Failed to decline invite:', error);
      toast.error(strings.failedToDeclineInvitation);
    }
  };

  const handleBlockGroup = async () => {
    try {
      await api.post(`/conversations/${conversationId}/block-group/`);
      goBack();
    } catch (error) {
      console.error('Failed to block group:', error);
    }
  };

  // Defined before the loading early-return below (rather than after, next to the JSX
  // that uses them) so these two hooks still run on every render, loading state or not —
  // rules-of-hooks requires that, and `conversation`/`messages` aren't narrowed to
  // non-null yet at this point, hence the optional chaining inside both.
  const renderMessage = useCallback(({ item: msg }: { item: Message }) => {
    return (
      <Pressable
        onLongPress={() => !msg.is_deleted && setActionSheetMsg(msg)}
        className={`mb-4 flex-row rounded-xl ${msg.is_me ? 'justify-end' : 'justify-start'} ${highlightedMessageId === msg.id ? 'bg-emerald-500/10' : ''}`}
      >
        <View style={{ maxWidth: '78%' }} className={msg.is_me ? 'items-end' : 'items-start'}>
          {conversation?.is_group && !msg.is_me && (
            <Text className="mb-1 pl-2 text-[10px] text-zinc-500">{formatHandle(msg.sender.username)}</Text>
          )}
          {msg.is_pinned && (
            <View className="mb-0.5 flex-row items-center gap-1">
              <Pin size={10} color="#71717a" />
              <Text className="text-[9px] text-zinc-500">{strings.pinned}</Text>
            </View>
          )}

          {msg.is_deleted ? (
            <View className={`rounded-2xl bg-zinc-800/50 px-4 py-2 ${msg.is_me ? 'rounded-tr-none' : 'rounded-tl-none'}`}>
              <Text className="text-sm italic text-zinc-500">{strings.thisMessageWasDeleted}</Text>
            </View>
          ) : (
            <View className={`rounded-2xl px-4 py-2 ${msg.is_me ? 'rounded-tr-none bg-emerald-600' : 'rounded-tl-none bg-zinc-800'}`}>
              {msg.reply_to_details && (
                <View className={`mb-2 gap-0.5 rounded-lg border-l-2 border-emerald-450 p-1.5 ${msg.is_me ? 'bg-emerald-950/30' : 'bg-zinc-900/60'}`}>
                  <Text className={`text-[10px] font-bold ${msg.is_me ? 'text-emerald-250' : 'text-emerald-400'}`}>
                    {formatHandle(msg.reply_to_details.sender_username)}
                  </Text>
                  <Text numberOfLines={1} className={`text-[11px] ${msg.is_me ? 'text-emerald-100' : 'text-zinc-300'}`}>
                    {attachmentPreviewText(msg.reply_to_details)}
                  </Text>
                </View>
              )}

              {!!msg.content && (
                <Text className={`text-sm leading-relaxed ${msg.is_me ? 'text-white' : 'text-zinc-200'}`}>{msg.content}</Text>
              )}

              {msg.image && (
                <Pressable onPress={() => setViewerImage(getImageUrl(msg.image))} className="mt-2 overflow-hidden rounded-xl border border-zinc-800 bg-black">
                  <Image source={{ uri: getImageUrl(msg.image) }} style={{ width: 220, height: 160 }} contentFit="contain" />
                </Pressable>
              )}
              {msg.gif_url && !msg.image && (
                <View className="mt-2 overflow-hidden rounded-xl border border-zinc-800 bg-black">
                  <Image source={{ uri: msg.gif_url }} style={{ width: 220, height: 160 }} contentFit="contain" />
                </View>
              )}

              <View className="mt-1 flex-row items-center justify-end gap-1">
                <Text className={`text-[9px] ${msg.is_me ? 'text-emerald-200' : 'text-zinc-500'}`}>{formatHHMM(msg.created_at)}</Text>
                {msg.is_edited && <Text className={`text-[9px] italic ${msg.is_me ? 'text-emerald-200' : 'text-zinc-500'}`}>{strings.editedLabel}</Text>}
                {msg.is_me && (msg.is_read ? <CheckCheck size={11} color="#6ee7b7" /> : <Check size={11} color="#a7f3d0" />)}
              </View>
            </View>
          )}

          {!!msg.reactions?.length && (
            <View className={`mt-1 flex-row flex-wrap gap-1 ${msg.is_me ? 'justify-end' : 'justify-start'}`}>
              {Object.entries(
                msg.reactions.reduce((acc: Record<string, { count: number; reactedByMe: boolean }>, r) => {
                  if (!acc[r.emoji]) acc[r.emoji] = { count: 0, reactedByMe: false };
                  acc[r.emoji].count += 1;
                  if (r.username === user?.username) acc[r.emoji].reactedByMe = true;
                  return acc;
                }, {})
              ).map(([emoji, data]) => (
                <Pressable
                  key={emoji}
                  onPress={() => handleReact(msg.id, emoji)}
                  className={`flex-row items-center gap-1 rounded-full border px-2 py-0.5 ${data.reactedByMe ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-zinc-800 bg-zinc-950'}`}
                >
                  <Text className="text-[10px]">{emoji}</Text>
                  <Text className={`text-[9px] font-bold ${data.reactedByMe ? 'text-emerald-400' : 'text-zinc-400'}`}>{data.count}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </Pressable>
    );
  }, [conversation?.is_group, highlightedMessageId, user?.username, handleReact]);

  const listHeader = useMemo(
    () =>
      hasMoreMessages ? (
        <View className="items-center pb-3">
          <Pressable onPress={loadEarlierMessages} disabled={isLoadingMore} className="rounded-full border border-zinc-800 bg-zinc-900 px-4 py-1.5">
            {isLoadingMore ? <ActivityIndicator size="small" color="#a1a1aa" /> : <Text className="text-xs font-medium text-zinc-400">{strings.loadEarlierMessages}</Text>}
          </Pressable>
        </View>
      ) : undefined,
    [hasMoreMessages, isLoadingMore, loadEarlierMessages]
  );

  if (isLoading || !conversation) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <ActivityIndicator size="small" color="#10b981" />
      </View>
    );
  }

  const chatName = getChatName(conversation);
  const activePin = pinnedMessages[activePinIndex];

  return (
    <View className="flex-1 bg-zinc-950">
      <View className="flex-row items-center gap-3 border-b border-zinc-800 bg-zinc-950 p-4">
        <Pressable onPress={goBack} hitSlop={8} className="-ml-2 rounded-full p-2">
          <ArrowLeft size={20} color="#a1a1aa" />
        </Pressable>
        <Pressable
          onPress={() => !conversation.is_group && conversation.other_user && router.push(`/${conversation.other_user.username}` as never)}
          className="min-w-0 flex-1 flex-row items-center gap-3"
        >
          <Avatar uri={getChatAvatarUrl(conversation)} className="h-10 w-10 rounded-full bg-zinc-800" />
          <View className="min-w-0 flex-1">
            <Text numberOfLines={1} className="text-sm font-bold text-white">{chatName}</Text>
            <Text numberOfLines={1} className="text-xs text-zinc-500">
              {conversation.is_group
                ? strings.memberCount.replace('{count}', String(conversation.participants.length))
                : formatHandle(conversation.other_user?.username ?? '')}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={() => setDetailsVisible(true)} hitSlop={8} className="rounded-full p-2">
          <Info size={20} color="#a1a1aa" />
        </Pressable>
      </View>

      {pinnedMessages.length > 0 && activePin && (
        // FadeIn/FadeOut instead of a plain conditional mount — the abrupt mount/unmount
        // (and the FlatList's own instant re-layout underneath it) read as a stutter when
        // pinning/unpinning. Same Reanimated layout-animation approach already used in
        // ToastOverlay.tsx; the legacy `LayoutAnimation` API no-ops on Android's New
        // Architecture, so that wasn't an option here either.
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)}>
          <Pressable
            onPress={() => {
              jumpToMessage(activePin.id);
              setActivePinIndex((prev) => (prev + 1) % pinnedMessages.length);
            }}
            className="flex-row items-center gap-3 border-b border-zinc-800 bg-zinc-900/80 px-4 py-2"
          >
            {pinnedMessages.length > 1 && (
              <View className="gap-0.5">
                {pinnedMessages.map((_, i) => (
                  <View key={i} style={{ width: 2, height: 16 }} className={`rounded-full ${i === activePinIndex ? 'bg-emerald-500' : 'bg-zinc-700'}`} />
                ))}
              </View>
            )}
            <Pin size={14} color="#71717a" />
            <View className="min-w-0 flex-1">
              <Text className="text-[10px] font-bold text-zinc-500">{strings.pinnedMessage}</Text>
              <Text numberOfLines={1} className="text-xs text-zinc-300">{attachmentPreviewText(activePin)}</Text>
            </View>
          </Pressable>
        </Animated.View>
      )}

      {conversation.is_pending_invite ? (
        <View className="flex-1 items-center justify-center p-8">
          <View className="mb-4 h-20 w-20 items-center justify-center rounded-full border border-amber-900/40 bg-amber-950/30">
            <MailQuestion size={32} color="#f59e0b" />
          </View>
          <Text className="mb-2 text-lg font-bold text-white">{strings.groupInvitation}</Text>
          <Text className="mb-6 max-w-xs text-center text-sm text-zinc-400">
            {strings.youveBeenInvitedToJoin} <Text className="font-bold text-white">{chatName}</Text>{strings.wouldYouLikeToAccept}
          </Text>
          <View className="flex-row items-center gap-3">
            <Pressable onPress={handleAcceptInvite} className="rounded-full bg-emerald-600 px-6 py-2.5">
              <Text className="text-sm font-bold text-white">{strings.accept}</Text>
            </Pressable>
            <Pressable onPress={handleDeclineInvite} className="rounded-full bg-zinc-800 px-6 py-2.5">
              <Text className="text-sm font-bold text-white">{strings.decline}</Text>
            </Pressable>
            {conversation.is_group && (
              <Pressable onPress={() => setConfirmBlockGroupVisible(true)} className="rounded-full border border-red-900/30 bg-red-950/30 px-4 py-2.5">
                <Ban size={16} color="#ef4444" />
              </Pressable>
            )}
          </View>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderMessage}
          contentContainerStyle={{ padding: 16 }}
          onScrollToIndexFailed={handleScrollToIndexFailed}
          ListHeaderComponent={listHeader}
        />
      )}

      {typingUsername && !conversation.is_pending_invite && (
        <Text className="px-4 pb-1 text-xs italic text-zinc-500">{strings.typingIndicator.replace('{username}', typingUsername)}</Text>
      )}

      {!conversation.is_pending_invite && (
        <View className="border-t border-zinc-800 bg-zinc-950">
          <View className="p-3">
            {/* Editing happens through the composer now, not an inline textbox inside
                the message bubble — that pattern felt bad in practice, matches Twitter/
                WhatsApp's own composer-based edit instead (same change on web). */}
            {editingMessage && (
              <View className="mb-2 flex-row items-center justify-between rounded-lg border-l-4 border-amber-500 bg-zinc-900 px-3 py-2">
                <View className="flex-row items-center gap-2">
                  <Edit2 size={14} color="#fbbf24" />
                  <Text className="text-[10px] font-bold text-amber-400">{strings.editMessage}</Text>
                </View>
                <Pressable onPress={() => { setEditingMessage(null); setInputText(''); }} hitSlop={8}>
                  <X size={16} color="#71717a" />
                </Pressable>
              </View>
            )}
            {replyingTo && (
              <View className="mb-2 flex-row items-center justify-between rounded-lg bg-zinc-900 px-3 py-2">
                <View className="min-w-0 flex-1">
                  <Text className="text-[10px] font-bold text-emerald-400">{strings.replyingTo} {formatHandle(replyingTo.sender.username)}</Text>
                  <Text numberOfLines={1} className="text-xs text-zinc-400">{attachmentPreviewText(replyingTo)}</Text>
                </View>
                <Pressable onPress={() => setReplyingTo(null)} hitSlop={8}>
                  <X size={16} color="#71717a" />
                </Pressable>
              </View>
            )}
            {(mediaItem || selectedGif) && (
              <View className="mb-2 flex-row items-center gap-3 self-start rounded-xl border border-zinc-800 bg-black/40 p-2">
                <Pressable onPress={clearMedia} style={{ position: 'absolute', top: -6, right: -6, zIndex: 10 }} className="rounded-full bg-red-600 p-0.5">
                  <X size={12} color="#ffffff" />
                </Pressable>
                <Image source={{ uri: mediaItem?.uri ?? selectedGif ?? '' }} style={{ width: 64, height: 64, borderRadius: 6 }} contentFit="cover" />
                <Text className="text-xs font-medium text-zinc-500">{selectedGif ? strings.gifSelected : strings.imageReady}</Text>
              </View>
            )}
            <View className="flex-row items-center gap-1">
              {/* Editing only ever changes `content` server-side — media can't be
                  attached to an edit, so these are hidden rather than shown disabled
                  (an editable-looking button that silently does nothing reads as
                  broken, not as "not applicable here"). */}
              {!editingMessage && (
                <>
                  <Pressable onPress={pickMedia} className="rounded-full p-2">
                    <ImagePlay size={18} color="#a1a1aa" />
                  </Pressable>
                  <Pressable onPress={() => togglePanel('gif')} className={`rounded-full p-2 ${activePanel === 'gif' ? 'bg-zinc-800' : ''}`}>
                    <FileImage size={18} color={activePanel === 'gif' ? '#ffffff' : '#a1a1aa'} />
                  </Pressable>
                </>
              )}
              <Pressable onPress={() => togglePanel('emoji')} className={`rounded-full p-2 ${activePanel === 'emoji' ? 'bg-zinc-800' : ''}`}>
                <FaceGrinning size={18} color={activePanel === 'emoji' ? '#eab308' : '#a1a1aa'} />
              </Pressable>
              <TextInput
                value={inputText}
                onChangeText={handleInputChange}
                onFocus={() => setActivePanel(null)}
                placeholder={strings.typeAMessage}
                placeholderTextColor="#52525b"
                className="flex-1 rounded-full border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm text-white"
              />
              <Pressable
                onPress={handleSend}
                disabled={isSending || (editingMessage ? !inputText.trim() : (!inputText.trim() && !mediaItem && !selectedGif))}
                className={`items-center justify-center rounded-full p-2.5 ${inputText.trim() || mediaItem || selectedGif ? 'bg-emerald-600' : 'bg-zinc-800'}`}
              >
                {isSending ? <ActivityIndicator size="small" color="#ffffff" /> : <Send size={18} color="#ffffff" />}
              </Pressable>
            </View>
          </View>

          {/* The ONE bottom-reserved box — not a floating Modal popover
              (ComposerPopover.tsx, still used by the post composer). Its height
              (bottomBoxStyle) is the ONLY place this screen reserves space for whatever's
              below the composer row: idle (safe-area floor), the real keyboard (reserved
              but left empty — the keyboard is a native overlay drawn on top of this,
              outside RN's tree entirely, so it doesn't need/want visible content here),
              or the GIF/emoji panel (rendered inside). Content is gated on `renderedPanel`
              (sticky forward, never resets to null itself) rather than `activePanel`
              directly, so it keeps rendering through the close-shrink animation instead
              of vanishing the instant the close starts — safe to leave stale after a
              panel→keyboard swap too, since the real keyboard then fully covers it.
              `justifyContent: 'flex-end'` bottom-anchors the fixed-full-height inner
              content so it reveals growing up from the bottom edge, not clipped top-down. */}
          <Animated.View style={[{ overflow: 'hidden', justifyContent: 'flex-end' }, bottomBoxStyle]}>
            {/* `endCoordinates.height` measures from the literal physical bottom of the
                screen, same as this (edge-to-edge) screen's own root — but the real
                keyboard is a system overlay that always stops above the 3-button nav
                bar/gesture area regardless, so reusing that number as-is for a plain RN
                view left this panel's own bottom edge extending under those buttons.
                paddingBottom reserves the same insets.bottom this screen used to reserve
                on the composer row itself for exactly that reason, carving the button
                area out of this fixed-height inner box instead of the (still keyboard-
                matched, for the size-swap animation) outer box. */}
            <View style={{ height: keyboardHeight, paddingBottom: insets.bottom }}>
              {renderedPanel === 'gif' ? (
                <GifPicker onSelected={handleGifSelect} docked numColumns={4} />
              ) : renderedPanel === 'emoji' ? (
                <EmojiPicker
                  onSelected={(emoji) => {
                    // When opened from the action sheet's "..." (see reactionTargetId),
                    // a pick reacts to that message and closes the panel immediately,
                    // instead of inserting into the composer and staying open — picking
                    // one reaction is the whole action, same as the 6 fixed quick-react
                    // emoji right next to it.
                    if (reactionTargetId !== null) {
                      handleReact(reactionTargetId, emoji);
                      setReactionTargetId(null);
                      togglePanel('emoji');
                    } else {
                      setInputText((prev) => prev + emoji);
                    }
                  }}
                  docked
                  numColumns={8}
                />
              ) : null}
            </View>
          </Animated.View>
        </View>
      )}

      {actionSheetMsg && (
        // Backdrop fades, sheet slides up from the bottom — this used to mount with no
        // animation at all (a hard cut), which read as jarring next to everything else
        // in this screen being animated.
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <Pressable onPress={() => setActionSheetMsg(null)} className="flex-1 justify-end bg-black/60">
            <Animated.View entering={SlideInDown.duration(220)} exiting={SlideOutDown.duration(200)}>
              <View className="rounded-t-2xl border-t border-zinc-800 bg-zinc-900 py-2" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
            <View className="flex-row items-center justify-center gap-3 border-b border-zinc-800 py-3">
              {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
                <Pressable key={emoji} onPress={() => { handleReact(actionSheetMsg.id, emoji); setActionSheetMsg(null); }} className="p-1">
                  <Text className="text-2xl">{emoji}</Text>
                </Pressable>
              ))}
              {/* Opens the full emoji picker for a reaction beyond the 6 fixed quick-
                  react options — WhatsApp-style. Reuses the composer's own docked,
                  keyboard-replacing panel (togglePanel) rather than a separate centered
                  popup, so it rises from the bottom exactly like tapping the composer's
                  own emoji button would. */}
              <Pressable
                onPress={() => { setReactionTargetId(actionSheetMsg.id); setActionSheetMsg(null); togglePanel('emoji'); }}
                className="items-center justify-center rounded-full bg-zinc-800 p-1"
                style={{ width: 28, height: 28 }}
              >
                <MoreHorizontal size={16} color="#d4d4d8" />
              </Pressable>
            </View>
            <Pressable
              onPress={() => { setReplyingTo(actionSheetMsg); setEditingMessage(null); setActionSheetMsg(null); }}
              className="flex-row items-center gap-3 px-5 py-3"
            >
              <CornerUpLeft size={16} color="#d4d4d8" />
              <Text className="text-sm text-zinc-200">{strings.reply}</Text>
            </Pressable>
            {actionSheetMsg.is_me && (
              <>
                {canEditMessage(actionSheetMsg) && (
                  <Pressable
                    onPress={() => { setEditingMessage(actionSheetMsg); setInputText(actionSheetMsg.content); setReplyingTo(null); setActionSheetMsg(null); }}
                    className="flex-row items-center gap-3 px-5 py-3"
                  >
                    <Edit2 size={16} color="#d4d4d8" />
                    <Text className="text-sm text-zinc-200">{strings.editMessage}</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => { handlePin(actionSheetMsg.id); setActionSheetMsg(null); }} className="flex-row items-center gap-3 px-5 py-3">
                  {actionSheetMsg.is_pinned ? <PinOff size={16} color="#d4d4d8" /> : <Pin size={16} color="#d4d4d8" />}
                  <Text className="text-sm text-zinc-200">{actionSheetMsg.is_pinned ? strings.unpinMessage : strings.pinMessage}</Text>
                </Pressable>
                <Pressable
                  onPress={() => { setPendingDeleteId(actionSheetMsg.id); setActionSheetMsg(null); }}
                  className="flex-row items-center gap-3 px-5 py-3"
                >
                  <Trash2 size={16} color="#ef4444" />
                  <Text className="text-sm text-red-500">{strings.deleteMessage}</Text>
                </Pressable>
              </>
            )}
              </View>
            </Animated.View>
          </Pressable>
        </Animated.View>
      )}

      <ConfirmDialog
        visible={pendingDeleteId !== null}
        onClose={() => setPendingDeleteId(null)}
        onConfirm={() => pendingDeleteId !== null && handleDelete(pendingDeleteId)}
        title={strings.deleteMessage}
        message={strings.deleteThisMessage}
        confirmText={strings.deleteMessage}
        isDanger
      />
      <ConfirmDialog
        visible={confirmBlockGroupVisible}
        onClose={() => setConfirmBlockGroupVisible(false)}
        onConfirm={handleBlockGroup}
        title={strings.block}
        message={strings.blockThisGroupConfirm}
        confirmText={strings.block}
        isDanger
      />
      <ImageViewerModal visible={!!viewerImage} onClose={() => setViewerImage(null)} images={viewerImage ? [viewerImage] : []} />
      <ConversationDetailsModal
        visible={detailsVisible}
        onClose={() => setDetailsVisible(false)}
        conversation={conversation}
        onRefresh={fetchConversation}
        onLeftOrDeleted={goBack}
        onJumpToMessage={jumpToMessage}
      />
    </View>
  );
}
