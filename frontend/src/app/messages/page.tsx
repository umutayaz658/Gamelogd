'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Navbar from "@/components/Navbar";
import { 
    Search, Plus, MoreVertical, MoreHorizontal, Phone, Video, Info,
    Image as ImageIcon, Send, Smile, Loader2, Bell, BellOff,
    LogOut, UserPlus, UserMinus, Shield, FileImage, X, Check, Edit2, CornerUpLeft,
    Ban, Trash2, Pin, PinOff, Flag, CheckCheck, MailQuestion
} from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getImageUrl, formatHandle, wrapInParens } from '@/lib/utils';
import NewChatModal from '@/components/NewChatModal';
import { useNotifications } from '@/context/NotificationContext';
import GifPicker from '@/components/GifPicker';
import MobileEmojiPicker from '@/components/MobileEmojiPicker';
import EmojiPicker, { EmojiClickData, Theme } from 'emoji-picker-react';
import Link from 'next/link';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useTranslation } from '@/lib/useTranslation';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import PostMediaGrid, { GridMediaItem } from '@/components/PostMediaGrid';

const BACK_ARROW = '←';

// `shared_post_details` on a Message is typed `any` (comes straight from a nested
// serializer), so this mirrors PostCard.tsx's getPostMediaItems without a shared Post type.
const getSharedPostMediaItems = (post: any): GridMediaItem[] => {
    if (post.media && post.media.length > 0) {
        return post.media.map((m: any) => ({ url: getImageUrl(m.file), type: m.media_type }));
    }
    if (post.media_file || post.image) {
        return [{ url: getImageUrl(post.media_file || post.image || ''), type: post.media_type === 'video' ? 'video' : 'image' }];
    }
    if (post.gif_url) {
        return [{ url: post.gif_url, type: 'image' }];
    }
    return [];
};

// API Data Types
interface MessageReaction {
    id: number;
    emoji: string;
    username: string;
    user: number;
}

interface Message {
    id: number;
    conversation: number;
    sender: {
        id: number;
        username: string;
        avatar: string | null;
        real_name?: string;
    };
    content: string;
    is_read: boolean;
    created_at: string;
    is_me: boolean;
    image?: string | null;
    gif_url?: string | null;
    shared_post_details?: any | null;
    shared_review_details?: any | null;
    shared_news_details?: any | null;
    reactions?: MessageReaction[];
    reply_to?: number | null;
    reply_to_details?: {
        id: number;
        content: string;
        sender_username: string;
        image?: string | null;
        gif_url?: string | null;
    } | null;
    is_edited?: boolean;
    is_deleted?: boolean;
    is_pinned?: boolean;
}

interface ConversationMember {
    id: number;
    user: {
        id: number;
        username: string;
        avatar: string | null;
        real_name: string;
    };
    is_admin: boolean;
    is_muted: boolean;
    joined_at: string;
}

interface Conversation {
    id: number;
    is_group: boolean;
    name: string | null;
    avatar: string | null;
    participants: number[];
    other_user: {
        id: number;
        username: string;
        avatar: string | null;
        real_name: string;
        is_blocked?: boolean;
        has_blocked_me?: boolean;
    } | null;
    last_message: {
        content: string;
        created_at: string;
        sender_username: string;
    } | null;
    unread_count: number;
    updated_at: string;
    memberships?: ConversationMember[];
    is_pending_invite?: boolean;
    my_membership_status?: string;
}

function MessageAttachment({ msg }: { msg: Message }) {
    const router = useRouter();
    const { t } = useTranslation();
    if (msg.image) {
        return (
            <div className="mt-2 rounded-xl overflow-hidden border border-zinc-800 bg-black max-w-sm max-h-60 cursor-pointer" onClick={() => window.open(getImageUrl(msg.image), '_blank')}>
                <img src={getImageUrl(msg.image)} className="w-full h-auto max-h-60 object-contain" alt="Attachment" />
            </div>
        );
    }
    if (msg.gif_url) {
        return (
            <div className="mt-2 rounded-xl overflow-hidden border border-zinc-800 bg-black max-w-sm max-h-60">
                <img src={msg.gif_url} className="w-full h-auto max-h-60 object-contain" alt="GIF Attachment" />
            </div>
        );
    }
    if (msg.shared_post_details) {
        const post = msg.shared_post_details;
        const isOpinion = !!post.news_parent;
        const isDevlog = !!post.project_parent;
        
        return (
            <Link 
                href={`/${post.user.username}/status/${post.id}`} 
                className="block mt-2 max-w-sm"
            >
                <div className="p-3 bg-zinc-950/45 border border-zinc-800/80 hover:border-zinc-700/80 rounded-2xl transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-100 text-left">
                    <div className="flex items-start gap-2.5 mb-2">
                        <img 
                            src={getImageUrl(post.user.avatar, post.user.username)} 
                            className="h-8 w-8 rounded-full object-cover border border-zinc-800/50" 
                            alt={post.user.username} 
                        />
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-white text-xs truncate max-w-[130px]">{post.user.real_name || post.user.username}</span>
                                <span className="text-[10px] text-zinc-500 truncate">{formatHandle(post.user.username)}</span>
                            </div>
                            <div className="text-[9px] text-emerald-500 font-semibold uppercase tracking-wider mt-0.5">
                                {isDevlog ? 'Devlog' : isOpinion ? 'Opinion' : 'Post'}
                            </div>
                        </div>
                    </div>
                    {post.title && <h4 className="font-bold text-xs text-white mb-1.5 leading-snug">{post.title}</h4>}
                    <p className="text-zinc-300 text-[11px] line-clamp-4 whitespace-pre-wrap leading-relaxed">{post.content}</p>
                    {(() => {
                        const sharedMediaItems = getSharedPostMediaItems(post);
                        if (sharedMediaItems.length === 0) return null;
                        return (
                            <div className="mt-2">
                                <PostMediaGrid
                                    items={sharedMediaItems}
                                    compact
                                    onItemClick={() => router.push(`/${post.user.username}/status/${post.id}`)}
                                />
                            </div>
                        );
                    })()}
                </div>
            </Link>
        );
    }
    if (msg.shared_review_details) {
        const review = msg.shared_review_details;
        const ratingDisplay = `${review.rating}/10`;
        const byLine = `${t('by')} ${formatHandle(review.user.username)}`;
        return (
            <Link 
                href={`/${review.user.username}/review/${review.id}`} 
                className="block mt-2 max-w-sm"
            >
                <div className="p-3 bg-zinc-950/45 border border-zinc-800/80 hover:border-zinc-700/80 rounded-2xl transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-100 text-left flex gap-3">
                    <div className="w-14 h-20 bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800/40 flex-shrink-0">
                        {review.game.cover_image && <img src={getImageUrl(review.game.cover_image)} className="w-full h-full object-cover" alt="Game cover" />}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <h4 className="font-bold text-xs text-white truncate mb-0.5">{review.game.title}</h4>
                        <div className="text-emerald-500 text-xs font-bold mb-1">{t('logged')} {ratingDisplay}</div>
                        <p className="text-zinc-400 text-[11px] line-clamp-2 leading-tight">{review.content || t('noReviewWritten')}</p>
                        <div className="mt-1 flex items-center gap-1 text-[9px] text-zinc-500">
                            <span>{byLine}</span>
                        </div>
                    </div>
                </div>
            </Link>
        );
    }
    if (msg.shared_news_details) {
        const news = msg.shared_news_details;
        return (
            <Link 
                href={`/news/${news.id}`} 
                className="block mt-2 max-w-sm"
            >
                <div className="p-3 bg-zinc-950/45 border border-zinc-800/80 hover:border-zinc-700/80 rounded-2xl transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-100 text-left flex gap-3">
                    {news.image_url && (
                        <div className="w-16 h-16 bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800/40 flex-shrink-0">
                            <img src={news.image_url} className="w-full h-full object-cover" alt="News thumbnail" />
                        </div>
                    )}
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <div className="text-[9px] text-zinc-500 flex items-center gap-1 mb-1">
                            {news.source_icon && <img src={news.source_icon} className="h-3 w-3 rounded-full" alt={news.source_name} />}
                            <span>{news.source_name}</span>
                        </div>
                        <h4 className="font-bold text-xs text-white leading-snug line-clamp-2">{news.title}</h4>
                    </div>
                </div>
            </Link>
        );
    }
    return null;
}

function ReactionButton({ msg, onReact }: { msg: Message; onReact: (msgId: number, emoji: string) => void }) {
    const [isOpen, setIsOpen] = useState(false);
    const [showFullPicker, setShowFullPicker] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setShowFullPicker(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const emojis = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

    return (
        <div className="relative" ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="p-1 rounded-full text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-all focus:outline-none"
                title="React to message"
            >
                <Smile className="h-4 w-4" />
            </button>
            {isOpen && (
                <div className={`absolute bottom-8 z-30 bg-zinc-950 border border-zinc-800 rounded-full px-2 py-1 flex items-center gap-1.5 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150 ${
                    msg.is_me ? 'right-0' : 'left-0'
                }`}>
                    {emojis.map((emoji) => (
                        <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                                onReact(msg.id, emoji);
                                setIsOpen(false);
                            }}
                            className="hover:scale-125 active:scale-95 transition-transform text-sm p-0.5"
                        >
                            {emoji}
                        </button>
                    ))}
                    <button
                        type="button"
                        onClick={() => { setShowFullPicker(true); setIsOpen(false); }}
                        className="hover:scale-125 active:scale-95 transition-transform p-0.5 text-zinc-500 hover:text-white"
                        title="More emoji"
                    >
                        <MoreHorizontal className="h-4 w-4" />
                    </button>
                </div>
            )}
            {showFullPicker && (
                <div className={`absolute bottom-8 z-40 shadow-2xl rounded-xl overflow-hidden border border-zinc-700 bg-zinc-900 ${
                    msg.is_me ? 'right-0' : 'left-0'
                }`}>
                    <EmojiPicker
                        onEmojiClick={(data) => { onReact(msg.id, data.emoji); setShowFullPicker(false); }}
                        theme={Theme.DARK}
                        lazyLoadEmojis={true}
                        skinTonesDisabled={true}
                        previewConfig={{ showPreview: false }}
                        width={300}
                        height={380}
                    />
                </div>
            )}
        </div>
    );
}

// Replaces the old right-click context menu (Edit/Pin/Delete) — desktop right-click is
// now left as the browser's own normal menu, per explicit request; this "..." button is
// the real trigger instead, matching the reaction/reply buttons right next to it. Opens
// upward or downward depending on which has more room, right-edge aligned to its own
// button (not the message bubble), same measured-anchor pattern as ReactionButton above.
function MessageActionsMenu({
    msg,
    canEdit,
    onEdit,
    onPin,
    onDelete,
}: {
    msg: Message;
    canEdit: boolean;
    onEdit: () => void;
    onPin: () => void;
    onDelete: () => void;
}) {
    const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [openUpward, setOpenUpward] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleToggle = () => {
        if (!isOpen && buttonRef.current) {
            const rect = buttonRef.current.getBoundingClientRect();
            setOpenUpward(window.innerHeight - rect.bottom < rect.top);
        }
        setIsOpen(prev => !prev);
    };

    return (
        <div className="relative" ref={containerRef}>
            <button
                ref={buttonRef}
                type="button"
                onClick={handleToggle}
                className="p-1 rounded-full text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-all focus:outline-none"
                title="More"
            >
                <MoreHorizontal className="h-4 w-4" />
            </button>
            {isOpen && (
                <div className={`absolute right-0 ${openUpward ? 'bottom-full mb-1' : 'top-full mt-1'} z-30 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl py-1 min-w-[160px] animate-in fade-in zoom-in-95 duration-100`}>
                    {canEdit && (
                        <button
                            onClick={() => { onEdit(); setIsOpen(false); }}
                            className="w-full px-4 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-800 flex items-center gap-2.5 transition-colors"
                        >
                            <Edit2 className="h-3.5 w-3.5" />
                            {t('editMessage')}
                        </button>
                    )}
                    <button
                        onClick={() => { onPin(); setIsOpen(false); }}
                        className="w-full px-4 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-800 flex items-center gap-2.5 transition-colors"
                    >
                        {msg.is_pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                        {msg.is_pinned ? t('unpinMessage') : t('pinMessage')}
                    </button>
                    <button
                        onClick={() => { onDelete(); setIsOpen(false); }}
                        className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-zinc-800 flex items-center gap-2.5 transition-colors"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t('deleteMessage')}
                    </button>
                </div>
            )}
        </div>
    );
}

function MessagesContent() {
    const { user, login } = useAuth();
    const router = useRouter();
    const { markMessagesRead, setChatFullscreen, sendSocketMessage, subscribeToConversationEvents } = useNotifications();
    const searchParams = useSearchParams();
    const initialChatId = searchParams.get('chatId');
    const { t, language } = useTranslation();
    const toast = useToast();
    const confirm = useConfirm();
    const isMobile = useIsMobile();

    // Pushes the composer up above the real on-screen keyboard on mobile browsers —
    // `visualViewport` is the only cross-browser signal for this (no DOM event exists
    // for "keyboard opened" the way RN's Keyboard API has one). Needs a real phone to
    // verify: browser devtools device emulation doesn't summon an actual on-screen
    // keyboard, so `visualViewport` never reports a height change there.
    const [mobileKeyboardInset, setMobileKeyboardInset] = useState(0);
    useEffect(() => {
        if (typeof window === 'undefined' || !window.visualViewport) return;
        const vv = window.visualViewport;
        const handleViewportResize = () => {
            setMobileKeyboardInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
        };
        vv.addEventListener('resize', handleViewportResize);
        vv.addEventListener('scroll', handleViewportResize);
        handleViewportResize();
        return () => {
            vv.removeEventListener('resize', handleViewportResize);
            vv.removeEventListener('scroll', handleViewportResize);
        };
    }, []);

    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [conversationSearchQuery, setConversationSearchQuery] = useState('');
    const [inboxTab, setInboxTab] = useState<'all' | 'requests'>('all');
    const [selectedChatId, setSelectedChatId] = useState<number | null>(initialChatId ? parseInt(initialChatId) : null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [hasMoreMessages, setHasMoreMessages] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [pinnedMessages, setPinnedMessages] = useState<Message[]>([]);
    const [activePinIndex, setActivePinIndex] = useState(0);
    const [inputText, setInputText] = useState('');
    const typingStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isTypingRef = useRef(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isMessagesLoading, setIsMessagesLoading] = useState(false);
    const [isNewChatOpen, setIsNewChatOpen] = useState(false);
    
    // Confirm Modal State
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [confirmConfig, setConfirmConfig] = useState({
        title: '',
        message: '',
        onConfirm: () => {},
        isDanger: false
    });
    
    // Do Not Disturb
    const [dndMode, setDndMode] = useState(user?.dnd_mode || false);
    
    // Details Drawer
    const [showDetails, setShowDetails] = useState(false);
    const [editingName, setEditingName] = useState('');
    const [isSavingDetails, setIsSavingDetails] = useState(false);
    const [groupAvatarFile, setGroupAvatarFile] = useState<File | null>(null);
    const [groupAvatarPreview, setGroupAvatarPreview] = useState<string | null>(null);

    // Add member inside group details
    const [addMemberQuery, setAddMemberQuery] = useState('');
    const [addMemberResults, setAddMemberResults] = useState<any[]>([]);
    const [isSearchingMembers, setIsSearchingMembers] = useState(false);

    // Media States in Message Composer
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [selectedGif, setSelectedGif] = useState<string | null>(null);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [showGifPicker, setShowGifPicker] = useState(false);
    const [isSending, setIsSending] = useState(false);

    // Replying
    const [replyingTo, setReplyingTo] = useState<Message | null>(null);

    // Search in conversation
    const [searchMessagesQuery, setSearchMessagesQuery] = useState('');
    const [searchResults, setSearchResults] = useState<Message[]>([]);

    const [editingMessage, setEditingMessage] = useState<Message | null>(null);

    // Mobile long-press message action sheet (touch equivalent of hover-reveal + right-click menu)
    const [mobileActionMsg, setMobileActionMsg] = useState<Message | null>(null);
    // True for the duration of the exit animation only — the sheet stays mounted (see
    // `mobileActionMsg || isClosingSheet` below) until `onAnimationEnd` actually clears
    // mobileActionMsg, since React would otherwise unmount it the instant state changes,
    // never letting the CSS exit animation play at all.
    const [isClosingSheet, setIsClosingSheet] = useState(false);
    const closeActionSheet = () => setIsClosingSheet(true);
    const [mobileReactionTargetId, setMobileReactionTargetId] = useState<number | null>(null);
    const longPressTimer = useRef<NodeJS.Timeout | null>(null);

    // Pin banner long-press-to-unpin (mobile) — desktop uses a hover-reveal unpin button instead
    const pinLongPressTimer = useRef<NodeJS.Timeout | null>(null);
    const pinLongPressFiredRef = useRef(false);

    const scrollToMessage = (msgId: number) => {
        const element = document.getElementById(`msg-${msgId}`);
        if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            element.classList.add('bg-emerald-500/10', 'border-emerald-500/20', 'scale-[1.01]');
            setTimeout(() => {
                element.classList.remove('bg-emerald-500/10', 'border-emerald-500/20', 'scale-[1.01]');
            }, 1200);
        }
    };

    // Renders `text` with the (case-insensitive) matched part of `query` in white/bold,
    // for the in-conversation search results list.
    const highlightMatch = (text: string, query: string) => {
        if (!query.trim()) return text;
        const idx = text.toLowerCase().indexOf(query.toLowerCase());
        if (idx === -1) return text;
        return (
            <>
                {text.slice(0, idx)}
                <span className="text-white font-semibold">{text.slice(idx, idx + query.length)}</span>
                {text.slice(idx + query.length)}
            </>
        );
    };

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const gifButtonRef = useRef<HTMLButtonElement>(null);
    const gifPopoverRef = useRef<HTMLDivElement>(null);
    const emojiButtonRef = useRef<HTMLButtonElement>(null);
    const emojiPopoverRef = useRef<HTMLDivElement>(null);
    const composerInputRef = useRef<HTMLInputElement>(null);
    const groupAvatarInputRef = useRef<HTMLInputElement>(null);
    const lastMessageIdRef = useRef<number | null>(null);
    const prevLastIdRef = useRef<number | null>(null);

    // Fetch Conversations
    const fetchConversations = async () => {
        try {
            const res = await api.get('/conversations/');
            setConversations(res.data);
        } catch (error) {
            console.error("Failed to fetch conversations:", error);
        } finally {
            setIsLoading(false);
        }
    };

    // Locks the document body itself so it can never scroll — without this, a touch-drag
    // starting over a non-scrolling element (the header, composer, pinned banner) has no
    // scroll container to consume it, so it falls through to the browser's own viewport,
    // which mobile Safari/Chrome interpret as a page scroll and react to by animating
    // their address bar, dragging this "fixed" chrome along with it. The conversation
    // list and message list keep scrolling normally since they're independent overflow
    // containers positioned inside this now-fixed body, unaffected by the lock.
    useEffect(() => {
        const scrollY = window.scrollY;
        const original = {
            position: document.body.style.position,
            top: document.body.style.top,
            width: document.body.style.width,
            overflow: document.body.style.overflow,
        };
        document.body.style.position = 'fixed';
        document.body.style.top = `-${scrollY}px`;
        document.body.style.width = '100%';
        document.body.style.overflow = 'hidden';

        return () => {
            document.body.style.position = original.position;
            document.body.style.top = original.top;
            document.body.style.width = original.width;
            document.body.style.overflow = original.overflow;
            window.scrollTo(0, scrollY);
        };
    }, []);

    useEffect(() => {
        if (user) {
            fetchConversations();
            markMessagesRead();
            setDndMode(user.dnd_mode || false);
        }
    }, [user, markMessagesRead]);

    // On mobile, an open chat thread takes over the whole screen — hide the global
    // Navbar/MobileTabBar (the in-chat header already provides its own back button).
    useEffect(() => {
        setChatFullscreen(isMobile && !!selectedChatId);
        return () => setChatFullscreen(false);
    }, [isMobile, selectedChatId, setChatFullscreen]);

    // Pinned messages banner — fetched separately from the scrolled/paginated message
    // list so a pinned message stays visible even if it's older than what's loaded.
    const fetchPinnedMessages = async () => {
        if (!selectedChatId) return;
        try {
            const res = await api.get(`/messages/?conversation_id=${selectedChatId}&pinned=true`);
            setPinnedMessages(res.data.results);
            setActivePinIndex(0);
        } catch (error) {
            console.error("Failed to fetch pinned messages:", error);
        }
    };

    useEffect(() => {
        if (!selectedChatId) {
            setPinnedMessages([]);
            return;
        }
        fetchPinnedMessages();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedChatId]);

    // Fetch Messages when chat is selected (initial page load only now — live updates
    // arrive via the shared WebSocket, see the join/leave + event-subscription effect
    // below, which replaced this effect's old 3-second polling loop entirely).
    useEffect(() => {
        if (!selectedChatId) return;

        lastMessageIdRef.current = null;
        prevLastIdRef.current = null;

        const fetchInitial = async () => {
            setIsMessagesLoading(true);
            try {
                const res = await api.get(`/messages/?conversation_id=${selectedChatId}`);
                const results: Message[] = res.data.results;
                setMessages(results);
                setHasMoreMessages(res.data.has_more);
                lastMessageIdRef.current = results.length > 0 ? results[results.length - 1].id : null;
            } catch (error) {
                console.error("Failed to fetch messages:", error);
            } finally {
                setIsMessagesLoading(false);
            }
        };

        fetchInitial();
    }, [selectedChatId]);

    // Realtime: join this conversation's live-event room for as long as it's the open
    // thread (leave on close/switch), and apply every message.*/typing event the shared
    // socket (NotificationContext) routes to us — this is what replaced the old 3s poll.
    // `conversation.updated` (the inbox-list nudge) is handled unconditionally below,
    // regardless of which thread is currently open.
    const [typingUsername, setTypingUsername] = useState<string | null>(null);
    const typingClearTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!selectedChatId) return;
        sendSocketMessage({ action: 'join_conversation', conversation_id: selectedChatId });
        return () => {
            sendSocketMessage({ action: 'leave_conversation', conversation_id: selectedChatId });
        };
    }, [selectedChatId, sendSocketMessage]);

    useEffect(() => {
        const unsubscribe = subscribeToConversationEvents((event) => {
            if (event.type === 'conversation.updated') {
                // Simple, consistent with how every other mutation in this file already
                // refreshes the inbox (toggle-mute/add-members/leave/etc. all just
                // refetch) — not incremental patching, but a real improvement over the
                // previous "never updates until you renavigate" behavior.
                fetchConversations();
                return;
            }

            if (event.conversation_id !== selectedChatId) return;

            switch (event.type) {
                case 'message.new': {
                    const incoming = event.message as Message;
                    setMessages(prev => (prev.some(m => m.id === incoming.id) ? prev : [...prev, incoming]));
                    lastMessageIdRef.current = incoming.id;
                    // Mirrors the old poll's side effect: viewing this thread while a new
                    // message arrives marks it read immediately, live, for the sender too
                    // (see backend's mark-read action + message.read broadcast).
                    if (!incoming.is_me) {
                        api.post(`/conversations/${selectedChatId}/mark-read/`).catch(() => {});
                    }
                    break;
                }
                case 'message.edited':
                case 'message.reaction': {
                    const updated = event.message as Message;
                    setMessages(prev => prev.map(m => (m.id === updated.id ? updated : m)));
                    break;
                }
                case 'message.deleted': {
                    const deletedId = event.message_id as number;
                    setMessages(prev => prev.map(m => (
                        m.id === deletedId
                            ? { ...m, is_deleted: true, content: 'This message was deleted', image: null, gif_url: null, shared_post_details: null, shared_review_details: null, shared_news_details: null }
                            : m
                    )));
                    break;
                }
                case 'message.pinned':
                case 'message.unpinned': {
                    const updated = event.message as Message;
                    setMessages(prev => prev.map(m => (m.id === updated.id ? updated : m)));
                    fetchPinnedMessages();
                    break;
                }
                case 'message.read': {
                    const readIds = event.message_ids as number[];
                    setMessages(prev => prev.map(m => (readIds.includes(m.id) ? { ...m, is_read: true } : m)));
                    break;
                }
                case 'typing': {
                    const typingUserId = event.user_id as number;
                    const isTyping = event.is_typing as boolean;
                    if (!isTyping) {
                        setTypingUsername(null);
                        break;
                    }
                    const typingMember = activeChat?.memberships?.find(m => m.user.id === typingUserId);
                    setTypingUsername(typingMember?.user.username ?? null);
                    if (typingClearTimeoutRef.current) clearTimeout(typingClearTimeoutRef.current);
                    // Self-clearing safety net — if the other client's own "stopped typing"
                    // ping is ever lost (tab closed mid-type, dropped connection), this
                    // still clears the indicator instead of leaving it stuck forever.
                    typingClearTimeoutRef.current = setTimeout(() => setTypingUsername(null), 5000);
                    break;
                }
                default:
                    break;
            }
        });
        return unsubscribe;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedChatId, subscribeToConversationEvents]);

    useEffect(() => {
        setTypingUsername(null);
    }, [selectedChatId]);

    // Debounced typing broadcast: one `true` ping as soon as the user starts typing (not
    // one per keystroke), then a `false` ping after 3s of inactivity — standard pattern,
    // same idea the mobile port's own composer will use.
    const handleInputChange = (value: string) => {
        setInputText(value);
        if (!selectedChatId) return;

        if (!isTypingRef.current) {
            isTypingRef.current = true;
            sendSocketMessage({ action: 'typing', conversation_id: selectedChatId, is_typing: true });
        }
        if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);
        typingStopTimeoutRef.current = setTimeout(() => {
            isTypingRef.current = false;
            sendSocketMessage({ action: 'typing', conversation_id: selectedChatId, is_typing: false });
        }, 3000);
    };

    const loadEarlierMessages = async () => {
        if (!selectedChatId || messages.length === 0 || isLoadingMore) return;
        setIsLoadingMore(true);
        try {
            const oldestId = messages[0].id;
            const res = await api.get(`/messages/?conversation_id=${selectedChatId}&before_id=${oldestId}`);
            const older: Message[] = res.data.results;
            setMessages(prev => [...older, ...prev]);
            setHasMoreMessages(res.data.has_more);
        } catch (error) {
            console.error("Failed to load earlier messages:", error);
        } finally {
            setIsLoadingMore(false);
        }
    };

    // Scroll to bottom only when a message was appended (send/poll) — not when older
    // messages are prepended via "Load earlier", which would otherwise jump the user
    // back down to the bottom right after they asked to see older history.
    useEffect(() => {
        const newLastId = messages.length > 0 ? messages[messages.length - 1].id : null;
        if (newLastId !== prevLastIdRef.current) {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
        prevLastIdRef.current = newLastId;
    }, [messages]);

    // Search users to add inside group
    useEffect(() => {
        const delayDebounceFn = setTimeout(async () => {
            if (addMemberQuery.trim()) {
                setIsSearchingMembers(true);
                try {
                    const res = await api.get(`/users/?search=${addMemberQuery}`);
                    setAddMemberResults(res.data.results || res.data);
                } catch (error) {
                    console.error("Failed to search members:", error);
                } finally {
                    setIsSearchingMembers(false);
                }
            } else {
                setAddMemberResults([]);
            }
        }, 500);

        return () => clearTimeout(delayDebounceFn);
    }, [addMemberQuery]);

    // Search messages within the conversation — hits the backend so it covers the
    // whole history, not just whatever page of messages is currently loaded client-side.
    useEffect(() => {
        if (!selectedChatId) return;
        const delayDebounceFn = setTimeout(async () => {
            if (searchMessagesQuery.trim()) {
                try {
                    const res = await api.get(`/messages/?conversation_id=${selectedChatId}&search=${encodeURIComponent(searchMessagesQuery)}`);
                    setSearchResults(res.data.results);
                } catch (error) {
                    console.error("Failed to search messages:", error);
                }
            } else {
                setSearchResults([]);
            }
        }, 400);

        return () => clearTimeout(delayDebounceFn);
    }, [searchMessagesQuery, selectedChatId]);

    // DND Toggle
    const handleToggleDnd = async () => {
        try {
            const newDnd = !dndMode;
            setDndMode(newDnd);
            const res = await api.patch('/users/me/', { dnd_mode: newDnd });
            // Update auth context user
            if (user) {
                user.dnd_mode = res.data.dnd_mode;
            }
        } catch (error) {
            console.error("Failed to toggle DND:", error);
            setDndMode(!dndMode);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 10 * 1024 * 1024) {
            toast.error("File size must be less than 10MB");
            return;
        }

        setSelectedGif(null);
        setShowGifPicker(false);
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    const handleGifSelect = (url: string) => {
        setSelectedFile(null);
        setPreviewUrl(null);
        if (fileInputRef.current) fileInputRef.current.value = '';

        setSelectedGif(url);
        setShowGifPicker(false);
    };

    const clearMedia = () => {
        setSelectedFile(null);
        setPreviewUrl(null);
        setSelectedGif(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const onEmojiClick = (emojiData: EmojiClickData) => {
        setInputText((prev) => prev + emojiData.emoji);
        setShowEmojiPicker(false);
    };

    // Desktop emoji/GIF popovers close on any outside click, not only via the GIF
    // popover's own X (which the emoji one didn't even have) — same convention as
    // ReactionButton's own picker just above.
    //
    // This also fires (mousedown, before the GIF/emoji button's own onClick even runs
    // on click) on mobile, where these two toggle buttons are shared between both modes
    // — clicking GIF while emoji was open counted as an "outside click" on emoji's own
    // popover/button and closed it right there, a render ahead of the GIF button's own
    // onClick (which already closes emoji itself and opens GIF, just a tick later) — so
    // the net result was both closing, with a second click actually needed to open GIF.
    // Excluding each toggle button from the OTHER one's outside-click check leaves that
    // switch to the buttons' own onClick handlers, where it already works correctly.
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                showEmojiPicker &&
                !emojiPopoverRef.current?.contains(target) &&
                !emojiButtonRef.current?.contains(target) &&
                !gifButtonRef.current?.contains(target)
            ) {
                setShowEmojiPicker(false);
            }
            if (
                showGifPicker &&
                !gifPopoverRef.current?.contains(target) &&
                !gifButtonRef.current?.contains(target) &&
                !emojiButtonRef.current?.contains(target)
            ) {
                setShowGifPicker(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showEmojiPicker, showGifPicker]);

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();

        if (editingMessage) {
            if (!inputText.trim() || isSending) return;
            setIsSending(true);
            try {
                await handleEditMessage(editingMessage.id, inputText.trim());
            } finally {
                setIsSending(false);
            }
            return;
        }

        const hasText = inputText.trim().length > 0;
        const hasMedia = !!selectedFile || !!selectedGif;
        if ((!hasText && !hasMedia) || !selectedChatId || isSending) return;

        setIsSending(true);
        try {
            const formData = new FormData();
            formData.append('conversation', selectedChatId.toString());
            formData.append('content', inputText);
            if (selectedFile) {
                formData.append('image', selectedFile);
            }
            if (selectedGif) {
                formData.append('gif_url', selectedGif);
            }
            if (replyingTo) {
                formData.append('reply_to', replyingTo.id.toString());
            }

            const res = await api.post('/messages/', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            setMessages(prev => (prev.some(m => m.id === res.data.id) ? prev : [...prev, res.data]));
            lastMessageIdRef.current = res.data.id;
            setInputText('');
            clearMedia();
            setReplyingTo(null);

            // Stop announcing "typing" the instant the message actually sends, instead of
            // waiting out the 3s inactivity timeout.
            if (typingStopTimeoutRef.current) clearTimeout(typingStopTimeoutRef.current);
            if (isTypingRef.current) {
                isTypingRef.current = false;
                sendSocketMessage({ action: 'typing', conversation_id: selectedChatId, is_typing: false });
            }

            // Refresh conversations to update last message
            fetchConversations();
        } catch (error) {
            console.error("Failed to send message:", error);
            toast.error("Failed to send message.");
        } finally {
            setIsSending(false);
        }
    };

    const handleMessageReact = async (messageId: number, emoji: string) => {
        try {
            const res = await api.post(`/messages/${messageId}/react/`, { emoji });
            const updatedMsg = res.data.message;
            setMessages(prev => prev.map(m => m.id === messageId ? { ...m, reactions: updatedMsg.reactions } : m));
        } catch (error) {
            console.error("Failed to toggle reaction:", error);
        }
    };

    const handleChatStarted = (newConversation: Conversation) => {
        const exists = conversations.find(c => c.id === newConversation.id);
        if (!exists) {
            setConversations([newConversation, ...conversations]);
        }
        setSelectedChatId(newConversation.id);
        setShowDetails(false);
    };

    const handleChatClick = (chatId: number) => {
        setSelectedChatId(chatId);
        setShowDetails(false);
        setConversations(prev => prev.map(c =>
            c.id === chatId ? { ...c, unread_count: 0 } : c
        ));
    };

    // Mute/Unmute Chat Settings
    const activeChat = conversations.find(c => c.id === selectedChatId);
    const myMembership = activeChat?.memberships?.find(m => m.user.id === user?.id);
    const isMuted = myMembership?.is_muted || false;
    const isAdmin = myMembership?.is_admin || false;

    const handleToggleMute = async () => {
        if (!selectedChatId) return;
        try {
            const res = await api.post(`/conversations/${selectedChatId}/toggle-mute/`);
            // Update local state
            setConversations(prev => prev.map(c => {
                if (c.id === selectedChatId && c.memberships) {
                    return {
                        ...c,
                        memberships: c.memberships.map(m => m.user.id === user?.id ? { ...m, is_muted: res.data.is_muted } : m)
                    };
                }
                return c;
            }));
        } catch (error) {
            console.error("Failed to toggle mute:", error);
        }
    };

    // Group Admin Settings Actions
    const handleAddMember = async (username: string) => {
        if (!selectedChatId) return;
        try {
            await api.post(`/conversations/${selectedChatId}/add-members/`, { usernames: [username] });
            setAddMemberQuery('');
            setAddMemberResults([]);
            // Refresh conversation data
            fetchConversations();
            toast.success(`Added ${username} successfully.`);
        } catch (error) {
            console.error("Failed to add member:", error);
            toast.error("Failed to add member.");
        }
    };

    const handleRemoveMember = async (username: string) => {
        if (!selectedChatId) return;
        setConfirmConfig({
            title: t('removeMember'),
            message: t('removeMemberDesc').replace('{username}', username),
            isDanger: true,
            onConfirm: async () => {
                try {
                    await api.post(`/conversations/${selectedChatId}/remove-member/`, { username });
                    fetchConversations();
                } catch (error) {
                    console.error("Failed to remove member:", error);
                }
            }
        });
        setIsConfirmOpen(true);
    };

    const handleMakeAdmin = async (username: string) => {
        if (!selectedChatId) return;
        setConfirmConfig({
            title: t('promoteToAdmin'),
            message: t('promoteToAdminDesc').replace('{username}', username),
            isDanger: false,
            onConfirm: async () => {
                try {
                    await api.post(`/conversations/${selectedChatId}/make-admin/`, { username });
                    fetchConversations();
                } catch (error) {
                    console.error("Failed to make admin:", error);
                }
            }
        });
        setIsConfirmOpen(true);
    };

    const handleLeaveGroup = async () => {
        if (!selectedChatId) return;
        setConfirmConfig({
            title: t('leaveGroup'),
            message: t('areYouSureLeaveGroup'),
            isDanger: true,
            onConfirm: async () => {
                try {
                    await api.post(`/conversations/${selectedChatId}/leave/`);
                    setSelectedChatId(null);
                    setShowDetails(false);
                    fetchConversations();
                } catch (error) {
                    console.error("Failed to leave group:", error);
                }
            }
        });
        setIsConfirmOpen(true);
    };

    const handleGroupDetailsSave = async () => {
        if (!selectedChatId) return;
        setIsSavingDetails(true);
        try {
            const formData = new FormData();
            if (editingName.trim()) {
                formData.append('name', editingName);
            }
            if (groupAvatarFile) {
                formData.append('avatar', groupAvatarFile);
            }

            const res = await api.patch(`/conversations/${selectedChatId}/update-group-details/`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            // Update conversation in lists
            setConversations(prev => prev.map(c => c.id === selectedChatId ? { ...c, name: res.data.name, avatar: res.data.avatar } : c));
            setGroupAvatarFile(null);
            setGroupAvatarPreview(null);
            toast.success("Group details updated successfully.");
        } catch (error) {
            console.error("Failed to update group details:", error);
            toast.error("Failed to update group.");
        } finally {
            setIsSavingDetails(false);
        }
    };

    const handleGroupAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setGroupAvatarFile(file);
        setGroupAvatarPreview(URL.createObjectURL(file));
    };

    const handleSearchMessages = (query: string) => {
        setSearchMessagesQuery(query);
    };

    // Jump to a message (e.g. a search result) that may be outside the currently-loaded
    // page — fetches a window around it first if it isn't already rendered, WhatsApp-style.
    const jumpToMessage = async (messageId: number) => {
        if (document.getElementById(`msg-${messageId}`)) {
            scrollToMessage(messageId);
            return;
        }
        if (!selectedChatId) return;
        try {
            const res = await api.get(`/messages/?conversation_id=${selectedChatId}&around_id=${messageId}`);
            const windowMessages: Message[] = res.data.results;
            setMessages(windowMessages);
            setHasMoreMessages(res.data.has_more);
            const newLastId = windowMessages.length > 0 ? windowMessages[windowMessages.length - 1].id : null;
            lastMessageIdRef.current = newLastId;
            prevLastIdRef.current = newLastId; // suppress the scroll-to-bottom effect for this replace
            requestAnimationFrame(() => scrollToMessage(messageId));
        } catch (error) {
            console.error("Failed to jump to message:", error);
        }
    };

    // Block user (individual chats)
    const handleBlockUser = async () => {
        if (!selectedChatId) return;
        if (!(await confirm({ message: 'Are you sure you want to block this user? You will no longer receive messages from them.', confirmText: 'Block', isDanger: true }))) return;
        try {
            await api.post(`/conversations/${selectedChatId}/block-user/`);
            setSelectedChatId(null);
            setShowDetails(false);
            fetchConversations();
        } catch (error) {
            console.error('Failed to block user:', error);
            toast.error('Failed to block user.');
        }
    };

    // Report conversation
    const handleReportConversation = async () => {
        if (!selectedChatId) return;
        const reason = window.prompt('Please describe why you are reporting this conversation:');
        if (!reason) return;
        try {
            await api.post(`/conversations/${selectedChatId}/report/`, { reason });
            toast.success('Report submitted. Thank you.');
        } catch (error) {
            console.error('Failed to report conversation:', error);
            toast.error('Failed to submit report.');
        }
    };

    // Delete conversation
    const handleDeleteConversation = async () => {
        if (!selectedChatId) return;
        if (!(await confirm({ message: 'Are you sure you want to delete this conversation? This action cannot be undone.', confirmText: 'Delete', isDanger: true }))) return;
        try {
            await api.delete(`/conversations/${selectedChatId}/`);
            setSelectedChatId(null);
            setShowDetails(false);
            fetchConversations();
        } catch (error) {
            console.error('Failed to delete conversation:', error);
            toast.error('Failed to delete conversation.');
        }
    };

    // Pin/Unpin message
    const handlePinMessage = async (messageId: number) => {
        try {
            const res = await api.post(`/messages/${messageId}/pin/`);
            const evictedId: number | null = res.data.evicted_message_id;
            setMessages(prev => prev.map(m => {
                if (m.id === messageId) return { ...m, is_pinned: res.data.is_pinned };
                if (evictedId && m.id === evictedId) return { ...m, is_pinned: false };
                return m;
            }));
            fetchPinnedMessages();
        } catch (error) {
            console.error('Failed to pin message:', error);
        }
    };

    // Edit message
    const handleEditMessage = async (messageId: number, newContent: string) => {
        try {
            const res = await api.patch(`/messages/${messageId}/`, { content: newContent });
            setMessages(prev => prev.map(m => m.id === messageId ? { ...m, content: res.data.content, is_edited: true } : m));
            setEditingMessage(null);
            setInputText('');
        } catch (error) {
            console.error('Failed to edit message:', error);
            toast.error('Failed to edit message. You can only edit messages within 15 minutes.');
        }
    };

    // Delete message
    const handleDeleteMessage = async (messageId: number) => {
        if (!(await confirm({ message: 'Delete this message?', confirmText: 'Delete', isDanger: true }))) return;
        try {
            await api.delete(`/messages/${messageId}/`);
            setMessages(prev => prev.map(m => m.id === messageId ? { ...m, is_deleted: true, content: '' } : m));
        } catch (error) {
            console.error('Failed to delete message:', error);
            toast.error('Failed to delete message.');
        }
    };

    // Group invitation handlers
    const handleAcceptInvite = async () => {
        if (!selectedChatId) return;
        try {
            await api.post(`/conversations/${selectedChatId}/accept-invite/`);
            fetchConversations();
        } catch (error) {
            console.error('Failed to accept invite:', error);
            toast.error('Failed to accept invitation.');
        }
    };

    const handleDeclineInvite = async () => {
        if (!selectedChatId) return;
        try {
            await api.post(`/conversations/${selectedChatId}/decline-invite/`);
            setSelectedChatId(null);
            fetchConversations();
        } catch (error) {
            console.error('Failed to decline invite:', error);
            toast.error('Failed to decline invitation.');
        }
    };

    const handleBlockGroup = async () => {
        if (!selectedChatId) return;
        if (!(await confirm({ message: 'Block this group? You will no longer receive invitations from it.', confirmText: 'Block', isDanger: true }))) return;
        try {
            await api.post(`/conversations/${selectedChatId}/block-group/`);
            setSelectedChatId(null);
            fetchConversations();
        } catch (error) {
            console.error('Failed to block group:', error);
        }
    };

    // Long-press handlers (mobile touch equivalent of the hover-reveal row below)
    const handleMessageTouchStart = (msg: Message) => {
        if (msg.is_deleted) return;
        longPressTimer.current = setTimeout(() => {
            setIsClosingSheet(false);
            setMobileActionMsg(msg);
        }, 500);
    };
    const cancelLongPress = () => {
        if (longPressTimer.current) {
            clearTimeout(longPressTimer.current);
            longPressTimer.current = null;
        }
    };

    // Pin banner: tap cycles through pins, long-press (mobile) unpins the shown one
    const handlePinTouchStart = (messageId: number) => {
        pinLongPressFiredRef.current = false;
        pinLongPressTimer.current = setTimeout(() => {
            pinLongPressFiredRef.current = true;
            handlePinMessage(messageId);
        }, 500);
    };
    const cancelPinLongPress = () => {
        if (pinLongPressTimer.current) {
            clearTimeout(pinLongPressTimer.current);
            pinLongPressTimer.current = null;
        }
    };
    const handlePinBannerClick = () => {
        if (pinLongPressFiredRef.current) {
            pinLongPressFiredRef.current = false;
            return;
        }
        // Jump to the currently-shown pin, then advance so the next tap shows the next one.
        jumpToMessage(pinnedMessages[activePinIndex].id);
        setShowDetails(false);
        setActivePinIndex(prev => (prev + 1) % pinnedMessages.length);
    };

    const canEditMessage = (msg: Message) => {
        const fifteenMinutes = 15 * 60 * 1000;
        return msg.is_me && !msg.is_deleted && (Date.now() - new Date(msg.created_at).getTime()) < fifteenMinutes;
    };

    // Chat rendering metadata helpers
    const getChatName = (chat: Conversation) => {
        if (chat.is_group) return chat.name || "Group Chat";
        if (chat.other_user?.is_blocked) {
            return `${chat.other_user?.real_name || chat.other_user?.username} (Blocked)`;
        }
        if (chat.other_user?.has_blocked_me) {
            return "Gamer";
        }
        return chat.other_user?.real_name || chat.other_user?.username || "Gamer Chat";
    };

    const getChatAvatar = (chat: Conversation) => {
        if (chat.is_group) {
            return chat.avatar || "https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?q=80&w=100&auto=format&fit=crop";
        }
        if (chat.other_user?.is_blocked || chat.other_user?.has_blocked_me) {
            return "https://ui-avatars.com/api/?name=%3F&background=3f3f46&color=a1a1aa";
        }
        return getImageUrl(chat.other_user?.avatar, chat.other_user?.username);
    };

    // 1:1 message requests only — group invites keep their existing inline badge/flow, this tab
    // is specifically for the new Area 3 "stranger DM'd you" case so it doesn't get lost in the
    // regular list.
    const pendingRequestConversations = conversations.filter(chat => !chat.is_group && chat.is_pending_invite);

    // Filters the conversation list by participant display name/username — this is a
    // client-side filter over the already-loaded conversation list, not a message search.
    const filteredConversations = (inboxTab === 'requests' ? pendingRequestConversations : conversations).filter(chat => {
        if (!conversationSearchQuery.trim()) return true;
        const query = conversationSearchQuery.toLowerCase();
        return getChatName(chat).toLowerCase().includes(query) ||
            (chat.other_user?.username?.toLowerCase().includes(query) ?? false);
    });

    return (
        <div className="h-dvh bg-zinc-950 text-white font-sans selection:bg-emerald-500/30 flex flex-col overflow-hidden">
            {!(isMobile && selectedChatId) && <Navbar />}

            <NewChatModal
                isOpen={isNewChatOpen}
                onClose={() => setIsNewChatOpen(false)}
                onChatStarted={handleChatStarted}
            />

            <div className="flex-1 flex overflow-hidden min-h-0">
                {/* Sidebar - Conversation List */}
                <div className={`w-full lg:w-1/3 xl:w-1/4 border-r border-zinc-800 flex flex-col bg-zinc-950 ${selectedChatId ? 'hidden lg:flex' : 'flex'}`}>

                    {/* Sidebar Header — no border-b: the mobile app's own conversation list
                        header has no divider between the title and the search box below it. */}
                    <div className="p-4 flex items-center justify-between sticky top-0 bg-zinc-950 z-10">
                        <h1 className="text-xl font-bold flex items-center gap-2">
                            {t('messages')}
                        </h1>
                        <div className="flex items-center gap-1">
                            <button
                                onClick={handleToggleDnd}
                                className={`p-2 rounded-full hover:bg-zinc-900 transition-colors ${dndMode ? 'text-amber-500' : 'text-zinc-500 hover:text-zinc-300'}`}
                                title={dndMode ? t('dndDisabled') : t('dndEnabled')}
                            >
                                {dndMode ? <BellOff className="h-4.5 w-4.5" /> : <Bell className="h-4.5 w-4.5" />}
                            </button>
                            <button
                                onClick={() => setIsNewChatOpen(true)}
                                className="p-2 rounded-full hover:bg-zinc-900 transition-colors text-emerald-500"
                                title={t('newConversationGroup')}
                            >
                                <Plus className="h-5 w-5" />
                            </button>
                        </div>
                    </div>

                    {/* Search */}
                    <div className="p-4">
                        <div className="relative">
                            <input
                                type="text"
                                value={conversationSearchQuery}
                                onChange={(e) => setConversationSearchQuery(e.target.value)}
                                placeholder={t('searchMessagesPlaceholder')}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-full py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-zinc-700 focus:ring-1 focus:ring-zinc-700 transition-all"
                            />
                            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-zinc-500" />
                        </div>

                        {/* Message Requests tab — separates 1:1 DM requests from strangers/non-followed
                            users (Area 3) out of the main list so they don't get missed. */}
                        <div className="flex gap-2 mt-3">
                            {([
                                { key: 'all' as const, label: t('all') },
                                { key: 'requests' as const, label: t('messageRequest') },
                            ]).map((tab) => (
                                <button
                                    key={tab.key}
                                    onClick={() => setInboxTab(tab.key)}
                                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${inboxTab === tab.key
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-white'
                                        }`}
                                >
                                    {tab.label}
                                    {tab.key === 'requests' && pendingRequestConversations.length > 0 && (
                                        <span className={`text-[10px] font-bold rounded-full px-1.5 py-0.5 border ${inboxTab === tab.key
                                            ? 'bg-white/20 text-white border-white/30'
                                            : 'bg-zinc-700/50 text-zinc-400 border-zinc-600/50'
                                            }`}>
                                            {pendingRequestConversations.length}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Conversation List */}
                    <div className="flex-1 overflow-y-auto overscroll-contain scrollbar-thin-dark">
                        {conversations.length === 0 ? (
                            <div className="p-4 text-center text-zinc-500 text-sm">
                                {t('noConversationsYet')}
                            </div>
                        ) : filteredConversations.length === 0 ? (
                            <div className="p-4 text-center text-zinc-500 text-sm">
                                {t('noResultsFound')}
                            </div>
                        ) : (
                            filteredConversations.map((chat) => (
                                <button
                                    key={chat.id}
                                    onClick={() => handleChatClick(chat.id)}
                                    className={`w-full p-4 flex items-center gap-4 hover:bg-zinc-900/50 transition-colors border-b border-zinc-900/50 ${selectedChatId === chat.id ? 'bg-zinc-900' : ''}`}
                                >
                                    <div className="relative">
                                        <div className="h-12 w-12 rounded-full overflow-hidden bg-zinc-800 flex-shrink-0">
                                            <img
                                                src={getChatAvatar(chat)}
                                                alt={getChatName(chat)}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        {chat.is_group && (
                                            <div className="absolute -bottom-1 -right-1 bg-zinc-900 border border-zinc-800 text-[9px] px-1 rounded font-bold text-zinc-500">
                                                {t('groupBadge')}
                                            </div>
                                        )}
                                        {chat.is_pending_invite && (
                                            <div className="absolute -top-1 -right-1 bg-amber-500 border border-amber-600 text-[8px] px-1 rounded font-bold text-black">
                                                {t('inviteBadge')}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex-1 text-left min-w-0">
                                        <div className="flex justify-between items-baseline mb-1">
                                            <span className="font-bold truncate text-sm">{getChatName(chat)}</span>
                                            <span className="flex items-center gap-1 flex-shrink-0 ml-2">
                                                {chat.memberships?.find(m => m.user.id === user?.id)?.is_muted && (
                                                    <BellOff className="h-3 w-3 text-zinc-500" />
                                                )}
                                                <span className="text-xs text-zinc-500 whitespace-nowrap">
                                                    {chat.last_message ? new Date(chat.last_message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : ''}
                                                </span>
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <p className={`text-sm truncate ${chat.unread_count > 0 ? 'text-white font-medium' : 'text-zinc-500'}`}>
                                                {chat.last_message ? (
                                                    <>
                                                        {chat.last_message.sender_username === user?.username ? 'You: ' : `${chat.last_message.sender_username}: `}
                                                        {chat.last_message.content || 'Sent an attachment'}
                                                    </>
                                                ) : (
                                                    <span className="italic text-zinc-500">{t('noMessagesYet')}</span>
                                                )}
                                            </p>
                                            {chat.unread_count > 0 && (
                                                <span className="ml-2 h-5 w-5 flex items-center justify-center bg-emerald-500 text-black text-xs font-bold rounded-full">
                                                    {chat.unread_count}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </button>
                            ))
                        )}
                    </div>
                </div>

                {/* Chat Window */}
                <div className={`flex-1 flex bg-zinc-900/30 ${!selectedChatId ? 'hidden lg:flex' : 'flex'} overflow-hidden min-h-0`}>
                    {activeChat ? (
                        <>
                            {/* Inner flex layout for Chat panel + Details sidebar */}
                            <div className="flex-1 flex flex-col overflow-hidden relative min-h-0">
                                {/* Chat Header */}
                                <div className="sticky top-0 z-20 p-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/80 backdrop-blur-md">
                                    <div className="flex items-center gap-4 min-w-0">
                                        <button
                                            onClick={() => setSelectedChatId(null)}
                                            className="lg:hidden p-2 -ml-2 text-zinc-400 hover:text-white"
                                        >
                                            {BACK_ARROW}
                                        </button>
                                        {activeChat.is_group ? (
                                            <div className="flex items-center gap-4 min-w-0">
                                                <div className="relative">
                                                    <div className="h-10 w-10 rounded-full overflow-hidden bg-zinc-800 flex-shrink-0">
                                                        <img
                                                            src={getChatAvatar(activeChat)}
                                                            alt={getChatName(activeChat)}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    </div>
                                                </div>
                                                <div className="min-w-0">
                                                    <h2 className="font-bold text-sm truncate">{getChatName(activeChat)}</h2>
                                                    <p className="text-xs text-zinc-500 truncate">
                                                        {t('memberCount').replace('{count}', activeChat.participants.length.toString())}
                                                    </p>
                                                </div>
                                            </div>
                                        ) : (
                                            <Link 
                                                href={`/${activeChat.other_user?.username || ''}`}
                                                className="flex items-center gap-4 min-w-0 hover:opacity-85 transition-opacity"
                                            >
                                                <div className="relative">
                                                    <div className="h-10 w-10 rounded-full overflow-hidden bg-zinc-800 flex-shrink-0">
                                                        <img
                                                            src={getChatAvatar(activeChat)}
                                                            alt={getChatName(activeChat)}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    </div>
                                                </div>
                                                <div className="min-w-0">
                                                    <h2 className="font-bold text-sm truncate hover:underline">{getChatName(activeChat)}</h2>
                                                    <p className="text-xs text-zinc-500 truncate">
                                                        {formatHandle(activeChat.other_user?.username || '')}
                                                    </p>
                                                </div>
                                            </Link>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2 text-zinc-400">
                                        <button 
                                            onClick={() => {
                                                setShowDetails(!showDetails);
                                                setEditingName(activeChat.name || '');
                                            }}
                                            className={`p-2 rounded-full transition-colors ${showDetails ? 'bg-zinc-800 text-white' : 'hover:bg-zinc-800'}`}
                                            title="Chat Details & Customization"
                                        >
                                            <Info className="h-5 w-5" />
                                        </button>
                                    </div>
                                </div>

                                {/* Pinned Messages Banner */}
                                {pinnedMessages.length > 0 && (
                                    <div
                                        className="group/pin relative flex items-center gap-3 px-4 py-2 bg-zinc-900/80 border-b border-zinc-800 cursor-pointer"
                                        onClick={handlePinBannerClick}
                                        onTouchStart={() => handlePinTouchStart(pinnedMessages[activePinIndex].id)}
                                        onTouchEnd={cancelPinLongPress}
                                        onTouchMove={cancelPinLongPress}
                                    >
                                        {pinnedMessages.length > 1 && (
                                            <div className="flex flex-col gap-0.5 flex-shrink-0">
                                                {pinnedMessages.map((_, i) => (
                                                    <span
                                                        key={i}
                                                        className={`w-0.5 h-4 rounded-full transition-colors ${i === activePinIndex ? 'bg-emerald-500' : 'bg-zinc-700'}`}
                                                    />
                                                ))}
                                            </div>
                                        )}
                                        <Pin className="h-3.5 w-3.5 text-zinc-500 flex-shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-[10px] font-bold text-zinc-500">{t('pinnedMessage')}</p>
                                            <p className="text-xs text-zinc-300 truncate">
                                                {pinnedMessages[activePinIndex].content || (pinnedMessages[activePinIndex].image ? '📷 Photo' : pinnedMessages[activePinIndex].gif_url ? 'GIF' : 'Attachment')}
                                            </p>
                                        </div>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handlePinMessage(pinnedMessages[activePinIndex].id);
                                            }}
                                            className="hidden lg:flex opacity-0 group-hover/pin:opacity-100 p-1 rounded-full hover:bg-zinc-800 text-zinc-500 hover:text-white transition-all flex-shrink-0"
                                            title={t('unpinMessage')}
                                        >
                                            <PinOff className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                )}

                                {/* Messages Area */}
                                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4 scrollbar-thin-dark">
                                    {isMessagesLoading ? (
                                        <div className="flex justify-center py-4">
                                            <Loader2 className="h-6 w-6 text-emerald-500 animate-spin" />
                                        </div>
                                    ) : activeChat.is_pending_invite ? (
                                        /* Pending Invite View */
                                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                                            <div className="h-20 w-20 bg-amber-950/30 rounded-full flex items-center justify-center mb-4 border border-amber-900/40">
                                                <MailQuestion className="h-8 w-8 text-amber-500" />
                                            </div>
                                            <h3 className="text-lg font-bold text-white mb-2">{t('groupInvitation')}</h3>
                                            <p className="text-sm text-zinc-400 mb-6 max-w-xs">
                                                {t('youveBeenInvitedToJoin')} <span className="font-bold text-white">{getChatName(activeChat)}</span>{t('wouldYouLikeToAccept')}
                                            </p>
                                            <div className="flex items-center gap-3">
                                                <button
                                                    onClick={handleAcceptInvite}
                                                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full font-bold text-sm transition-all shadow-lg shadow-emerald-950/30"
                                                >
                                                    {t('accept')}
                                                </button>
                                                <button
                                                    onClick={handleDeclineInvite}
                                                    className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-full font-bold text-sm transition-all"
                                                >
                                                    {t('decline')}
                                                </button>
                                                <button
                                                    onClick={handleBlockGroup}
                                                    className="px-4 py-2.5 bg-red-950/30 hover:bg-red-950/50 border border-red-900/30 text-red-500 rounded-full font-bold text-sm transition-all"
                                                    title="Block this group"
                                                >
                                                    <Ban className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                        {hasMoreMessages && (
                                            <div className="flex justify-center pb-2">
                                                <button
                                                    onClick={loadEarlierMessages}
                                                    disabled={isLoadingMore}
                                                    className="px-4 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors disabled:opacity-50"
                                                >
                                                    {isLoadingMore ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('loadEarlierMessages')}
                                                </button>
                                            </div>
                                        )}
                                        {messages.map((msg) => (
                                            <div
                                                key={msg.id}
                                                id={`msg-${msg.id}`}
                                                className={`flex ${msg.is_me ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2 duration-150 group relative rounded-2xl transition-all duration-300`}
                                                onTouchStart={() => handleMessageTouchStart(msg)}
                                                onTouchEnd={cancelLongPress}
                                                onTouchMove={cancelLongPress}
                                            >
                                                {/* flex-row/-reverse is intentionally the OPPOSITE of `msg.is_me`'s own alignment:
                                                    the bubble must be the item closest to its own edge (right for is_me,
                                                    left otherwise), with the reply/react panel on the inner side — not the
                                                    other way around, which is what pushed the bubble away from the edge. */}
                                                <div className={`flex items-center gap-2 max-w-[75%] ${msg.is_me ? 'flex-row' : 'flex-row-reverse'}`}>

                                                    {!msg.is_deleted && (
                                                        <div className={`hidden lg:flex items-center gap-0.5 lg:opacity-0 lg:group-hover:opacity-100 transition-all duration-150 z-10 ${msg.is_me ? 'flex-row-reverse' : 'flex-row'}`}>
                                                            <ReactionButton msg={msg} onReact={handleMessageReact} />
                                                            <button
                                                                type="button"
                                                                onClick={() => { setReplyingTo(msg); setEditingMessage(null); }}
                                                                className="p-1 rounded-full text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
                                                                title="Reply to message"
                                                            >
                                                                <CornerUpLeft className="h-4 w-4" />
                                                            </button>
                                                            {msg.is_me && (
                                                                <MessageActionsMenu
                                                                    msg={msg}
                                                                    canEdit={canEditMessage(msg)}
                                                                    onEdit={() => {
                                                                        setEditingMessage(msg);
                                                                        setInputText(msg.content);
                                                                        setReplyingTo(null);
                                                                    }}
                                                                    onPin={() => handlePinMessage(msg.id)}
                                                                    onDelete={() => handleDeleteMessage(msg.id)}
                                                                />
                                                            )}
                                                        </div>
                                                    )}

                                                    <div className={`flex flex-col ${msg.is_me ? 'items-end' : 'items-start'}`}>
                                                        
                                                        {/* Sender name in groups */}
                                                        {activeChat.is_group && !msg.is_me && (
                                                            <span className="text-[10px] text-zinc-500 mb-1 pl-2">{formatHandle(msg.sender.username)}</span>
                                                        )}

                                                        {/* Pinned indicator */}
                                                        {msg.is_pinned && (
                                                            <div className="flex items-center gap-1 text-[9px] text-zinc-500 mb-0.5">
                                                                <Pin className="h-2.5 w-2.5" />
                                                                <span>{t('pinned')}</span>
                                                            </div>
                                                        )}

                                                        {msg.is_deleted ? (
                                                            <div className={`rounded-2xl px-4 py-2 ${msg.is_me
                                                                ? 'bg-zinc-800/50 rounded-tr-none'
                                                                : 'bg-zinc-800/50 rounded-tl-none'
                                                            }`}>
                                                                <p className="text-sm italic text-zinc-500">{t('thisMessageWasDeleted')}</p>
                                                            </div>
                                                        ) : (
                                                        <div className={`rounded-2xl px-4 py-2 ${msg.is_me
                                                            ? 'bg-emerald-600 text-white rounded-tr-none shadow-lg shadow-emerald-950/20'
                                                            : 'bg-zinc-800 text-zinc-200 rounded-tl-none'
                                                            }`}>

                                                            {/* Reply Quote Preview */}
                                                            {msg.reply_to_details && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => scrollToMessage(msg.reply_to_details!.id)}
                                                                    className={`w-full text-left mb-2 p-1.5 rounded-lg border-l-2 border-emerald-450 transition-colors flex flex-col gap-0.5 ${
                                                                        msg.is_me 
                                                                            ? 'bg-emerald-950/30 hover:bg-emerald-950/50 text-emerald-100' 
                                                                            : 'bg-zinc-900/60 hover:bg-zinc-900/80 text-zinc-300'
                                                                    }`}
                                                                >
                                                                    <span className={`text-[10px] font-bold ${msg.is_me ? 'text-emerald-250' : 'text-emerald-400'}`}>
                                                                        {formatHandle(msg.reply_to_details.sender_username)}
                                                                    </span>
                                                                    <span className="text-[11px] truncate opacity-90">
                                                                        {msg.reply_to_details.content || (msg.reply_to_details.image ? '📷 Photo' : msg.reply_to_details.gif_url ? 'GIF' : 'Attachment')}
                                                                    </span>
                                                                </button>
                                                            )}

                                                            {msg.content && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>}
                                                            
                                                            {/* Attachment renderer */}
                                                            <MessageAttachment msg={msg} />

                                                            <p className={`text-[9px] mt-1 text-right flex items-center justify-end gap-1 ${msg.is_me ? 'text-emerald-200' : 'text-zinc-500'}`}>
                                                                {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                                                                {msg.is_edited && <span className="italic">{t('editedLabel')}</span>}
                                                                {msg.is_me && (
                                                                    msg.is_read 
                                                                        ? <span title="Read"><CheckCheck className="h-3 w-3 text-emerald-300" /></span>
                                                                        : <span title="Sent"><Check className="h-3 w-3 opacity-70" /></span>
                                                                )}
                                                            </p>
                                                        </div>
                                                        )}

                                                        {/* Reactions Display */}
                                                        {msg.reactions && msg.reactions.length > 0 && (
                                                            <div className={`flex flex-wrap gap-1 mt-1 ${msg.is_me ? 'justify-end' : 'justify-start'}`}>
                                                                {Object.entries(
                                                                    msg.reactions.reduce((acc: { [emoji: string]: { count: number; users: string[]; reactedByMe: boolean } }, r: any) => {
                                                                        if (!acc[r.emoji]) {
                                                                            acc[r.emoji] = { count: 0, users: [], reactedByMe: false };
                                                                        }
                                                                        acc[r.emoji].count += 1;
                                                                        acc[r.emoji].users.push(r.username);
                                                                        if (r.username === user?.username) {
                                                                            acc[r.emoji].reactedByMe = true;
                                                                        }
                                                                        return acc;
                                                                    }, {})
                                                                ).map(([emoji, data]: [string, any]) => (
                                                                    <button
                                                                        key={emoji}
                                                                        onClick={() => handleMessageReact(msg.id, emoji)}
                                                                        className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] transition-all border ${
                                                                            data.reactedByMe
                                                                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                                                                : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-700'
                                                                        }`}
                                                                        title={data.users.join(', ')}
                                                                    >
                                                                        <span>{emoji}</span>
                                                                        <span className="text-[9px] font-bold">{data.count}</span>
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                        </>
                                    )}

                                    {/* Mobile Long-Press Action Sheet — stays mounted through `isClosingSheet`
                                        so the exit animation (animate-out) actually gets to play before the
                                        real unmount; every action below goes through closeActionSheet() for
                                        that reason, not a direct setMobileActionMsg(null). */}
                                    {(mobileActionMsg || isClosingSheet) && (
                                        <>
                                            <div
                                                className={`lg:hidden fixed inset-0 z-[70] bg-black/60 ${isClosingSheet ? 'animate-out fade-out duration-150' : 'animate-in fade-in duration-150'}`}
                                                onClick={closeActionSheet}
                                            />
                                            <div
                                                className={`lg:hidden fixed inset-x-0 bottom-0 z-[70] bg-zinc-900 border-t border-zinc-800 rounded-t-2xl shadow-2xl pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${isClosingSheet ? 'animate-out slide-out-to-bottom duration-200' : 'animate-in slide-in-from-bottom duration-200'}`}
                                                onAnimationEnd={() => {
                                                    if (isClosingSheet) {
                                                        setIsClosingSheet(false);
                                                        setMobileActionMsg(null);
                                                    }
                                                }}
                                            >
                                                <div className="flex items-center justify-center gap-3 py-3 border-b border-zinc-800">
                                                    {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
                                                        <button
                                                            key={emoji}
                                                            onClick={() => {
                                                                handleMessageReact(mobileActionMsg!.id, emoji);
                                                                closeActionSheet();
                                                            }}
                                                            className="text-2xl active:scale-90 transition-transform p-1"
                                                        >
                                                            {emoji}
                                                        </button>
                                                    ))}
                                                    <button
                                                        onClick={() => {
                                                            setMobileReactionTargetId(mobileActionMsg!.id);
                                                            closeActionSheet();
                                                        }}
                                                        className="flex items-center justify-center h-8 w-8 rounded-full bg-zinc-800 active:scale-90 transition-transform text-zinc-300"
                                                        title="More emoji"
                                                    >
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </button>
                                                </div>
                                                <button
                                                    onClick={() => {
                                                        setReplyingTo(mobileActionMsg);
                                                        setEditingMessage(null);
                                                        closeActionSheet();
                                                    }}
                                                    className="w-full px-5 py-3 text-left text-sm text-zinc-200 hover:bg-zinc-800 flex items-center gap-3 transition-colors"
                                                >
                                                    <CornerUpLeft className="h-4 w-4" />
                                                    {t('reply')}
                                                </button>
                                                {mobileActionMsg?.is_me && (
                                                    <>
                                                        {canEditMessage(mobileActionMsg) && (
                                                            <button
                                                                onClick={() => {
                                                                    setEditingMessage(mobileActionMsg);
                                                                    setInputText(mobileActionMsg.content);
                                                                    setReplyingTo(null);
                                                                    closeActionSheet();
                                                                }}
                                                                className="w-full px-5 py-3 text-left text-sm text-zinc-200 hover:bg-zinc-800 flex items-center gap-3 transition-colors"
                                                            >
                                                                <Edit2 className="h-4 w-4" />
                                                                {t('editMessage')}
                                                            </button>
                                                        )}
                                                        <button
                                                            onClick={() => {
                                                                handlePinMessage(mobileActionMsg.id);
                                                                closeActionSheet();
                                                            }}
                                                            className="w-full px-5 py-3 text-left text-sm text-zinc-200 hover:bg-zinc-800 flex items-center gap-3 transition-colors"
                                                        >
                                                            {mobileActionMsg.is_pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                                                            {mobileActionMsg.is_pinned ? t('unpinMessage') : t('pinMessage')}
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                handleDeleteMessage(mobileActionMsg.id);
                                                                closeActionSheet();
                                                            }}
                                                            className="w-full px-5 py-3 text-left text-sm text-red-400 hover:bg-zinc-800 flex items-center gap-3 transition-colors"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                            {t('deleteMessage')}
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </>
                                    )}

                                    {/* Full emoji picker for a mobile-sheet reaction beyond the 6 fixed quick-
                                        react options — opened by the "..." button above, WhatsApp-style. */}
                                    {mobileReactionTargetId !== null && (
                                        <div
                                            className="lg:hidden fixed inset-0 z-[70] flex items-center justify-center bg-black/70"
                                            onClick={() => setMobileReactionTargetId(null)}
                                        >
                                            <div className="shadow-2xl rounded-xl overflow-hidden border border-zinc-700 bg-zinc-900" style={{ width: 300, height: 380 }} onClick={(e) => e.stopPropagation()}>
                                                <MobileEmojiPicker
                                                    onSelected={(emoji) => {
                                                        handleMessageReact(mobileReactionTargetId, emoji);
                                                        setMobileReactionTargetId(null);
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {typingUsername && (
                                        <div className="px-4 pb-1 text-xs italic text-zinc-500 animate-in fade-in duration-150">
                                            {t('typingIndicator').replace('{username}', typingUsername)}
                                        </div>
                                    )}
                                    <div ref={messagesEndRef} />
                                </div>
                                {/* Input Composer Area */}
                                {!activeChat.is_group && activeChat.other_user?.is_blocked ? (
                                    <div className="sticky bottom-0 z-20 flex flex-col items-center justify-center gap-2.5 p-6 bg-zinc-950 border-t border-zinc-800 text-zinc-400 text-sm animate-in fade-in duration-200">
                                        <p className="font-semibold text-zinc-400">{t('youBlockedUserAlert').replace('{username}', activeChat.other_user.username)}</p>
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                setConfirmConfig({
                                                    title: t('unblockUser'),
                                                    message: t('areYouSureUnblock').replace('{username}', activeChat.other_user!.username),
                                                    isDanger: false,
                                                    onConfirm: async () => {
                                                        try {
                                                            await api.post(`/users/${activeChat.other_user!.username}/unblock/`);
                                                            fetchConversations();
                                                        } catch (err) {
                                                            console.error("Failed to unblock:", err);
                                                        }
                                                    }
                                                });
                                                setIsConfirmOpen(true);
                                            }}
                                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-md shadow-emerald-950/20"
                                        >
                                            {t('unblockUser')}
                                        </button>
                                    </div>
                                ) : !activeChat.is_group && activeChat.other_user?.has_blocked_me ? (
                                    <div className="sticky bottom-0 z-20 flex items-center justify-center p-6 bg-zinc-950 border-t border-zinc-800 text-zinc-500 text-sm italic font-semibold animate-in fade-in duration-200">
                                        {t('youCannotMessage')}
                                    </div>
                                ) : (
                                    <div
                                        className="sticky bottom-0 z-20 p-4 border-t border-zinc-800 bg-zinc-950"
                                    >
                                        <form onSubmit={handleSendMessage} className="flex flex-col gap-2 relative">
                                            
                                            {/* Edit Message bar — editing happens through the composer now, not an
                                                inline textbox inside the message bubble (that pattern, kept until
                                                now, turned out to feel bad in practice — matches Twitter/WhatsApp's
                                                own composer-based edit instead). */}
                                            {editingMessage && (
                                                <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-zinc-900/60 border-l-4 border-amber-500 border border-zinc-800/80 text-left animate-in slide-in-from-bottom-2 duration-200">
                                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                                        <Edit2 className="h-3.5 w-3.5 text-amber-400 flex-shrink-0" />
                                                        <span className="text-[10px] font-bold text-amber-400">{t('editMessage')}</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setEditingMessage(null); setInputText(''); }}
                                                        className="p-1 hover:bg-zinc-800 rounded-full text-zinc-500 hover:text-white transition-colors ml-2"
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            )}

                                            {/* Replying To Preview */}
                                            {replyingTo && (
                                                <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-zinc-900/60 border-l-4 border-emerald-500 border border-zinc-800/80 text-left animate-in slide-in-from-bottom-2 duration-200">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-[10px] font-bold text-emerald-400">
                                                            {t('replyingTo')} {formatHandle(replyingTo.sender.username)}
                                                        </div>
                                                        <div className="text-xs text-zinc-400 truncate mt-0.5">
                                                            {replyingTo.content || (replyingTo.image ? '📷 Photo' : replyingTo.gif_url ? 'GIF' : 'Attachment')}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setReplyingTo(null)}
                                                        className="p-1 hover:bg-zinc-800 rounded-full text-zinc-500 hover:text-white transition-colors ml-2"
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            )}
                                            
                                            {/* Media Upload / GIF Previews */}
                                            {(previewUrl || selectedGif) && (
                                                <div className="relative p-2 rounded-xl border border-zinc-800 bg-black/40 flex items-center gap-3 w-fit animate-in zoom-in-95 duration-200">
                                                    <button
                                                        type="button"
                                                        onClick={clearMedia}
                                                        className="absolute -top-1.5 -right-1.5 bg-red-600 hover:bg-red-500 text-white p-0.5 rounded-full z-10 transition-colors"
                                                    >
                                                        <X className="h-3 w-3" />
                                                    </button>
                                                    <img src={previewUrl || selectedGif!} className="h-16 w-auto rounded object-cover border border-zinc-800" alt="Composer Preview" />
                                                    <span className="text-xs text-zinc-500 font-medium">{selectedGif ? 'GIF selected' : 'Image ready'}</span>
                                                </div>
                                            )}

                                            <div className="flex items-center gap-2">
                                                {/* Hidden file input */}
                                                <input
                                                    type="file"
                                                    ref={fileInputRef}
                                                    className="hidden"
                                                    accept="image/png, image/jpeg, image/gif"
                                                    onChange={handleFileSelect}
                                                />
                                                
                                                {/* Editing only ever changes `content` server-side — media can't be
                                                    attached to an edit, so these are hidden rather than shown
                                                    disabled (an editable-looking button that silently does nothing
                                                    reads as broken, not as "not applicable here"). */}
                                                {!editingMessage && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => fileInputRef.current?.click()}
                                                            className="flex-shrink-0 p-2 text-zinc-400 hover:text-white transition-colors"
                                                            title={t('uploadImage')}
                                                        >
                                                            <ImageIcon className="h-5 w-5" />
                                                        </button>

                                                        <button
                                                            ref={gifButtonRef}
                                                            type="button"
                                                            onClick={() => {
                                                                // Blurring the composer alone doesn't reliably close
                                                                // Android Chrome's on-screen keyboard if focus doesn't
                                                                // land on another real focusable element afterwards —
                                                                // explicitly focusing this button (which the tap
                                                                // already landed on) is what actually gets the IME to
                                                                // dismiss, matching the native app's Keyboard.dismiss()
                                                                // before it opens its own panel.
                                                                if (!showGifPicker) {
                                                                    composerInputRef.current?.blur();
                                                                    gifButtonRef.current?.focus();
                                                                }
                                                                setShowGifPicker(!showGifPicker);
                                                                setShowEmojiPicker(false);
                                                            }}
                                                            className={`flex-shrink-0 p-2 transition-colors ${showGifPicker ? 'text-white' : 'text-zinc-400 hover:text-white'}`}
                                                            title={t('selectGif')}
                                                        >
                                                            <FileImage className="h-5 w-5" />
                                                        </button>
                                                    </>
                                                )}

                                                <button
                                                    ref={emojiButtonRef}
                                                    type="button"
                                                    onClick={() => {
                                                        if (!showEmojiPicker) {
                                                            composerInputRef.current?.blur();
                                                            emojiButtonRef.current?.focus();
                                                        }
                                                        setShowEmojiPicker(!showEmojiPicker);
                                                        setShowGifPicker(false);
                                                    }}
                                                    className={`flex-shrink-0 p-2 transition-colors ${showEmojiPicker ? 'text-yellow-500' : 'text-zinc-400 hover:text-yellow-500'}`}
                                                    title={t('addEmoji')}
                                                >
                                                    <Smile className="h-5 w-5" />
                                                </button>
                                                
                                                <input
                                                    ref={composerInputRef}
                                                    type="text"
                                                    value={inputText}
                                                    onChange={(e) => handleInputChange(e.target.value)}
                                                    onFocus={() => {
                                                        // Tapping back into the text field swaps the panel back out
                                                        // for the real keyboard, same as the native app.
                                                        setShowGifPicker(false);
                                                        setShowEmojiPicker(false);
                                                    }}
                                                    placeholder={t('typeAMessage')}
                                                    className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-full py-2.5 px-4 text-sm focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/50 transition-all placeholder:text-zinc-600"
                                                />

                                                <button
                                                    type="submit"
                                                    disabled={isSending || (editingMessage ? !inputText.trim() : (!inputText.trim() && !selectedFile && !selectedGif))}
                                                    className="flex-shrink-0 p-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-emerald-950/20"
                                                >
                                                    {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                                </button>
                                            </div>

                                            {/* Emoji/GIF Picker Popovers — desktop only. Mobile gets a docked full-
                                                width panel instead, right after the form closes below, matching
                                                the native app's own keyboard-replacing design instead of a floating
                                                popover shrunk down for a narrow screen. */}
                                            <div className="hidden lg:block">
                                                {showEmojiPicker && (
                                                    <div ref={emojiPopoverRef} className="absolute bottom-14 left-0 z-50 animate-in fade-in zoom-in-95 duration-200">
                                                        <div className="shadow-2xl rounded-xl overflow-hidden border border-zinc-700 bg-zinc-900">
                                                            <EmojiPicker
                                                                onEmojiClick={onEmojiClick}
                                                                theme={Theme.DARK}
                                                                lazyLoadEmojis={true}
                                                                skinTonesDisabled={true}
                                                                previewConfig={{ showPreview: false }}
                                                                width={320}
                                                                height={380}
                                                            />
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Fixed width matching the emoji picker right next to it (was
                                                    `left-0 right-0`, stretching to the composer's full width) — that
                                                    mismatch also meant the width kept being recalculated against the
                                                    composer's own size while the zoom-in entrance animation played,
                                                    which read as a stutter. No `overflow-y-auto`/`max-h` on THIS
                                                    outer wrapper any more either — GifPicker.tsx's own grid already
                                                    scrolls internally, so the two together produced two nested
                                                    scrollbars for the same content. */}
                                                {showGifPicker && (
                                                    <div ref={gifPopoverRef} className="absolute bottom-14 left-0 z-50 w-80 animate-in fade-in zoom-in-95 duration-200">
                                                        <div className="shadow-2xl rounded-xl overflow-hidden border border-zinc-700 bg-zinc-900 p-3">
                                                            <GifPicker onSelected={handleGifSelect} bare />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                        </form>

                                        {/* Mobile docked panel — the composer's gif/emoji buttons used to open
                                            the same floating popover as desktop here too (just squeezed into a
                                            narrow screen), which is what this replaces: full width, directly
                                            below the composer, sliding up/down like the keyboard it's standing
                                            in for, matching the native app's own equivalent panel. Real on-
                                            screen-keyboard height isn't tracked here (no reliable cross-browser
                                            equivalent to RN's Keyboard API) — this is a fixed height, same as
                                            the native app falls back to before it has measured a real keyboard
                                            at least once this session. */}
                                        <div
                                            // `-mx-4` cancels the composer column's own `p-4` so this sits flush
                                            // against both screen edges instead of floating with visible side
                                            // margins — the parent's horizontal padding was otherwise the one
                                            // thing still making it read as a framed "window" rather than the
                                            // native app's fully-docked, keyboard-replacing panel.
                                            //
                                            // Height is ONE reserved-space value doing double duty, same as the
                                            // native app's single shared `bottomReserve`: 320 while a panel is
                                            // open, or the real keyboard's current `visualViewport` inset when
                                            // neither is (an empty spacer in that case, nothing renders inside
                                            // it). Switching panel→keyboard still closes-then-reopens rather than
                                            // riding one continuous motion — tried removing the transition for
                                            // that case specifically, but that broke switching directly between
                                            // the gif and emoji panels (closed with no reopen until a second
                                            // click), so it's back to always transitioning; the keyboard-swap
                                            // dip is a known, accepted rough edge for now, not this one.
                                            //
                                            // `flex flex-col justify-end` bottom-anchors the fixed-height inner
                                            // box, mirroring the native app's own `justifyContent: 'flex-end'` on
                                            // its equivalent box — the inner box is a flat 320 regardless of what
                                            // this outer box's own (possibly mid-transition, or keyboard-inset-
                                            // sized) height currently is, so without bottom-anchoring it, default
                                            // top-alignment revealed the inner content growing down from THIS
                                            // box's own top edge instead of up from the composer's bottom edge —
                                            // which is what read as the composer and the panel overlapping/
                                            // merging into one block at that shared edge.
                                            className="lg:hidden overflow-hidden -mx-4 flex flex-col justify-end transition-[height] duration-200 ease-out"
                                            style={{ height: showEmojiPicker || showGifPicker ? 320 : mobileKeyboardInset }}
                                        >
                                            {/* On a device with on-screen nav buttons (confirmed: 3-button Android
                                                nav), this box's real on-device height needed to also carve out
                                                room for them, the same way the long-press action sheet does —
                                                without it, the content below rendered taller than the fixed 320
                                                this box is capped at, and since it's bottom-anchored (above), the
                                                overflow pushed its TOP edge up past this box's own top instead of
                                                getting clipped at the bottom — directly into the composer's space,
                                                by exactly the nav bar's own height. `paddingBottom` here shrinks
                                                the search bar/grid to fit within the still-320 total instead of
                                                letting their combined height exceed it, mirroring the native app's
                                                own `paddingBottom: insets.bottom` on its equivalent fixed box. */}
                                            <div style={{ height: 320, paddingBottom: 'env(safe-area-inset-bottom)' }}>
                                                {showEmojiPicker && (
                                                    <MobileEmojiPicker
                                                        onSelected={(emoji) => {
                                                            setInputText((prev) => prev + emoji);
                                                            setShowEmojiPicker(false);
                                                        }}
                                                    />
                                                )}
                                                {showGifPicker && (
                                                    <GifPicker onSelected={handleGifSelect} docked />
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Details & Settings Drawer */}
                            {showDetails && (
                                <div className={isMobile
                                    ? "fixed inset-0 z-[60] bg-zinc-950 p-5 flex flex-col gap-6 overflow-y-auto animate-in slide-in-from-right duration-300"
                                    : "w-80 border-l border-zinc-800 bg-zinc-950 p-5 flex flex-col gap-6 overflow-y-auto scrollbar-thin-dark animate-in slide-in-from-right duration-300"
                                }>

                                    {/* Drawer Header */}
                                    <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                                        <h3 className="font-bold text-base text-white">{t('detailsTitle')}</h3>
                                        <button 
                                            onClick={() => setShowDetails(false)} 
                                            className="p-1.5 hover:bg-zinc-900 rounded-full transition-colors text-zinc-500 hover:text-white"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>

                                    {/* Mute Setting */}
                                    <div>
                                        <button
                                            onClick={handleToggleMute}
                                            className="w-full flex items-center justify-between p-3.5 bg-zinc-900/50 border border-zinc-800/80 rounded-2xl hover:bg-zinc-900 transition-colors"
                                        >
                                            <div className="flex items-center gap-3">
                                                {isMuted 
                                                    ? <BellOff className="h-5 w-5 text-amber-500" /> 
                                                    : <Bell className="h-5 w-5 text-emerald-500" />
                                                }
                                                <span className="text-sm font-semibold text-zinc-200">{t('muteNotifications')}</span>
                                            </div>
                                            <div className={`w-8 h-4 rounded-full p-0.5 transition-colors duration-200 ${isMuted ? 'bg-emerald-600' : 'bg-zinc-800'}`}>
                                                <div className={`w-3 h-3 bg-white rounded-full transition-transform duration-200 ${isMuted ? 'translate-x-4' : 'translate-x-0'}`} />
                                            </div>
                                        </button>
                                    </div>

                                    {/* Search in Conversation — the box itself is the input now, no separate
                                        toggle-then-expand step (the toggle added a click for no benefit). */}
                                    <div className="space-y-2">
                                        <div className="w-full flex items-center gap-3 p-3.5 bg-zinc-900/50 border border-zinc-800/80 rounded-2xl">
                                            <Search className="h-5 w-5 text-zinc-400 flex-shrink-0" />
                                            <input
                                                type="text"
                                                value={searchMessagesQuery}
                                                onChange={(e) => handleSearchMessages(e.target.value)}
                                                placeholder={t('searchInConversation')}
                                                className="w-full bg-transparent text-sm font-semibold text-zinc-200 placeholder:text-zinc-500 placeholder:font-semibold focus:outline-none"
                                            />
                                        </div>
                                        {searchResults.length > 0 && (
                                            <div className="max-h-[260px] overflow-y-auto space-y-1 scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
                                                {searchResults.map(result => (
                                                    <button
                                                        key={result.id}
                                                        onClick={() => {
                                                            jumpToMessage(result.id);
                                                            setSearchMessagesQuery('');
                                                            setSearchResults([]);
                                                            setShowDetails(false);
                                                        }}
                                                        className="w-full p-2 text-left bg-zinc-900/50 hover:bg-zinc-800 rounded-lg text-xs transition-colors"
                                                    >
                                                        <span className="text-zinc-500">{result.sender.real_name || result.sender.username}</span>
                                                        <p className="text-zinc-300 truncate">{highlightMatch(result.content, searchMessagesQuery)}</p>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                        {searchMessagesQuery && searchResults.length === 0 && (
                                            <p className="text-xs text-zinc-500 text-center py-2">{t('noMessagesFound')}</p>
                                        )}
                                    </div>

                                    {/* Group customization (For Groups only) */}
                                    {activeChat.is_group && (
                                        <div className="space-y-4 border-t border-zinc-800 pt-4">
                                            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">{t('groupSettings')}</h4>
                                            
                                            {/* Avatar Edit */}
                                            <div className="flex flex-col items-center gap-3">
                                                <div className="relative group">
                                                    <div className="h-20 w-20 rounded-full overflow-hidden bg-zinc-800 border-2 border-zinc-800">
                                                        <img 
                                                            src={groupAvatarPreview || getChatAvatar(activeChat)} 
                                                            className="w-full h-full object-cover" 
                                                            alt="Group preview" 
                                                        />
                                                    </div>
                                                    {isAdmin && (
                                                        <button 
                                                            onClick={() => groupAvatarInputRef.current?.click()}
                                                            className="absolute inset-0 bg-black/60 rounded-full opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
                                                            title={t('changeGroupPhoto')}
                                                        >
                                                            <Edit2 className="h-5 w-5" />
                                                        </button>
                                                    )}
                                                </div>
                                                <input 
                                                    type="file" 
                                                    ref={groupAvatarInputRef}
                                                    className="hidden" 
                                                    accept="image/*"
                                                    onChange={handleGroupAvatarChange}
                                                />
                                            </div>

                                            {/* Name Input */}
                                            <div className="space-y-2">
                                                <label className="text-xs font-medium text-zinc-400">{t('groupName')}</label>
                                                <input
                                                    type="text"
                                                    disabled={!isAdmin}
                                                    placeholder={t('editGroupNamePlaceholder')}
                                                    value={editingName}
                                                    onChange={(e) => setEditingName(e.target.value)}
                                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/50 disabled:opacity-50"
                                                />
                                            </div>

                                            {/* Save Button */}
                                            {isAdmin && (editingName !== activeChat.name || groupAvatarFile) && (
                                                <button
                                                    onClick={handleGroupDetailsSave}
                                                    disabled={isSavingDetails}
                                                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2"
                                                >
                                                    {isSavingDetails ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('saveGroupChanges')}
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    {/* Members Section (Groups only) */}
                                    {activeChat.is_group && (
                                        <div className="space-y-4 border-t border-zinc-800 pt-4 flex-1 flex flex-col min-h-0">
                                            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">{t('groupMembers')} {wrapInParens(activeChat.memberships?.length || 0)}</h4>
                                            
                                            {/* Add member (Admin only) */}
                                            {isAdmin && (
                                                <div className="relative">
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="text"
                                                            placeholder={t('addMemberPlaceholder')}
                                                            value={addMemberQuery}
                                                            onChange={(e) => setAddMemberQuery(e.target.value)}
                                                            className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/50"
                                                        />
                                                    </div>
                                                    
                                                    {/* Member Add Search Results */}
                                                    {addMemberResults.length > 0 && (
                                                        <div className="absolute left-0 right-0 mt-1 bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl p-1 max-h-40 overflow-y-auto scrollbar-thin-dark z-20">
                                                            {addMemberResults.map(u => (
                                                                <button
                                                                    key={u.id}
                                                                    onClick={() => handleAddMember(u.username)}
                                                                    className="w-full p-2 flex items-center gap-2 hover:bg-zinc-800 rounded-lg text-left"
                                                                >
                                                                    <img src={getImageUrl(u.avatar, u.username)} className="h-5 w-5 rounded-full object-cover" alt="" />
                                                                    <div className="text-xs font-semibold text-white truncate">{formatHandle(u.username)}</div>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {/* Member List */}
                                            <div className="space-y-2 overflow-y-auto max-h-[300px] pr-1 scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
                                                {activeChat.memberships?.map((member) => (
                                                    <div key={member.id} className="flex items-center justify-between group py-1.5">
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <img
                                                                src={getImageUrl(member.user.avatar, member.user.username)}
                                                                alt=""
                                                                className="h-8 w-8 rounded-full object-cover bg-zinc-800 flex-shrink-0"
                                                            />
                                                            <div className="min-w-0">
                                                                <div className="font-semibold text-white text-xs truncate flex items-center gap-1.5">
                                                                    {member.user.real_name || member.user.username}
                                                                    {member.is_admin && <span title="Group Admin"><Shield className="h-3 w-3 text-emerald-500" /></span>}
                                                                </div>
                                                                <div className="text-[10px] text-zinc-500 truncate">{formatHandle(member.user.username)}</div>
                                                            </div>
                                                        </div>
                                                        
                                                        {/* Admin options for other users */}
                                                        {isAdmin && member.user.id !== user?.id && (
                                                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                                {!member.is_admin && (
                                                                    <button
                                                                        onClick={() => handleMakeAdmin(member.user.username)}
                                                                        className="p-1 hover:bg-zinc-800 rounded text-emerald-500"
                                                                        title={t('makeGroupAdmin')}
                                                                    >
                                                                        <Shield className="h-3.5 w-3.5" />
                                                                    </button>
                                                                )}
                                                                <button
                                                                    onClick={() => handleRemoveMember(member.user.username)}
                                                                    className="p-1 hover:bg-zinc-800 rounded text-red-500"
                                                                    title={t('removeFromGroup')}
                                                                >
                                                                    <UserMinus className="h-3.5 w-3.5" />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Individual chat action buttons */}
                                    {!activeChat.is_group && (
                                        <div className="space-y-2 border-t border-zinc-800 pt-4">
                                            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">{t('conversationActions')}</h4>
                                            <button
                                                onClick={handleBlockUser}
                                                className="w-full flex items-center gap-3 p-3 bg-zinc-900/50 border border-zinc-800/80 rounded-2xl hover:bg-red-950/20 hover:border-red-900/30 transition-colors text-sm font-semibold text-zinc-300 hover:text-red-400"
                                            >
                                                <Ban className="h-4.5 w-4.5" />
                                                {t('blockUser')}
                                            </button>
                                            <button
                                                onClick={handleReportConversation}
                                                className="w-full flex items-center gap-3 p-3 bg-zinc-900/50 border border-zinc-800/80 rounded-2xl hover:bg-amber-950/20 hover:border-amber-900/30 transition-colors text-sm font-semibold text-zinc-300 hover:text-amber-400"
                                            >
                                                <Flag className="h-4.5 w-4.5" />
                                                {t('reportConversation')}
                                            </button>
                                            <button
                                                onClick={handleDeleteConversation}
                                                className="w-full flex items-center gap-3 p-3 bg-zinc-900/50 border border-zinc-800/80 rounded-2xl hover:bg-red-950/20 hover:border-red-900/30 transition-colors text-sm font-semibold text-zinc-300 hover:text-red-400"
                                            >
                                                <Trash2 className="h-4.5 w-4.5" />
                                                {t('deleteConversation')}
                                            </button>
                                        </div>
                                    )}

                                    {/* Action button at bottom */}
                                    {activeChat.is_group && (
                                        <div className="border-t border-zinc-800 pt-4 mt-auto">
                                            <div className="space-y-2">
                                                <button
                                                    onClick={handleLeaveGroup}
                                                    className="w-full flex items-center justify-center gap-2 p-3 bg-red-950/20 hover:bg-red-950/45 border border-red-900/30 hover:border-red-900/50 rounded-2xl text-red-500 transition-all font-bold text-sm"
                                                >
                                                    <LogOut className="h-4.5 w-4.5" />
                                                    {t('leaveGroup')}
                                                </button>
                                                <button
                                                    onClick={handleReportConversation}
                                                    className="w-full flex items-center justify-center gap-2 p-2.5 hover:bg-amber-950/20 rounded-2xl text-zinc-500 hover:text-amber-400 transition-all text-xs"
                                                >
                                                    <Flag className="h-3.5 w-3.5" />
                                                    {t('reportGroup')}
                                                </button>
                                                {isAdmin && (
                                                    <button
                                                        onClick={handleDeleteConversation}
                                                        className="w-full flex items-center justify-center gap-2 p-2.5 hover:bg-red-950/20 rounded-2xl text-zinc-500 hover:text-red-400 transition-all text-xs"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                        {t('deleteGroup')}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                </div>
                            )}
                        </>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 p-8 text-center bg-zinc-950/10">
                            <div className="h-20 w-20 bg-zinc-900 rounded-full flex items-center justify-center mb-4 border border-zinc-800">
                                <Send className="h-8 w-8 text-zinc-600 animate-pulse" />
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">{t('yourMessages')}</h3>
                            <p className="max-w-xs text-sm text-zinc-500">{t('selectConversationToChat')}</p>
                            <button
                                onClick={() => setIsNewChatOpen(true)}
                                className="mt-6 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full font-bold transition-all shadow-lg shadow-emerald-950/30"
                            >
                                {t('sendMessage')}
                            </button>
                        </div>
                    )}
                </div>
            </div>
            <ConfirmModal
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={confirmConfig.onConfirm}
                title={confirmConfig.title}
                message={confirmConfig.message}
                isDanger={confirmConfig.isDanger}
            />
        </div>
    );
}

export default function MessagesPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-zinc-950 flex items-center justify-center"><Loader2 className="h-8 w-8 text-emerald-500 animate-spin" /></div>}>
            <MessagesContent />
        </Suspense>
    );
}
