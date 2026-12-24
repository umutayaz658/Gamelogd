import { Linking, View } from 'react-native';
import { Globe, Link as LinkIcon } from 'lucide-react-native';

import { sanitizeUrl } from '@/lib/utils';

interface SocialLinksRowProps {
  website?: string;
  twitter?: string;
  youtube?: string;
  extraLinks?: { label: string; url: string }[];
}

// Port of OrganisationDetailClient.tsx/ProjectDetailClient.tsx's social-links bar —
// icon-only here because web's own label text next to each icon is `hidden md:inline`,
// i.e. already invisible at mobile width; this isn't a mobile-specific simplification; it
// mirrors what web's mobile view itself already shows. No background/border on the icons
// (unlike profile/ProfileHeader.tsx's rounded zinc-800 buttons) — that's a different
// component on web with its own distinct style, not meant to be reused here. The follower
// count used to be rendered at the end of this row too, but now lives in EntityHeader's
// own dedicated "joined date / followers" row instead.
export default function SocialLinksRow({ website, twitter, youtube, extraLinks }: SocialLinksRowProps) {
  const hasLinks = !!website || !!twitter || !!youtube || !!(extraLinks && extraLinks.length > 0);
  if (!hasLinks) return null;

  return (
    <View className="flex-row flex-wrap items-center gap-4">
      {!!website && (
        <Globe size={16} color="#71717a" onPress={() => Linking.openURL(sanitizeUrl(website))} />
      )}
      {!!twitter && (
        <LinkIcon size={16} color="#71717a" onPress={() => Linking.openURL(sanitizeUrl(twitter))} />
      )}
      {!!youtube && (
        <LinkIcon size={16} color="#71717a" onPress={() => Linking.openURL(sanitizeUrl(youtube))} />
      )}
      {(extraLinks ?? []).map((link, i) => (
        <LinkIcon key={i} size={16} color="#71717a" onPress={() => Linking.openURL(sanitizeUrl(link.url))} />
      ))}
    </View>
  );
}
