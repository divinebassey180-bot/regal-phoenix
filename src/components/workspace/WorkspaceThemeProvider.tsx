"use client";

import {
  createContext,
  useContext,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  themeToCssVariables,
  type ThemeTokenValues,
} from "@/lib/theme/tokens";

interface ThemeContextValue {
  theme: ThemeTokenValues;
  setPreviewTheme: (next: ThemeTokenValues) => void;
}

const WorkspaceThemeContext = createContext<ThemeContextValue | null>(null);

export function WorkspaceThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: ThemeTokenValues;
  children: ReactNode;
}) {
  const [theme, setTheme] = useState<ThemeTokenValues>(initialTheme);
  const cssVars = themeToCssVariables(theme) as CSSProperties;

  return (
    <WorkspaceThemeContext.Provider
      value={{ theme, setPreviewTheme: setTheme }}
    >
      <div
        style={cssVars}
        className="min-h-dvh overflow-x-clip bg-[var(--obsidian)] text-[var(--ivory)]"
      >
        {children}
      </div>
    </WorkspaceThemeContext.Provider>
  );
}

export function useWorkspaceTheme() {
  const ctx = useContext(WorkspaceThemeContext);
  if (!ctx) {
    throw new Error(
      "useWorkspaceTheme must be used inside WorkspaceThemeProvider."
    );
  }
  return ctx;
}
