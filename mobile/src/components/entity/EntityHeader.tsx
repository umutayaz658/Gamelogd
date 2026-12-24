import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Calendar, Users } from 'lucide-react-native';

import { strings } from '@/lib/strings';
import { Image } from '@/components/ui/Image';
import EntityFollowButton from './EntityFollowButton';
import SocialLinksRow from './SocialLinksRow';

interface EntityHeaderProps {
  /** Controls the empty-banner gradient color when there's no bannerUrl — emerald for
   * project, blue for organisation, matching web's ProjectDetailClient.tsx/
   * OrganisationDetailClient.tsx banner treatment exactly (Kural 1). */
  variant: 'organisation' | 'project';
  bannerUrl: string | null;
  logoUrl: string | null;
  /** Rendered next to the logo: name + verified badge (organisation) or name + status
   * pill (project) — the two headers diverge enough here that a single shared markup
   * block isn't worth forcing; the caller builds its own name row. */
  nameRow: ReactNode;
  /** Slug only (organisation) — sits right under nameRow. The joined/started date used
   * to live here too, but now pairs with the follower count instead (see metaDateLabel). */
  metaRow: ReactNode;
  /** "Joined <date>" (organisation) or "Started <date>" (project) — rendered in the
   * bottom bar on the same row as the follower count (date left, followers right),
   * matching web's corrected mobile-viewport layout. */
  metaDateLabel: string;
  /** Devlog button (project, editor-gated) — rendered next to the logo, before Follow.
   * Organisation has none. */
  extraActions?: ReactNode;
  followEndpointBase: string;
  isFollowing: boolean;
  followersCount: number;
  onFollowUpdate: (patch: { is_following: boolean; followers_count: number }) => void;
  /** Description text (organisation) or "Created by <org/user>" row (project — its own
   * description lives in a separate About tab, not the header, matching web exactly).
   * Pass undefined when there's no description — nothing is rendered in its place (no
   * "No description" filler), so the joined-date/followers row below becomes the first
   * line in the bar instead of leaving an empty line above it. */
  bottomBarLeft?: ReactNode;
  website?: string;
  twitter?: string;
  youtube?: string;
  extraLinks?: { label: string; url: string }[];
}

// Port of OrganisationDetailClient.tsx/ProjectDetailClient.tsx's shared header shell
// (mobile-width `flex-col` branch only — the `md:flex-row` desktop layout is out of
// scope, mobile never renders at that width). Edge-to-edge, no rounded/bordered card
// wrapper: that treatment exists on web only to sit next to its desktop left sidebar,
// which has no native-app equivalent — web's own mobile viewport was corrected to match
// this same edge-to-edge layout. The logo's bottom half sits in its own row, actions
// (extraActions + Follow) pinned to the right of it at the same height — again matching
// web's corrected mobile layout, which frees the name row below from needing to also
// carry the action buttons (the old stacked arrangement was what made this section run
// too tall on narrow screens). Deliberately no "Share as image" button — same precedent
// as GameDNA's share button (Faz 2 decision 5) and Faz 3 decision 7's ShareCard. The
// "Manage" button (icon-only here, matching web's own mobile-width treatment) IS included
// via extraActions when the caller passes it — it was wrongly excluded earlier on the
// assumption its target was part of the out-of-scope Devs workspace; it's actually a
// standalone identity/settings/invites screen also reachable from Devs, corrected per
// explicit user feedback. See organisations/[slug]/dashboard.tsx and
// projects/[id]/dashboard.tsx.
export default function EntityHeader({
  variant,
  bannerUrl,
  logoUrl,
  nameRow,
  metaRow,
  metaDateLabel,
  extraActions,
  followEndpointBase,
  isFollowing,
  followersCount,
  onFollowUpdate,
  bottomBarLeft,
  website,
  twitter,
  youtube,
  extraLinks,
}: EntityHeaderProps) {
  return (
    <View>
      <View className="h-48 bg-zinc-905">
        {bannerUrl ? (
          <Image source={{ uri: bannerUrl }} style={{ flex: 1 }} contentFit="cover" />
        ) : (
          <LinearGradient
            colors={
              variant === 'project'
                ? ['rgba(6,78,59,0.3)', 'rgba(9,9,11,0.2)', '#18181b']
                : ['rgba(30,58,138,0.3)', 'rgba(9,9,11,0.2)', '#18181b']
            }
            locations={[0, 0.5, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ flex: 1 }}
          />
        )}
      </View>

      <View className="px-4 pb-0">
        <View className="-mt-12 flex-row items-end justify-between">
          <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-3xl border-4 border-zinc-900 bg-zinc-950">
            {logoUrl && <Image source={{ uri: logoUrl }} style={{ flex: 1, width: '100%' }} contentFit="cover" />}
          </View>

          <View className="flex-row items-center gap-2 pb-1">
            {extraActions}
            <EntityFollowButton
              endpointBase={followEndpointBase}
              isFollowing={isFollowing}
              followersCount={followersCount}
              onUpdate={onFollowUpdate}
            />
          </View>
        </View>

        <View className="mt-3 gap-1">
          {nameRow}
          {metaRow}
        </View>
      </View>

      <View className="gap-3 px-4 pb-4 pt-3">
        {bottomBarLeft}

        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1">
            <Calendar size={12} color="#71717a" />
            <Text className="text-xs text-zinc-400">{metaDateLabel}</Text>
          </View>
          <View className="flex-row items-center gap-1">
            <Users size={14} color="#71717a" />
            <Text className="text-sm font-semibold text-zinc-400">
              <Text className="font-bold text-white">{followersCount}</Text> {strings.followers}
            </Text>
          </View>
        </View>

        <SocialLinksRow website={website} twitter={twitter} youtube={youtube} extraLinks={extraLinks} />
      </View>
    </View>
  );
}
