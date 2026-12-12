import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { settingsApi } from "../api/endpoints";

const DEFAULT_PUBLIC_SETTINGS = {
  coaching_name: "Gyandeep Coaching Classes",
  tagline: "ज्ञान का दीप, सफलता की राह • Excellence for Class 5th to 10th",
  phone: "",
  whatsapp_number: "",
  email: "",
  address: "",
  academic_year: "2026-27",
};

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [publicSettings, setPublicSettings] = useState(DEFAULT_PUBLIC_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  const refreshPublicSettings = useCallback(async () => {
    try {
      const data = await settingsApi.getPublic();
      if (data) {
        setPublicSettings(data);
        if (data.coaching_name) {
          document.title = `${data.coaching_name} | ज्ञानदीप कोचिंग क्लासेस`;
        }
      }
    } catch {
      // Keep fallback state if backend is unreachable during initial render
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshPublicSettings();
  }, [refreshPublicSettings]);

  return (
    <SettingsContext.Provider
      value={{ publicSettings, setPublicSettings, refreshPublicSettings, loaded }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function usePublicSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("usePublicSettings must be used inside SettingsProvider");
  return ctx;
}
