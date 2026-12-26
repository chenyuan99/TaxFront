import { createContext, useContext } from 'react';
import type { User } from 'firebase/auth';

export const AuthUserContext = createContext<User | null | undefined>(undefined);

export function useAuthUser() {
    const user = useContext(AuthUserContext);
    if (user === undefined) throw new Error('useAuthUser requires AuthProvider');
    return user;
}
