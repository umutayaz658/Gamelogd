import { StyleProp, View, ViewStyle } from 'react-native';
import { SvgUri } from 'react-native-svg';

import { Image } from '@/components/ui/Image';

// Shared with ImageViewerModal.tsx (which needs the same check for the full-size avatar
// zoom) — was briefly duplicated there as its own local copy, which risks the two
// definitions drifting apart if this URL scheme ever changes.
export function isUiAvatarsFallback(uri: string | null | undefined): boolean {
  return !!uri && uri.includes('ui-avatars.com');
}

interface AvatarProps {
  uri: string;
  /** Sizing/rounding/background classes — same string you'd otherwise pass straight to
   * `<Image className="...">`. Applied to whichever element actually ends up rendering
   * (the Image itself, or the wrapping View around the SVG renderer below). */
  className?: string;
  /** For call sites that size via a `style={{ flex: 1 }}` Image inside an already-sized/
   * `overflow-hidden` wrapper, instead of putting the size directly on the Image's own
   * className (ProfileHeader.tsx, EditProfileModal.tsx, etc.) */
  style?: StyleProp<ViewStyle>;
  contentFit?: 'cover' | 'contain';
}

// Drop-in replacement for `<Image source={{ uri: getImageUrl(...) }} className="..." />`
// wherever that uri might be a ui-avatars.com initials fallback. getImageUrl()'s fallback
// URL is plain SVG (no `format=png`, matching web's own URL byte-for-byte) because
// ui-avatars.com's "random" background color isn't a deterministic hash — it's assigned
// once per *exact* URL and cached from then on, so a differently-shaped URL (e.g. one
// with `&format=png` tacked on to get something RN's Image can decode) gets its own
// independent random color instead of reproducing web's. expo-image's Image has no remote-
// SVG decoder at all (silently garbles/mis-colors/mis-aligns it instead of erroring), so
// rendering that exact SVG response correctly requires a real SVG engine — react-native-
// svg's SvgUri (already a project dependency via lucide-react-native) fetches and parses
// it properly, producing the identical result web's browser does. Real (non-fallback)
// avatars are unaffected — those URLs are ordinary raster images, still rendered via the
// normal Image component below.
export default function Avatar({ uri, className, style, contentFit = 'cover' }: AvatarProps) {
  if (isUiAvatarsFallback(uri)) {
    return (
      <View className={`overflow-hidden ${className ?? ''}`} style={style}>
        <SvgUri uri={uri} width="100%" height="100%" />
      </View>
    );
  }
  return <Image source={{ uri }} className={className} style={style as never} contentFit={contentFit} />;
}
