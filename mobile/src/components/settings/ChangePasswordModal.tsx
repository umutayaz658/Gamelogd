import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Lock, X } from 'lucide-react-native';

import api from '@/lib/api';
import { setToken } from '@/lib/secureStore';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';

interface ChangePasswordModalProps {
  onClose: () => void;
}

// Port of settings/page.tsx's Change Password modal. The backend rotates the auth
// token on a successful change (so a previously-issued, possibly-stolen token can't
// outlive it) and returns the fresh one — web adopts it via its own cookie-mode
// setAccessToken; mobile is always header-mode, so the equivalent is writing the new
// token straight into secure storage (no need to touch AuthContext's `user` state,
// nothing about the account identity itself changed).
//
// No own `<Modal>` wrapper (unlike this component's earlier version) — this, plus
// ChangeEmailModal/DeleteAccountModal, are only ever rendered one at a time from a single
// shared `<Modal>` the parent (settings/account.tsx) owns, so mounting all three as
// separate sibling `<Modal>`s (even with only one `visible`) doesn't reintroduce the
// "multiple sibling Modals" jank already found and fixed once in Phase 2.
export default function ChangePasswordModal({ onClose }: ChangePasswordModalProps) {
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reset = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (newPassword !== confirmPassword) {
      toast.error(strings.errorPasswordsMatch);
      return;
    }
    setIsSubmitting(true);
    try {
      const { data } = await api.post<{ token?: string }>('/users/change-password/', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      if (data?.token) await setToken(data.token);
      toast.success(strings.successPasswordChange);
      handleClose();
    } catch {
      // Logs only that it failed — never the error response/request payload, which
      // carries the submitted passwords in plain text.
      console.error('Change password failed');
      toast.error(strings.errorPasswordChange);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
      <View className="mb-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Lock size={20} color="#10b981" />
          <Text className="text-xl font-bold text-white">{strings.changePassword}</Text>
        </View>
        <Pressable onPress={handleClose}>
          <X size={20} color="#a1a1aa" />
        </Pressable>
      </View>

      <View className="gap-4">
        <View className="gap-1">
          <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.currentPassword}</Text>
          <TextInput
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
          />
        </View>
        <View className="gap-1">
          <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.newPassword}</Text>
          <TextInput
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
          />
        </View>
        <View className="gap-1">
          <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.confirmNewPassword}</Text>
          <TextInput
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
          />
        </View>

        <View className="flex-row justify-end gap-3 pt-2">
          <Pressable onPress={handleClose} className="rounded-lg px-4 py-2">
            <Text className="text-sm font-medium text-zinc-400">{strings.cancel}</Text>
          </Pressable>
          <Pressable
            onPress={handleSubmit}
            disabled={isSubmitting || !currentPassword || !newPassword || !confirmPassword}
            className="flex-row items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 disabled:opacity-50"
          >
            {isSubmitting && <ActivityIndicator size="small" color="#ffffff" />}
            <Text className="text-sm font-medium text-white">{strings.updatePassword}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
