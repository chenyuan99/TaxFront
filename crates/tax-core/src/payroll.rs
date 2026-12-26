//! Ordinary Schedule SE rate estimate, without optional methods or Form 8959.
use crate::TaxError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SelfEmploymentTax {
    pub net_earnings_cents: i64,
    pub wage_base_cents: i64,
    pub social_security_tax_cents: i64,
    pub medicare_tax_cents: i64,
    pub tax_cents: i64,
    pub deductible_half_cents: i64,
}

pub fn self_employment_tax(
    year: u32,
    profit: i64,
    covered_wages: i64,
) -> Result<SelfEmploymentTax, TaxError> {
    let wage_base = match year {
        2024 => 168600,
        2025 => 176100,
        2026 => 184500,
        2027 => 192300,
        _ => return Err(TaxError::UnsupportedYear),
    } * 100;
    if covered_wages < 0 {
        return Err(TaxError::NegativeTaxableIncome);
    }
    // Keep exact earnings through both rates; only round output monetary amounts.
    let earnings = i128::from(profit.max(0)) * 9235; // cents × 10,000
    let remaining = i128::from((wage_base - covered_wages).max(0)) * 10_000;
    let (ss, medicare) = if earnings < 400_000_000 {
        (0, 0)
    } else {
        (earnings.min(remaining) * 124, earnings * 29)
    };
    let round = |value| ((value + 5_000_000) / 10_000_000) as i64;
    let ss = round(ss);
    let medicare = round(medicare);
    let tax = ss + medicare;
    Ok(SelfEmploymentTax {
        net_earnings_cents: ((earnings + 5000) / 10_000) as i64,
        wage_base_cents: wage_base,
        social_security_tax_cents: ss,
        medicare_tax_cents: medicare,
        tax_cents: tax,
        deductible_half_cents: (tax + 1) / 2,
    })
}

// Scalar ABI avoids allocation or memory marshalling for the six outputs.
#[no_mangle]
pub extern "C" fn tax_core_self_employment(year: u32, profit: i64, wages: i64, field: u32) -> i64 {
    self_employment_tax(year, profit, wages)
        .and_then(|result| {
            Ok(match field {
                0 => result.net_earnings_cents,
                1 => result.wage_base_cents,
                2 => result.social_security_tax_cents,
                3 => result.medicare_tax_cents,
                4 => result.tax_cents,
                5 => result.deductible_half_cents,
                _ => return Err(TaxError::InvalidField),
            })
        })
        .unwrap_or_else(|e| e as i64)
}
