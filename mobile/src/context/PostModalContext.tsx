import { createContext, ReactNode, useContext, useMemo, useState } from 'react';

interface PostModalActions {
  openPostModal: () => void;
  closePostModal: () => void;
}

interface PostModalState {
  isOpen: boolean;
}

const PostModalActionsContext = createContext<PostModalActions | undefined>(undefined);
const PostModalStateContext = createContext<PostModalState | undefined>(undefined);

// Mirrors frontend/src/context/PostModalContext.tsx's shape — just open/close state for
// the standalone "new post" modal (Faz 3 Grup E step 20), opened from the tab bar's FAB.
// Split into actions (stable) vs state (changes on open/close), same reasoning and fix as
// ReplyModalContext.tsx: BottomBarStack.tsx — the nav shell mounted on every screen — only
// ever needs the stable `openPostModal` reference, so it shouldn't re-render just because
// PostModal.tsx's own `isOpen` flipped.
export function PostModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const actions = useMemo<PostModalActions>(
    () => ({
      openPostModal: () => setIsOpen(true),
      closePostModal: () => setIsOpen(false),
    }),
    []
  );

  const state = useMemo<PostModalState>(() => ({ isOpen }), [isOpen]);

  return (
    <PostModalActionsContext.Provider value={actions}>
      <PostModalStateContext.Provider value={state}>{children}</PostModalStateContext.Provider>
    </PostModalActionsContext.Provider>
  );
}

export function usePostModalActions(): PostModalActions {
  const context = useContext(PostModalActionsContext);
  if (context === undefined) {
    throw new Error('usePostModalActions must be used within a PostModalProvider');
  }
  return context;
}

export function usePostModal(): PostModalActions & PostModalState {
  const actions = usePostModalActions();
  const state = useContext(PostModalStateContext);
  if (state === undefined) {
    throw new Error('usePostModal must be used within a PostModalProvider');
  }
  return { ...actions, ...state };
}
