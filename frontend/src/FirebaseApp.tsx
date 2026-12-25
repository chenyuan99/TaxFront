import { lazy, Suspense, type ReactNode } from 'react';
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
import { AuthProvider } from './AuthProvider';
import { useAuthUser } from './useAuthUser';
import { Chat }  from "./components/Chat.tsx";
import {Footer} from "./components/Footer.tsx";
import { StorageTest } from "./components/StorageTest.tsx";
import { Jobs } from './components/Jobs.tsx';
import { Navbar } from './components/Navbar.tsx';
import { LinkExtension } from './components/LinkExtension';

const ConnectMcp = lazy(() => import('./components/ConnectMcp'));
const PrivateReview = lazy(() => import('./components/PrivateReview').then(m => ({ default: m.PrivateReview })));

export default function FirebaseApp({ children, onSignedInChange }: Readonly<{
    children?: ReactNode;
    onSignedInChange?: (signedIn: boolean) => void;
}>) {
    return <AuthProvider onSignedInChange={onSignedInChange}><FirebaseRoutes tool={children} /></AuthProvider>;
}

function FirebaseRoutes({ tool }: Readonly<{ tool: ReactNode }>) {
    const connectMcp = useMatch('/connect-mcp');
    const privateMode = useMatch('/private');
    const user = useAuthUser();

    if (connectMcp) return user ? <Suspense fallback={<output>Loading connection…</output>}>
        <ConnectMcp key={user.uid} user={user} />
    </Suspense> : <Auth />;

    let dashboard = <Auth />;
    if (user) {
        const isAccountant = user.email?.includes('accountant');
        dashboard = isAccountant ? <AccountantDashboard key={user.uid} /> : <Dashboard key={user.uid} />;
    }

    return (
        <div className="min-h-screen bg-gray-50">
            {user && <Navbar />}
            {tool ? <div key={user?.uid} className="dashboard-tools">{tool}</div> : <main className="pb-8">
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
                        <Suspense fallback={<output>Loading Private Mode…</output>}>
                            <PrivateReview key={user.uid} />
                        </Suspense> : <Auth />} />
                    <Route path="profile" element={user ? <Profile /> : <Auth />} />
                    <Route path="*" element={dashboard} />
                </Routes>
            </main>}
            {!tool && !privateMode && <Chat key={user?.uid} />}
            <Footer />
            <CookieBanner />
        </div>
    );
}
