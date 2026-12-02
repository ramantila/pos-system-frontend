export const SESSION_KEY  = 'posSession';
export const ACTIVITY_KEY = 'posLastActivity';
export const AUTH_ENABLED = process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true';

// The stored login exactly as saved, even if it has expired (logout needs its refresh token).
export function readStoredSession() {
    if (typeof window === 'undefined') return null;
    try {
        return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    } catch {
        return null;
    }
}

// The stored login, or null when there is none, it can no longer be renewed, or the
// user has been idle too long. The access token inside may already be expired —
// services/auth.js refreshes it while the user is active.
export function getSession() {
    const session = readStoredSession();
    if (session && sessionMsLeft(session) <= 0) {
        clearSession();
        return null;
    }
    // Idle sessions are left in storage so logout() can still revoke their refresh token.
    return session && idleMsLeft(session) <= 0 ? null : session;
}

// ── Inactivity ──────────────────────────────────────────────
// A user who hasn't clicked, typed or scrolled for one access-token lifetime is signed out
// instead of being silently refreshed.
export function markActivity() {
    sessionStorage.setItem(ACTIVITY_KEY, String(Date.now()));
}

export function idleMsLeft(session) {
    const limit = session?.idleLimitMs;
    const last = Number(sessionStorage.getItem(ACTIVITY_KEY));
    if (!limit || !last) return Infinity;
    return last + limit - Date.now();
}

const msUntil = (iso) => {
    const at = iso ? Date.parse(iso) : NaN;
    return Number.isNaN(at) ? Infinity : at - Date.now();
};

// Milliseconds until the session ends: when the refresh token expires, or the access
// token if there is no refresh token (Infinity if the backend sent no expiry — the
// backend here doesn't return the refresh token's expiry, so a reused/expired refresh
// token is instead caught the next time it's actually sent to /auth/refresh).
export function sessionMsLeft(session) {
    return msUntil(session?.refreshToken ? session.refreshExpiresAt : session?.expiresAt);
}

// Milliseconds until the access token expires.
export const accessMsLeft = (session) => msUntil(session?.expiresAt);

// Builds the stored session from the /auth/login (or /auth/refresh) response (AuthResponse).
export function sessionFromLogin(data) {
    return {
        accessToken:  data.accessToken,
        expiresAt:    new Date(Date.now() + (data.expiresIn || 0) * 1000).toISOString(),
        refreshToken: data.refreshToken,
        // Idle limit = how long the backend's access tokens last (app.jwt.access-token-ttl).
        idleLimitMs:  Math.max((data.expiresIn || 0) * 1000, 60_000) || undefined,
        userId:      data.user?.id,
        username:    data.user?.username,
        fullName:    data.user?.fullName,
        branchId:    data.user?.branchId,
        branchName:  data.user?.branchName,
        roleName:    (data.user?.roles || [])[0],
        roles:       data.user?.roles || [],
        permissions: data.user?.permissions || [],
    };
}

export function saveSession(session) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(ACTIVITY_KEY);
}

// With sign-in turned off (NEXT_PUBLIC_AUTH_ENABLED=false) everyone is treated as a local admin.
export function getCurrentUser() {
    const s = getSession();
    if (s) return { username: s.username || 'user', name: s.fullName || s.username, role: s.roleName || 'No role', branch: s.branchName, branchId: s.branchId, userId: s.userId };
    return { username: 'admin', name: 'admin', role: AUTH_ENABLED ? 'Guest' : 'Administrator', branch: null, branchId: null, userId: null };
}
