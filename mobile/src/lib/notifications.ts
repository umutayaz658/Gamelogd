import {
  AtSign,
  Bell,
  CheckCircle2,
  ClipboardList,
  Crown,
  Eye,
  Gamepad2,
  Heart,
  Lock,
  Mail,
  MessageSquare,
  Repeat,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react-native';

import { strings } from '@/lib/strings';

export type NotificationType =
  | 'like'
  | 'mention'
  | 'reply'
  | 'comment_review'
  | 'repost'
  | 'quote'
  | 'follow'
  | 'follow_request'
  | 'follow_request_accepted'
  | 'project_invite'
  | 'project_invite_accepted'
  | 'project_followed'
  | 'org_invite'
  | 'org_invite_accepted'
  | 'org_ownership_transfer_to_you'
  | 'org_ownership_transfer_confirmation'
  | 'group_invite'
  | 'group_invite_accepted'
  | 'message_request'
  | 'message_request_accepted'
  | 'playtest_feedback'
  | 'steam_sync_success'
  | 'steam_sync_failed'
  | 'unknown';

// Pure-logic port of frontend/src/lib/notifications.ts (no DOM dependency, ported as-is).
// Single source of truth for classifying a notification's free-text `verb` (the backend
// has no real notification_type field — see backend/api/models.py:159). Ordered from most
// to least specific so overlapping substrings (e.g. "invited you to join the project" vs
// "invited you to join {org name}") resolve correctly.
export function resolveNotificationType(verb: string, isSelfActor: boolean): NotificationType {
  const v = verb.toLowerCase();

  if (v.startsWith('your steam library sync')) return 'steam_sync_success';
  if (v.startsWith('steam library sync failed')) return 'steam_sync_failed';
  // Shares the "transferred ownership of" phrase between the new owner's notification
  // and the old owner's self-notification confirmation — only isSelfActor (actor ===
  // recipient) tells them apart.
  if (v.includes('transferred ownership of')) {
    return isSelfActor ? 'org_ownership_transfer_confirmation' : 'org_ownership_transfer_to_you';
  }

  if (v.includes('requested to follow')) return 'follow_request';
  if (v.includes('accepted your follow request')) return 'follow_request_accepted';
  if (v.includes('accepted your invite to join the project')) return 'project_invite_accepted';
  if (v.includes('invited you to join the project')) return 'project_invite';
  if (v.includes('followed your project')) return 'project_followed';
  if (v.includes('accepted your invitation to join')) return 'org_invite_accepted';
  if (v.includes('invited you to a group chat')) return 'group_invite';
  if (v.includes('accepted your group chat invitation')) return 'group_invite_accepted';
  if (v.includes('sent you a message request')) return 'message_request';
  if (v.includes('accepted your message request')) return 'message_request_accepted';
  if (v.includes('invited you to join')) return 'org_invite';
  if (v.includes('started following') || v.includes('followed you') || v.includes('following you')) return 'follow';
  if (v.includes('commented on your review')) return 'comment_review';
  if (v.includes('replied')) return 'reply';
  if (v.includes('liked')) return 'like';
  if (v.includes('mentioned')) return 'mention';
  if (v.includes('quoted')) return 'quote';
  if (v.includes('reposted')) return 'repost';
  if (v.includes('left playtest feedback')) return 'playtest_feedback';

  return 'unknown';
}

const ICONS: Record<NotificationType, LucideIcon> = {
  like: Heart,
  mention: AtSign,
  reply: MessageSquare,
  comment_review: MessageSquare,
  repost: Repeat,
  quote: Repeat,
  follow: UserPlus,
  follow_request: Lock,
  follow_request_accepted: CheckCircle2,
  project_invite: Users,
  project_invite_accepted: CheckCircle2,
  project_followed: Eye,
  org_invite: Users,
  org_invite_accepted: CheckCircle2,
  org_ownership_transfer_to_you: Crown,
  org_ownership_transfer_confirmation: Crown,
  group_invite: Users,
  group_invite_accepted: CheckCircle2,
  message_request: Mail,
  message_request_accepted: CheckCircle2,
  playtest_feedback: ClipboardList,
  steam_sync_success: Gamepad2,
  steam_sync_failed: Gamepad2,
  unknown: Bell,
};

// Prefers the backend's authoritative notification_type (set at creation time by
// api.models.create_notification going forward); falls back to the verb-classification
// heuristic above only for legacy rows created before that field existed (blank/unknown type).
export function getEffectiveType(notificationType: string | undefined, verb: string, isSelfActor: boolean): NotificationType {
  if (notificationType && notificationType in ICONS && notificationType !== 'unknown') {
    return notificationType as NotificationType;
  }
  return resolveNotificationType(verb, isSelfActor);
}

// One neutral icon shape per type — color is intentionally NOT part of this mapping
// (applied uniformly by the caller) so notifications read as a single professional list
// rather than a rainbow of per-type colors.
export function getNotificationIcon(type: NotificationType): LucideIcon {
  return ICONS[type] || Bell;
}

function extractAfter(verb: string, prefix: string): string {
  const idx = verb.toLowerCase().indexOf(prefix.toLowerCase());
  if (idx === -1) return '';
  return verb.slice(idx + prefix.length).trim();
}

// Mobile is English-only (Faz 1 has no multi-language support — see strings.ts), so this
// reads `strings.verb*` directly instead of taking web's `t: Translate` callback param.
export function getNotificationText(type: NotificationType, verb: string): string {
  switch (type) {
    case 'like':
      if (verb.includes('review')) return strings.verbLikedYourReview;
      if (verb.includes('comment')) return strings.verbLikedYourComment;
      return strings.verbLikedYourPost;
    case 'mention':
      if (verb.includes('comment')) return strings.verbMentionedYouComment;
      return strings.verbMentionedYouPost;
    case 'reply':
      if (verb.includes('review')) return strings.verbRepliedYourReview;
      if (verb.includes('comment')) return strings.verbRepliedYourComment;
      return strings.verbRepliedYourPost;
    case 'comment_review':
      return strings.verbCommentedYourReview;
    case 'repost':
      return strings.verbRepostedYourPost;
    case 'quote':
      return strings.verbQuotedYourPost;
    case 'follow':
      return strings.verbFollowedYou;
    case 'follow_request':
      return strings.verbRequestedFollowYou;
    case 'follow_request_accepted':
      return strings.verbAcceptedFollowRequest;
    case 'project_invite':
      return strings.verbInvitedYouToJoin;
    case 'project_invite_accepted':
      return strings.verbAcceptedProjectInvite;
    case 'project_followed':
      return strings.verbFollowedYourProject;
    case 'group_invite':
      return strings.verbGroupChatInvite;
    case 'message_request':
      return strings.verbSentMessageRequest;
    case 'message_request_accepted':
      return strings.verbAcceptedMessageRequest;
    case 'group_invite_accepted':
      return strings.verbAcceptedGroupInvite;
    case 'playtest_feedback': {
      const projectName = extractAfter(verb, 'left playtest feedback on ');
      return projectName ? `${strings.verbLeftPlaytestFeedback} ${projectName}` : strings.verbLeftPlaytestFeedback;
    }
    case 'org_invite': {
      const orgName = extractAfter(verb, 'invited you to join ');
      return orgName ? `${strings.verbInvitedYouToJoin} ${orgName}` : strings.verbInvitedYouToJoin;
    }
    case 'org_invite_accepted': {
      const orgName = extractAfter(verb, 'accepted your invitation to join ');
      return orgName ? `${strings.verbAcceptedOrgInvite} ${orgName}` : strings.verbAcceptedOrgInvite;
    }
    case 'org_ownership_transfer_to_you': {
      const match = verb.match(/^transferred ownership of (.+) to you$/i);
      const orgName = match ? match[1] : '';
      return strings.verbTransferredOwnershipToYou.replace('{org}', orgName);
    }
    case 'org_ownership_transfer_confirmation': {
      const match = verb.match(/^transferred ownership of (.+) to (.+)$/i);
      const orgName = match ? match[1] : '';
      const username = match ? match[2] : '';
      return strings.verbTransferredOwnershipConfirmation.replace('{org}', orgName).replace('{username}', username);
    }
    case 'steam_sync_success':
      // Backend bakes synced/total counts directly into the sentence — no structured
      // data to re-translate, shown as-is (known i18n limitation, same as web).
      return verb;
    case 'steam_sync_failed':
      return strings.systemSteamSyncFailed;
    default:
      return verb;
  }
}

// Self-authored notifications (actor === recipient) that shouldn't be rendered as
// "{actor} did X" — they get a plain icon+message row instead.
export function isSystemNotification(type: NotificationType): boolean {
  return type === 'steam_sync_success' || type === 'steam_sync_failed' || type === 'org_ownership_transfer_confirmation';
}

// Steam sync notifications carry no backend `target`, so the client derives their link
// itself; other system types (ownership transfer) fall back to whatever target_url the
// backend computed — then immediately through the mobile allowlist below.
export function getSystemTargetUrl(type: NotificationType, username: string, targetUrl?: string | null): string | null {
  if (type === 'steam_sync_success' || type === 'steam_sync_failed') return `/${username}/games`;
  return targetUrl || null;
}

export type InviteEndpoints = {
  accept: string;
  decline: string;
  declineMethod: 'post' | 'delete';
};

// Centralizes accept/decline routing for the three invite kinds — fixes a real bug where
// group-chat invites (target = a Conversation id) were being POSTed to the organisation-
// invitations endpoint because both shared the generic "invited" substring check. These
// are plain API calls, independent of whether mobile has a screen for the target yet
// (group chat/project/org screens don't — Faz 5/6 — but accepting/declining the invite
// itself works regardless).
export function getInviteEndpoints(type: NotificationType, targetId: number): InviteEndpoints {
  if (type === 'project_invite') {
    return {
      accept: `/project-members/${targetId}/accept/`,
      decline: `/project-members/${targetId}/`,
      declineMethod: 'delete',
    };
  }
  if (type === 'group_invite') {
    return {
      accept: `/conversations/${targetId}/accept-invite/`,
      decline: `/conversations/${targetId}/decline-invite/`,
      declineMethod: 'post',
    };
  }
  return {
    accept: `/organisation-invitations/${targetId}/accept/`,
    decline: `/organisation-invitations/${targetId}/decline/`,
    declineMethod: 'post',
  };
}

export function isInviteType(type: NotificationType): boolean {
  return type === 'project_invite' || type === 'org_invite' || type === 'group_invite';
}

export function getFilterGroup(type: NotificationType): 'mentions' | 'follow_requests' | null {
  if (type === 'mention' || type === 'reply' || type === 'comment_review') return 'mentions';
  if (type === 'follow_request') return 'follow_requests';
  return null;
}

// Faz 4 decision 6: a notification's target_url can point at a screen mobile doesn't have
// yet (organisation/project profiles — Faz 6, now shipped). This allowlist is mobile-only
// (web has no equivalent — every target_url it produces has a real page): it lets a tap
// through only to routes that actually exist right now, so tapping an org-invite
// notification does nothing instead of `router.push`-ing into a route Expo Router can't
// resolve. No `/news/<id>` pattern is added here — confirmed via
// backend/api/serializers.py's get_target_url that no notification type ever produces
// one (post/review likes-replies-mentions on a news comment resolve to that post's own
// /status/<id>, not a news route).
const ALLOWED_TARGET_PATTERNS = [
  /^\/[^/]+$/, // /<username>
  /^\/[^/]+\/status\/[^/]+$/, // /<username>/status/<id>
  /^\/[^/]+\/review\/[^/]+$/, // /<username>/review/<id>
  /^\/[^/]+\/games$/, // /<username>/games
  /^\/messages\/\d+$/, // /messages/<id> (conversation thread — Faz 5 Grup I)
  /^\/projects\/\d+$/, // /projects/<id> (project_invite(_accepted), project_followed — Faz 6)
  /^\/organisations\/[^/]+$/, // /organisations/<slug> (org_invite(_accepted), ownership transfer — Faz 6)
];

// Web's target_url for conversation-related notifications (message_request, group_invite,
// and their *_accepted variants — see backend/api/serializers.py:408) uses a query-param
// shape matching its own single-page inbox+thread layout: `/messages?chatId=<id>`.
// Mobile's thread screen is a separate pushed route with a path param instead
// ((tabs)/messages/[id].tsx) — this rewrites the one shape into the other before the
// allowlist check above, which only recognizes the path-param form.
function translateTargetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/^\/messages\?chatId=(\d+)$/);
  return match ? `/messages/${match[1]}` : url;
}

export function getMobileTargetHref(url: string | null | undefined): string | null {
  const translated = translateTargetUrl(url);
  if (!translated) return null;
  return ALLOWED_TARGET_PATTERNS.some((pattern) => pattern.test(translated)) ? translated : null;
}
