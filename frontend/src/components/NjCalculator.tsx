import { useLayoutEffect, useRef, useState } from 'react';
import { Percent } from 'lucide-react';
import { NjTaxableIncomeAssistant } from './NjTaxableIncomeAssistant';
import { isGroupedNjAmount } from '../services/njTaxableIncome';
import { supportsNjThreshold } from '../services/njThreshold';
import { emptyNjInputs, njLabels, njResidentCheck, type NjEstimate, type NjInputs } from '../services/njResident';
import { formatTaxInput, formatTaxMoney } from '../services/taxMoney';

const field = 'w-full bg-white border border-gray-300 rounded-md py-2.5 px-3 focus:ring-dark focus:border-dark';
const label = 'block text-sm font-medium text-gray-700 mb-2';

function NjIncomeField({ id, help, value, onChange }: Readonly<{
    id: string;
    help: string;
    value: string;
    onChange: (value: string) => void;
}>) {
    const input = useRef<HTMLInputElement>(null);
    const [mode, setMode] = useState<'display' | 'ungrouped' | 'typing'>('display');
    const selection = useRef<Parameters<HTMLInputElement['setSelectionRange']> | null>(null);

    function beginEdit(control: HTMLInputElement) {
        const grouped = control.value;
        if (!isGroupedNjAmount(grouped)) {
            setMode('typing');
            return;
        }
        // Map both endpoints before React replaces the displayed value.
        const offset = (position: number | null) => grouped.slice(0, position ?? 0).replaceAll(',', '').length;
        selection.current = [offset(control.selectionStart), offset(control.selectionEnd), control.selectionDirection ?? 'none'];
        setMode('ungrouped');
    }

    useLayoutEffect(() => {
        if (mode === 'ungrouped' && selection.current) {
            input.current?.setSelectionRange(...selection.current);
            selection.current = null;
        }
    }, [mode]);

    let display = value;
    if (mode === 'display' && !value.includes(',')) display = formatTaxInput(value);
    if (mode === 'ungrouped') display = value.replaceAll(',', '');
    return <input ref={input} id={id} type="text" inputMode="decimal" autoComplete="off" className={field}
        aria-describedby={help} value={display} placeholder="0.00"
        onFocus={event => beginEdit(event.currentTarget)} onBlur={() => setMode('display')}
        onChange={event => {
            // Keep new text verbatim so misplaced separators remain visible for correction.
            if (mode === 'ungrouped') setMode('typing');
            onChange(event.target.value);
        }} />;
}

export function NjCalculatorInputs({ year, input, onChange, taxableId = 'state-taxable-income' }: Readonly<{
    taxableId?: string;
    year: number;
    input: NjInputs;
    onChange: (next: NjInputs) => void;
}>) {
    const check = njResidentCheck(year, input);
    return <fieldset className="min-w-0 space-y-4">
        <legend className="font-medium text-gray-900">New Jersey income</legend>
        {supportsNjThreshold(year) && <div>
            <label className={label} htmlFor="nj-resident-status">Full-year NJ resident filing status (optional)</label>
            <select className={field} id="nj-resident-status" aria-describedby="nj-status-help" value={input.residentStatus}
                onChange={event => onChange({ ...emptyNjInputs, residentStatus: event.target.value as NjInputs['residentStatus'] })}>
                <option value="">Rate schedule only · use federal status</option>
                {Object.entries(njLabels).map(([status, title]) => <option key={status} value={status}>{title}</option>)}
            </select>
            <p id="nj-status-help" className="mt-1 text-sm text-gray-600">Choose your NJ status to check the income threshold if you lived in NJ all year. See the{' '}
                <a className="underline" target="_blank" rel="noreferrer"
                    href={`https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/${year}/1040i.pdf#page=22`}>{year} NJ-1040 instructions</a>.
            </p>
        </div>}
        {check && <div>
            <label className={label} htmlFor="nj-gross-income">NJ gross income (line 29)</label>
            <NjIncomeField id="nj-gross-income" help="nj-gross-help" value={input.gross}
                onChange={gross => onChange({ ...input, gross, taxable: '' })} />
            <p className="mt-1 text-sm text-gray-600" id="nj-gross-help">
                Use your NJ income after retirement exclusions. Enter 0 if none. At or below {formatTaxMoney(check.threshold)}, skip line 42.
            </p>
        </div>}
        {(!check || (check.gross !== null && !check.skipTax)) && <div>
            <label className={label} htmlFor={taxableId}>
                Annual New Jersey Taxable Income{check && ' (line 42)'}
            </label>
            <NjIncomeField id={taxableId} help="nj-taxable-help" value={input.taxable}
                onChange={taxable => onChange({ ...input, taxable })} />
            <p id="nj-taxable-help" className="mt-1 text-sm text-gray-600">Use NJ taxable income after state deductions and exemptions. This can differ from federal taxable income.</p>
            {typeof check?.gross === 'bigint' && input.residentStatus && <NjTaxableIncomeAssistant
                key={`${year}-${input.residentStatus}-${input.gross}`} year={year} status={input.residentStatus} gross={check.gross}
                onApply={value => onChange({ ...input, taxable: formatTaxMoney(value).slice(1) })} />}
        </div>}
    </fieldset>;
}

export function NjTaxSummary({ year, estimate }: Readonly<{ year: number; estimate: NjEstimate }>) {
    const { tax, taxable, check } = estimate;
    return <section className="bg-gray-50 rounded-lg p-6" aria-labelledby="nj-summary">
        <h2 id="nj-summary" className="text-lg font-semibold text-gray-900 mb-4">New Jersey Tax Summary · {year}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
                <h3 className="text-sm font-medium text-gray-500">Estimated State Tax</h3>
                <p className="mt-1 text-3xl font-bold text-gray-900">{formatTaxMoney(tax)}</p>
                {check && taxable !== null && <p className="mt-1 text-sm text-gray-700">
                    Based on {formatTaxMoney(taxable)} on line 42.
                </p>}
            </div>
            {taxable !== null && <div>
                <h3 className="text-sm font-medium text-gray-500">Effective State Tax Rate</h3>
                <div className="flex items-center mt-1">
                    <Percent aria-hidden="true" className="h-5 w-5 text-gray-400 mr-1" />
                    <p className="text-2xl font-semibold text-gray-900">
                        {taxable > 0n ? Number((tax * 1000n + taxable / 2n) / taxable) / 10 : 0}%
                    </p>
                </div>
            </div>}
        </div>
        {check && <p className="mt-3 text-sm text-gray-700">
            NJ gross income is {check.skipTax ? 'at or below' : 'above'} the {formatTaxMoney(check.threshold)} threshold.{' '}
            {check.skipTax
                ? 'Ordinary NJ income tax is zero. You may still need to file to claim withholding, estimated payments or credits.'
                : 'The estimate uses the NJ rate schedule for your selected state status.'}
        </p>}
    </section>;
}
