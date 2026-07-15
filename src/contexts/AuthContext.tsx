import React, { createContext, useContext, useEffect, useState } from "react";
import { 
  User, 
  onAuthStateChanged, 
  signOut 
} from "firebase/auth";
import { 
  doc, 
  getDoc, 
  setDoc, 
  onSnapshot 
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { UserProfile } from "../types";

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (currentUser) {
        // Create or fetch the user's profile document
        const profileRef = doc(db, "users", currentUser.uid);
        
        // Listen to real-time profile updates
        unsubscribeProfile = onSnapshot(profileRef, async (docSnap) => {
          if (docSnap.exists()) {
            setProfile(docSnap.data() as UserProfile);
          } else {
            // Profile doesn't exist yet, create default one
            const defaultProfile: UserProfile = {
              userId: currentUser.uid,
              email: currentUser.email || "",
              displayName: currentUser.displayName || currentUser.email?.split("@")[0] || "User",
              currency: "USD",
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
              language: "en",
              theme: "light",
              emailNotifications: true,
              updatedAt: new Date().toISOString(),
              projectVersion: "0.0.1",
              versionHistory: [{
                version: "0.0.1",
                description: "Initial release of Expense Tracker with Cloud Firestore secure synchronization.",
                date: new Date().toISOString().substring(0, 10)
              }],
              monthlyBudgetLimit: 2000
            };
            await setDoc(profileRef, defaultProfile);
            setProfile(defaultProfile);
          }
          setLoading(false);
        }, (error) => {
          console.error("Error watching user profile:", error);
          setLoading(false);
        });
      } else {
        setProfile(null);
        if (unsubscribeProfile) {
          unsubscribeProfile();
          unsubscribeProfile = null;
        }
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, []);

  const logout = async () => {
    await signOut(auth);
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user) throw new Error("No authenticated user");
    const profileRef = doc(db, "users", user.uid);
    const updatedData = {
      ...updates,
      updatedAt: new Date().toISOString()
    };
    await setDoc(profileRef, updatedData, { merge: true });
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
