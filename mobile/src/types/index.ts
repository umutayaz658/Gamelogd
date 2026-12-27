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
    settings?: {
        privateProfile?: boolean;
        steamStatusPrivate?: boolean;
        directMessages?: boolean;
        shareActivity?: boolean;
        blurSpoilers?: boolean;
        matureContent?: boolean;
        newFollowers?: boolean;
        mentions?: boolean;
        language?: string;
        fontSize?: string;
    };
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

// Faz 6 — full field lists, mirroring frontend/src/types/index.ts's own Organisation
// (:489-506)/Project (:80-105)/OrganisationMember (:508-516)/ProjectMember (:263-271)
// exactly. These started as Faz 4 search-result-row stubs (id/name/logo/slug/status
// only); expanded here now that the org/project profile screens need the rest.
export interface Organisation {
    id: number;
    name: string;
    slug: string;
    description: string;
    logo: string | null;
    banner: string | null;
    website?: string;
    twitter?: string;
    youtube?: string;
    extra_links?: { label: string; url: string }[];
    is_verified?: boolean;
    members?: OrganisationMember[];
    followers_count?: number;
    is_following?: boolean;
    created_at: string;
    updated_at: string;
}

export interface OrganisationMember {
    id: number;
    organisation: number;
    user: User;
    role: 'owner' | 'admin' | 'member';
    custom_role: number | null;
    custom_role_details: { id: number; name: string; is_system: boolean } | null;
    joined_at: string;
}

export interface OrganisationInvitation {
    id: number;
    organisation: number;
    organisation_details: { id: number; name: string; slug: string; logo: string | null };
    user: User;
    role: 'owner' | 'admin' | 'member';
    custom_role: number | null;
}

export interface Project {
    id: number;
    owner: User;
    organisation?: number | null;
    organisation_details?: { id: number; name: string; slug: string; logo: string | null; is_verified?: boolean } | null;
    title: string;
    description: string;
    cover_image: string | null;
    logo: string | null;
    tech_stack: string[];
    status: 'in_dev' | 'alpha' | 'beta' | 'released';
    website?: string;
    twitter?: string;
    youtube?: string;
    extra_links?: { label: string; url: string }[];
    members?: ProjectMember[];
    followers_count?: number;
    is_following?: boolean;
    created_at: string;
}

export interface ProjectMember {
    id: number;
    user: User;
    role: 'participant' | 'editor' | 'admin';
    custom_role: number | null;
    custom_role_details: { id: number; name: string; is_system: boolean } | null;
    status: 'pending' | 'active';
    created_at: string;
}

export interface Role {
    id: number;
    organisation: number;
    project: number | null;
    name: string;
    description: string;
    permissions: string[];
    is_system: boolean;
    is_default_for: string;
}

export interface PermissionTier {
    label: string;
    description: string;
    keys: string[];
}

export interface PermissionHierarchy {
    [category: string]: PermissionTier[];
}

export interface PermissionCatalog {
    [category: string]: [string, string][];
}

export type FeedbackType = 'bug' | 'suggestion' | 'crash' | 'ui_ux' | 'performance' | 'other';
// Deliberately identical to web's own FeedbackPriority — a feedback item's priority
// carries over 1:1 if a team member ever converts it to a Kanban task on web (mobile
// doesn't expose that action itself, see Faz 6 plan decision on `allowConvertToTask`).
export type FeedbackPriority = 'low' | 'medium' | 'high' | 'urgent';
export type FeedbackStatus = 'open' | 'in_progress' | 'resolved';

export interface PlaytestFeedback {
    id: number;
    project: number;
    author: User | null;
    title: string;
    type: FeedbackType;
    priority: FeedbackPriority;
    build_version: string;
    description: string;
    status: FeedbackStatus;
    is_pinned: boolean;
    converted_task_id: string;
    likes_count: number;
    is_liked: boolean;
    submitted_at: string;
    created_at: string;
}

export type CommunityTranslationStatus = 'pending' | 'approved' | 'rejected';
export type CldrCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

export interface CommunityTranslation {
    id: number;
    project: number;
    key: string;
    namespace: string;
    language: string;
    author: User | null;
    text: string;
    plural_forms: Partial<Record<CldrCategory, string>> | null;
    status: CommunityTranslationStatus;
    approved_by: User | null;
    approved_at: string | null;
    votes_count: number;
    is_voted: boolean;
    created_at: string;
    updated_at: string;
}

export interface TranslationKeyCatalogEntry {
    key: string;
    namespace: string;
    base_text: string;
    is_plural: boolean;
    base_plural: Partial<Record<CldrCategory, string>> | null;
}

export interface LocaleSummary {
    code: string;
    name: string;
    native_name: string;
    plural_categories: CldrCategory[];
}

export interface GlossaryTermSummary {
    id: string;
    term: string;
    translations: Record<string, string>;
}

export interface TranslationKeyCatalog {
    project: number;
    languages: LocaleSummary[];
    source_language: LocaleSummary;
    has_key_catalog: boolean;
    keys: TranslationKeyCatalogEntry[];
    glossary: GlossaryTermSummary[];
}

export interface ContributorUserSummary {
    id: number;
    username: string;
    real_name: string;
    avatar: string | null;
}

export interface ContributorSummary {
    user: ContributorUserSummary;
    role_badge: 'team' | 'org' | 'community';
    total_characters: number;
    by_language: Record<string, number>;
}

export interface ContributorListResponse {
    count: number;
    next: string | null;
    previous: string | null;
    results: ContributorSummary[];
}

export interface CompanyInfo {
    name: string;
    description: string;
    logo_url: string | null;
    country: number | null;
    start_date: string | null;
    websites: { url: string; category: number }[];
    igdb_url: string;
    resolved_from: string | null;
}

export interface CompanyGame {
    igdb_id: number;
    name: string;
    cover_url: string | null;
    release_date: string | null;
    rating: number | null;
    is_developer: boolean;
    is_publisher: boolean;
    local_id: number | null;
}

// Mirrors the inline interfaces in frontend/src/app/news/NewsListClient.tsx and
// news/[id]/NewsDetailClient.tsx — web never promoted these to src/types/index.ts
// either, so there's no single canonical source to diff against; field lists confirmed
// directly from both client components.
export interface NewsItem {
    id: number;
    title: string;
    link: string;
    image_url: string | null;
    description: string;
    pub_date: string;
    category: string;
    source_name: string;
    source_icon: string | null;
}

export interface NewsDetail extends NewsItem {
    is_liked: boolean;
    like_count: number;
    comment_count: number;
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
