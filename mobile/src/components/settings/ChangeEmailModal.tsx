import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Mail, X } from 'lucide-react-native';

import api from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';

interface ChangeEmailModalProps {
  onClose: () => void;
  onEmailChanged: (newEmail: string) => void;
}

type Step = 'input' | 'code';

// Port of settings/page.tsx's Change Email modal — 2-step request/confirm, same
// verification-code pattern as registration. `email` on the User model is otherwise
// read-only everywhere (see backend's UserSerializer) — this pair is the only way it
// ever changes.
//
// No own `<Modal>` wrapper — see ChangePasswordModal.tsx's identical note.
export default function ChangeEmailModal({ onClose, onEmailChanged }: ChangeEmailModalProps) {
  const toast = useToast();
  const [step, setStep] = useState<Step>('input');
  const [newEmail, setNewEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reset = () => {
    setStep('input');
    setNewEmail('');
    setCode('');
    setError('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleRequestCode = async () => {
    if (!newEmail.trim()) {
      setError(strings.newEmailRequired);
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await api.post('/users/request-email-change/', { new_email: newEmail.trim() });
      setStep('code');
    } catch (err) {
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setError(message || 'Failed to send verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmCode = async () => {
    if (!code.trim()) {
      setError(strings.verificationCodeRequired);
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      const { data } = await api.post<{ email: string }>('/users/confirm-email-change/', { code: code.trim() });
      onEmailChanged(data.email);
      toast.success(strings.successEmailChange);
      handleClose();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setError(message || 'Invalid or expired verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
      <View className="mb-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Mail size={20} color="#10b981" />
          <Text className="text-xl font-bold text-white">{strings.changeEmail}</Text>
        </View>
        <Pressable onPress={handleClose}>
          <X size={20} color="#a1a1aa" />
        </Pressable>
      </View>

      {step === 'input' ? (
            <View className="gap-4">
              <View className="gap-1">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.newEmailLabel}</Text>
                <TextInput
                  value={newEmail}
                  onChangeText={(text) => {
                    setNewEmail(text);
                    setError('');
                  }}
                  placeholder={strings.newEmailPlaceholder}
                  placeholderTextColor="#52525b"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
                />
                {!!error && <Text className="pt-1 text-xs text-red-500">{error}</Text>}
              </View>
              <View className="flex-row justify-end gap-3 pt-2">
                <Pressable onPress={handleClose} className="rounded-lg px-4 py-2">
                  <Text className="text-sm font-medium text-zinc-400">{strings.cancel}</Text>
                </Pressable>
                <Pressable
                  onPress={handleRequestCode}
                  disabled={isSubmitting}
                  className="flex-row items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 disabled:opacity-50"
                >
                  {isSubmitting && <ActivityIndicator size="small" color="#ffffff" />}
                  <Text className="text-sm font-medium text-white">{strings.sendVerificationCode}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="gap-4">
              <Text className="text-sm leading-relaxed text-zinc-400">
                {strings.emailChangeCodeSentDesc} <Text className="font-medium text-white">{newEmail}</Text>
              </Text>
              <View className="gap-1">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">{strings.verificationCodeLabel}</Text>
                <TextInput
                  value={code}
                  onChangeText={(text) => {
                    setCode(text.replace(/\D/g, ''));
                    setError('');
                  }}
                  placeholder={strings.verificationCodePlaceholder}
                  placeholderTextColor="#52525b"
                  keyboardType="number-pad"
                  maxLength={6}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-center text-lg tracking-[8px] text-white"
                />
                {!!error && <Text className="pt-1 text-xs text-red-500">{error}</Text>}
              </View>
              <View className="flex-row justify-end gap-3 pt-2">
                <Pressable
                  onPress={() => {
                    setStep('input');
                    setCode('');
                    setError('');
                  }}
                  className="rounded-lg px-4 py-2"
                >
                  <Text className="text-sm font-medium text-zinc-400">{strings.cancel}</Text>
                </Pressable>
                <Pressable
                  onPress={handleConfirmCode}
                  disabled={isSubmitting}
                  className="flex-row items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 disabled:opacity-50"
                >
                  {isSubmitting && <ActivityIndicator size="small" color="#ffffff" />}
                  <Text className="text-sm font-medium text-white">{strings.confirmEmailChange}</Text>
                </Pressable>
              </View>
            </View>
          )}
    </View>
  );
}
