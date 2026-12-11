import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000, // Accommodates multimodal vision LLM triage & resolution audit
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('railmadad_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const isAuthRoute = error.config?.url?.includes('/auth/login') || error.config?.url?.includes('/auth/register');
      if (!isAuthRoute) {
        localStorage.removeItem('railmadad_token');
        localStorage.removeItem('railmadad_user');
        window.dispatchEvent(new CustomEvent('railmadad:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
