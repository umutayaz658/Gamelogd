import { Linking, Pressable, Text, View } from 'react-native';
import { Calendar, ExternalLink, Gamepad2, Globe, Shuffle } from 'lucide-react-native';

import { sanitizeUrl } from '@/lib/utils';
import { strings } from '@/lib/strings';
import type { CompanyInfo } from '@/types';

const COUNTRY_MAP: Record<number, string> = {
  840: 'USA', 616: 'Poland', 392: 'Japan', 124: 'Canada',
  826: 'UK', 250: 'France', 276: 'Germany', 752: 'Sweden',
  156: 'China', 410: 'South Korea', 100: 'Bulgaria',
  380: 'Italy', 724: 'Spain', 36: 'Australia', 554: 'New Zealand',
  158: 'Taiwan', 643: 'Russia', 804: 'Ukraine', 246: 'Finland',
};

const WEBSITE_LABELS: Record<number, string> = {
  1: 'Official', 2: 'Wikia', 3: 'Wikipedia', 4: 'Facebook',
  5: 'Twitter', 6: 'Twitch', 8: 'Instagram', 9: 'YouTube',
};

interface DeveloperHeroProps {
  company: CompanyInfo;
  gameCount: number;
}

// Port of DeveloperDetailClient.tsx's hero section (mobile-width classes only — the
// md:flex-row split never applies at phone widths, so info stacks above the games-count
// card, matching what web's own mobile view renders). The two large blurred background
// glow circles are dropped (barely perceptible at 4-10% opacity even on web, not worth
// a BlurView here) but the card's own colors/borders/badges are kept exact.
export default function DeveloperHero({ company, gameCount }: DeveloperHeroProps) {
  const foundedYear = company.start_date ? new Date(company.start_date).getFullYear() : null;
  const officialWebsite = company.websites?.find((w) => w.category === 1)?.url;
  const otherWebsites = (company.websites ?? []).filter((w) => w.category !== 1);

  return (
    <View className="mb-8 overflow-hidden rounded-3xl border border-zinc-800/60 bg-zinc-900/40 p-5">
      {!!company.resolved_from && (
        <View className="mb-4 flex-row items-center gap-1.5 self-start rounded-full border border-zinc-700/50 bg-zinc-900/80 px-3 py-1.5">
          <Shuffle size={12} color="#a1a1aa" />
          <Text className="text-xs font-medium text-zinc-400">
            {strings.redirectedFrom} {company.resolved_from}
          </Text>
        </View>
      )}

      <Text className="mb-6 text-3xl font-black tracking-tight text-white">{company.name}</Text>

      <View className="mb-6 flex-row flex-wrap items-center gap-2">
        {!!foundedYear && (
          <View className="flex-row items-center gap-2 rounded-xl border border-zinc-700/50 bg-zinc-800/80 px-3 py-2">
            <Calendar size={14} color="#71717a" />
            <Text className="text-sm font-medium text-zinc-300">{strings.founded} {foundedYear}</Text>
          </View>
        )}
        {!!company.country && (
          <View className="flex-row items-center gap-2 rounded-xl border border-zinc-700/50 bg-zinc-800/80 px-3 py-2">
            <Globe size={14} color="#71717a" />
            <Text className="text-sm font-medium text-zinc-300">
              {strings.headquarteredIn} {COUNTRY_MAP[company.country] || `${strings.countryCode} ${company.country}`}
            </Text>
          </View>
        )}
      </View>

      {!!officialWebsite && (
        <Pressable
          onPress={() => Linking.openURL(sanitizeUrl(officialWebsite))}
          className="mb-6 flex-row items-center gap-2 self-start rounded-xl border border-indigo-500/20 bg-indigo-500/10 px-3 py-2"
        >
          <Globe size={14} color="#818cf8" />
          <Text className="text-sm font-semibold text-indigo-400">{strings.officialWebsite}</Text>
          <ExternalLink size={12} color="#818cf8" />
        </Pressable>
      )}

      <View className="border-l-4 border-indigo-500/50 py-1 pl-4">
        {company.description ? (
          <Text className="text-base font-medium leading-relaxed text-zinc-300">{company.description}</Text>
        ) : (
          <Text className="italic text-zinc-500">{strings.noDescriptionAvailableIgdb}</Text>
        )}
      </View>

      {otherWebsites.length > 0 && (
        <View className="mt-6 flex-row flex-wrap gap-2">
          {otherWebsites.map((w, i) => (
            <Pressable
              key={i}
              onPress={() => Linking.openURL(sanitizeUrl(w.url))}
              className="flex-row items-center gap-1.5 rounded-lg border border-zinc-700/40 bg-zinc-800/40 px-3 py-1.5"
            >
              <Text className="text-xs font-semibold text-zinc-400">{WEBSITE_LABELS[w.category] || strings.genericLinkLabel}</Text>
              <ExternalLink size={10} color="#a1a1aa" />
            </Pressable>
          ))}
        </View>
      )}

      <View className="mt-6 flex-row items-center justify-between gap-4 rounded-2xl border border-zinc-700/50 bg-zinc-800/80 p-4">
        <View className="rounded-full border border-zinc-800/80 bg-zinc-900 p-3">
          <Gamepad2 size={28} color="#e4e4e7" />
        </View>
        <View className="items-end">
          <Text className="text-4xl font-black text-white">{gameCount}</Text>
          <Text className="text-[11px] font-bold uppercase tracking-[2px] text-zinc-400">{strings.gamesListed}</Text>
        </View>
      </View>
    </View>
  );
}
