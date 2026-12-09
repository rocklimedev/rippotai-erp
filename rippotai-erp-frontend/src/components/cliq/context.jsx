import { createContext, useContext, useMemo, useState } from 'react';
// Adjust path if needed to match your project layout
import { useGetCliqStatusQuery } from '../../api/connectors/cliq.api';
import { CliqMiniWidget } from './CliqMiniWidget';
import { usePollingInterval } from '@/hooks/use-polling-interval';

const CliqChatContext = createContext(null);

export function useCliqChat() {
  const ctx = useContext(CliqChatContext);

  if (!ctx) {
    throw new Error('useCliqChat must be used inside <CliqChatProvider>');
  }

  return ctx;
}

export function CliqChatProvider({ children, currentCliqUserId }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const pollingInterval = usePollingInterval(60_000, open);

  // Not logged in yet -> no owner key -> the URL would be /zoho/cliq//status (404).
  const { data: status } = useGetCliqStatusQuery(undefined, {
    skip: !currentCliqUserId,
    pollingInterval,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
  });

  const cliqConnected = status?.connected === true;

  const value = useMemo(
    () => ({
      open,
      expanded,
      cliqConnected,
      openChat: () => setOpen(true),
      closeChat: () => {
        setOpen(false);
        setExpanded(false);
      },
      toggleChat: () => {
        if (open) setExpanded(false);
        setOpen((v) => !v);
      },
    }),
    [open, expanded, cliqConnected],
  );

  return (
    <CliqChatContext.Provider value={value}>
      {children}
      {open && (
        <CliqMiniWidget
          currentCliqUserId={currentCliqUserId}
          expanded={expanded}
          setExpanded={setExpanded}
          onClose={value.closeChat}
        />
      )}
    </CliqChatContext.Provider>
  );
}
