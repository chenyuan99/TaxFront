import { useEffect, useRef, useState } from 'react';

const buttonStyle = 'rounded-lg border border-gray-300 px-4 py-3 text-dark font-medium hover:bg-gray-50';

export function WorksheetResetControl({ onReset }: Readonly<{ onReset: () => void }>) {
    const [pending, setPending] = useState(false);
    const startButton = useRef<HTMLButtonElement>(null);
    const cancelButton = useRef<HTMLButtonElement>(null);
    const wasPending = useRef(false);

    useEffect(() => {
        if (pending) cancelButton.current?.focus();
        else if (wasPending.current) startButton.current?.focus();
        wasPending.current = pending;
    }, [pending]);

    return <section className="mt-6 rounded-xl border border-gray-200 bg-white p-4">
        {pending ? <div role="group" aria-labelledby="worksheet-reset-heading">
            <h2 id="worksheet-reset-heading" className="font-semibold text-dark">Clear the current worksheet?</h2>
            <p className="text-sm text-gray-700 mt-2">All entries and results from this browser session will be cleared. Previously downloaded files will not be deleted. Cancel to continue or save a worksheet file first.</p>
            <div className="flex flex-wrap gap-3 mt-4">
                <button ref={cancelButton} type="button" className={buttonStyle} onClick={() => setPending(false)}>Cancel</button>
                <button type="button" className="rounded-lg border border-red-700 bg-red-700 px-4 py-3 font-semibold text-white hover:bg-red-800" onClick={onReset}>Clear worksheet</button>
            </div>
        </div> : <button ref={startButton} type="button" className={buttonStyle} onClick={() => setPending(true)}>Start over</button>}
    </section>;
}
