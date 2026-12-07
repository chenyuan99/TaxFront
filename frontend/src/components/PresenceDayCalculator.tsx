import { useState } from 'react';

function calendarDays(year: number) {
    return new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365;
}

function validDayCount(value: string, max: number) {
    const days = Number(value);
    return value !== '' && Number.isInteger(days) && days >= 0 && days <= max;
}

function YearInput({ year, value, onChange }: Readonly<{
    year: number; value: string; onChange: (value: string) => void;
}>) {
    const max = calendarDays(year);
    const invalid = value !== '' && !validDayCount(value, max);
    const errorId = `presence-error-${year}`;
    return <div>
        <label>{year} countable days
            <input type="number" min="0" max={max} step="1" value={value}
                className="block w-full rounded-md border-gray-300"
                aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined}
                onChange={event => onChange(event.target.value)} />
        </label>
        {invalid && <p id={errorId}>Enter a whole number from 0 to {max} for {year}.</p>}
    </div>;
}

function DayCountResult({ days }: Readonly<{ days: number[] }>) {
    //= openspec/specs/tax-filing/spec.md#requirement-countable-presence-days
    //# The profile SHALL calculate the Substantial Presence Test using countable days entered for the selected tax year and two preceding years.
    const weightedSixths = 6 * days[0] + 2 * days[1] + days[2];
    const currentMet = days[0] >= 31;
    const weightedMet = weightedSixths >= 6 * 183;
    return <output className="block">
        <span className="block">Current year: {days[0]} days (31-day threshold {currentMet ? 'met' : 'unmet'}).</span>
        <span className="block">Three-year total: {(weightedSixths / 6).toFixed(2)} weighted days (183-day threshold {weightedMet ? 'met' : 'unmet'}).</span>
        <span className="block">{currentMet && weightedMet ? 'Meets' : 'Does not meet'} the day-count requirements.</span>
    </output>;
}

export function PresenceDayCalculator({ year }: Readonly<{ year: number }>) {
    const [entries, setEntries] = useState(['', '', '']);
    const complete = entries.every((value, i) => validDayCount(value, calendarDays(year - i)));
    return <>
        <h3 className="font-semibold">Substantial Presence Test</h3>
        <p>Enter countable U.S. days after any applicable exclusions. The green card test, treaties, and other exceptions can affect your residency. <a className="underline" href="https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test">IRS day-count guidance</a></p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {entries.map((value, i) => <YearInput key={year - i} year={year - i} value={value}
                onChange={next => setEntries(previous => previous.map((entry, j) => j === i ? next : entry))} />)}
        </div>
        {complete && <DayCountResult days={entries.map(Number)} />}
    </>;
}
