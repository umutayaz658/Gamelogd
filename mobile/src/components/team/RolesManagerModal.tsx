import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ArrowLeft, Check, Lock, Pencil, Plus, Settings2, Trash2, X } from 'lucide-react-native';

import api from '@/lib/api';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';
import type { PermissionHierarchy, Role } from '@/types';

const CATEGORY_LABEL: Record<string, string> = {
  kanban: 'Kanban',
  gdd: 'GDD Hub',
  assets: 'Asset Registry',
  localisation: 'Localisation',
  team: 'Team & Roles',
  feedback: 'Feedback',
  community_translation: 'Community Translations',
  settings: 'Settings',
};

export type RoleScope = { type: 'organisation'; id: number } | { type: 'project'; id: number; organisationId: number };

interface RolesManagerModalProps {
  visible: boolean;
  roleScope: RoleScope;
  roles: Role[];
  hierarchy: PermissionHierarchy;
  canManage: boolean;
  /** Only the organisation's actual owner may edit the Owner role's own permissions. */
  viewerIsOwner?: boolean;
  onClose: () => void;
  onChanged: () => void;
}

function tierIsSelected(keys: string[], selected: Set<string>) {
  return keys.length > 0 && keys.every((k) => selected.has(k));
}

// Port of frontend/src/components/team/RolesManagerModal.tsx — same two-step flow
// (role list -> create/edit form) as InviteMemberModal.tsx's browse/role steps. Web's
// category grid is `grid md:grid-cols-2` — i.e. single-column on its own mobile view
// already, so stacking every category full-width here is a direct port, not a deviation.
export default function RolesManagerModal({
  visible,
  roleScope,
  roles,
  hierarchy,
  canManage,
  viewerIsOwner,
  onClose,
  onChanged,
}: RolesManagerModalProps) {
  const toast = useToast();
  const [editingRole, setEditingRole] = useState<Role | 'new' | null>(null);
  const [name, setName] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set());
  const [confirmDeleteRole, setConfirmDeleteRole] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);

  // Resetting the form when the modal closes is a pure state update, done synchronously
  // during render — same pattern as InviteMemberModal.tsx's own visible-change reset.
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (!visible) {
      setEditingRole(null);
      setName('');
      setSelectedPerms(new Set());
      setConfirmDeleteRole(null);
    }
  }

  const startCreate = () => {
    setEditingRole('new');
    setName('');
    setSelectedPerms(new Set());
  };
  const startEdit = (role: Role) => {
    setEditingRole(role);
    setName(role.name);
    setSelectedPerms(new Set(role.permissions));
  };

  const canEditRole = (role: Role | 'new' | null) => {
    if (!canManage) return false;
    if (role && role !== 'new' && role.is_default_for === 'owner') return !!viewerIsOwner;
    return true;
  };
  const nameIsLocked = (role: Role | 'new' | null) => role !== null && role !== 'new' && role.is_default_for === 'owner';
  const editable = canEditRole(editingRole);

  const selectTier = (tiers: { keys: string[] }[], tierIndex: number) => {
    if (!editable) return;
    const currentHighest = tiers.reduce((highest, t, i) => (tierIsSelected(t.keys, selectedPerms) ? i : highest), -1);
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      tiers.forEach((t) => t.keys.forEach((k) => next.delete(k)));
      if (currentHighest !== tierIndex) {
        for (let i = 0; i <= tierIndex; i++) tiers[i].keys.forEach((k) => next.add(k));
      }
      return next;
    });
  };

  const save = () => {
    const permissions = Array.from(selectedPerms);
    setSaving(true);
    if (editingRole === 'new') {
      if (!name.trim()) {
        setSaving(false);
        return;
      }
      const payload: { organisation?: number; project?: number; name: string; permissions: string[] } = {
        name: name.trim(),
        permissions,
      };
      if (roleScope.type === 'project') payload.project = roleScope.id;
      else payload.organisation = roleScope.id;
      api
        .post('/organisation-roles/', payload)
        .then(() => {
          onChanged();
          setEditingRole(null);
        })
        .catch((err) => toast.error(err.response?.data?.name?.[0] || err.response?.data?.detail || strings.failedToCreateRole))
        .finally(() => setSaving(false));
    } else if (editingRole) {
      const payload: { permissions: string[]; name?: string } = { permissions };
      if (!nameIsLocked(editingRole)) payload.name = name.trim();
      api
        .patch(`/organisation-roles/${editingRole.id}/`, payload)
        .then(() => {
          onChanged();
          setEditingRole(null);
        })
        .catch((err) => toast.error(err.response?.data?.name?.[0] || err.response?.data?.detail || strings.failedToSaveRole))
        .finally(() => setSaving(false));
    } else {
      setSaving(false);
    }
  };

  const remove = (role: Role) => {
    api
      .delete(`/organisation-roles/${role.id}/`)
      .then(() => {
        onChanged();
        setConfirmDeleteRole(null);
      })
      .catch((err) => toast.error(err.response?.data?.[0] || err.response?.data?.detail || strings.failedToDeleteRole));
  };

  return (
    <>
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/70 p-4">
        <View
          className={`w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 ${
            editingRole ? 'h-[85%]' : ''
          }`}
        >
          <View className="flex-row items-center justify-between border-b border-zinc-800 p-5">
            <View className="flex-shrink flex-row items-center gap-2">
              {editingRole && (
                <Pressable onPress={() => setEditingRole(null)} hitSlop={8}>
                  <ArrowLeft size={18} color="#71717a" />
                </Pressable>
              )}
              <Settings2 size={18} color="#60a5fa" />
              <Text numberOfLines={1} className="flex-shrink text-base font-bold text-white">
                {editingRole ? (editingRole === 'new' ? strings.createRole : editingRole.name) : strings.manageRoles}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={18} color="#71717a" />
            </Pressable>
          </View>

          {!editingRole ? (
            <>
              {/* Fixed at roughly 5 rows' worth of height regardless of how many roles
                  there actually are — with fewer than 5 it just leaves breathing room below
                  the last row instead of shrinking the modal; with more, this area (not the
                  whole modal) scrolls, and Create Role stays a fixed footer below it,
                  always reachable. */}
              <ScrollView className="h-[400px] p-5" contentContainerStyle={{ gap: 8 }}>
                {roles.map((role) => (
                  <View key={role.id} className="flex-row items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
                    {role.is_system && <Lock size={14} color="#f59e0b" />}
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-white">{role.name}</Text>
                      <Text className="text-[11px] text-zinc-600">
                        {role.permissions.length} {strings.permissionsCount}
                      </Text>
                    </View>
                    {canManage && (
                      <View className="flex-row items-center gap-1">
                        {canEditRole(role) && (
                          <Pressable onPress={() => startEdit(role)} className="rounded-lg p-1.5">
                            <Pencil size={14} color="#a1a1aa" />
                          </Pressable>
                        )}
                        {!role.is_system && (
                          <Pressable onPress={() => setConfirmDeleteRole(role)} className="rounded-lg p-1.5">
                            <Trash2 size={14} color="#a1a1aa" />
                          </Pressable>
                        )}
                      </View>
                    )}
                  </View>
                ))}
              </ScrollView>
              {canManage && (
                <View className="p-5 pt-0">
                  <Pressable
                    onPress={startCreate}
                    className="flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 py-2.5"
                  >
                    <Plus size={16} color="#a1a1aa" />
                    <Text className="text-xs font-semibold text-zinc-400">{strings.createRole}</Text>
                  </Pressable>
                </View>
              )}
            </>
          ) : (
            <>
              <View className="gap-2 border-b border-zinc-800 p-5 pb-3">
                <Text className="mb-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.roleNameLabel}</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  editable={!nameIsLocked(editingRole)}
                  placeholder={strings.roleNamePlaceholder}
                  placeholderTextColor="#52525b"
                  className={`rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm text-white ${
                    nameIsLocked(editingRole) ? 'opacity-50' : ''
                  }`}
                />
                <Text className="text-[11px] text-zinc-600">{strings.permissionTierHint}</Text>
              </View>

              <ScrollView className="flex-1 p-5" contentContainerStyle={{ gap: 20, paddingBottom: 24 }}>
                {Object.entries(hierarchy).map(([cat, tiers]) => (
                  <View key={cat}>
                    <Text className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      {CATEGORY_LABEL[cat] ?? cat}
                    </Text>
                    <View style={{ gap: 6 }}>
                      {tiers.map((tier, idx) => {
                        const selected = tierIsSelected(tier.keys, selectedPerms);
                        return (
                          <Pressable
                            key={tier.label}
                            disabled={!editable}
                            onPress={() => selectTier(tiers, idx)}
                            className={`flex-row items-start gap-3 rounded-xl border p-2.5 ${
                              !editable ? 'opacity-70' : ''
                            } ${selected ? 'border-blue-500/30 bg-blue-600/10' : 'border-zinc-800 bg-zinc-900/50'}`}
                          >
                            <View className="flex-1">
                              <Text className="text-sm font-bold text-white">{tier.label}</Text>
                              <Text className="mt-0.5 text-xs leading-relaxed text-zinc-400">{tier.description}</Text>
                            </View>
                            {selected && <Check size={16} color="#60a5fa" />}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </ScrollView>

              <View className="flex-row gap-3 border-t border-zinc-800 p-5">
                <Pressable onPress={() => setEditingRole(null)} className="flex-1 items-center rounded-xl border border-zinc-700 py-2.5">
                  <Text className="text-sm text-zinc-400">{strings.back}</Text>
                </Pressable>
                <Pressable
                  onPress={save}
                  disabled={(editingRole === 'new' && !name.trim()) || !editable || saving}
                  className={`flex-1 items-center rounded-xl bg-blue-600 py-2.5 ${
                    (editingRole === 'new' && !name.trim()) || !editable || saving ? 'opacity-40' : ''
                  }`}
                >
                  <Text className="text-sm font-bold text-white">{strings.save}</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>

    <ConfirmDialog
      visible={confirmDeleteRole !== null}
      title={strings.deleteRoleTitle}
      message={strings.deleteRoleDesc.replace('{roleName}', confirmDeleteRole?.name ?? '')}
      isDanger
      onConfirm={() => confirmDeleteRole && remove(confirmDeleteRole)}
      onClose={() => setConfirmDeleteRole(null)}
    />
    </>
  );
}
