import { useEffect, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { auth } from './firebase';
import { AuthUserContext } from './useAuthUser';

export function AuthProvider({ children, onSignedInChange }: Readonly<{
    children: ReactNode;
    onSignedInChange?: (signedIn: boolean) => void;
}>) {
    const [session, setSession] = useState<{ user: User | null } | { error: true }>();

    useEffect(() => auth.onAuthStateChanged(
        user => {
            setSession({ user });
            onSignedInChange?.(Boolean(user));
        },
        () => setSession({ error: true }),
    ), [onSignedInChange]);

    if (!session) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            </div>
        );
    }
    if ('error' in session) return <p role="alert">Could not check sign-in status.</p>;
    return <AuthUserContext.Provider value={session.user}>{children}</AuthUserContext.Provider>;
}
