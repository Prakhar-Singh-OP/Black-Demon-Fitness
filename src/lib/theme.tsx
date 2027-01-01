import React, { createContext, useContext, useEffect, useState } from "react";

export type ThemeMode = "dark" | "light";
export type UiLanguage = "en" | "hi";
export type DigitTheme = "tactical" | "modern" | "scoreboard" | "heavy" | "classic";

export interface DigitThemeOption {
  id: DigitTheme;
  label: string;
  subtitle: string;
  fontFamily: string;
  sample: string;
}

export const DIGIT_THEMES: DigitThemeOption[] = [
  {
    id: "tactical",
    label: "Tactical",
    subtitle: "Sharp athletic geometric numerals",
    fontFamily: '"Chakra Petch", "DM Sans", ui-sans-serif, sans-serif',
    sample: "0123456789",
  },
  {
    id: "modern",
    label: "Modern",
    subtitle: "Clean rounded fintech digits",
    fontFamily: '"Plus Jakarta Sans", "DM Sans", ui-sans-serif, sans-serif',
    sample: "0123456789",
  },
  {
    id: "scoreboard",
    label: "Scoreboard",
    subtitle: "Digital gym timer & LED style",
    fontFamily: '"Orbitron", "Chakra Petch", ui-sans-serif, sans-serif',
    sample: "0123456789",
  },
  {
    id: "heavy",
    label: "Heavy",
    subtitle: "Tall condensed iron-plate numerals",
    fontFamily: '"Oswald", "Barlow Condensed", ui-sans-serif, sans-serif',
    sample: "0123456789",
  },
  {
    id: "classic",
    label: "Classic Mono",
    subtitle: "Original monospace with slashed zero",
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    sample: "0123456789",
  },
];

interface AppearanceContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  uiLanguage: UiLanguage;
  setUiLanguage: (lang: UiLanguage) => void;
  digitTheme: DigitTheme;
  setDigitTheme: (mode: DigitTheme) => void;
}

const AppearanceContext = createContext<AppearanceContextValue>({
  theme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
  uiLanguage: "en",
  setUiLanguage: () => {},
  digitTheme: "tactical",
  setDigitTheme: () => {},
});

const THEME_KEY = "bdf_appearance_theme";
const LANG_KEY = "bdf_ui_language";
const DIGIT_THEME_KEY = "bdf_digit_theme";

const VALID_DIGIT_THEMES = new Set<DigitTheme>(DIGIT_THEMES.map((t) => t.id));

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch {}
    return "dark";
  });

  const [uiLanguage, setUiLanguageState] = useState<UiLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_KEY);
      if (saved === "en" || saved === "hi") return saved;
    } catch {}
    return "en";
  });

  const [digitTheme, setDigitThemeState] = useState<DigitTheme>(() => {
    try {
      const saved = window.localStorage.getItem(DIGIT_THEME_KEY) as DigitTheme | null;
      if (saved && VALID_DIGIT_THEMES.has(saved)) return saved;
    } catch {}
    return "tactical";
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark", "light");
    root.classList.add(theme);
    root.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_KEY, uiLanguage);
    } catch {}
  }, [uiLanguage]);

  useEffect(() => {
    document.documentElement.setAttribute("data-digit-theme", digitTheme);
    try {
      window.localStorage.setItem(DIGIT_THEME_KEY, digitTheme);
    } catch {}
  }, [digitTheme]);

  const setTheme = (mode: ThemeMode) => setThemeState(mode);
  const toggleTheme = () => setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
  const setUiLanguage = (lang: UiLanguage) => setUiLanguageState(lang);
  const setDigitTheme = (mode: DigitTheme) => setDigitThemeState(mode);

  return (
    <AppearanceContext.Provider
      value={{ theme, setTheme, toggleTheme, uiLanguage, setUiLanguage, digitTheme, setDigitTheme }}
    >
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance() {
  return useContext(AppearanceContext);
}
