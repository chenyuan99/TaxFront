import { formatTaxMoney } from './taxMoney';
import { paymentLimitations, paymentRows, worksheetLimitations, type worksheetSummary } from './taxWorksheet';
import type { worksheetReviewInputs } from './worksheetReviewInputs';

export type WorksheetReportData = Readonly<{
    year: number;
    statusLabel: string;
    summary: ReturnType<typeof worksheetSummary>;
    inputs?: ReturnType<typeof worksheetReviewInputs>;
}>;

export const reportTitle = 'TaxFront | Tax worksheet';
export const draftMark = 'DRAFT - NOT FOR FILING';
export const reportContext = (data: WorksheetReportData) => `Tax year ${data.year} | ${data.statusLabel}`;

type Section = { heading: string; lines: string[]; newPage?: boolean };

const amountLine = ([label, cents]: [string, bigint]) => `${label}: ${formatTaxMoney(cents)}`;

/** The reviewed estimate is the source of record for both download formats. */
export function reportSections({ summary, inputs }: WorksheetReportData): Section[] {
    const sections: Section[] = [
        { heading: 'Estimated components', lines: summary.rows.map(amountLine) },
        { heading: 'Combined estimated tax from included components only', lines: [formatTaxMoney(summary.total)] },
    ];
    if (summary.payments) sections.push({ heading: 'Federal payment comparison', lines: paymentRows(summary.payments).map(amountLine) });
    const scope = [worksheetLimitations];
    if (summary.njScope) scope.push(summary.njScope);
    if (summary.payments) scope.push(paymentLimitations);
    sections.push({ heading: 'Scope of estimate', lines: scope });
    if (inputs) inputs.forEach((group, i) => sections.push({
        heading: `Reviewed inputs | ${group.title}`,
        lines: group.rows.map(([label, value]) => `${label}: ${value}`),
        newPage: i === 0,
    }));
    return sections;
}

export function worksheetTextReport(data: WorksheetReportData): string {
    const sections = reportSections(data).map(section => [section.heading, ...section.lines].join('\n'));
    return [[reportTitle, draftMark, reportContext(data)].join('\n'), ...sections].join('\n\n') + '\n';
}
