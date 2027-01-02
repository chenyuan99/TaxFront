import { formatTaxMoney, parseTaxMoney } from './taxMoney';
import { worksheetNjInputs, type TaxWorksheet } from './taxWorksheet';
import { njLabels, njResidentCheck } from './njResident';

type InputGroup = {
    title: string;
    rows: [string, string][];
};

function enteredAmount(value: string, allowLoss = false): string {
    return value === '' ? 'Not entered (treated as $0.00)' : formatTaxMoney(parseTaxMoney(value, allowLoss));
}

/** Review only the inputs participating in the completed estimate. No derived tax amounts. */
export function worksheetReviewInputs(draft: Readonly<TaxWorksheet>): InputGroup[] {
    const deductionRows: InputGroup['rows'] = [
        ['Other eligible income adjustments', enteredAmount(draft.adjustments)],
        ['Deduction choice', draft.deductionMode === 'standard' ? 'Base standard deduction (eligibility confirmed)' : 'Independently determined eligible deduction'],
    ];
    if (draft.deductionMode === 'entered') deductionRows.push(['Entered eligible deduction', enteredAmount(draft.enteredDeduction)]);

    const paymentRows: InputGroup['rows'] = [
        ['Compare federal payments', draft.comparePayments ? 'Yes' : 'No'],
        ['Include New Jersey estimate', draft.nj ? 'Yes' : 'No'],
    ];
    if (draft.comparePayments) paymentRows.push(
        ['Federal income tax withheld', enteredAmount(draft.federalWithholding)],
        ['Federal estimated payments', enteredAmount(draft.estimatedPayments)],
        ['Prior-year federal overpayment applied', enteredAmount(draft.appliedOverpayment)],
    );
    if (draft.nj) {
        const check = njResidentCheck(draft.year, worksheetNjInputs(draft));
        paymentRows.push(['NJ filing status', draft.njStatus ? njLabels[draft.njStatus] : 'Rate schedule only, use federal status']);
        if (check) paymentRows.push(['NJ gross income (line 29)', enteredAmount(draft.njGross)]);
        if (!check?.skipTax) paymentRows.push(['New Jersey taxable income', enteredAmount(draft.njIncome)]);
    }

    const incomeRows: InputGroup['rows'] = [
            ['Federal taxable wages', enteredAmount(draft.wages)],
            ['Other ordinary taxable income', enteredAmount(draft.otherIncome)],
            ['Qualified dividends', enteredAmount(draft.qualifiedDividends)],
            ['Eligible net capital gain', enteredAmount(draft.eligibleNetCapitalGain)],
            ['Net self-employment profit or loss', enteredAmount(draft.netProfit, true)],
            ['Social Security-covered wages', enteredAmount(draft.coveredWages)],
    ];
    if (draft.qualifiedDividends !== '' || draft.eligibleNetCapitalGain !== '') {
        incomeRows.push(['Preferential-income scope confirmed', draft.preferentialConfirmed ? 'Yes' : 'No']);
    }
    return [
        { title: 'Income', rows: incomeRows },
        { title: 'Deductions', rows: deductionRows },
        { title: 'Payments & New Jersey', rows: paymentRows },
    ];
}
