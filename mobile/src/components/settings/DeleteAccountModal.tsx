import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { AlertTriangle, X } from 'lucide-react-native';

import api from '@/lib/api';
import { strings } from '@/lib/strings';

interface DeleteAccountModalProps {
  onClose: () => void;
  onDeleted: () => void;
}

// Port of settings/page.tsx's delete-account confirmation modal. Backend does a real
// `user.delete()` — hard delete, no soft-delete/anonymize, no way back — the password
// re-entry here is the only friction standing between a tap and that, same as web.
//
// No own `<Modal>` wrapper — see ChangePasswordModal.tsx's identical note.
export default function DeleteAccountModal({ onClose, onDeleted }: DeleteAccountModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleClose = () => {
    setPassword('');
    setError('');
    onClose();
  };

  const handleSubmit = async () => {
    if (!password) {
      setError(strings.passwordRequired);
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await api.post('/users/delete-account/', { password });
      onDeleted();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setError(message || strings.errorDeleteAccount);
      setIsSubmitting(false);
    }
  };

  return (
    <View className="w-full max-w-md rounded-2xl border border-red-500/20 bg-zinc-900 p-6">
      <View className="mb-2 flex-row items-start justify-between gap-2">
        <View className="flex-1 flex-row items-center gap-2">
          <AlertTriangle size={20} color="#ef4444" />
          <Text className="flex-1 text-xl font-bold text-red-500">{strings.deleteAccountConfirmTitle}</Text>
        </View>
        <Pressable onPress={handleClose}>
          <X size={20} color="#a1a1aa" />
        </Pressable>
      </View>
      <Text className="mb-4 text-sm leading-relaxed text-zinc-400">{strings.deleteAccountConfirmDesc}</Text>

      <View className="mb-2 gap-1">
        <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.deleteAccountPasswordLabel}</Text>
        <TextInput
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            setError('');
          }}
          secureTextEntry
          onSubmitEditing={handleSubmit}
          className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
        />
        {!!error && <Text className="pt-1 text-xs text-red-500">{error}</Text>}
      </View>

      <View className="mt-4 flex-row justify-end gap-3">
        <Pressable onPress={handleClose} className="rounded-lg px-4 py-2">
          <Text className="text-sm font-medium text-zinc-400">{strings.keepAccount}</Text>
        </Pressable>
        <Pressable
          onPress={handleSubmit}
          disabled={isSubmitting}
          className="flex-row items-center gap-2 rounded-lg bg-red-600 px-4 py-2 disabled:opacity-50"
        >
          {isSubmitting && <ActivityIndicator size="small" color="#ffffff" />}
          <Text className="text-sm font-medium text-white">{strings.yesDeleteAccount}</Text>
        </Pressable>
      </View>
    </View>
  );
}
