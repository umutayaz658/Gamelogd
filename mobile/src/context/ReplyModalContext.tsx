import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';

import { FeedItem } from '@/types';

interface ReplyModalActions {
  openReplyModal: (item: FeedItem) => void;
  openQuoteModal: (item: FeedItem) => void;
}

interface ReplyModalState {
  isOpen: boolean;
  activeItem: FeedItem | null;
  mode: 'reply' | 'quote';
  closeReplyModal: () => void;
}

// Split in two, unlike web's single ReplyModalContextType — every single feed card calls
// this context just to get openReplyModal/openQuoteModal, and a plain combined context
// re-renders ALL of them (a whole screen's worth of PostCardReadOnly/ReviewCardReadOnly)
// on every isOpen/activeItem/mode change, i.e. exactly when the modal is trying to run
// its own open/close slide animation — competing for the JS thread right when it matters
// most (confirmed: this modal animates visibly less smoothly than PostModal.tsx, which
// has no per-card consumers to fan out to). Cards only ever subscribe to the actions
// object below, which is memoized to a stable reference and so never re-renders them;
// only ReplyQuoteModal itself subscribes to the frequently-changing state object.
const ReplyModalActionsContext = createContext<ReplyModalActions | undefined>(undefined);
const ReplyModalStateContext = createContext<ReplyModalState | undefined>(undefined);

export function ReplyModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeItem, setActiveItem] = useState<FeedItem | null>(null);
  const [mode, setMode] = useState<'reply' | 'quote'>('reply');

  const actions = useMemo<ReplyModalActions>(
    () => ({
      openReplyModal: (item: FeedItem) => {
        setMode('reply');
        setActiveItem(item);
        setIsOpen(true);
      },
      openQuoteModal: (item: FeedItem) => {
        setMode('quote');
        setActiveItem(item);
        setIsOpen(true);
      },
    }),
    []
  );

  const closeReplyModal = useCallback(() => {
    setIsOpen(false);
    setActiveItem(null);
  }, []);

  const state = useMemo<ReplyModalState>(
    () => ({ isOpen, activeItem, mode, closeReplyModal }),
    [isOpen, activeItem, mode, closeReplyModal]
  );

  return (
    <ReplyModalActionsContext.Provider value={actions}>
      <ReplyModalStateContext.Provider value={state}>{children}</ReplyModalStateContext.Provider>
    </ReplyModalActionsContext.Provider>
  );
}

// For cards — openReplyModal/openQuoteModal only, a stable reference that never changes,
// so subscribing to just this never triggers a re-render when the modal opens/closes.
export function useReplyModalActions() {
  const context = useContext(ReplyModalActionsContext);
  if (context === undefined) {
    throw new Error('useReplyModalActions must be used within a ReplyModalProvider');
  }
  return context;
}

// For ReplyQuoteModal itself — the full combined shape, mirroring web's single
// useReplyModal() hook so that one file doesn't need to know about the split above.
export function useReplyModal() {
  const actions = useReplyModalActions();
  const state = useContext(ReplyModalStateContext);
  if (state === undefined) {
    throw new Error('useReplyModal must be used within a ReplyModalProvider');
  }
  return { ...state, ...actions };
}
