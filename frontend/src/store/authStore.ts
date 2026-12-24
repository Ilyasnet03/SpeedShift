import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AuthUser = {
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  token: string;
};

type AuthState = {
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
  logout: () => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) => set({ user }),
      logout: () => set({ user: null })
    }),
    {
      name: 'speedshift-auth',
      // Seuls les champs utiles sont gardés : un ancien « refreshToken » encore présent dans le navigateur est effacé.
      partialize: (state) => ({
        user: state.user
          ? { email: state.user.email, firstName: state.user.firstName, lastName: state.user.lastName, role: state.user.role, token: state.user.token }
          : null
      })
    }
  )
);
