import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

// TEMPORARY general-purpose test harness for Faz 2/3 — navigate to any username's
// profile/library/status/review (with a test id) to test with a second account. Reverted
// to ComingSoonScreen once real Explore content is built (Faz 4).
export default function ExploreScreen() {
  const [username, setUsername] = useState('');
  const [id, setId] = useState('');

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }} className="bg-zinc-950">
      <View className="flex-1 items-center justify-center gap-4 p-4">
        <TextInput
          value={username}
          onChangeText={setUsername}
          placeholder="username"
          placeholderTextColor="#71717a"
          autoCapitalize="none"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-white"
        />
        <Pressable
          className="rounded-xl bg-emerald-600 px-5 py-3"
          onPress={() => username.trim() && router.push(`/${username.trim()}` as never)}
        >
          <Text className="font-bold text-white">Go to profile</Text>
        </Pressable>
        <Pressable
          className="rounded-xl bg-zinc-800 px-5 py-3"
          onPress={() => username.trim() && router.push(`/${username.trim()}/games` as never)}
        >
          <Text className="font-bold text-white">Go to library</Text>
        </Pressable>

        <View className="mt-4 h-px w-full bg-zinc-800" />

        <TextInput
          value={id}
          onChangeText={setId}
          placeholder="post/review id"
          placeholderTextColor="#71717a"
          keyboardType="number-pad"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-white"
        />
        <Pressable
          className="rounded-xl bg-indigo-600 px-5 py-3"
          onPress={() => username.trim() && id.trim() && router.push(`/${username.trim()}/status/${id.trim()}` as never)}
        >
          <Text className="font-bold text-white">Go to status</Text>
        </Pressable>
        <Pressable
          className="rounded-xl bg-indigo-800 px-5 py-3"
          onPress={() => username.trim() && id.trim() && router.push(`/${username.trim()}/review/${id.trim()}` as never)}
        >
          <Text className="font-bold text-white">Go to review</Text>
        </Pressable>
        <Pressable
          className="rounded-xl bg-zinc-700 px-5 py-3"
          onPress={() => username.trim() && id.trim() && router.push(`/${username.trim()}/status/${id.trim()}/quotes` as never)}
        >
          <Text className="font-bold text-white">Go to status quotes</Text>
        </Pressable>
        <Pressable
          className="rounded-xl bg-zinc-700 px-5 py-3"
          onPress={() => username.trim() && id.trim() && router.push(`/${username.trim()}/review/${id.trim()}/quotes` as never)}
        >
          <Text className="font-bold text-white">Go to review quotes</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
