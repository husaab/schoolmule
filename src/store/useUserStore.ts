import { create, StateCreator } from 'zustand';
import { createJSONStorage, persist, PersistOptions } from 'zustand/middleware';
import { clearRefusedAnswers } from '@/lib/answerSaveFailure';
import { clearFilterMemory, getFilterMemoryStorage } from '@/lib/filterMemory';
import type { SchoolBilling } from '@/services/types/billing';
import type { SessionHighSchool } from '@/services/types/highSchool'
import type { AvatarSpec } from '@/services/types/profile';
import type { AccessRoleRef } from '@/lib/permissions';
import type { ReportWording } from '@/reportkit/types';
import type { SchoolGrading } from '@/reportkit/grading';

export type User = {
    id: string | null;
    username: string | null;
    role: string | null;
    email: string | null;
    school: string | null;
    isVerifiedEmail: boolean,
    isVerifiedSchool: boolean,
    activeTerm: string | null;
    // Platform owner (env allowlist on the backend). Optional so the other
    // setUser callers (impersonation, approvals) need no change: absent is false.
    isPlatformOwner?: boolean;
    // Dual-role view switch (staff who are also parents). `role` above is the
    // active view; `baseRole` is the database role and `roles` every view the
    // account holds. Optional: a user persisted before these existed has
    // neither, and reads as single-role until /auth/me fills them in.
    baseRole?: string | null;
    roles?: string[];
    // "First Last" as the server spells it (username is the editable handle).
    fullName?: string | null;
    // The picked avatar (null = the neutral one) and a signed URL for the
    // optional photo, which expires after a few hours and is refreshed by
    // /auth/me. Optional for the same reason as the fields above.
    avatar?: AvatarSpec | null;
    photoUrl?: string | null;
    // Access claims (RBAC, lib/permissions): the active view's permission
    // keys, full-admin flag, custom access role and whether they teach a class.
    // Optional and never defaulted: a user persisted before roles existed has
    // none, and lib/permissions reads that as a legacy session (ADMIN = full
    // admin) until /auth/me fills them in. Defaulting `permissions` to []
    // would lock every legacy admin out of the admin pages instead.
    permissions?: string[];
    isFullAdmin?: boolean;
    accessRole?: AccessRoleRef | null;
    teachesClasses?: boolean;
    isTeachingStaff?: boolean;
    // The school's name, uploaded logo, sign-up link and trial, whether its
    // Get started checklist is open for this person, and whether the account
    // has a password (Settings offers "Set a password" when not).
    // Optional: absent until /auth/me fills them in.
    schoolName?: string | null;
    schoolLogoUrl?: string | null;
    hasPassword?: boolean;
    schoolSlug?: string | null;
    schoolTrialEndsAt?: string | null;
    schoolSetupOpen?: boolean;
    // How the school's built-in reports are worded (lib/reportWording).
    schoolReportWording?: ReportWording;
    // How the school grades in its active year. Read through useSchoolGrading().
    schoolGrading?: SchoolGrading;
    // The school's plan with SchoolMule (null: nothing to say about one).
    schoolBilling?: SchoolBilling | null;
    // Its high school grades (null: JK to Grade 8). Read through useSchoolGrades().
    highSchool?: SessionHighSchool | null;
}

type UserStore = {
    user: User;
    setUser: ( newUser: User ) => void;
    clearUser: () => void;
    hasHydrated: boolean;
    setHasHydrated: (state: boolean) => void;
}

type MyPersist = (
    config: StateCreator<UserStore>,
    options: PersistOptions<UserStore>
  ) => StateCreator<UserStore>
  
export const useUserStore = create<UserStore>(
    (persist as MyPersist) (
        (set) => ({
            user: {
                id: null,
                username: null,
                role: null,
                email: null,
                school: null,
                isVerifiedEmail: false,
                isVerifiedSchool: false,
                activeTerm: null
            },

            setUser: (user) => set({ user }),

            clearUser: () => {
                // Badges belong to the session that just ended.
                import('@/store/useMessagingStore').then((m) => m.useMessagingStore.getState().clear()).catch(() => {})
                // And the family's or teacher's parent–teacher meetings.
                import('@/store/useMeetingsStore').then((m) => m.useMeetingsStore.getState().clear()).catch(() => {})
                // Muley's conversation and draft are this person's only.
                import('@/store/useMuleyStore').then((m) => m.useMuleyStore.getState().reset()).catch(() => {})
                // So do the remembered page filters (every sign-out path ends here).
                clearFilterMemory(getFilterMemoryStorage())
                // And a student's typed words an assignment refused to save (kept in this tab for them to copy).
                clearRefusedAnswers()
                set({
                    user: {
                        id: null,
                        username: null,
                        role: null,
                        email: null,
                        school: null,
                        isVerifiedEmail: false,
                        isVerifiedSchool: false,
                        activeTerm: null
                    }
                })
            },
            hasHydrated: false, // track hydration
            setHasHydrated: (state) => set({ hasHydrated: state }),
            
            
        }),

        {
            name: 'user-storage', // Name of the item in storage
            storage: createJSONStorage(() => localStorage),
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true); // mark as hydrated
              },
        },
    ),
    
)