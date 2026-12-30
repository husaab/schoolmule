import { create } from 'zustand';
import { READ_ONLY_MESSAGE } from '@/lib/readOnly';

interface User {
  id: string;
  name: string;
  username: string | null;
}

interface NotificationState {
  message: string;
  /** 'info' is neutral: something to know, neither a success nor a failure. */
  type: 'success' | 'error' | 'info';
  duration?: number;
  isOpen: boolean;
  currentNotification: Notification | null;
  user: User;
  showNotification: (message: string, type: 'success' | 'error' | 'info', duration?: number) => void;
  closeNotification: () => void;
  setUser: (user: User) => void;
}

// Every save of a read-only school fails with the same words, and most pages
// pass a failure's message here: one notice while it is on screen, not one a click.
// A save after that gets its answer again.
const READ_ONLY_QUIET_MS = 4_000;
let readOnlySaidAt = 0;

export const useNotificationStore = create<NotificationState>((set) => ({
  message: '',
  type: 'success',
  duration: 4000,
  isOpen: false,
  currentNotification: null,
  user: {
    id: '',
    name: '',
    username: ''
  },

  showNotification: (message, type, duration = 4000) => {
    if (message.includes(READ_ONLY_MESSAGE)) {
      if (Date.now() - readOnlySaidAt < READ_ONLY_QUIET_MS) return;
      readOnlySaidAt = Date.now();
      // Something to know, not something they did wrong.
      type = 'info';
    }
    set({ message, type, isOpen: true, duration });
    setTimeout(() => {
      set({ isOpen: false });
    }, duration);
  },

  closeNotification: () => set({ isOpen: false }),

  setUser: (user: User) => set({ user }),
}));
