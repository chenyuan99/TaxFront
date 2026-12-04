import { TaxCalculator } from './TaxCalculator';
import { PublicTaxLayout } from './PublicTaxLayout';

/** Public browser-only calculator shell, deliberately independent of Firebase. */
export default function CalculatorPage() {
    return <PublicTaxLayout><TaxCalculator /></PublicTaxLayout>;
}
