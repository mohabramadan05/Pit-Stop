import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { authApi, User } from "../api/client";

// Key under which the logged-in user is saved on the device
const STORAGE_KEY = "pitstop_user";

type AuthContextValue = {
  user: User | null; // null = nobody is logged in
  loading: boolean; // true while reading the saved user at app start
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => Promise<void>; // e.g. after register or profile update
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// Wrap the whole app in <AuthProvider> (see App.tsx)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // On app start: load the saved user from device storage
  useEffect(() => {
    const loadUser = async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) setUserState(JSON.parse(saved) as User);
      } catch (error) {
        console.log("Could not read saved user", error);
      } finally {
        setLoading(false);
      }
    };
    loadUser();
  }, []);

  // Update state AND device storage together
  const setUser = async (newUser: User | null) => {
    setUserState(newUser);
    try {
      if (newUser) {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newUser));
      } else {
        await AsyncStorage.removeItem(STORAGE_KEY);
      }
    } catch (error) {
      console.log("Could not save user", error);
    }
  };

  const login = async (email: string, password: string) => {
    const loggedIn = await authApi.login(email, password); // POST /auth/login
    await setUser(loggedIn);
    return loggedIn;
  };

  const logout = () => setUser(null);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

// Use in any screen: const { user, logout } = useAuth();
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}