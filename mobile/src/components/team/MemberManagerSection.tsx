import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { ChevronRight, Lock, Search, Settings2, UserPlus, X } from 'lucide-react-native';

import api from '@/lib/api';
import Avatar from '@/components/ui/Avatar';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import InviteMemberModal from './InviteMemberModal';
import RoleSelectModal from './RoleSelectModal';
import { useMemberPermissions } from '@/lib/hooks/useMemberPermissions';
import { useToast } from '@/context/ToastContext';
import { getImageUrl, formatHandle } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { OrganisationMember, ProjectMember, Role, User } from '@/types';

const LEGACY_ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Developer',
  participant: 'Participant',
  editor: 'Editor',
};

interface DisplayMember {
  id: number | string;
  user: { id: number; username: string; avatar?: string | null; real_name?: string };
  role: string;
  custom_role: number | null;
  custom_role_details: { id: number; name: string; is_system: boolean } | null;
  dateLabel: string;
  isOwner: boolean;
}

function normalizeMembers(
  scope: 'organisation' | 'project',
  members: (OrganisationMember | ProjectMember)[],
  projectOwner?: User
): DisplayMember[] {
  const normalized: DisplayMember[] = members.map((m) => {
    const isPending = 'status' in m && m.status === 'pending';
    const dateValue = 'joined_at' in m ? m.joined_at : m.created_at;
    const isOwner = m.role === 'owner' || (scope === 'project' && !!projectOwner && m.user.id === projectOwner.id);
    return {
      id: m.id,
      user: { id: m.user.id, username: m.user.username, avatar: m.user.avatar, real_name: m.user.real_name },
      role: isOwner ? 'owner' : m.role,
      custom_role: isOwner ? null : m.custom_role,
      custom_role_details: isOwner ? null : m.custom_role_details,
      dateLabel: isPending ? strings.invitePending : strings.joinedOn.replace('{date}', new Date(dateValue ?? '').toLocaleDateString()),
      isOwner,
    };
  });
  if (scope === 'project' && projectOwner && !normalized.some((m) => m.user.id === projectOwner.id)) {
    normalized.unshift({
      id: `owner-${projectOwner.id}`,
      user: { id: projectOwner.id, username: projectOwner.username, avatar: projectOwner.avatar, real_name: projectOwner.real_name },
      role: 'owner',
      custom_role: null,
      custom_role_details: null,
      dateLabel: '',
      isOwner: true,
    });
  }
  return normalized.sort((a, b) => (b.isOwner ? 1 : 0) - (a.isOwner ? 1 : 0));
}

interface RoleGroup {
  label: string;
  permissionCount: number;
  members: DisplayMember[];
}

function groupByRole(displayMembers: DisplayMember[], roles: Role[]): RoleGroup[] {
  const permCountByRoleId = new Map(roles.map((r) => [r.id, r.permissions.length]));
  const groups = new Map<string, RoleGroup>();
  for (const member of displayMembers) {
    const label = member.isOwner ? 'Owner' : member.custom_role_details?.name ?? LEGACY_ROLE_LABEL[member.role] ?? member.role;
    const permissionCount = member.isOwner
      ? Number.MAX_SAFE_INTEGER
      : member.custom_role_details
        ? permCountByRoleId.get(member.custom_role_details.id) ?? 0
        : 0;
    if (!groups.has(label)) groups.set(label, { label, permissionCount, members: [] });
    groups.get(label)!.members.push(member);
  }
  return Array.from(groups.values()).sort((a, b) => b.permissionCount - a.permissionCount);
}

interface MemberManagerSectionProps {
  scope: 'organisation' | 'project';
  organisationId: number | null;
  organisationSlug?: string;
  projectId?: number;
  members: (OrganisationMember | ProjectMember)[];
  projectOwner?: User;
  currentUserId?: number;
  roles: Role[];
  onRefresh: () => void;
  /** Called after an invite/remove/role-change so the caller can refetch its own role
   * list too — role.permissions changing (e.g. after RolesManagerModal edits) isn't this
   * component's job to detect, only to re-request when something it did might affect it. */
  onRolesChanged?: () => void;
  onOpenRolesManager?: () => void;
  showInviteButton?: boolean;
}

// Port of frontend/src/components/team/MemberManager.tsx — grouped-by-role member list
// with search, invite, remove, and role-change, all permission-gated the same way web's
// is (/my-permissions/ is the single source of truth on both sides; this component only
// ever hides/shows UI based on it, the server enforces the real boundary regardless).
// RolesManagerModal (custom role CRUD) is a separate component — onOpenRolesManager lets
// the caller own that modal's own visibility instead of this one reaching further than
// its own job of listing/inviting/removing/assigning *existing* roles.
export default function MemberManagerSection({
  scope,
  organisationId,
  organisationSlug,
  projectId,
  members,
  projectOwner,
  currentUserId,
  roles,
  onRefresh,
  onOpenRolesManager,
  showInviteButton = true,
}: MemberManagerSectionProps) {
  const toast = useToast();
  const { hasPermission } = useMemberPermissions(organisationId, projectId);
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [roleModalFor, setRoleModalFor] = useState<DisplayMember | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<DisplayMember | null>(null);
  const [confirmTransferTo, setConfirmTransferTo] = useState<DisplayMember | null>(null);
  const [inviteVisible, setInviteVisible] = useState(false);

  const canAssignRoles = hasPermission('team.role.assign');
  const canManageRoles = hasPermission('team.role.manage');
  const canInvite = hasPermission('team.invite');
  const canRemove = hasPermission('team.remove');

  const displayMembers = normalizeMembers(scope, members, projectOwner);
  const viewerIsOwner = scope === 'organisation' && displayMembers.some((m) => m.isOwner && m.user.id === currentUserId);
  const roleManagementScopeId = scope === 'project' ? projectId : organisationId;

  const query = searchQuery.trim().toLowerCase();
  const searchedMembers = query
    ? displayMembers.filter(
        (m) => m.user.username.toLowerCase().includes(query) || (m.user.real_name ?? '').toLowerCase().includes(query)
      )
    : displayMembers;
  const roleGroups = groupByRole(searchedMembers, roles);

  const toggleGroup = (label: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const memberEndpoint = (id: number | string) => (scope === 'project' ? `/project-members/${id}/` : `/organisation-members/${id}/`);

  const handleChangeRole = (member: DisplayMember, roleId: number) => {
    if (member.isOwner) return;
    api
      .patch(memberEndpoint(member.id), { custom_role: roleId })
      .then(() => {
        onRefresh();
        setRoleModalFor(null);
      })
      .catch((err) => toast.error(err.response?.data?.error || err.response?.data?.custom_role?.[0] || err.response?.data?.detail || strings.failedToUpdateRole));
  };

  const handleRemoveMember = (member: DisplayMember) => {
    if (member.isOwner) return;
    api
      .delete(memberEndpoint(member.id))
      .then(onRefresh)
      .catch(() => toast.error(strings.failedToRemoveMemberGeneric))
      .finally(() => setConfirmRemove(null));
  };

  const handleTransferOwnership = (member: DisplayMember) => {
    if (!organisationSlug) return;
    api
      .post(`/organisations/${organisationSlug}/transfer-ownership/`, { new_owner_user_id: member.user.id })
      .then(onRefresh)
      .catch(() => toast.error(strings.failedToTransferOwnership))
      .finally(() => setConfirmTransferTo(null));
  };

  const excludeUserIds = displayMembers.map((m) => m.user.id);
  const quickAddOrganisationId = scope === 'project' ? organisationId ?? undefined : undefined;

  return (
    <View className="gap-4">
      <View className="flex-row items-center gap-2">
        <View className="relative flex-1">
          <View className="absolute left-3 top-1/2 z-10 -translate-y-1/2">
            <Search size={16} color="#52525b" />
          </View>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={strings.searchMembers}
            placeholderTextColor="#52525b"
            className="rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-white"
          />
        </View>
        {roleManagementScopeId && canManageRoles && onOpenRolesManager && (
          <Pressable onPress={onOpenRolesManager} className="flex-row items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2">
            <Settings2 size={16} color="#d4d4d8" />
            <Text className="text-sm font-semibold text-zinc-300">{strings.manageRoles}</Text>
          </Pressable>
        )}
        {showInviteButton && canInvite && (
          <Pressable onPress={() => setInviteVisible(true)} className="flex-row items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2">
            <UserPlus size={16} color="#ffffff" />
            <Text className="text-sm font-bold text-white">{strings.inviteMember}</Text>
          </Pressable>
        )}
      </View>

      <View className="gap-5">
        {roleGroups.map((group) => {
          const isCollapsed = collapsedGroups.has(group.label);
          return (
            <View key={group.label}>
              <Pressable onPress={() => toggleGroup(group.label)} className="mb-2 flex-row items-center gap-1.5">
                <ChevronRight size={14} color="#a1a1aa" style={{ transform: [{ rotate: isCollapsed ? '0deg' : '90deg' }] }} />
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{group.label}</Text>
                <Text className="text-[11px] text-zinc-600">({group.members.length})</Text>
              </Pressable>
              {!isCollapsed && (
                <View className="gap-3">
                  {group.members.map((member) => {
                    const effectiveLabel = member.custom_role_details?.name ?? LEGACY_ROLE_LABEL[member.role] ?? member.role;
                    const canPickRole = !member.isOwner && canAssignRoles && roles.length > 0;
                    return (
                      <View key={member.id} className="flex-row items-center gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                        <Avatar uri={getImageUrl(member.user.avatar, member.user.username)} className="h-10 w-10 rounded-xl bg-zinc-800" />
                        <View className="flex-1">
                          <Text numberOfLines={1} className="text-sm font-bold text-white">
                            {member.user.real_name || member.user.username}
                          </Text>
                          <Text numberOfLines={1} className="text-xs text-zinc-500">
                            {formatHandle(member.user.username)}
                          </Text>
                          {!!member.dateLabel && <Text className="mt-0.5 text-xs text-zinc-500">{member.dateLabel}</Text>}
                        </View>

                        <Pressable
                          onPress={() => canPickRole && setRoleModalFor(member)}
                          disabled={!canPickRole}
                          className={`flex-row items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                            canPickRole ? 'border-zinc-700 bg-zinc-900' : 'border-amber-500/20 bg-amber-500/10'
                          }`}
                        >
                          {member.custom_role_details?.is_system && <Lock size={12} color={canPickRole ? '#d4d4d8' : '#fbbf24'} />}
                          <Text className={`text-xs font-bold ${canPickRole ? 'text-zinc-200' : 'text-amber-400'}`}>{effectiveLabel}</Text>
                        </Pressable>

                        {!member.isOwner && canRemove && (
                          <Pressable onPress={() => setConfirmRemove(member)} className="rounded-lg p-1.5">
                            <X size={14} color="#52525b" />
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}
        {searchedMembers.length === 0 && (
          <Text className="py-8 text-center text-sm text-zinc-700">
            {query ? strings.noMembersMatchSearch : scope === 'project' ? strings.noMembersOnProject : strings.noMembersFound}
          </Text>
        )}
      </View>

      {roleModalFor && (
        <RoleSelectModal
          visible
          title={`${strings.roleFor} ${formatHandle(roleModalFor.user.username)}`}
          roles={roles}
          selectedRoleId={roleModalFor.custom_role}
          onSelect={(roleId) => handleChangeRole(roleModalFor, roleId)}
          onClose={() => setRoleModalFor(null)}
          onTransferOwnership={
            viewerIsOwner
              ? () => {
                  setConfirmTransferTo(roleModalFor);
                  setRoleModalFor(null);
                }
              : undefined
          }
        />
      )}

      <InviteMemberModal
        visible={inviteVisible}
        scope={scope}
        organisationId={organisationId}
        organisationSlug={organisationSlug}
        projectId={projectId}
        roles={roles}
        quickAddOrganisationId={quickAddOrganisationId}
        excludeUserIds={excludeUserIds}
        onClose={() => setInviteVisible(false)}
        onInvited={() => {
          setInviteVisible(false);
          onRefresh();
        }}
      />

      <ConfirmDialog
        visible={confirmRemove !== null}
        title={strings.removeMemberTitle}
        message={(scope === 'project' ? strings.removeMemberFromProjectDesc : strings.removeMemberFromOrgDesc).replace(
          '{username}',
          confirmRemove?.user.username ?? ''
        )}
        isDanger
        onConfirm={() => confirmRemove && handleRemoveMember(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
      />

      <ConfirmDialog
        visible={confirmTransferTo !== null}
        title={strings.transferOwnershipTitle}
        confirmText={strings.makeOwner}
        message={strings.transferOwnershipConfirmDesc.replace('{username}', confirmTransferTo?.user.username ?? '')}
        isDanger
        onConfirm={() => confirmTransferTo && handleTransferOwnership(confirmTransferTo)}
        onClose={() => setConfirmTransferTo(null)}
      />
    </View>
  );
}
