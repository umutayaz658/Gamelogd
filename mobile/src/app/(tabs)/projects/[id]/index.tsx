import { ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import useSWR from 'swr';
import { Bug, ChevronDown, Globe, Info, Layout, Plus, Settings, Users2 } from 'lucide-react-native';

import api, { fetcher, unwrapList } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useToast } from '@/context/ToastContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { useMemberPermissions } from '@/lib/hooks/useMemberPermissions';
import { getImageUrl } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { PermissionHierarchy, Post, Project, Role } from '@/types';
import EntityHeader from '@/components/entity/EntityHeader';
import Avatar from '@/components/ui/Avatar';
import PostCardReadOnly from '@/components/feed/PostCardReadOnly';
import MemberManagerSection from '@/components/team/MemberManagerSection';
import RolesManagerModal from '@/components/team/RolesManagerModal';
import SelectPickerModal from '@/components/ui/SelectPickerModal';
import DevlogComposerModal from '@/components/project/DevlogComposerModal';
import FeedbackPanel from '@/components/project/FeedbackPanel';
import CommunityTranslationPanel from '@/components/project/CommunityTranslationPanel';

type Tab = 'devlogs' | 'about' | 'feedback' | 'translations' | 'team';
type SingleSectionItem = { kind: 'about-section' | 'feedback-section' | 'translations-section' | 'team-section' };

const TABS: { key: Tab; label: string; Icon: typeof Layout }[] = [
  { key: 'devlogs', label: strings.devlogs, Icon: Layout },
  { key: 'about', label: strings.about, Icon: Info },
  { key: 'feedback', label: strings.feedback, Icon: Bug },
  { key: 'translations', label: strings.localisation, Icon: Globe },
  { key: 'team', label: strings.team, Icon: Users2 },
];

const STATUS_BADGE_CLASSES: Record<Project['status'], string> = {
  released: 'border-emerald-500 bg-emerald-500/20',
  beta: 'border-blue-500 bg-blue-500/20',
  alpha: 'border-purple-500 bg-purple-500/20',
  in_dev: 'border-amber-500 bg-amber-500/20',
};
const STATUS_TEXT_CLASSES: Record<Project['status'], string> = {
  released: 'text-emerald-400',
  beta: 'text-blue-400',
  alpha: 'text-purple-400',
  in_dev: 'text-amber-400',
};
const STATUS_OPTIONS: { value: Project['status']; label: string }[] = [
  { value: 'in_dev', label: strings.inDevelopment },
  { value: 'alpha', label: 'Alpha' },
  { value: 'beta', label: 'Beta' },
  { value: 'released', label: strings.released },
];

function statusLabel(status: Project['status']) {
  if (status === 'in_dev') return strings.inDevelopment;
  if (status === 'released') return strings.released;
  return status;
}

// Faz 6 Grup C, steps 9-12: header (status pill, Devlog button, Created-by row) +
// Devlogs/About/Team tabs (Team reuses MemberManagerSection/RolesManagerModal with
// scope="project", exactly as Grup B wired them for organisations) + DevlogComposerModal
// + the pending-invite accept/decline banner (ProjectMember.status === 'pending', mirrors
// OrganisationDetailClient.tsx's banner one-for-one). isOwner/isAdmin/isEditor below are a
// deliberate 1:1 port of web's own local ProjectDetailClient.tsx checks (not
// useMemberPermissions) — web gates the Devlog button and status dropdown this same way,
// not through /my-permissions/, so matching it exactly is what Kural 1 requires here; the
// Team tab's own invite/remove/role actions are a separate concern already on the
// permission-catalog system via MemberManagerSection, same as organisations.
export default function ProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const bottomInset = useBottomInset();
  const onHideOnScroll = useHideOnScroll();
  const [activeTab, setActiveTab] = useState<Tab>('devlogs');
  const [rolesManagerVisible, setRolesManagerVisible] = useState(false);
  const [devlogModalVisible, setDevlogModalVisible] = useState(false);
  const [statusPickerVisible, setStatusPickerVisible] = useState(false);
  const [inviteActionLoading, setInviteActionLoading] = useState(false);

  const { data: project, isLoading, mutate } = useSWR<Project>(id ? `/projects/${id}/` : null, fetcher);
  const { data: devlogsData, mutate: mutateDevlogs } = useSWR<Post[] | { results: Post[] }>(
    id ? `/posts/?project_parent=${id}` : null,
    fetcher
  );
  const { data: rolesData, mutate: mutateRoles } = useSWR<Role[] | { results: Role[] }>(
    project ? `/organisation-roles/?project=${project.id}` : null,
    fetcher
  );
  const { data: hierarchyData } = useSWR<{ hierarchy: PermissionHierarchy }>(
    rolesManagerVisible ? '/permission-catalog/' : null,
    fetcher
  );
  const { hasPermission } = useMemberPermissions(project?.organisation ?? null, project?.id ?? null);

  const devlogs = unwrapList<Post>(devlogsData);
  const roles = unwrapList<Role>(rolesData);
  const members = useMemo(() => project?.members ?? [], [project?.members]);
  const canManageRoles = hasPermission('team.role.manage');

  const isOwner = user?.id === project?.owner.id;
  const userMember = members.find((m) => m.user.id === user?.id);
  const isAdmin = isOwner || (userMember?.role === 'admin' && userMember?.status === 'active');
  const isEditor = isAdmin || (userMember?.role === 'editor' && userMember?.status === 'active');
  const hasPendingInvite = !!userMember && userMember.status === 'pending';

  const handleAcceptInvite = useCallback(() => {
    if (!userMember || inviteActionLoading) return;
    setInviteActionLoading(true);
    api
      .post(`/project-members/${userMember.id}/accept/`)
      .then(() => mutate())
      .catch(() => toast.error(strings.failedToAcceptInvitation))
      .finally(() => setInviteActionLoading(false));
  }, [userMember, inviteActionLoading, mutate, toast]);

  const handleDeclineInvite = useCallback(() => {
    if (!userMember || inviteActionLoading) return;
    setInviteActionLoading(true);
    api
      .delete(`/project-members/${userMember.id}/`)
      .then(() => mutate())
      .catch(() => toast.error(strings.failedToDeclineInvitation))
      .finally(() => setInviteActionLoading(false));
  }, [userMember, inviteActionLoading, mutate, toast]);

  const handleFollowUpdate = useCallback(
    (patch: { is_following: boolean; followers_count: number }) => {
      mutate((prev) => (prev ? { ...prev, ...patch } : prev), { revalidate: false });
    },
    [mutate]
  );

  const handleUpdateStatus = useCallback(
    (newStatus: string) => {
      if (!project) return;
      setStatusPickerVisible(false);
      api
        .patch(`/projects/${project.id}/`, { status: newStatus })
        .then(() => mutate((prev) => (prev ? { ...prev, status: newStatus as Project['status'] } : prev), { revalidate: false }))
        .catch(() => toast.error(strings.failedToUpdateStatus));
    },
    [project, mutate, toast]
  );

  const handleDevlogPosted = useCallback(
    (post: Post) => {
      mutateDevlogs((prev) => [post, ...unwrapList<Post>(prev)], { revalidate: false });
      setDevlogModalVisible(false);
    },
    [mutateDevlogs]
  );

  const header = useMemo(() => {
    if (!project) return undefined;
    return (
      <View className="gap-4">
        <EntityHeader
          variant="project"
          bannerUrl={project.cover_image}
          logoUrl={project.logo}
          nameRow={
            <View className="flex-row flex-wrap items-center gap-2">
              <Text className="text-2xl font-extrabold text-white">{project.title}</Text>
              <View className={`rounded-full border px-2.5 py-0.5 ${STATUS_BADGE_CLASSES[project.status]}`}>
                <Text className={`text-[10px] font-bold uppercase tracking-wide ${STATUS_TEXT_CLASSES[project.status]}`}>
                  {project.status.replace(/_/g, ' ')}
                </Text>
              </View>
            </View>
          }
          metaRow={null}
          metaDateLabel={`${strings.started} ${new Date(project.created_at).toLocaleDateString()}`}
          extraActions={
            <>
              {isAdmin && (
                <Pressable
                  onPress={() => router.push(`/projects/${project.id}/dashboard` as never)}
                  className="rounded-xl border border-zinc-800 bg-zinc-900 p-2"
                >
                  <Settings size={14} color="#ffffff" />
                </Pressable>
              )}
              {isEditor && (
                <Pressable onPress={() => setDevlogModalVisible(true)} className="flex-row items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2">
                  <Plus size={14} color="#ffffff" />
                  <Text className="text-xs font-bold text-white">{strings.devlogShort}</Text>
                </Pressable>
              )}
            </>
          }
          followEndpointBase={`projects/${project.id}`}
          isFollowing={!!project.is_following}
          followersCount={project.followers_count ?? 0}
          onFollowUpdate={handleFollowUpdate}
          bottomBarLeft={
            <Pressable
              onPress={() =>
                project.organisation_details
                  ? router.push(`/organisations/${project.organisation_details!.slug}` as never)
                  : router.push(`/${project.owner.username}` as never)
              }
              className="flex-row items-center gap-2"
            >
              <Avatar
                uri={
                  project.organisation_details
                    ? getImageUrl(project.organisation_details.logo, project.organisation_details.name)
                    : getImageUrl(project.owner.avatar, project.owner.real_name || project.owner.username)
                }
                className="h-8 w-8 rounded-full bg-zinc-800"
              />
              <View>
                <Text className="text-xs text-zinc-500">{strings.createdBy}</Text>
                <Text className="text-sm font-bold text-white">
                  {project.organisation_details ? project.organisation_details.name : project.owner.real_name || project.owner.username}
                </Text>
              </View>
            </Pressable>
          }
          website={project.website}
          twitter={project.twitter}
          youtube={project.youtube}
          extraLinks={project.extra_links}
        />

        {hasPendingInvite && (
          <View className="mx-4 flex-row items-center gap-2 rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2">
            <Text numberOfLines={2} className="flex-1 text-xs text-zinc-300">
              {strings.projectInviteBannerShort}
            </Text>
            <Pressable
              onPress={handleAcceptInvite}
              disabled={inviteActionLoading}
              className={`rounded-lg bg-blue-600 px-3 py-1 ${inviteActionLoading ? 'opacity-50' : ''}`}
            >
              <Text className="text-center text-xs font-bold text-white">{strings.accept}</Text>
            </Pressable>
            <Pressable
              onPress={handleDeclineInvite}
              disabled={inviteActionLoading}
              className={`rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1 ${inviteActionLoading ? 'opacity-50' : ''}`}
            >
              <Text className="text-center text-xs font-bold text-zinc-300">{strings.decline}</Text>
            </Pressable>
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="border-b border-zinc-800">
          <View className="flex-row gap-1 px-4">
            {TABS.map(({ key, label, Icon }) => {
              const active = activeTab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setActiveTab(key)}
                  className={`flex-row items-center gap-1.5 border-b-2 px-3 pb-3 ${active ? 'border-emerald-500' : 'border-transparent'}`}
                >
                  <Icon size={16} color={active ? '#ffffff' : '#71717a'} />
                  <Text className={`text-sm font-bold ${active ? 'text-white' : 'text-zinc-500'}`}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
    );
  }, [project, activeTab, handleFollowUpdate, hasPendingInvite, inviteActionLoading, handleAcceptInvite, handleDeclineInvite, isAdmin, isEditor]);

  // Re-pins the outer FlatList's scroll offset across the translations tab's internal
  // strings<->contributors view switch. Contributors' first paint (before its own fetch
  // resolves) is much shorter than the translations list it replaces — if that's less than one
  // screen tall, RN clamps the scroll offset down to fit, which reads as "jumped to the top."
  // Re-asserting the pre-switch offset a few times across the transition (sync, next frame, and
  // a couple of points after Contributors' own data likely arrived) keeps the view visibly
  // still, matching explicit user feedback that it must not move at all.
  const listRef = useRef<FlatList>(null);
  const scrollOffsetRef = useRef(0);
  const lockScrollPosition = useCallback(() => {
    const y = scrollOffsetRef.current;
    const attempt = () => listRef.current?.scrollToOffset({ offset: y, animated: false });
    attempt();
    requestAnimationFrame(attempt);
    [50, 100, 200, 350].forEach((ms) => setTimeout(attempt, ms));
  }, []);

  const activeData = useMemo<(Post | SingleSectionItem)[]>(() => {
    if (activeTab === 'devlogs') return devlogs;
    if (activeTab === 'about') return [{ kind: 'about-section' }];
    if (activeTab === 'feedback') return [{ kind: 'feedback-section' }];
    if (activeTab === 'translations') return [{ kind: 'translations-section' }];
    return [{ kind: 'team-section' }];
  }, [activeTab, devlogs]);

  // The FadeIn wrap lives inside this same memoized callback (not a separate inline
  // arrow function passed to FlatList) — a wrapper recreated every render would make
  // FlatList treat renderItem's identity as changing every render regardless of how
  // well-memoized the content inside it is, defeating the memoization below entirely.
  const renderItem = useCallback(
    ({ item }: { item: Post | SingleSectionItem }) => {
      if (!project) return null;

      let content: ReactNode;
      if (activeTab === 'devlogs') content = <PostCardReadOnly post={item as Post} />;
      else if (activeTab === 'feedback') content = <FeedbackPanel projectId={project.id} organisationId={project.organisation ?? null} />;
      else if (activeTab === 'translations')
        content = <CommunityTranslationPanel projectId={project.id} organisationId={project.organisation ?? null} onViewWillChange={lockScrollPosition} />;
      else if (activeTab === 'about') {
        content = (
          <View className="gap-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <Text className="text-lg font-bold text-white">{strings.aboutProject}</Text>
            <Text className="leading-relaxed text-zinc-300">{project.description || strings.noDescriptionProvided}</Text>
            {project.tech_stack.length > 0 && (
              <View className="gap-3">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.techStack}</Text>
                <View className="flex-row flex-wrap gap-2">
                  {project.tech_stack.map((tech, i) => (
                    <View key={i} className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1">
                      <Text className="font-mono text-xs text-zinc-400">{tech}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
            <View className="gap-3 border-t border-zinc-800 pt-5">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.projectStats}</Text>
              <View className="flex-row gap-3">
                <View className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <Text className="mb-1 text-xs text-zinc-500">{strings.started}</Text>
                  <Text className="font-mono text-sm text-white">{new Date(project.created_at).toLocaleDateString()}</Text>
                </View>
                <View className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <Text className="mb-1 text-xs text-zinc-500">{strings.status}</Text>
                  {isAdmin ? (
                    <Pressable onPress={() => setStatusPickerVisible(true)} className="flex-row items-center gap-1">
                      <Text className="font-mono text-sm capitalize text-emerald-400">{statusLabel(project.status)}</Text>
                      <ChevronDown size={12} color="#34d399" />
                    </Pressable>
                  ) : (
                    <Text className="font-mono text-sm capitalize text-emerald-400">{statusLabel(project.status)}</Text>
                  )}
                </View>
              </View>
            </View>
          </View>
        );
      } else
        content = (
          <MemberManagerSection
            scope="project"
            organisationId={project.organisation ?? null}
            projectId={project.id}
            members={members}
            projectOwner={project.owner}
            currentUserId={user?.id}
            roles={roles}
            onRefresh={() => mutate()}
            onOpenRolesManager={() => setRolesManagerVisible(true)}
          />
        );

      return (
        <Animated.View entering={FadeIn.duration(180)}>
          <View className="px-4 pb-3 pt-3">{content}</View>
        </Animated.View>
      );
    },
    [activeTab, project, members, roles, user, mutate, isAdmin, lockScrollPosition]
  );

  const keyExtractor = useCallback(
    (item: Post | SingleSectionItem) => (activeTab === 'devlogs' ? `devlog-${(item as Post).id}` : activeTab),
    [activeTab]
  );

  if (isLoading || !project) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <ActivityIndicator size="small" color="#3b82f6" />
      </View>
    );
  }

  return (
    <>
      <FlatList
        ref={listRef}
        onScroll={(e) => {
          scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
          onHideOnScroll(e);
        }}
        scrollEventThrottle={16}
        className="flex-1 bg-zinc-950"
        contentContainerStyle={{ paddingBottom: bottomInset }}
        data={activeData}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        numColumns={1}
        ListHeaderComponent={header}
        ListEmptyComponent={
          activeTab === 'devlogs' ? (
            <View className="mx-4 items-center rounded-2xl border border-zinc-800/40 bg-zinc-900/20 py-16">
              <Text className="text-zinc-500">{strings.noDevlogsYet}</Text>
            </View>
          ) : undefined
        }
      />

      <RolesManagerModal
        visible={rolesManagerVisible}
        roleScope={{ type: 'project', id: project.id, organisationId: project.organisation ?? 0 }}
        roles={roles}
        hierarchy={hierarchyData?.hierarchy ?? {}}
        canManage={canManageRoles}
        onClose={() => setRolesManagerVisible(false)}
        onChanged={() => mutateRoles()}
      />

      <DevlogComposerModal
        visible={devlogModalVisible}
        projectId={project.id}
        projectTitle={project.title}
        onClose={() => setDevlogModalVisible(false)}
        onPosted={handleDevlogPosted}
      />

      <SelectPickerModal
        visible={statusPickerVisible}
        onClose={() => setStatusPickerVisible(false)}
        title={strings.status}
        options={STATUS_OPTIONS}
        value={project.status}
        onSelect={handleUpdateStatus}
      />
    </>
  );
}
