import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Check, Crown, X } from 'lucide-react-native';

import { Role } from '@/types';
import { strings } from '@/lib/strings';

interface RoleSelectModalProps {
  visible: boolean;
  title: string;
  roles: Role[];
  selectedRoleId: number | null;
  onSelect: (roleId: number) => void;
  onClose: () => void;
  /** Only passed when the viewer is the organisation's actual owner (see
   * RoleSelectDrawer.tsx's own comment — never shown for project scope). */
  onTransferOwnership?: () => void;
}

// Port of frontend/src/components/team/RoleSelectDrawer.tsx — a bottom-anchored Modal
// here (matching this app's other bottom-sheet-style pickers) rather than a side drawer,
// since RN has no direct equivalent of web's slide-in-from-the-edge SideDrawer and a
// sheet is this app's own established substitute for that pattern elsewhere.
export default function RoleSelectModal({
  visible,
  title,
  roles,
  selectedRoleId,
  onSelect,
  onClose,
  onTransferOwnership,
}: RoleSelectModalProps) {
  const assignableRoles = roles.filter((r) => r.is_default_for !== 'owner');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/70" onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} className="max-h-[80%] rounded-t-2xl border-t border-zinc-800 bg-zinc-900">
          <View className="flex-row items-center justify-between border-b border-zinc-800 p-4">
            <Text className="text-base font-bold text-white">{title}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={18} color="#71717a" />
            </Pressable>
          </View>

          <ScrollView className="p-4" contentContainerStyle={{ gap: 8 }}>
            {onTransferOwnership && (
              <Pressable
                onPress={onTransferOwnership}
                className="flex-row items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3.5"
              >
                <Crown size={16} color="#fbbf24" />
                <View className="flex-1">
                  <Text className="text-sm font-bold text-amber-400">{strings.makeOwner}</Text>
                  <Text className="mt-0.5 text-xs leading-relaxed text-amber-400/70">{strings.transferOwnershipDesc}</Text>
                </View>
              </Pressable>
            )}
            {assignableRoles.map((role) => {
              const selected = selectedRoleId === role.id;
              return (
                <Pressable
                  key={role.id}
                  onPress={() => onSelect(role.id)}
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
            {assignableRoles.length === 0 && !onTransferOwnership && (
              <Text className="py-8 text-center text-sm text-zinc-600">{strings.noRolesAvailableYet}</Text>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
