import { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Check for existing session on mount
    useEffect(() => {
        checkAuth();
    }, []);

    async function checkAuth() {
        const token = localStorage.getItem('accessToken');
        if (!token) {
            setLoading(false);
            return;
        }

        try {
            const response = await api.get('/auth/me');
            setUser(response.data.user);
        } catch (err) {
            // Token might be expired, try to refresh
            try {
                await refreshToken();
                const response = await api.get('/auth/me');
                setUser(response.data.user);
            } catch (refreshErr) {
                // Refresh failed, clear auth state
                localStorage.removeItem('accessToken');
                setUser(null);
            }
        } finally {
            setLoading(false);
        }
    }

    async function login(email, password) {
        setError(null);
        try {
            const response = await api.post('/auth/login', { email, password });
            const { accessToken, user: userData } = response.data;

            localStorage.setItem('accessToken', accessToken);
            setUser(userData);

            return { success: true };
        } catch (err) {
            const message = err.response?.data?.error || 'Login failed';
            setError(message);
            return { success: false, error: message };
        }
    }

    async function logout() {
        try {
            await api.post('/auth/logout');
        } catch (err) {
            // Ignore logout errors
        } finally {
            localStorage.removeItem('accessToken');
            setUser(null);
        }
    }

    async function refreshToken() {
        const response = await api.post('/auth/refresh');
        const { accessToken } = response.data;
        localStorage.setItem('accessToken', accessToken);
        return accessToken;
    }

    const value = {
        user,
        loading,
        error,
        login,
        logout,
        refreshToken,
        clearError: () => setError(null),
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}
