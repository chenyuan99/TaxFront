import { Link, NavLink } from 'react-router-dom';
import { Calculator, FileText, LayoutDashboard, ListChecks } from 'lucide-react';
import type { ReactNode } from 'react';
import { Footer } from './Footer';
import { CookieBanner } from './CookieBanner';

const tools = [
    { to: '/start', label: 'Start worksheet', icon: ListChecks },
    { to: '/calculator', label: 'Calculator', icon: Calculator },
    { to: '/forms', label: 'Forms', icon: FileText },
];

export function PublicTaxLayout({ children }: Readonly<{ children: ReactNode }>) {
    return (
        <div className="min-h-screen bg-gray-50">
            <header className="public-header">
                <nav aria-label="TaxFront" className="public-nav flex flex-wrap items-center gap-x-6 text-sm font-medium">
                    <Link to="/" className="flex items-center h-16 text-xl font-bold text-primary">TaxFront</Link>
                    <div className="order-last flex w-full justify-between md:order-none md:w-auto md:gap-6">
                        {tools.map(({ to, label, icon: Icon }) => (
                            <NavLink key={to} to={to} className={({ isActive }) =>
                                'inline-flex h-12 md:h-16 items-center gap-2 border-b-2 pt-0.5 hover:text-dark ' +
                                (isActive ? 'border-primary text-dark' : 'border-transparent text-gray-500')}>
                                <Icon aria-hidden="true" className="hidden sm:block w-4 h-4" />
                                {label}
                            </NavLink>
                        ))}
                    </div>
                    <div className="ml-auto flex items-center gap-4">
                        <Link to="/dashboard" className="inline-flex items-center gap-2 text-gray-500 hover:text-dark">
                            <LayoutDashboard aria-hidden="true" className="hidden sm:block w-4 h-4" />
                            Dashboard
                        </Link>
                        <Link to="/login" className="public-primary px-4 py-2 text-sm">Sign In</Link>
                    </div>
                </nav>
            </header>
            {children}
            <Footer />
            <CookieBanner />
        </div>
    );
}
