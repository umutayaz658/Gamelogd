import { Modal, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';

import { useAuthGate } from '@/context/AuthGateContext';
import { strings } from '@/lib/strings';

// The mobile answer to web's AuthRequiredModal.tsx (which embeds a full LoginCard form
// inline so the visitor never leaves the page, with per-action copy e.g. "Sign in to
// like this post"). Mobile reuses CoverPage.tsx's own "Get Started" auth card verbatim —
// same chrome, same fixed subtitle, same Login/Sign Up buttons — rather than a different
// message per AuthGateAction: the user asked for the one familiar card everywhere
// instead of maintaining a separate string per gated action. Tapping either button
// navigates to the real (auth)/login or (auth)/register screen, same as everywhere else
// in the app. Deliberately missing CoverPage's "Continue without logging in" row: it
// would be a non-sequitur here (you're already using the app as a guest, that's *why*
// this prompt showed up). Closes on the X or a backdrop tap, matching every other
// modal's pattern. Mounted once, globally, in the root layout — every requireAuth() call
// anywhere in the app shares this single instance via AuthGateContext.
export default function AuthRequiredPrompt() {
  const { isOpen, close } = useAuthGate();

  const goTo = (path: '/login' | '/register') => {
    close();
    router.push(path);
  };

  return (
    <Modal visible={isOpen} transparent animationType="fade" onRequestClose={close}>
      <Pressable className="flex-1 items-center justify-center bg-black/75 p-6" onPress={close}>
        <View className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-8">
          <Pressable onPress={close} hitSlop={8} style={{ position: 'absolute', top: 16, right: 16 }}>
            <X size={20} color="#71717a" />
          </Pressable>

          <View className="mb-8 items-center">
            <Text className="mb-2 text-2xl font-bold text-white">{strings.landingGetStarted}</Text>
            <Text className="text-center text-sm text-zinc-400">{strings.landingAuthCardSubtext}</Text>
          </View>

          <View className="gap-4">
            <Pressable onPress={() => goTo('/login')} className="rounded-xl bg-emerald-600 py-2.5">
              <Text className="text-center font-medium text-white">{strings.login}</Text>
            </Pressable>
            <Pressable onPress={() => goTo('/register')} className="rounded-xl bg-zinc-800 py-2.5">
              <Text className="text-center font-medium text-white">{strings.signUp}</Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
    </Modal>
  );
}
