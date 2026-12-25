import { TaxCalculator } from './TaxCalculator';
import { PublicTaxLayout } from './PublicTaxLayout';

export default function CalculatorPage({ dashboard }: Readonly<{ dashboard: boolean }>) {
    if (dashboard) return <TaxCalculator dashboard />;
    return <PublicTaxLayout><TaxCalculator /></PublicTaxLayout>;
}
