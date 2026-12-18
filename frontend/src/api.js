import axios from 'axios';
let activeCompanyId = localStorage.getItem('kravi_company');
export function setActiveCompany(id) { activeCompanyId = id; if (id) localStorage.setItem('kravi_company', id); }
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1', withCredentials: true });
api.interceptors.request.use((config) => {
  const auth = JSON.parse(localStorage.getItem('kravi_auth') || 'null');
  if (auth?.accessToken) config.headers.Authorization = `Bearer ${auth.accessToken}`;
  if (activeCompanyId) config.headers['x-company-id'] = activeCompanyId;
  return config;
});
export default api;
