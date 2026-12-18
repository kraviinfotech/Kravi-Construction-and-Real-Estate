import axios from 'axios';
let activeCompanyId = localStorage.getItem('kravi_company');
export function setActiveCompany(id) { activeCompanyId = id; if (id) localStorage.setItem('kravi_company', id); }
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1', withCredentials: true });
api.interceptors.request.use((config) => {
  const auth = JSON.parse(localStorage.getItem('kravi_auth') || 'null');
  if (auth?.accessToken) config.headers.Authorization = `Bearer ${auth.accessToken}`;
  if (activeCompanyId) config.headers['x-company-id'] = activeCompanyId;
  return config;
});

let refreshRequest = null;
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isAuthRequest = originalRequest?.url?.includes('/auth/login') || originalRequest?.url?.includes('/auth/refresh');
    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry || isAuthRequest) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    try {
      refreshRequest ||= axios.post(`${api.defaults.baseURL}/auth/refresh`, {}, { withCredentials: true });
      const { data } = await refreshRequest;
      refreshRequest = null;
      const auth = JSON.parse(localStorage.getItem('kravi_auth') || 'null');
      const nextAuth = { ...(auth || {}), accessToken: data.data.accessToken };
      localStorage.setItem('kravi_auth', JSON.stringify(nextAuth));
      originalRequest.headers.Authorization = `Bearer ${nextAuth.accessToken}`;
      return api(originalRequest);
    } catch (refreshError) {
      refreshRequest = null;
      localStorage.removeItem('kravi_auth');
      localStorage.removeItem('kravi_company');
      window.location.href = '/login';
      return Promise.reject(refreshError);
    }
  },
);
export default api;
