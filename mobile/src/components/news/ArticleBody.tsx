import { useWindowDimensions } from 'react-native';
import RenderHtml from 'react-native-render-html';

interface ArticleBodyProps {
  html: string;
}

const TAGS_STYLES = {
  p: { marginBottom: 12, color: '#d4d4d8' },
  a: { color: '#10b981', textDecorationLine: 'underline' as const },
  strong: { color: '#ffffff', fontWeight: '700' as const },
  b: { color: '#ffffff', fontWeight: '700' as const },
  h1: { color: '#ffffff', fontWeight: '800' as const },
  h2: { color: '#ffffff', fontWeight: '800' as const },
  h3: { color: '#ffffff', fontWeight: '700' as const },
  li: { color: '#d4d4d8' },
  blockquote: { borderLeftWidth: 4, borderLeftColor: '#3f3f46', paddingLeft: 12, color: '#a1a1aa' },
};

// Port of NewsDetailClient.tsx's `prose` article body — web sanitizes RSS-sourced HTML
// with DOMPurify before `dangerouslySetInnerHTML` (XSS risk from a crafted feed item).
// react-native-render-html builds a real RN element tree instead of injecting markup
// into a WebView/eval, so that attack surface doesn't exist here structurally — no
// sanitization pass needed to match the same safety guarantee (plan decision 5).
export default function ArticleBody({ html }: ArticleBodyProps) {
  const { width } = useWindowDimensions();
  return (
    <RenderHtml
      contentWidth={width - 32}
      source={{ html }}
      baseStyle={{ color: '#d4d4d8', fontSize: 16, lineHeight: 24 }}
      tagsStyles={TAGS_STYLES}
    />
  );
}
