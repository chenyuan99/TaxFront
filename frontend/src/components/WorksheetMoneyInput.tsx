import { useLayoutEffect, useRef, useState } from 'react';
import { formatTaxInput } from '../services/taxMoney';
import { parseWorksheetAmount } from '../services/worksheetFile';

interface Props {
    id: string;
    className: string;
    value: string;
    onChange: (value: string) => void;
    allowLoss?: boolean;
    helpId?: string;
}

function amountError(value: string, allowLoss: boolean) {
    if (value === '') return '';
    try {
        parseWorksheetAmount(value, allowLoss);
        return '';
    } catch (error) {
        if (error instanceof RangeError) return error.message;
        throw error;
    }
}

export function WorksheetMoneyInput({ id, className, value, onChange, allowLoss = false, helpId }: Readonly<Props>) {
    const input = useRef<HTMLInputElement>(null);
    const pending = useRef<Parameters<HTMLInputElement['setSelectionRange']> | null>(null);
    const [mode, setMode] = useState<'display' | 'ungrouped' | 'typing'>('display');
    const error = amountError(value, allowLoss);

    function beginEdit(control: HTMLInputElement) {
        const grouped = control.value;
        if (error || !grouped.includes(',')) {
            setMode('typing');
            return;
        }
        // Preserve the browser's selection when removing display separators.
        const offset = (position: number | null) => grouped.slice(0, position ?? 0).replaceAll(',', '').length;
        pending.current = [offset(control.selectionStart), offset(control.selectionEnd), control.selectionDirection ?? 'none'];
        setMode('ungrouped');
    }

    useLayoutEffect(() => {
        if (mode === 'ungrouped' && pending.current) {
            input.current?.setSelectionRange(...pending.current);
            pending.current = null;
        }
    }, [mode]);

    let display = value;
    if (mode === 'display' && !error) display = formatTaxInput(value);
    if (mode === 'ungrouped') display = value.replaceAll(',', '');
    const descriptions = [helpId, error && id + '-error'].filter(Boolean).join(' ');
    return <>
        <input ref={input} id={id} type="text" inputMode={allowLoss ? 'text' : 'decimal'}
            autoComplete="off" className={className} value={display} placeholder="0.00"
            aria-invalid={error ? true : undefined} aria-describedby={descriptions || undefined}
            onFocus={event => beginEdit(event.currentTarget)} onBlur={() => setMode('display')}
            onChange={event => {
                if (mode === 'ungrouped') setMode('typing');
                onChange(event.target.value);
            }} />
        {error && <span id={id + '-error'} className="block mt-1 text-sm text-red-700">{error}</span>}
    </>;
}
