import { Linking, Text } from 'react-native';
import { router } from 'expo-router';

import { sanitizeUrl } from '@/lib/utils';

const URL_REGEX = /(https?:\/\/[^\s]+)/g;
const HASHTAG_REGEX = /(#[a-zA-Z0-9_]+)/g;
const MENTION_REGEX = /(@[a-zA-Z0-9_-]+)/g;

// Port of frontend/src/components/PostCard.tsx's renderContentWithLinks — same emerald
// coloring for links/hashtags/mentions. Faz 3 decision 4 deferred hashtag taps to Faz 4,
// since `/explore` had no real content yet — now wired, same as mention/URL. Each is a
// <Text onPress>, not wrapped in a Pressable — RN's touch
// responder resolves to the innermost handler on its own (unlike web's DOM bubbling,
// which is why web's version needs explicit e.stopPropagation()), so this doesn't also
// trigger the card-wide Pressable's own onPress (Faz 3 decision 3).
export function renderContentWithHighlights(content: string | undefined) {
  if (!content) return null;

  const urlParts = content.split(URL_REGEX);

  return urlParts.map((urlPart, urlIndex) => {
    if (urlPart.match(URL_REGEX)) {
      return (
        <Text
          key={`url-${urlIndex}`}
          onPress={() => Linking.openURL(sanitizeUrl(urlPart))}
          className="font-medium text-emerald-500"
        >
          {urlPart}
        </Text>
      );
    }

    const hashtagParts = urlPart.split(HASHTAG_REGEX);
    return hashtagParts.map((hashtagPart, hashtagIndex) => {
      if (hashtagPart.match(HASHTAG_REGEX)) {
        const tag = hashtagPart.slice(1);
        return (
          <Text
            key={`tag-${urlIndex}-${hashtagIndex}`}
            onPress={() => router.navigate({ pathname: '/explore', params: { hashtag: tag } } as never)}
            className="font-bold text-emerald-500"
          >
            {hashtagPart}
          </Text>
        );
      }

      const mentionParts = hashtagPart.split(MENTION_REGEX);
      return mentionParts.map((mentionPart, mentionIndex) => {
        if (mentionPart.match(MENTION_REGEX)) {
          const username = mentionPart.slice(1);
          return (
            <Text
              key={`mention-${urlIndex}-${hashtagIndex}-${mentionIndex}`}
              onPress={() => router.push(`/${username}` as never)}
              className="font-bold text-emerald-500"
            >
              {mentionPart}
            </Text>
          );
        }
        return mentionPart;
      });
    });
  });
}
