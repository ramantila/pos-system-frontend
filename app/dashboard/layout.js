"use client";
import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { getSession, readStoredSession, idleMsLeft, markActivity, AUTH_ENABLED } from '@/lib/session';
import { logout, consumeSignOutReason } from '@/services/auth';

const MOBILE_QUERY = '(max-width: 992px)';

export default function DashboardLayout({ children }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);   // mobile drawer
    const [collapsed, setCollapsed]     = useState(false);   // desktop hide
    const [authorized, setAuthorized]   = useState(false);
    const pathname = usePathname();
    const router   = useRouter();

    useEffect(() => {
        if (!AUTH_ENABLED) { setAuthorized(true); return; }
        const session = getSession();
        if (!session) { router.replace('/login'); return; }
        setAuthorized(true);

        // Any click, key, scroll or touch counts as activity (written at most every 5 s).
        let lastMark = 0;
        const onActivity = () => {
            if (Date.now() - lastMark < 5_000) return;
            lastMark = Date.now();
            markActivity();
        };
        const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'wheel'];
        events.forEach(e => window.addEventListener(e, onActivity, { passive: true, capture: true }));

        // Idle too long → revoke the refresh token and sign out. Otherwise expired access
        // tokens are refreshed on the next request.
        const timer = setInterval(async () => {
            const stored = readStoredSession();
            if (stored && idleMsLeft(stored) <= 0) {
                await logout();
                window.location.href = '/login?reason=idle';
            } else if (!getSession()) {
                window.location.href = `/login?reason=${consumeSignOutReason() || 'expired'}`;
            }
        }, 10_000);

        return () => {
            clearInterval(timer);
            events.forEach(e => window.removeEventListener(e, onActivity, { capture: true }));
        };
    }, []);

    useEffect(() => { setSidebarOpen(false); }, [pathname]);

    const toggleSidebar = () => {
        if (window.matchMedia(MOBILE_QUERY).matches) setSidebarOpen(v => !v);
        else setCollapsed(v => !v);
    };

    if (!authorized) return (
        <div className="full-center"><i className="fa-solid fa-spinner fa-spin spin-lg" /></div>
    );

    return (
        <div className={`layout ${sidebarOpen ? 'sidebar-open' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`}>
            <Sidebar onClose={() => setSidebarOpen(false)} />
            <div className="content-wrapper">
                <Navbar onToggleSidebar={toggleSidebar} />
                <main className="main-content">{children}</main>
                <Footer />
            </div>
            <ToastContainer position="top-right" autoClose={3000} newestOnTop />
        </div>
    );
}
