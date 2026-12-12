import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "../api/endpoints";
import { tokenStorage } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStorage.getUser());
  const [loading, setLoading] = useState(() => Boolean(tokenStorage.getAccess()));

  const refreshProfile = useCallback(async () => {
    if (!tokenStorage.getAccess()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await authApi.me();
      tokenStorage.updateUser(me);
      setUser(me);
    } catch {
      tokenStorage.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const updateUserLocal = useCallback((updatedUser) => {
    tokenStorage.updateUser(updatedUser);
    setUser(updatedUser);
  }, []);

  const login = async ({ identifier, password, portal_type = "any" }) => {
    const data = await authApi.login({ identifier, password, portal_type });
    tokenStorage.setSession(data);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    const rt = tokenStorage.getRefresh();
    try {
      if (tokenStorage.getAccess()) {
        await authApi.logout(rt);
      }
    } catch {
      // Clear local session regardless of network outcome
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, logout, refreshProfile, updateUserLocal }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
