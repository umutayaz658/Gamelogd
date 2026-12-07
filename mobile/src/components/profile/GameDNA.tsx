import { Pressable, Text, View } from 'react-native';
import { ArrowRight, Clock, Dna, Gamepad2 } from 'lucide-react-native';
import { router } from 'expo-router';

import { strings } from '@/lib/strings';

export interface GameDNAStat {
  name: string;
  percentage: number;
  color: string;
  total_hours?: number;
  game_count?: number;
}

export interface GameDNAStats {
  genres: GameDNAStat[];
}

interface GameDNAProps {
  stats: GameDNAStats;
  username?: string;
  // When false, renders only the bar list (no card wrapper/own header) — used by
  // the Recommended screen's filter row, which supplies its own heading instead
  // of stacking a second "Game DNA" title. See frontend/src/components/Profile/
  // GameDNA.tsx's own showHeader prop (mirrored 1:1).
  showHeader?: boolean;
}

// Backend (`game-dna` action in views.py) always returns a hex string already —
// this fallback only guards against a missing/malformed value, not the legacy
// Tailwind-class format web's own getHexColor() also handles (mobile never reads
// that old format, so that branch isn't ported).
function getHexColor(colorStr: string | undefined): string {
  if (colorStr && colorStr.startsWith('#')) return colorStr;
  return '#10b981';
}

function formatHours(hours: number): string {
  if (hours >= 1000) return `${(hours / 1000).toFixed(1)}k`;
  if (hours >= 100) return `${Math.round(hours)}`;
  return `${hours}`;
}

function formatHoursWithUnit(hours: number): string {
  return `${formatHours(hours)}h`;
}

// Mirrors frontend/src/components/Profile/GameDNA.tsx. Share-as-image (`ShareCardModal`)
// is out of scope on mobile (Faz 2 decision 5) — unlike web, the "View Full Library"
// arrow is NOT gated behind the same `username` condition as a share button here, since
// there's no share button to gate in the first place.
export default function GameDNA({ stats, username, showHeader = true }: GameDNAProps) {
  const genresList = stats?.genres || [];
  const totalHours = genresList.reduce((sum, s) => sum + (s.total_hours || 0), 0);

  if (genresList.length === 0) return null;

  const content = (
    <View className="gap-4">
      {genresList.map((stat) => (
        <View key={stat.name}>
          <View className="mb-1.5 flex-row items-center justify-between">
            <Text className="text-sm font-medium text-zinc-400">{stat.name}</Text>
            <View className="flex-row items-center gap-2">
              {!!stat.total_hours && stat.total_hours > 0 && (
                <View className="flex-row items-center gap-1">
                  <Clock size={12} color="#52525c" />
                  <Text className="text-xs text-zinc-600">{formatHoursWithUnit(stat.total_hours)}</Text>
                </View>
              )}
              {!!stat.game_count && stat.game_count > 0 && (
                <View className="flex-row items-center gap-1">
                  <Gamepad2 size={12} color="#52525c" />
                  <Text className="text-xs text-zinc-600">{stat.game_count}</Text>
                </View>
              )}
              <Text className="text-sm font-bold text-white">{stat.percentage}%</Text>
            </View>
          </View>
          <View className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <View style={{ width: `${stat.percentage}%`, backgroundColor: getHexColor(stat.color) }} className="h-full rounded-full" />
          </View>
        </View>
      ))}
    </View>
  );

  if (!showHeader) return content;

  return (
    <View className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
      <View className="mb-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Dna size={20} color="#10b981" />
          <Text className="font-bold text-zinc-100">{strings.gameDna}</Text>
        </View>
        <View className="flex-row items-center gap-3">
          {totalHours > 0 && (
            <View className="flex-row items-center gap-1.5">
              <Clock size={12} color="#71717a" />
              <Text className="text-xs text-zinc-500">
                {formatHoursWithUnit(totalHours)} {strings.totalLabel}
              </Text>
            </View>
          )}
          {!!username && (
            <Pressable
              onPress={() => router.navigate(`/${username}/games` as never)}
              accessibilityLabel={strings.viewFullLibrary}
              className="rounded-lg p-1.5"
            >
              <ArrowRight size={16} color="#a1a1aa" />
            </Pressable>
          )}
        </View>
      </View>

      {content}
    </View>
  );
}
