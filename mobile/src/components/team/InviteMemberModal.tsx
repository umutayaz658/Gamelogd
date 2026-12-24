import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ArrowLeft, Check, Mail, Search, UserPlus, X } from 'lucide-react-native';

import api from '@/lib/api';
import Avatar from '@/components/ui/Avatar';
import { getImageUrl, formatHandle } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import type { Role } from '@/types';

interface MemberUser {
  id: number;
  username: string;
  real_name?: string;
  avatar?: string | null;
}

interface InviteMemberModalProps {
  visible: boolean;
  scope: 'organisation' | 'project';
  organisationId: number | null;
  organisationSlug?: string;
  projectId?: number;
  roles: Role[];
  /** Only set for a project that belongs to an organisation — enables "quick add from
   * organisation" below, same as web's InviteModal.tsx. */
  quickAddOrganisationId?: number;
  excludeUserIds: number[];
  onClose: () => void;
  onInvited: (username?: string) => void;
}

function legacyRoleForPick(scope: 'organisation' | 'project', pickedRole: Role) {
  if (pickedRole.is_default_for === 'admin') return 'admin';
  if (pickedRole.is_default_for === 'member') return scope === 'project' ? 'participant' : 'member';
  return scope === 'project' ? 'participant' : 'member';
}

// Port of frontend/src/components/team/{InviteModal,InviteMemberButton}.tsx combined
// into one component — mobile has no separate "trigger button" wrapper component
// elsewhere in this codebase (the calling screen just renders a Pressable + this modal
// directly, same as every other modal here).
export default function InviteMemberModal({
  visible,
  scope,
  organisationId,
  organisationSlug,
  projectId,
  roles,
  quickAddOrganisationId,
  excludeUserIds,
  onClose,
  onInvited,
}: InviteMemberModalProps) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MemberUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [quickAddCandidates, setQuickAddCandidates] = useState<MemberUser[]>([]);
  const [orgSearchQuery, setOrgSearchQuery] = useState('');
  const [step, setStep] = useState<'browse' | 'role'>('browse');
  const [pendingUser, setPendingUser] = useState<MemberUser | null>(null);
  const [pickedRoleId, setPickedRoleId] = useState<number | null>(null);
  const [sending, setSending] = useState(false);

  // Resetting the form when the modal closes is a pure state update, done synchronously
  // during render rather than as an effect's first branch (same pattern this project
  // already uses elsewhere — see InviteMemberButton.tsx's own comment on the frontend
  // side, and useMemberPermissions-adjacent call sites on this one).
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (!visible) {
      setQuery('');
      setResults([]);
      setOrgSearchQuery('');
      setStep('browse');
      setPendingUser(null);
      setPickedRoleId(null);
    }
  }

  useEffect(() => {
    if (!visible) return;
    const delay = setTimeout(() => {
      if (!query.trim()) {
        setResults([]);
        return;
      }
      setSearching(true);
      api
        .get(`/users/?search=${encodeURIComponent(query.trim())}`)
        .then((res) => setResults(res.data.results ?? res.data))
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 400);
    return () => clearTimeout(delay);
  }, [query, visible]);

  const quickAddFetchKey = `${visible}:${quickAddOrganisationId}`;
  const [prevQuickAddFetchKey, setPrevQuickAddFetchKey] = useState(quickAddFetchKey);
  if (quickAddFetchKey !== prevQuickAddFetchKey) {
    setPrevQuickAddFetchKey(quickAddFetchKey);
    if (!visible || !quickAddOrganisationId) setQuickAddCandidates([]);
  }

  useEffect(() => {
    if (!visible || !quickAddOrganisationId) return;
    const exclude = new Set(excludeUserIds);
    api
      .get(`/organisation-members/?organisation=${quickAddOrganisationId}`)
      .then((res) => {
        const members = res.data.results ?? res.data;
        setQuickAddCandidates(
          members.filter((m: { user: MemberUser }) => !exclude.has(m.user.id)).map((m: { user: MemberUser }) => m.user)
        );
      })
      .catch(() => setQuickAddCandidates([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, quickAddOrganisationId]);

  const excludeIds = new Set(excludeUserIds);
  const filteredResults = results.filter((u) => !excludeIds.has(u.id));
  const filteredQuickAdd = quickAddCandidates.filter(
    (u) => !orgSearchQuery.trim() || (u.real_name || u.username).toLowerCase().includes(orgSearchQuery.trim().toLowerCase())
  );
  const assignableRoles = roles.filter((r) => r.is_default_for !== 'owner');

  const openRoleStep = (u: MemberUser) => {
    setPendingUser(u);
    setPickedRoleId(null);
    setStep('role');
  };

  const confirmInvite = () => {
    if (!pendingUser || pickedRoleId === null || sending) return;
    const pickedRole = roles.find((r) => r.id === pickedRoleId);
    if (!pickedRole) return;
    const legacyRole = legacyRoleForPick(scope, pickedRole);

    setSending(true);
    const request =
      scope === 'project'
        ? api.post('/project-members/', { project: projectId, user_id: pendingUser.id, role: legacyRole, custom_role: pickedRoleId })
        : api.post(`/organisations/${organisationSlug}/invite/`, { user_id: pendingUser.id, role: legacyRole, custom_role: pickedRoleId });

    request
      .then(() => onInvited(pendingUser.username))
      .catch((err) => toast.error(err.response?.data?.detail || err.response?.data?.error || strings.failedToInviteMember))
      .finally(() => setSending(false));
  };

  const UserRow = ({ user, label, onPress }: { user: MemberUser; label: string; onPress: () => void }) => (
    <View className="flex-row items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
      <Avatar uri={getImageUrl(user.avatar, user.username)} className="h-9 w-9 rounded-full bg-zinc-800" />
      <View className="flex-1">
        <Text numberOfLines={1} className="text-sm font-semibold text-white">
          {user.real_name || user.username}
        </Text>
        <Text numberOfLines={1} className="text-xs text-zinc-500">
          {formatHandle(user.username)}
        </Text>
      </View>
      <Pressable onPress={onPress} className="flex-row items-center gap-1 rounded-lg border border-blue-500/30 bg-blue-600/20 px-2.5 py-1.5">
        <UserPlus size={12} color="#60a5fa" />
        <Text className="text-xs font-bold text-blue-400">{label}</Text>
      </Pressable>
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/70 p-4">
        <View className="h-[75%] w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
          <View className="flex-row items-center justify-between border-b border-zinc-800 p-5">
            <View className="flex-shrink flex-row items-center gap-2">
              {step === 'role' && (
                <Pressable onPress={() => setStep('browse')} hitSlop={8}>
                  <ArrowLeft size={18} color="#71717a" />
                </Pressable>
              )}
              <Mail size={18} color="#60a5fa" />
              <Text numberOfLines={1} className="flex-shrink text-base font-bold text-white">
                {step === 'role'
                  ? `${strings.roleFor} ${formatHandle(pendingUser?.username ?? '')}`
                  : `${strings.inviteMember} ${scope === 'project' ? strings.toProject : strings.memberLabel}`}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={18} color="#71717a" />
            </Pressable>
          </View>

          {step === 'browse' ? (
            <ScrollView className="flex-1 p-5" contentContainerStyle={{ gap: 16 }}>
              <View>
                <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.searchUsers}</Text>
                <View className="relative mb-3">
                  <View className="absolute left-3 top-1/2 z-10 -translate-y-1/2">
                    <Search size={16} color="#52525b" />
                  </View>
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder={strings.searchUsersPlaceholder}
                    placeholderTextColor="#52525b"
                    className="rounded-xl border border-zinc-700 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-white"
                  />
                </View>
                <View style={{ gap: 6 }}>
                  {searching && <Text className="py-4 text-center text-xs text-zinc-600">{strings.searching}</Text>}
                  {!searching && query.trim().length > 0 && filteredResults.length === 0 && (
                    <Text className="py-4 text-center text-xs text-zinc-600">{strings.noUsersFound}</Text>
                  )}
                  {!searching &&
                    filteredResults.map((u) => (
                      <UserRow key={u.id} user={u} label={strings.inviteMember} onPress={() => openRoleStep(u)} />
                    ))}
                </View>
              </View>

              {quickAddOrganisationId && (
                <View>
                  <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.addFromOrganisation}</Text>
                  <View className="relative mb-3">
                    <View className="absolute left-3 top-1/2 z-10 -translate-y-1/2">
                      <Search size={16} color="#52525b" />
                    </View>
                    <TextInput
                      value={orgSearchQuery}
                      onChangeText={setOrgSearchQuery}
                      placeholder={strings.filterOrgMembersPlaceholder}
                      placeholderTextColor="#52525b"
                      className="rounded-xl border border-zinc-700 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-white"
                    />
                  </View>
                  <View style={{ gap: 6 }}>
                    {filteredQuickAdd.length === 0 && (
                      <Text className="py-4 text-center text-xs text-zinc-600">{strings.noMatchingOrgMembers}</Text>
                    )}
                    {filteredQuickAdd.map((u) => (
                      <UserRow key={u.id} user={u} label={strings.add} onPress={() => openRoleStep(u)} />
                    ))}
                  </View>
                </View>
              )}
            </ScrollView>
          ) : (
            <>
              {pendingUser && (
                <View className="flex-row items-center gap-3 border-b border-zinc-800 p-5">
                  <Avatar uri={getImageUrl(pendingUser.avatar, pendingUser.username)} className="h-10 w-10 rounded-full bg-zinc-800" />
                  <View className="flex-1">
                    <Text numberOfLines={1} className="text-sm font-bold text-white">
                      {pendingUser.real_name || pendingUser.username}
                    </Text>
                    <Text numberOfLines={1} className="text-xs text-zinc-500">
                      {formatHandle(pendingUser.username)}
                    </Text>
                  </View>
                </View>
              )}
              <ScrollView className="flex-1 p-5" contentContainerStyle={{ gap: 8 }}>
                <Text className="mb-1 text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.pickRoleToInviteWith}</Text>
                {assignableRoles.map((role) => {
                  const selected = pickedRoleId === role.id;
                  return (
                    <Pressable
                      key={role.id}
                      onPress={() => setPickedRoleId(role.id)}
                      className={`flex-row items-start gap-3 rounded-xl border p-3.5 ${
                        selected ? 'border-blue-500/40 bg-blue-600/10' : 'border-zinc-800 bg-zinc-900/50'
                      }`}
                    >
                      <View className="flex-1">
                        <Text className="text-sm font-bold text-white">{role.name}</Text>
                        <Text className="mt-0.5 text-xs text-zinc-400">
                          {role.description || `${role.permissions.length} ${strings.permissionsCount}`}
                        </Text>
                      </View>
                      {selected && <Check size={16} color="#60a5fa" />}
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View className="flex-row gap-3 border-t border-zinc-800 p-5">
                <Pressable onPress={() => setStep('browse')} className="flex-1 items-center rounded-xl border border-zinc-700 py-2.5">
                  <Text className="text-sm text-zinc-400">{strings.back}</Text>
                </Pressable>
                <Pressable
                  onPress={confirmInvite}
                  disabled={pickedRoleId === null || sending}
                  className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 ${
                    pickedRoleId === null || sending ? 'opacity-40' : ''
                  }`}
                >
                  {sending && <ActivityIndicator size="small" color="#ffffff" />}
                  <Text className="text-sm font-bold text-white">{strings.sendInvite}</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
