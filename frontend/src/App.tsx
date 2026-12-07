import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';

// Keep Firebase initialization, documents and AI clients out of the public
// calculator route. React and the browser WASM asset are sufficient there.
const CalculatorPage = lazy(() => import('./components/CalculatorPage'));
const TaxWorksheetPage = lazy(() => import('./components/TaxWorksheetPage'));
const FirebaseApp = lazy(() => import('./FirebaseApp'));

export default function App() {
    return (
        <BrowserRouter>
            <Suspense fallback={<output className="block p-6 text-center text-dark">Loading TaxFront…</output>}>
                <Routes>
                    <Route path="/calculator" element={<CalculatorPage />} />
                    <Route path="/start" element={<TaxWorksheetPage />} />
                    <Route path="/*" element={<FirebaseApp />} />
                </Routes>
            </Suspense>
        </BrowserRouter>
    );
}
