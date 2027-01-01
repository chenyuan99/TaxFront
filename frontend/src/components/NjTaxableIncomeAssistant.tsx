import { useRef, useState } from 'react';
import { NjDeductionError, previewNjIncome, type NjDeductions } from '../services/njTaxableIncome';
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
    try {
        // Validate entered amounts immediately. Only explicit entries can produce a preview.
        const result = previewNjIncome(year, status, gross, {
            exemptions: inputs.exemptions || '0',
            other: inputs.other || '0',
            property: inputs.property || '0',
            sameHome: inputs.sameHome,
        });
        return fields.some(([name]) => !inputs[name]) ? {} : { result };
    } catch (error) {
        if (error instanceof NjDeductionError) return { error };
        throw error;
    }
}

function guidance(name: keyof NjDeductions, error?: NjDeductionError) {
    const invalid = error?.field === name;
    const ids = ['nj-deduction-help'];
    if (name === 'property' || name === 'sameHome') ids.push('nj-property-help');
    if (invalid) ids.push('nj-deduction-error');
    return { 'aria-invalid': invalid || undefined, 'aria-describedby': ids.join(' ') };
}

function DeductionEditor(props: Props) {
    const [inputs, setInputs] = useState<NjDeductions>({ exemptions: '', other: '', property: '', sameHome: '' });
    const { result, error } = preview(props, inputs);
    return <div className="mt-3 space-y-3 rounded-lg bg-gray-50 p-4 text-sm text-gray-700">
        <p id="nj-deduction-help">Use eligible amounts from your <a className="underline" target="_blank" rel="noreferrer"
            href={`https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/${props.year}/1040i.pdf`}>{props.year} NJ-1040 instructions</a>.
            {' '}Enter 0 for any amount that does not apply. This preview checks amounts only.</p>
        <p id="nj-property-help">For line 41, use Worksheet H or Schedule NJ-COJ. Exclude rent and tax bills. Enter 0 if you chose the credit.
            Separate filers who maintained the same main home have a $7,500 limit.</p>
        {fields.map(([name, title]) => <label key={name} className="block font-medium">
            {title}
            <input id={'nj-' + name} type="text" inputMode="decimal" autoComplete="off" value={inputs[name]}
                {...guidance(name, error)}
                className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2"
                onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
                onChange={event => setInputs({
                    ...inputs, [name]: event.target.value,
                    sameHome: name === 'property' && !/[1-9]/.test(event.target.value) ? '' : inputs.sameHome,
                })} />
        </label>)}
        {props.status === 'married_filing_separately' && /[1-9]/.test(inputs.property) && <label className="block font-medium">
            <span>Did you and your spouse or civil union partner maintain the same main home?</span>
            <select id="nj-same-home" className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2"
                {...guidance('sameHome', error)} value={inputs.sameHome} onChange={event => setInputs({ ...inputs, sameHome: event.target.value as NjDeductions['sameHome'] })}>
                <option value="">Select an answer</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
            </select>
        </label>}
        {result && <>
            <p>Line 38 · Exemptions and deductions {formatTaxMoney(result.line38)}</p>
            <p>Line 39 · Before property deduction {formatTaxMoney(result.line39)}</p>
        </>}
        <div aria-live="polite" aria-atomic="true">
            {error && <p id="nj-deduction-error" className="text-red-700">{error.message}</p>}
            {result && <p className="font-semibold">Line 42 · Estimated taxable income {formatTaxMoney(result.line42)}</p>}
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
