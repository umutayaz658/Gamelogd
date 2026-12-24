import { ReactNode, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import useSWR from 'swr';
import { Check, FolderKanban, Layout, Search, Settings, Users2 } from 'lucide-react-native';

import api, { fetcher, unwrapList } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useToast } from '@/context/ToastContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { useMemberPermissions } from '@/lib/hooks/useMemberPermissions';
import { strings } from '@/lib/strings';
import { Organisation, OrganisationInvitation, PermissionHierarchy, Post, Project, Role } from '@/types';
import EntityHeader from '@/components/entity/EntityHeader';
import ProjectCardReadOnly from '@/components/entity/ProjectCardReadOnly';
import PostCardReadOnly from '@/components/feed/PostCardReadOnly';
import MemberManagerSection from '@/components/team/MemberManagerSection';
import RolesManagerModal from '@/components/team/RolesManagerModal';

type Tab = 'projects' | 'devlogs' | 'team';
type TeamSectionItem = { kind: 'team-section' };

const TABS: { key: Tab; label: string; Icon: typeof FolderKanban }[] = [
  { key: 'projects', label: strings.projects, Icon: FolderKanban },
  { key: 'devlogs', label: strings.devlogs, Icon: Layout },
  { key: 'team', label: strings.team, Icon: Users2 },
];

// Faz 6 Grup B, steps 4-8: header + Projects/Devlogs/Team tabs (MemberManagerSection:
// search/invite/remove/role-assign) + RolesManagerModal (custom role CRUD) + the
// pending-invitation accept/decline banner, all permission-gated the same way web is.
export default function OrganisationDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const bottomInset = useBottomInset();
  const onScroll = useHideOnScroll();
  const [activeTab, setActiveTab] = useState<Tab>('projects');
  const [projectQuery, setProjectQuery] = useState('');
  const [rolesManagerVisible, setRolesManagerVisible] = useState(false);
  const [inviteActionLoading, setInviteActionLoading] = useState(false);

  const { data: organisation, isLoading, mutate } = useSWR<Organisation>(
    slug ? `/organisations/${slug}/` : null,
    fetcher
  );
  const { data: projectsData } = useSWR<Project[] | { results: Project[] }>(
    slug ? `/projects/?organisation_slug=${slug}` : null,
    fetcher
  );
  const { data: devlogsData } = useSWR<Post[] | { results: Post[] }>(
    slug ? `/posts/?organisation_slug=${slug}` : null,
    fetcher
  );
  const { data: rolesData, mutate: mutateRoles } = useSWR<Role[] | { results: Role[] }>(
    organisation ? `/organisation-roles/?organisation=${organisation.id}` : null,
    fetcher
  );
  // No organisation_slug filter here on purpose — that param is admin-only server-side,
  // and a plain invitee isn't yet a member, so it would 403. The unfiltered endpoint
  // already scopes results to "invitations sent to me"; narrow to this org client-side.
  const { data: invitationsData, mutate: mutateInvitations } = useSWR<OrganisationInvitation[] | { results: OrganisationInvitation[] }>(
    user ? '/organisation-invitations/' : null,
    fetcher
  );
  const { data: hierarchyData } = useSWR<{ hierarchy: PermissionHierarchy }>(
    rolesManagerVisible ? '/permission-catalog/' : null,
    fetcher
  );
  const { hasPermission } = useMemberPermissions(organisation?.id ?? null);
  const allProjects = unwrapList<Project>(projectsData);
  const projectSearch = projectQuery.trim().toLowerCase();
  const projects = projectSearch ? allProjects.filter((p) => p.title.toLowerCase().includes(projectSearch)) : allProjects;
  const devlogs = unwrapList<Post>(devlogsData);
  const roles = unwrapList<Role>(rolesData);
  const members = useMemo(() => organisation?.members ?? [], [organisation?.members]);
  const canManageRoles = hasPermission('team.role.manage');
  const viewerIsOwner = members.some((m) => m.role === 'owner' && m.user.id === user?.id);
  // Matches web's OrganisationDetailClient.tsx canManage exactly — gates the "Manage"
  // button that opens the dashboard screen (identity/settings/invites editing).
  const viewerMember = members.find((m) => m.user.id === user?.id);
  const canManage = !!viewerMember && (viewerMember.role === 'owner' || viewerMember.role === 'admin');

  const pendingInvitation = useMemo(() => {
    const invitations = unwrapList<OrganisationInvitation>(invitationsData);
    return invitations.find((inv) => inv.organisation_details.slug === slug && inv.user.id === user?.id) ?? null;
  }, [invitationsData, slug, user?.id]);

  const handleAcceptInvite = useCallback(() => {
    if (!pendingInvitation || inviteActionLoading) return;
    setInviteActionLoading(true);
    api
      .post(`/organisation-invitations/${pendingInvitation.id}/accept/`)
      .then(() => {
        mutateInvitations();
        mutate();
      })
      .catch(() => toast.error(strings.failedToAcceptInvitation))
      .finally(() => setInviteActionLoading(false));
  }, [pendingInvitation, inviteActionLoading, mutateInvitations, mutate, toast]);

  const handleDeclineInvite = useCallback(() => {
    if (!pendingInvitation || inviteActionLoading) return;
    setInviteActionLoading(true);
    api
      .post(`/organisation-invitations/${pendingInvitation.id}/decline/`)
      .then(() => mutateInvitations())
      .catch(() => toast.error(strings.failedToDeclineInvitation))
      .finally(() => setInviteActionLoading(false));
  }, [pendingInvitation, inviteActionLoading, mutateInvitations, toast]);

  const handleFollowUpdate = useCallback(
    (patch: { is_following: boolean; followers_count: number }) => {
      mutate((prev) => (prev ? { ...prev, ...patch } : prev), { revalidate: false });
    },
    [mutate]
  );

  const header = useMemo(() => {
    if (!organisation) return undefined;
    return (
      <View className="gap-4">
        <EntityHeader
          variant="organisation"
          bannerUrl={organisation.banner}
          logoUrl={organisation.logo}
          nameRow={
            <View className="flex-row items-center gap-2">
              <Text className="text-2xl font-extrabold text-white">{organisation.name}</Text>
              {organisation.is_verified && (
                <View className="rounded-lg border border-blue-500/20 bg-blue-500/10 p-0.5">
                  <Check size={14} color="#60a5fa" strokeWidth={3} />
                </View>
              )}
            </View>
          }
          metaRow={
            <Text className="font-mono text-xs text-zinc-500">/organisations/{organisation.slug}</Text>
          }
          metaDateLabel={`${strings.joined} ${new Date(organisation.created_at).toLocaleDateString()}`}
          extraActions={
            canManage ? (
              <Pressable
                onPress={() => router.push(`/organisations/${organisation.slug}/dashboard` as never)}
                className="rounded-xl border border-zinc-800 bg-zinc-900 p-2"
              >
                <Settings size={14} color="#ffffff" />
              </Pressable>
            ) : undefined
          }
          followEndpointBase={`organisations/${organisation.slug}`}
          isFollowing={!!organisation.is_following}
          followersCount={organisation.followers_count ?? 0}
          onFollowUpdate={handleFollowUpdate}
          bottomBarLeft={
            organisation.description ? (
              <Text className="text-sm leading-relaxed text-zinc-300">{organisation.description}</Text>
            ) : undefined
          }
          website={organisation.website}
          twitter={organisation.twitter}
          youtube={organisation.youtube}
          extraLinks={organisation.extra_links}
        />

        {pendingInvitation && (
          <View className="mx-4 flex-row items-center gap-2 rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2">
            <Text numberOfLines={2} className="flex-1 text-xs text-zinc-300">
              {strings.orgInviteBannerShort}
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

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className={`border-b border-zinc-800 ${activeTab === 'projects' ? 'mb-3' : 'mb-4'}`}
        >
          <View className="flex-row gap-1 px-4">
            {TABS.map(({ key, label, Icon }) => {
              const active = activeTab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setActiveTab(key)}
                  className={`flex-row items-center gap-1.5 border-b-2 px-3 pb-3 ${active ? 'border-blue-500' : 'border-transparent'}`}
                >
                  <Icon size={16} color={active ? '#ffffff' : '#71717a'} />
                  <Text className={`text-sm font-bold ${active ? 'text-white' : 'text-zinc-500'}`}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {activeTab === 'projects' && (
          <View className="-mt-1 mb-4 px-4">
            <View className="relative">
              <View className="absolute left-3 top-1/2 z-10 -translate-y-1/2">
                <Search size={16} color="#52525b" />
              </View>
              <TextInput
                value={projectQuery}
                onChangeText={setProjectQuery}
                placeholder={strings.searchProjects}
                placeholderTextColor="#52525b"
                className="rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-white"
              />
            </View>
          </View>
        )}
      </View>
    );
  }, [organisation, activeTab, handleFollowUpdate, projectQuery, pendingInvitation, inviteActionLoading, handleAcceptInvite, handleDeclineInvite, canManage]);

  const activeData = useMemo<(Project | Post | TeamSectionItem)[]>(() => {
    if (activeTab === 'projects') return projects;
    if (activeTab === 'devlogs') return devlogs;
    return [{ kind: 'team-section' }];
  }, [activeTab, projects, devlogs]);

  // The FadeIn wrap lives inside this same memoized callback (not a separate inline
  // arrow function passed to FlatList) — a wrapper recreated every render would make
  // FlatList treat renderItem's identity as changing every render regardless of how
  // well-memoized the content inside it is, defeating the memoization below entirely.
  const renderItem = useCallback(
    ({ item }: { item: Project | Post | TeamSectionItem }) => {
      let content: ReactNode;
      if (activeTab === 'projects') content = <ProjectCardReadOnly project={item as Project} />;
      else if (activeTab === 'devlogs') content = <PostCardReadOnly post={item as Post} />;
      else if (!organisation) return null;
      else
        content = (
          <MemberManagerSection
            scope="organisation"
            organisationId={organisation.id}
            organisationSlug={organisation.slug}
            members={members}
            currentUserId={user?.id}
            roles={roles}
            onRefresh={() => mutate()}
            onOpenRolesManager={() => setRolesManagerVisible(true)}
          />
        );
      return (
        <Animated.View entering={FadeIn.duration(180)}>
          <View className="px-4 pb-3">{content}</View>
        </Animated.View>
      );
    },
    [activeTab, organisation, members, roles, user, mutate]
  );

  const keyExtractor = useCallback(
    (item: Project | Post | TeamSectionItem) => (activeTab === 'team' ? 'team-section' : `${activeTab}-${(item as Project | Post).id}`),
    [activeTab]
  );

  const emptyMessage =
    activeTab === 'projects'
      ? projectSearch
        ? strings.noProjectsMatchSearch
        : strings.noProjectsFound
      : activeTab === 'devlogs'
        ? strings.noDevlogsFound
        : null;

  if (isLoading || !organisation) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <ActivityIndicator size="small" color="#3b82f6" />
      </View>
    );
  }

  return (
    <>
      <FlatList
        className="flex-1 bg-zinc-950"
        contentContainerStyle={{ paddingBottom: bottomInset }}
        data={activeData}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        numColumns={1}
        ListHeaderComponent={header}
        ListEmptyComponent={
          emptyMessage ? (
            <View className="mx-4 items-center rounded-2xl border border-zinc-800/40 bg-zinc-900/20 py-16">
              <Text className="text-zinc-500">{emptyMessage}</Text>
            </View>
          ) : undefined
        }
        onScroll={onScroll}
        scrollEventThrottle={16}
      />

      <RolesManagerModal
        visible={rolesManagerVisible}
        roleScope={{ type: 'organisation', id: organisation.id }}
        roles={roles}
        hierarchy={hierarchyData?.hierarchy ?? {}}
        canManage={canManageRoles}
        viewerIsOwner={viewerIsOwner}
        onClose={() => setRolesManagerVisible(false)}
        onChanged={() => mutateRoles()}
      />
    </>
  );
}
