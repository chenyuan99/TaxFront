import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, useMatch } from 'react-router-dom';

// Keep Firebase initialization, documents and AI clients out of the public
// calculator route. React and the browser WASM asset are sufficient there.
const CalculatorPage = lazy(() => import('./components/CalculatorPage'));
const TaxWorksheetPage = lazy(() => import('./components/TaxWorksheetPage'));
const FirebaseApp = lazy(() => import('./FirebaseApp'));

export default function App() {
    return (
        <BrowserRouter>
            <Suspense fallback={<output className="block p-6 text-center text-dark">Loading TaxFront…</output>}>
                <AppRoutes />
            </Suspense>
        </BrowserRouter>
    );
}

function AppRoutes() {
    // Only an already mounted account session opts into the dashboard shell.
    // Direct tool visits must work without loading or checking Firebase.
    const [signedIn, setSignedIn] = useState(false);
    const calculator = useMatch('/calculator');
    const worksheet = useMatch('/start');
    let tool = null;
    if (calculator) tool = <CalculatorPage dashboard={signedIn} />;
    if (worksheet) tool = <TaxWorksheetPage dashboard={signedIn} />;

    if (tool && !signedIn) return tool;
    return <FirebaseApp onSignedInChange={setSignedIn}>{tool}</FirebaseApp>;
}
