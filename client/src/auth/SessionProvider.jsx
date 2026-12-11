import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, setCsrf } from '../services/api';
import { Session } from './context';
export default function SessionProvider({ children }) {
  const client = useQueryClient();
  const [session, setSession] = useState({ status: 'loading' }),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    function anonymous() {
      setCsrf(null);
      client.clear();
      setSession({ status: 'anonymous' });
    }
    const interceptor = api.interceptors.response.use(undefined, (error) => {
      if (
        !controller.signal.aborted &&
        error.response?.status === 401 &&
        !['/auth/login', '/auth/register', '/auth/me'].includes(
          error.config?.url,
        )
      )
        anonymous();
      return Promise.reject(error);
    });
    api
      .get('/auth/me', { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setCsrf(data.data.csrfToken);
        setSession({ status: 'authenticated', user: data.data.user });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 401) anonymous();
        else setSession({ status: 'unavailable' });
      });
    return () => {
      controller.abort();
      api.interceptors.response.eject(interceptor);
    };
  }, [attempt, client]);
  async function login(credentials) {
    const { data } = await api.post('/auth/login', credentials);
    client.clear();
    setCsrf(data.data.csrfToken);
    setSession({ status: 'authenticated', user: data.data.user });
  }
  async function logout() {
    await api.post('/auth/logout');
    setCsrf(null);
    client.clear();
    setSession({ status: 'anonymous' });
  }
  return (
    <Session.Provider
      value={{
        ...session,
        login,
        logout,
        retry() {
          setSession({ status: 'loading' });
          setAttempt((n) => n + 1);
        },
      }}
    >
      {children}
    </Session.Provider>
  );
}
