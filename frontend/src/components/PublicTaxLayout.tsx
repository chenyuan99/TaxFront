import { Link } from 'react-router-dom';
import { Calculator } from 'lucide-react';
import type { ReactNode } from 'react';
import { Footer } from './Footer';
import { CookieBanner } from './CookieBanner';

export function PublicTaxLayout({ children }: Readonly<{ children: ReactNode }>) {
    return (
        <div className="min-h-screen bg-gray-50">
            <header className="bg-white border-b border-gray-200">
                <nav aria-label="TaxFront" className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                    <Link to="/" className="font-bold text-xl text-dark flex items-center gap-2">
                        <Calculator aria-hidden="true" className="w-5 h-5 text-primary" /> TaxFront
                    </Link>
                    <div className="flex flex-wrap items-center gap-4 text-sm font-medium text-dark">
                        <Link to="/start" className="hover:underline">Start worksheet</Link>
                        <Link to="/calculator" className="hover:underline">Calculator</Link>
                        <Link to="/forms" className="hover:underline">Forms</Link>
                        <Link to="/" className="hover:underline">Dashboard</Link>
                    </div>
                </nav>
            </header>
            {children}
            <Footer />
            <CookieBanner />
        </div>
    );
}
