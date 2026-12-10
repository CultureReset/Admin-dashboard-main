/**
 * Authentication state.
 *
 * The legacy dashboard's guard is reproduced deliberately: a decoded-but-
 * unverified JWT payload can be forged client-side, so the dashboard stays
 * hidden until an authenticated request to the API succeeds. The decode is
 * only used for fast-fail (expired token, wrong role) and for display.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, onAuthFailure } from '../api/client.js';
import { endpoints } from '../api/endpoints.js';
import { config } from '../config/env.js';
import { tokenStore, decodeToken, isTokenExpired } from './tokenStore.js';

const AuthContext = createContext(null);

/** 'checking' → verifying a stored token. 'authenticated' → server confirmed. */
const STATUS = {
  CHECKING: 'checking',
  ANONYMOUS: 'anonymous',
  AUTHENTICATED: 'authenticated',
};

export function AuthProvider({ children }) {
  const [status, setStatus] = useState(STATUS.CHECKING);
  const [user, setUser] = useState(() => tokenStore.getUser());
  const [error, setError] = useState(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const signOut = useCallback((reason) => {
    tokenStore.clear();
    if (!mounted.current) return;
    setUser(null);
    setStatus(STATUS.ANONYMOUS);
    setError(reason || null);
  }, []);

  /**
   * Confirm a token with the API. Returns true only when the server accepts
   * it — a 401/403 clears the session, a network error leaves it alone so a
   * flaky connection doesn't log the user out.
   */
  const verifyToken = useCallback(async () => {
    const token = tokenStore.get();
    if (!token) {
      setStatus(STATUS.ANONYMOUS);
      return false;
    }

    if (isTokenExpired(token)) {
      signOut('Your session expired. Please sign in again.');
      return false;
    }

    const claims = decodeToken(token);
    if (claims?.role && claims.role !== config.requiredRole) {
      signOut(`This account does not have ${config.requiredRole} access.`);
      return false;
    }

    try {
      await api.get(endpoints.auth.verify());
      if (!mounted.current) return true;
      setUser((current) => current || tokenStore.getUser() || claimsToUser(claims));
      setStatus(STATUS.AUTHENTICATED);
      setError(null);
      return true;
    } catch (err) {
      if (!mounted.current) return false;
      if (err.isAuthError) {
        signOut('Your session is no longer valid. Please sign in again.');
        return false;
      }
      // Network/server trouble: keep the session, let the UI report it.
      setStatus(STATUS.AUTHENTICATED);
      setError(err.message);
      return true;
    }
  }, [signOut]);

  useEffect(() => {
    verifyToken();
  }, [verifyToken]);

  // A 401 from a request ends the session — but only if the session really is
  // dead. Some routes answer 401 for reasons that have nothing to do with the
  // admin token (a third-party credential the API relays, a probe of a route
  // with its own auth), and signing out on the first one threw away the whole
  // working session mid-task. So confirm with the verify route first; only a
  // 401/403 there, or an expired token, ends the session.
  const rechecking = useRef(false);
  const statusRef = useRef(status);
  statusRef.current = status;
  useEffect(() => onAuthFailure((err) => {
    // While the first check is running, verifyToken handles its own 401.
    if (err.status !== 401 || rechecking.current || statusRef.current !== STATUS.AUTHENTICATED) return;
    const token = tokenStore.get();
    if (!token || isTokenExpired(token)) {
      signOut('Your session expired. Please sign in again.');
      return;
    }
    rechecking.current = true;
    api
      .get(endpoints.auth.verify())
      .catch((verifyErr) => {
        if (verifyErr?.isAuthError) signOut('Your session is no longer valid. Please sign in again.');
      })
      .finally(() => {
        rechecking.current = false;
      });
  }), [signOut]);

  // A token that expires while the tab sits idle used to be noticed only by the
  // next failed request. Check once a minute so the login screen appears
  // instead of a screen of errors, and follow a sign-out done in another tab.
  useEffect(() => {
    if (status !== STATUS.AUTHENTICATED) return undefined;
    const check = () => {
      const token = tokenStore.get();
      if (!token) signOut('You were signed out.');
      else if (isTokenExpired(token)) signOut('Your session expired. Please sign in again.');
    };
    const timer = setInterval(check, 60 * 1000);
    const onStorage = (event) => {
      if (event.key === null || event.key === config.authTokenKey) check();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, [status, signOut]);

  const signIn = useCallback(async (email, password) => {
    setError(null);
    const payload = await api.post(
      endpoints.auth.login(),
      { email, password },
      { auth: false },
    );

    const token = payload?.token;
    if (!token) {
      throw new Error('The server did not return a session token.');
    }

    const claims = decodeToken(token);
    const profile = payload.admin || claimsToUser(claims);

    if (profile?.role && profile.role !== config.requiredRole) {
      throw new Error(`This account does not have ${config.requiredRole} access.`);
    }

    tokenStore.set(token);
    tokenStore.setUser(profile);
    if (mounted.current) {
      setUser(profile);
      setStatus(STATUS.AUTHENTICATED);
    }
    return profile;
  }, []);

  const value = useMemo(
    () => ({
      status,
      user,
      error,
      isAuthenticated: status === STATUS.AUTHENTICATED,
      isChecking: status === STATUS.CHECKING,
      signIn,
      signOut,
      clearError: () => setError(null),
    }),
    [status, user, error, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function claimsToUser(claims) {
  if (!claims) return null;
  return {
    id: claims.id ?? claims.userId ?? null,
    email: claims.email ?? null,
    role: claims.role ?? null,
  };
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export { STATUS as AUTH_STATUS };
