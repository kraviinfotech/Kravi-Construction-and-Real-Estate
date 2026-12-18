import { create } from 'zustand';
export const useAuthStore = create((set) => ({
  data: JSON.parse(localStorage.getItem('kravi_auth') || 'null'),
  login: (data) => { localStorage.setItem('kravi_auth', JSON.stringify(data)); set({ data }); },
  logout: () => { localStorage.removeItem('kravi_auth'); localStorage.removeItem('kravi_company'); set({ data: null }); },
}));
