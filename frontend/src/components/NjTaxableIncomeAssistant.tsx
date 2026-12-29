import { useRef, useState } from 'react';
import { previewNjIncome, type NjDeductions } from '../services/njTaxableIncome';
import type { FilingStatus } from '../services/taxCore';
import { formatTaxMoney } from '../services/taxMoney';

type Props = Readonly<{
    year: number;
    status: FilingStatus;
    gross: bigint;
    onApply: (taxable: bigint) => void;
}>;

const fields = [
    ['exemptions', 'Exemptions (line 30, from line 13)'],
    ['other', 'Other eligible deductions (total of lines 31–37c)'],
    ['property', 'Elected property tax deduction (line 41)'],
] as const;

function preview({ year, status, gross }: Props, inputs: NjDeductions) {
    if (fields.some(([name]) => !inputs[name])) return {};
    try {
        return { result: previewNjIncome(year, status, gross, inputs) };
    } catch (error) {
        if (error instanceof RangeError) return { message: error.message };
        throw error;
    }
}

function DeductionEditor(props: Props) {
    const [inputs, setInputs] = useState<NjDeductions>({ exemptions: '', other: '', property: '', sameHome: '' });
    const { result, message } = preview(props, inputs);
    return <div className="mt-3 space-y-3 rounded-lg bg-gray-50 p-4 text-sm text-gray-700">
        <p>Use eligible amounts from your <a className="underline" target="_blank" rel="noreferrer"
            href={`https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/${props.year}/1040i.pdf`}>{props.year} NJ-1040 instructions</a>.
            {' '}Enter 0 for any amount that does not apply. This preview checks amounts only.</p>
        <p>For line 41, use Worksheet H or Schedule NJ-COJ. Exclude rent and tax bills. Enter 0 if you chose the credit.</p>
        {fields.map(([name, title]) => <label key={name} className="block font-medium">
            {title}
            <input id={'nj-' + name} type="text" inputMode="decimal" autoComplete="off" value={inputs[name]}
                className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2"
                onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
                onChange={event => setInputs({
                    ...inputs, [name]: event.target.value,
                    sameHome: name === 'property' && !/[1-9]/.test(event.target.value) ? '' : inputs.sameHome,
                })} />
        </label>)}
        {props.status === 'married_filing_separately' && /[1-9]/.test(inputs.property) && <label className="block font-medium">
            Did you and your spouse or civil union partner maintain the same main home? (Required for a positive line 41)
            <select id="nj-same-home" className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2"
                value={inputs.sameHome} onChange={event => setInputs({ ...inputs, sameHome: event.target.value as NjDeductions['sameHome'] })}>
                <option value="">Select an answer</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
            </select>
        </label>}
        <div aria-live="polite">
            {message && <p className="text-red-700">{message}</p>}
            {result && <>
                <p>Line 38 · Exemptions and deductions {formatTaxMoney(result.line38)}</p>
                <p>Line 39 · Before property deduction {formatTaxMoney(result.line39)}</p>
                <p className="font-semibold">Line 42 · Estimated taxable income {formatTaxMoney(result.line42)}</p>
            </>}
        </div>
        <p>The estimate stops at $0. Applying replaces line 42 only. Closing discards these entries.</p>
        <button type="button" id="nj-apply" disabled={!result}
            className="public-primary px-4 disabled:opacity-50"
            onClick={() => { if (result) props.onApply(result.line42); }}>
            Apply to line 42
        </button>
    </div>;
}

export function NjTaxableIncomeAssistant(props: Props) {
    const [open, setOpen] = useState(false);
    const toggle = useRef<HTMLButtonElement>(null);
    return <div className="mt-2">
        <button ref={toggle} type="button" id="nj-helper" aria-expanded={open}
            className="text-sm font-medium text-dark underline" onClick={() => setOpen(!open)}>
            {open ? 'Close deduction preview' : 'Estimate line 42 from deductions'}
        </button>
        {open && <DeductionEditor {...props} onApply={value => {
            props.onApply(value);
            setOpen(false);
            toggle.current?.focus();
        }} />}
    </div>;
}
