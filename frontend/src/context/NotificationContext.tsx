'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import useSWR from 'swr';
import api, { fetcher } from '@/lib/api';
import { useAuth } from './AuthContext';
import Cookies from 'js-cookie';

interface Counts {
    messages: number;
    notifications: number;
}

// Every non-`counts` payload the /ws/updates/ socket can push (Faz 5's per-conversation
// realtime layer, see backend/api/consumers.py) — message.new/edited/deleted/reaction/
// pinned/unpinned/read, conversation.updated (inbox-list nudge), and typing. Left as a
// loose shape rather than one union per type: callers (messages/page.tsx,
// MessagesDrawer.tsx) narrow on `.type` themselves, this context only routes the message.
interface ConversationSocketEvent {
    type: string;
    [key: string]: unknown;
}

interface NotificationContextType {
    unreadMessages: number;
    unreadNotifications: number;
    fetchCounts: () => Promise<void>;
    markMessagesRead: () => void;
    markNotificationsRead: () => void;
    // Set by the messages page when a chat thread is open fullscreen on mobile, so the
    // global Navbar/MobileTabBar singletons know to hide themselves.
    isChatFullscreen: boolean;
    setChatFullscreen: (value: boolean) => void;
    // Faz 5: lets messages/page.tsx (and MessagesDrawer.tsx) join/leave a conversation's
    // live-event room and send typing pings through this same shared socket, and
    // subscribe to whatever it receives back (message.*/conversation.updated/typing) —
    // see consumers.py's join_conversation/leave_conversation/typing actions.
    sendSocketMessage: (payload: Record<string, unknown>) => void;
    subscribeToConversationEvents: (handler: (event: ConversationSocketEvent) => void) => () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const [isChatFullscreen, setChatFullscreen] = useState(false);

    // Single source of truth for badge counts — the websocket below pushes updates
    // straight into this same SWR cache entry via mutate() instead of separate useState.
    const { data, mutate } = useSWR<Counts>(
        user ? '/users/counts/' : null,
        fetcher,
        { refreshInterval: 30000, revalidateOnFocus: false }
    );

    const unreadMessages = data?.messages ?? 0;
    const unreadNotifications = data?.notifications ?? 0;

    const fetchCounts = useCallback(async () => {
        await mutate();
    }, [mutate]);

    // Refs, not state — neither needs to trigger a re-render, and a ref survives the
    // reconnect loop's repeated connectWS() calls without re-running the effect.
    const socketRef = useRef<WebSocket | null>(null);
    const subscribersRef = useRef<Set<(event: ConversationSocketEvent) => void>>(new Set());

    const sendSocketMessage = useCallback((payload: Record<string, unknown>) => {
        const socket = socketRef.current;
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify(payload));
        }
    }, []);

    const subscribeToConversationEvents = useCallback((handler: (event: ConversationSocketEvent) => void) => {
        subscribersRef.current.add(handler);
        return () => {
            subscribersRef.current.delete(handler);
        };
    }, []);

    useEffect(() => {
        if (!user) return;

        let socket: WebSocket | null = null;
        let reconnectTimeout: any = null;
        let isClosedIntentionally = false;

        const connectWS = () => {
            const token = Cookies.get('access_token');
            if (!token) return;

            const apiUrlStr = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
            let wsUrl = '';

            try {
                if (apiUrlStr.startsWith('http')) {
                    const urlObj = new URL(apiUrlStr);
                    const wsProto = urlObj.protocol === 'https:' ? 'wss:' : 'ws:';
                    wsUrl = `${wsProto}//${urlObj.host}/ws/updates/?token=${token}`;
                } else {
                    // Fallback to current browser location or localhost:8000
                    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
                    wsUrl = `${wsProto}//localhost:8000/ws/updates/?token=${token}`;
                }
            } catch (e) {
                console.error('[WebSocket] Failed to resolve URL, falling back to localhost:8000', e);
                wsUrl = `ws://localhost:8000/ws/updates/?token=${token}`;
            }

            socket = new WebSocket(wsUrl);
            socketRef.current = socket;

            socket.onmessage = (event) => {
                try {
                    const payload = JSON.parse(event.data);
                    if (payload.type === 'counts') {
                        mutate({ messages: payload.messages, notifications: payload.notifications }, { revalidate: false });
                    } else {
                        // message.*/conversation.updated/typing — not this context's concern
                        // beyond routing it to whoever's listening (the messages page/drawer).
                        subscribersRef.current.forEach((handler) => handler(payload));
                    }
                } catch (err) {
                    console.error('[WebSocket] Error parsing message:', err);
                }
            };

            socket.onclose = () => {
                if (socketRef.current === socket) {
                    socketRef.current = null;
                }
                if (!isClosedIntentionally) {
                    reconnectTimeout = setTimeout(() => {
                        connectWS();
                    }, 5000);
                }
            };

            socket.onerror = (err) => {
                // In dev, React StrictMode mounts this effect twice (mount -> cleanup ->
                // mount): the first socket gets closed by cleanup while still CONNECTING,
                // which browsers always surface as an error event with no useful detail
                // ({}). That's expected teardown noise, not a real connection failure —
                // only log when the close wasn't ours.
                if (!isClosedIntentionally) {
                    console.error('[WebSocket] Connection error:', err);
                }
                socket?.close();
            };
        };

        connectWS();

        return () => {
            isClosedIntentionally = true;
            if (socket) {
                socket.close();
            }
            socketRef.current = null;
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const markMessagesRead = useCallback(() => {
        mutate((current) => ({ messages: 0, notifications: current?.notifications ?? 0 }), { revalidate: false });
        // Backend update happens when messages are fetched in MessagesPage
    }, [mutate]);

    const markNotificationsRead = useCallback(async () => {
        mutate((current) => ({ messages: current?.messages ?? 0, notifications: 0 }), { revalidate: false });
        try {
            await api.post('/notifications/mark_all_read/');
        } catch (error) {
            console.error("Failed to mark notifications as read:", error);
        }
    }, [mutate]);

    const value = useMemo(() => ({
        unreadMessages,
        unreadNotifications,
        fetchCounts,
        markMessagesRead,
        markNotificationsRead,
        isChatFullscreen,
        setChatFullscreen,
        sendSocketMessage,
        subscribeToConversationEvents,
    }), [
        unreadMessages,
        unreadNotifications,
        fetchCounts,
        markMessagesRead,
        markNotificationsRead,
        isChatFullscreen,
        sendSocketMessage,
        subscribeToConversationEvents,
    ]);

    return (
        <NotificationContext.Provider value={value}>
            {children}
        </NotificationContext.Provider>
    );
}

export function useNotifications() {
    const context = useContext(NotificationContext);
    if (context === undefined) {
        throw new Error('useNotifications must be used within a NotificationProvider');
    }
    return context;
}
