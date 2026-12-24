import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Calendar } from 'lucide-react-native';

import { Image } from '@/components/ui/Image';
import { getImageUrl } from '@/lib/utils';
import { Project } from '@/types';

const STATUS_STYLE: Record<Project['status'], { bg: string; text: string }> = {
  released: { bg: 'bg-emerald-500/80', text: 'text-emerald-100' },
  beta: { bg: 'bg-blue-500/80', text: 'text-blue-100' },
  alpha: { bg: 'bg-orange-500/80', text: 'text-orange-100' },
  in_dev: { bg: 'bg-zinc-800/80', text: 'text-zinc-300' },
};

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Compact list row (not the full image-forward card frontend/src/components/ProjectCard.tsx
// still uses on desktop) — an organisation with many projects needs a fast, scannable,
// searchable list on mobile, not a tall scrollable wall of hero images; matches
// MemberManagerSection's own row style (square thumbnail + title/subtitle + trailing
// badge) so Projects/Team feel like the same design language. No owner/org byline —
// every row here already belongs to the organisation page it's rendered on.
export default function ProjectCardReadOnly({ project }: { project: Project }) {
  const statusStyle = STATUS_STYLE[project.status];

  return (
    <Pressable
      onPress={() => router.push(`/projects/${project.id}` as never)}
      className="flex-row items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3"
    >
      <View className="h-20 w-20 overflow-hidden rounded-xl bg-black">
        <Image source={{ uri: getImageUrl(project.logo) }} style={{ flex: 1 }} contentFit="cover" />
      </View>

      <View className="flex-1 gap-1">
        <Text numberOfLines={1} className="text-sm font-bold text-white">
          {project.title}
        </Text>
        <View className="flex-row items-center gap-1">
          <Calendar size={12} color="#71717a" />
          <Text className="text-xs text-zinc-500">{formatDate(project.created_at)}</Text>
        </View>
        {!!project.description && (
          <Text numberOfLines={2} className="text-xs leading-relaxed text-zinc-500">
            {project.description}
          </Text>
        )}
      </View>

      <View className={`rounded-md px-2 py-1 ${statusStyle.bg}`}>
        <Text className={`text-[10px] font-bold uppercase ${statusStyle.text}`}>
          {project.status === 'in_dev' ? 'In Dev' : project.status}
        </Text>
      </View>
    </Pressable>
  );
}
