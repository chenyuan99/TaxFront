import { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, useMatch } from 'react-router-dom';
import { Auth } from './components/Auth.tsx';
import { Register } from './components/Register.tsx';
import { Dashboard } from './components/Dashboard.tsx';
import { AccountantDashboard } from './components/AccountantDashboard.tsx';
import { TermsOfService } from './components/TermsOfService.tsx';
import { Privacy } from './components/Privacy.tsx';
import { Contact } from './components/Contact.tsx';
import { Profile } from './components/Profile.tsx';
import { About } from './components/About.tsx';
import { TaxForms } from './components/TaxForms.tsx';
import { CookieBanner } from './components/CookieBanner.tsx';
import { auth } from './firebase.ts';
import { User } from 'firebase/auth';
import { Chat }  from "./components/Chat.tsx";
import {Footer} from "./components/Footer.tsx";
import { StorageTest } from "./components/StorageTest.tsx";
import { Jobs } from './components/Jobs.tsx';
import { Navbar } from './components/Navbar.tsx';
import { LinkExtension } from './components/LinkExtension';

const PrivateReview = lazy(() => import('./components/PrivateReview').then(m => ({ default: m.PrivateReview })));

export default function FirebaseApp() {
    const privateMode = useMatch('/private');
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [isAccountant, setIsAccountant] = useState(false);

    useEffect(() => {
        const unsubscribe = auth.onAuthStateChanged((user) => {
            setUser(user);
            setIsAccountant(user?.email?.includes('accountant') || false);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            </div>
        );
    }

    let dashboard = <Auth />;
    if (user) {
        dashboard = isAccountant ? <AccountantDashboard /> : <Dashboard key={user.uid} />;
    }

    return (
        <div className="min-h-screen bg-gray-50">
            {user && <Navbar />}
            <main className="pb-8">
                <Routes>
                    <Route path="/login" element={<Auth />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="terms" element={<TermsOfService />} />
                    <Route path="privacy" element={<Privacy />} />
                    <Route path="contact" element={<Contact />} />
                    <Route path="about" element={<About />} />
                    <Route path="forms" element={<TaxForms />} />
                    <Route path="storage-test" element={<StorageTest />} />
                    <Route path="jobs" element={user ? <Jobs /> : <Auth />} />
                    <Route path="link-extension" element={user ? <LinkExtension key={user.uid} user={user} /> : <Auth />} />
                    <Route path="private" element={user ?
                        <Suspense fallback={<p role="status">Loading Private Mode…</p>}>
                            <PrivateReview key={user.uid} />
                        </Suspense> : <Auth />} />
                    <Route path="profile" element={user ? <Profile /> : <Auth />} />
                    <Route path="*" element={dashboard} />
                </Routes>
            </main>
            {!privateMode && <Chat />}
            <Footer />
            <CookieBanner />
        </div>
    );
}
