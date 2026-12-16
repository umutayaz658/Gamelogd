import { StyleProp, ViewStyle } from 'react-native';

import { Image } from '@/components/ui/Image';

interface AvatarProps {
  uri: string;
  /** Sizing/rounding/background classes — same string you'd otherwise pass straight to
   * `<Image className="...">`. */
  className?: string;
  /** For call sites that size via a `style={{ flex: 1 }}` Image inside an already-sized/
   * `overflow-hidden` wrapper, instead of putting the size directly on the Image's own
   * className (ProfileHeader.tsx, EditProfileModal.tsx, etc.) */
  style?: StyleProp<ViewStyle>;
  contentFit?: 'cover' | 'contain';
}

// Thin wrapper around `<Image source={{ uri: getImageUrl(...) }} className="..." />` —
// used to special-case the ui-avatars.com initials fallback via react-native-svg's
// SvgUri, back when that URL shape returned actual SVG. It no longer does: a live check
// confirmed ui-avatars.com now defaults to PNG unless `&format=svg` is explicitly
// requested (which getImageUrl() never does, matching web's own URL byte-for-byte), and
// SvgUri's XML parser crashed outright ("Cannot read property 'push' of null") trying to
// parse that PNG binary as XML. expo-image decodes the PNG directly, so the special case
// is gone — this is now a plain pass-through.
export default function Avatar({ uri, className, style, contentFit = 'cover' }: AvatarProps) {
  return <Image source={{ uri }} className={className} style={style as never} contentFit={contentFit} />;
}
