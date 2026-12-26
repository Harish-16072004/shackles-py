/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const refreshProfile = useCallback(async () => {
        try {
            const profile = await api.getMe();
            setUser(profile);
            return profile;
        } catch {
            setUser(null);
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let isMounted = true;
        const init = async () => {
            try {
                // Clean up any legacy token left over from pre-cookie auth
                localStorage.removeItem('shackles_token');
                const profile = await api.getMe();
                if (isMounted) setUser(profile);
            } catch {
                if (isMounted) setUser(null);
            } finally {
                if (isMounted) setLoading(false);
            }
        };
        init();
        return () => {
            isMounted = false;
        };
    }, []);

    const login = async (email, password) => {
        await api.login({ email, password });
        const profile = await refreshProfile();
        if (!profile) {
            throw new Error('Failed to load user profile after login.');
        }
        return profile;
    };

    const register = async (payload) => {
        return api.register(payload);
    };

    const logout = async (allDevices = false) => {
        try {
            await api.logout(allDevices);
        } catch {
            // Clear client state even if network request fails
        } finally {
            setUser(null);
        }
    };

    const isAdmin = user?.role === 'ADMIN';
    const isStaff = ['ADMIN', 'COORDINATOR', 'VOLUNTEER'].includes(user?.role);

    return (
        <AuthContext.Provider
            value={{ user, loading, isAdmin, isStaff, login, register, logout, refreshProfile }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}
