'use client';

import { useState, useEffect } from 'react';
import { X, Search, Send, Check, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { getImageUrl, formatHandle } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/useTranslation';

interface ShareModalProps {
    isOpen: boolean;
    onClose: () => void;
    itemType: 'post' | 'review' | 'news';
    itemId: number;
    title: string;
}

interface Conversation {
    id: number;
    is_group: boolean;
    name: string | null;
    avatar: string | null;
    other_user?: {
        username: string;
        real_name: string;
        avatar: string | null;
    };
}

// Select-then-send-once (a WhatsApp-style "forward" flow), not independent per-row sends
// — the per-row Send buttons this used to have left a big empty gap under the comment
// box whenever the chat list was short; a single bottom bar (comment + one Send) always
// fills the same space regardless of how many chats are in the list.
export default function ShareModal({ isOpen, onClose, itemType, itemId, title }: ShareModalProps) {
    const toast = useToast();
    const { t } = useTranslation();
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [shareComment, setShareComment] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [isSending, setIsSending] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setSearchQuery('');
            setShareComment('');
            setSelectedIds(new Set());
            return;
        }

        const fetchChats = async () => {
            setIsLoading(true);
            try {
                const res = await api.get('/conversations/');
                setConversations(res.data);
            } catch (error) {
                console.error("Failed to fetch conversations for sharing:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchChats();
    }, [isOpen]);

    const toggleSelected = (chatId: number) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(chatId)) next.delete(chatId);
            else next.add(chatId);
            return next;
        });
    };

    const handleSendAll = async () => {
        if (selectedIds.size === 0 || isSending) return;
        setIsSending(true);
        try {
            const payload: any = { content: shareComment.trim() };
            if (itemType === 'post') payload.shared_post = itemId;
            if (itemType === 'review') payload.shared_review = itemId;
            if (itemType === 'news') payload.shared_news = itemId;

            const results = await Promise.allSettled(
                Array.from(selectedIds).map(chatId => api.post('/messages/', { ...payload, conversation: chatId }))
            );
            const sentCount = results.filter(r => r.status === 'fulfilled').length;

            if (sentCount > 0) {
                toast.success(t('sentToNChats').replace('{count}', String(sentCount)));
                onClose();
            }
            if (sentCount < selectedIds.size) {
                toast.error("Failed to share. Please try again.");
            }
        } finally {
            setIsSending(false);
        }
    };

    if (!isOpen) return null;

    // Filter conversations
    const filteredChats = conversations.filter(chat => {
        const chatName = chat.is_group
            ? chat.name || 'Group Chat'
            : chat.other_user?.real_name || chat.other_user?.username || '';
        return chatName.toLowerCase().includes(searchQuery.toLowerCase());
    });

    return (
        <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-200"
            onClick={(e) => { e.stopPropagation(); onClose(); }}
        >
            <div
                className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[70vh] animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="p-4 flex items-center justify-between bg-zinc-900/50">
                    <div>
                        <h2 className="text-lg font-bold text-white">{t('sendToChat')}</h2>
                        <p className="text-xs text-zinc-500 truncate max-w-[280px]">{t('sharingLabel')} {title}</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-zinc-800 rounded-full transition-colors text-zinc-400 hover:text-white"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Search */}
                <div className="p-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 h-4.5 w-4.5 text-zinc-500" />
                        <input
                            type="text"
                            placeholder="Search chats..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2 pl-10 pr-4 text-sm text-white focus:outline-none focus:border-emerald-500/50 transition-all placeholder:text-zinc-650"
                        />
                    </div>
                </div>

                {/* Chat List */}
                <div className="flex-1 overflow-y-auto p-2 min-h-[250px]">
                    {isLoading ? (
                        <div className="flex justify-center py-12">
                            <Loader2 className="h-7 w-7 text-emerald-500 animate-spin" />
                        </div>
                    ) : filteredChats.length > 0 ? (
                        <div className="space-y-1">
                            {filteredChats.map((chat) => {
                                const chatName = chat.is_group
                                    ? chat.name || t('groupChatLabel')
                                    : chat.other_user?.real_name || chat.other_user?.username || t('chatLabel');
                                const chatAvatar = chat.is_group
                                    ? chat.avatar
                                    : chat.other_user?.avatar;
                                const chatUsername = chat.is_group ? t('groupLabel') : formatHandle(chat.other_user?.username || '');

                                const isSelected = selectedIds.has(chat.id);

                                return (
                                    <button
                                        key={chat.id}
                                        onClick={() => toggleSelected(chat.id)}
                                        className="w-full flex items-center justify-between p-3 hover:bg-zinc-800/40 rounded-xl transition-all cursor-pointer"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="h-10 w-10 rounded-full overflow-hidden bg-zinc-800 flex-shrink-0">
                                                <img
                                                    src={getImageUrl(chatAvatar, chat.other_user?.username || 'group')}
                                                    alt={chatName}
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                            <div className="min-w-0 text-left">
                                                <div className="font-bold text-white text-sm truncate">{chatName}</div>
                                                <div className="text-xs text-zinc-500 truncate">{chatUsername}</div>
                                            </div>
                                        </div>

                                        <div className={`flex-shrink-0 h-5.5 w-5.5 rounded-full border flex items-center justify-center transition-colors ${
                                            isSelected ? 'bg-emerald-600 border-emerald-600' : 'bg-transparent border-zinc-600'
                                        }`}>
                                            {isSelected && <Check className="h-3.5 w-3.5 text-white" />}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="text-center py-12 text-zinc-500 text-sm">
                            {t('noConversationsFound')}
                        </div>
                    )}
                </div>

                {/* Comment + Send */}
                <div className="p-3 flex items-center gap-2">
                    <input
                        type="text"
                        placeholder="Add a message (optional)..."
                        value={shareComment}
                        onChange={(e) => setShareComment(e.target.value)}
                        className="flex-1 bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500/50 transition-all placeholder:text-zinc-600"
                    />
                    <button
                        onClick={handleSendAll}
                        disabled={selectedIds.size === 0 || isSending}
                        className={`flex-shrink-0 p-2.5 rounded-full transition-colors shadow-md ${
                            selectedIds.size > 0 ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/20' : 'bg-zinc-800 text-zinc-500'
                        } disabled:cursor-not-allowed`}
                    >
                        {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                </div>
            </div>
        </div>
    );
}
