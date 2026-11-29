import { createContext, useContext, useState, type ReactNode } from 'react';

type InsightsRailContextType = {
  content: ReactNode | null;
  setContent: (content: ReactNode | null) => void;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
};

const InsightsRailContext = createContext<InsightsRailContextType | undefined>(undefined);

export function InsightsRailProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode | null>(null);
  const [isOpen, setIsOpen] = useState(true);

  return (
    <InsightsRailContext.Provider value={{ content, setContent, isOpen, setIsOpen }}>
      {children}
    </InsightsRailContext.Provider>
  );
}

export function useInsightsRail() {
  const context = useContext(InsightsRailContext);
  if (!context) {
    throw new Error('useInsightsRail must be used within an InsightsRailProvider');
  }
  return context;
}
