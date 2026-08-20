import { create } from 'zustand';
import type { ProfileRole } from '@verba/shared-types';

type SessionState = {
  userId: string | null;
  role: ProfileRole | null;
  setSession: (session: { userId: string; role: ProfileRole } | null) => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  userId: null,
  role: null,
  setSession: (session) =>
    set({ userId: session?.userId ?? null, role: session?.role ?? null }),
}));
