// Hand-ported from frontend/src/types/index.ts + frontend/src/context/AuthContext.tsx's
// User interface (merged into one — see the master plan's note on type/token
// duplication: no shared package exists between frontend/ and mobile/, so this needs to
// be kept in sync by hand if the backend serializer ever changes shape). Only the fields
// actually used by Phase 1 screens are included; extend as later phases need more.
export interface User {
    id: number;
    username: string;
    email?: string;
    avatar?: string | null;
    bio?: string;
    role?: string;
    is_gamer?: boolean;
    is_developer?: boolean;
    is_investor?: boolean;
    interests?: string[];
    top_favorites?: TopFavoriteSlot[];
    real_name?: string;
    location?: string;
    birth_date?: string;
    show_birth_date?: boolean;
    cover_image?: string;
    social_links?: Record<string, string>;
    date_joined?: string;
    gender?: string;
    steam_id?: string;
    xbox_gamertag?: string | null;
    dnd_mode?: boolean;
    settings?: { privateProfile?: boolean; steamStatusPrivate?: boolean };
    phone_number?: string;
    followers_count?: number;
    following_count?: number;
    reviews_count?: number;
    is_following?: boolean;
    is_requested?: boolean;
    has_requested_me?: boolean;
    is_blocked?: boolean;
    has_blocked_me?: boolean;
    is_muted?: boolean;
}

export interface TopFavoriteSlot {
    slot: number;
    game_id: number;
    title: string;
    cover: string;
}

export interface Game {
    id: number;
    title: string;
    cover_image?: string;
    release_date?: string;
    genres?: string[];
}

// GET /games/global-search/ result shapes — TopHeader's search overlay (Faz 4 Grup B).
// Distinct from plain game search (useGameSearch.ts): this endpoint also returns IGDB
// companies, tagged so the two can render/link differently in the same result list.
export interface SearchCompany {
    id: number;
    name: string;
    logo: string | null;
}

export type GlobalSearchResult = (Game & { result_type: 'game' }) | (SearchCompany & { result_type: 'company' });

export interface GameDetail extends Game {
    summary?: string;
    description?: string;
    developer?: string;
    publisher?: string;
    screenshots?: string[];
    platforms?: string[];
    igdb_url?: string;
    average_rating?: number;
    review_count?: number;
    log_count?: number;
    metacritic_score?: number | null;
    hltb_main?: number | null;
    hltb_main_extra?: number | null;
    hltb_completionist?: number | null;
}

export interface LibraryEntry {
    id: number;
    game: Game;
    playtime_forever: number;
    playtime_hours: number;
    platform: string;
    status: string;
    added_at: string;
}

export interface AuthorDetails {
    type: 'user' | 'organisation' | 'project';
    name: string;
    slug: string | number;
    avatar: string | null;
    is_verified?: boolean;
}

export interface PostMedia {
    id: number;
    file: string;
    media_type: 'image' | 'video';
    order: number;
}

export interface Post {
    id: number;
    user: User;
    title?: string;
    content: string;
    image?: string | null;
    media_file?: string | null;
    media_type?: 'image' | 'video' | null;
    gif_url?: string | null;
    poll_options?: string[] | null;
    poll_expires_at?: string | null;
    poll_results?: {
        counts: number[];
        total_votes: number;
        user_choice: number | null;
        is_closed: boolean;
        expires_at: string | null;
    } | null;
    timestamp: string;
    author_identity?: 'user' | 'organisation' | 'project';
    author_details?: AuthorDetails;
    likes_count?: number;
    replies_count?: number;
    parent?: number | null;
    review_parent?: number | null;
    news_parent?: number | null;
    project_parent?: number | null;
    news_details?: {
        id: number;
        title: string;
        image_url: string | null;
        source_name: string;
        source_icon: string | null;
    };
    reply_to_username?: string | null;
    is_liked?: boolean;
    is_bookmarked?: boolean;
    bookmarks_count?: number;
    type?: 'post' | 'reply' | 'news';
    media?: PostMedia[];
    repost_parent?: number | null;
    repost_details?: Post | null;
    repost_parent_review?: number | null;
    repost_review_details?: Review | null;
    reposts_count?: number;
    is_reposted?: boolean;
    category?: string;
    // Whatever this post is a reply TO — a Post (parent) or a Review (review_parent),
    // discriminated by its own embedded `type` field ('post'/'review'). Backend's
    // PostSerializer.get_parent_details returns one or the other, never both.
    parent_details?: (Post & { type: 'post' }) | (Review & { type: 'review' }) | null;
}

export interface Review {
    id: number;
    user: User;
    game: Game;
    rating: number;
    content: string;
    // The reviewer's own "I liked this game" flag — a static attribute of the review
    // itself, NOT whether the current viewer has liked/hearted this review (that's
    // is_liked_by_user below). Backend's ReviewSerializer keeps these deliberately
    // distinct (see backend/api/serializers.py's ReviewSerializer) — never conflate them.
    is_liked: boolean;
    is_liked_by_user?: boolean;
    likes_count?: number;
    is_bookmarked?: boolean;
    bookmarks_count?: number;
    is_completed: boolean;
    contains_spoilers: boolean;
    playthrough_number?: number;
    platforms?: string[];
    playtime_hours?: number | null;
    timestamp: string;
    type?: 'review';
    replies_count?: number;
    reposts_count?: number;
}

export interface News {
    id: number;
    title: string;
    link: string;
    image_url: string | null;
    description: string;
    pub_date: string;
    category: string;
    source_name: string;
    source_icon: string | null;
    type?: 'news';
}

export type FeedItem = Post | Review | News;

// Minimal shapes — only what a search-result row or notification row needs to render
// and link out to (id/name/logo/slug/status). The full profile shapes (members, links,
// followers, tech stack, ...) arrive with Faz 6's read-only org/project profile screens;
// porting them now would just be dead, unused fields.
export interface Organisation {
    id: number;
    name: string;
    slug: string;
    logo: string | null;
}

export interface Project {
    id: number;
    title: string;
    logo: string | null;
    status: 'in_dev' | 'alpha' | 'beta' | 'released';
}

export interface Notification {
    id: number;
    actor: User;
    verb: string;
    notification_type?: string;
    actor_count?: number;
    recent_actors?: User[];
    target_type?: string;
    target_id?: number;
    is_read: boolean;
    created_at: string;
    target_url?: string | null;
}

// Faz 5 (Messaging) — field lists mirror backend/api/serializers.py's
// MessageSerializer/MessageReactionSerializer/ConversationSerializer/
// ConversationMemberSerializer exactly (see Faz 5 plan's backend research), not just
// whatever a given screen happens to read, so a future screen never has to guess a
// field's real shape.

export interface MessageReaction {
    id: number;
    emoji: string;
    username: string;
    user: number;
}

export interface Message {
    id: number;
    conversation: number;
    sender: User;
    content: string;
    is_read: boolean;
    created_at: string;
    is_me: boolean;
    image?: string | null;
    gif_url?: string | null;
    shared_post?: number | null;
    shared_review?: number | null;
    shared_news?: number | null;
    // `any`, not Post/Review/News — these are nested nearly-full serializers (SimplePost/
    // Review/NewsSerializer), not the same shape mobile's own Post/Review/News types model,
    // and only ever read for display (cover/title/avatar), never round-tripped.
    shared_post_details?: unknown | null;
    shared_review_details?: unknown | null;
    shared_news_details?: unknown | null;
    reactions?: MessageReaction[];
    reply_to?: number | null;
    reply_to_details?: {
        id: number;
        content: string;
        sender_username: string;
        image?: string | null;
        gif_url?: string | null;
    } | null;
    is_pinned?: boolean;
    is_edited?: boolean;
    is_deleted?: boolean;
    edited_at?: string | null;
}

export type ConversationMemberStatus = 'pending' | 'accepted' | 'declined' | 'left' | 'blocked';

export interface ConversationMember {
    id: number;
    user: User;
    is_admin: boolean;
    is_muted: boolean;
    joined_at: string;
    status: ConversationMemberStatus;
    invited_by: User | null;
}

export interface Conversation {
    id: number;
    participants: number[];
    is_group: boolean;
    name: string | null;
    avatar: string | null;
    updated_at: string;
    other_user: User | null;
    last_message: { content: string; created_at: string; sender_username: string } | null;
    unread_count: number;
    memberships: ConversationMember[];
    is_pending_invite: boolean;
    my_membership_status: ConversationMemberStatus;
}
