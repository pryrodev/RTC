"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";

export type OperatorPageHeading = { title: string; description?: string } | null;

const OperatorPageHeadingContext = createContext<(heading: OperatorPageHeading) => void>(() => undefined);

export function OperatorPageHeadingProvider({ children, onChange }: { children: ReactNode; onChange: (heading: OperatorPageHeading) => void }) {
  return <OperatorPageHeadingContext.Provider value={onChange}>{children}</OperatorPageHeadingContext.Provider>;
}

export function useOperatorPageHeading(heading: OperatorPageHeading) {
  const setHeading = useContext(OperatorPageHeadingContext);
  const title = heading?.title;
  const description = heading?.description;

  useEffect(() => {
    setHeading(title ? { title, ...(description ? { description } : {}) } : null);
    return () => setHeading(null);
  }, [description, setHeading, title]);
}

export function OperatorPageHeadingSetter({ heading }: { heading: OperatorPageHeading }) {
  useOperatorPageHeading(heading);
  return null;
}
