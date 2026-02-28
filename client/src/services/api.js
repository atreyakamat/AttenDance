import axios from 'axios';
import { Capacitor } from '@capacitor/core';

// In native mobile apps there is no Vite dev-server proxy, so we must
// point at the real backend.  For web builds the relative `/api` path
// is handled by Vite (dev) or the Nginx reverse-proxy (production).
function resolveBaseURL() {
    if (Capacitor.isNativePlatform()) {
        // Mobile: point to the deployed server (override via env if needed)
        const host = window.__ATTENDANCE_API__ || 'https://your-server.example.com';
        return `${host}/api`;
    }
    // Web: relative path works with proxy / nginx
    return '/api';
}

const api = axios.create({
    baseURL: resolveBaseURL(),
    withCredentials: true,
});

// Request interceptor - add auth token
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('accessToken');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor - handle token refresh
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        // If error is 401 and we haven't tried to refresh yet
        if (error.response?.status === 401 && !originalRequest._retry) {
            originalRequest._retry = true;

            try {
                const response = await axios.post(`${resolveBaseURL()}/auth/refresh`, {}, { withCredentials: true });
                const { accessToken } = response.data;

                localStorage.setItem('accessToken', accessToken);
                originalRequest.headers.Authorization = `Bearer ${accessToken}`;

                return api(originalRequest);
            } catch (refreshError) {
                // Refresh failed, redirect to login
                localStorage.removeItem('accessToken');
                window.location.href = '/login';
                return Promise.reject(refreshError);
            }
        }

        return Promise.reject(error);
    }
);

export default api;
