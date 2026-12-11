import axios from 'axios';
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  withCredentials: true,
  timeout: 12000,
});
let csrfToken = null;
export function setCsrf(value) {
  csrfToken = value;
}
api.interceptors.request.use((config) => {
  if (csrfToken && ['post', 'patch', 'put', 'delete'].includes(config.method))
    config.headers.set('X-CSRF-Token', csrfToken);
  return config;
});
export function errorMessage(error) {
  return (
    error.response?.data?.message ||
    'Could not reach DevTrack. Check your connection and try again.'
  );
}
