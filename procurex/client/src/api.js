import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

let subscriptionBlockedHandler = null;
export const setSubscriptionBlockedHandler = (fn) => {
  subscriptionBlockedHandler = fn;
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const data = err.response?.data;

    if (status === 401 && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/account/setup')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }

    if (status === 402 && data?.code === 'SUBSCRIPTION_BLOCKED' && subscriptionBlockedHandler) {
      subscriptionBlockedHandler(data);
    }

    return Promise.reject(err);
  }
);

export default api;
