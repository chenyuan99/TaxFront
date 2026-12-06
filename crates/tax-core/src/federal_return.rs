//! Ordinary resident federal worksheet estimate, not Form 1040 liability.
use crate::{base_standard_deduction_cents, ordinary_tax_cents, self_employment_tax,
    FilingStatus, SelfEmploymentTax, TaxError};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Deduction {
    ConfirmedBaseStandard,
    EnteredCents(i64),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FederalPayments {
    pub withholding_cents: i64,
    pub estimated_payments_cents: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FederalReturnInputs {
    pub year: u32,
    pub filing_status: FilingStatus,
    pub wages_cents: i64,
    pub other_ordinary_income_cents: i64,
    /// One individual's permitted business profit or loss.
    pub net_profit_cents: i64,
    pub covered_wages_cents: i64,
    /// Eligible adjustments excluding the deductible half of SE tax.
    pub other_adjustments_cents: i64,
    pub deduction: Deduction,
    pub payments: Option<FederalPayments>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FederalPaymentComparison {
    pub total_cents: i64,
    pub excess_cents: i64,
    pub shortfall_cents: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FederalReturnEstimate {
    pub ordinary_income_cents: i64,
    pub adjusted_gross_income_cents: i64,
    pub deduction_cents: i64,
    pub taxable_income_cents: i64,
    pub ordinary_income_tax_cents: i64,
    pub self_employment: SelfEmploymentTax,
    pub included_federal_tax_cents: i64,
    pub payments: Option<FederalPaymentComparison>,
}

// Symmetric i64 range allows loss magnitudes to cross the nonnegative scalar ABI.
fn amount(value: i128) -> Result<i64, TaxError> {
    let value = i64::try_from(value).map_err(|_| TaxError::AmountOverflow)?;
    if value == i64::MIN {
        return Err(TaxError::AmountOverflow);
    }
    Ok(value)
}

fn nonnegative(value: i64) -> Result<i64, TaxError> {
    if value < 0 {
        return Err(TaxError::InvalidAmount);
    }
    Ok(value)
}

fn compare_payments(tax: i64, payments: FederalPayments) -> Result<FederalPaymentComparison, TaxError> {
    let total = amount(i128::from(nonnegative(payments.withholding_cents)?)
        + i128::from(nonnegative(payments.estimated_payments_cents)?))?;
    // Both amounts are nonnegative, so their difference fits in i64.
    Ok(FederalPaymentComparison {
        total_cents: total,
        excess_cents: (total - tax).max(0),
        shortfall_cents: (tax - total).max(0),
    })
}

/// Compute a scoped rate-schedule estimate for 2024–2027.
/// Caller confirms residency, status, deduction eligibility, permitted loss and
/// payments. Excludes credits, special income rates, other taxes and filing rounding.
pub fn estimate_federal_return(input: FederalReturnInputs) -> Result<FederalReturnEstimate, TaxError> {
    let ordinary_income = amount(i128::from(nonnegative(input.wages_cents)?)
        + i128::from(nonnegative(input.other_ordinary_income_cents)?)
        + i128::from(input.net_profit_cents))?;
    let se = self_employment_tax(input.year, input.net_profit_cents, nonnegative(input.covered_wages_cents)?)?;
    let agi = amount(i128::from(ordinary_income)
        - i128::from(nonnegative(input.other_adjustments_cents)?)
        - i128::from(se.deductible_half_cents))?;
    let deduction = match input.deduction {
        Deduction::ConfirmedBaseStandard => base_standard_deduction_cents(input.year, input.filing_status)?,
        Deduction::EnteredCents(cents) => nonnegative(cents)?,
    };
    let taxable_income = amount((i128::from(agi) - i128::from(deduction)).max(0))?;
    let tax = ordinary_tax_cents(input.year, input.filing_status, taxable_income)?;
    let included_tax = amount(i128::from(tax) + i128::from(se.tax_cents))?;
    let payments = input.payments.map(|p| compare_payments(included_tax, p)).transpose()?;
    Ok(FederalReturnEstimate {
        ordinary_income_cents: ordinary_income,
        adjusted_gross_income_cents: agi,
        deduction_cents: deduction,
        taxable_income_cents: taxable_income,
        ordinary_income_tax_cents: tax,
        self_employment: se,
        included_federal_tax_cents: included_tax,
        payments,
    })
}

fn estimate_field(result: FederalReturnEstimate, field: u32) -> Result<i64, TaxError> {
    let se = result.self_employment;
    Ok(match field {
        0 => result.ordinary_income_cents.max(0),
        1 => (-result.ordinary_income_cents).max(0),
        2 => result.adjusted_gross_income_cents.max(0),
        3 => (-result.adjusted_gross_income_cents).max(0),
        4 => result.deduction_cents,
        5 => result.taxable_income_cents,
        6 => result.ordinary_income_tax_cents,
        7 => se.net_earnings_cents,
        8 => se.wage_base_cents,
        9 => se.social_security_tax_cents,
        10 => se.medicare_tax_cents,
        11 => se.tax_cents,
        12 => se.deductible_half_cents,
        13 => result.included_federal_tax_cents,
        14 => result.payments.ok_or(TaxError::InvalidField)?.total_cents,
        15 => result.payments.ok_or(TaxError::InvalidField)?.excess_cents,
        16 => result.payments.ok_or(TaxError::InvalidField)?.shortfall_cents,
        _ => return Err(TaxError::InvalidField),
    })
}

/// Scalar ABI: option bit 0 = confirmed base deduction, bit 1 = compare payments.
/// All success fields are nonnegative; signed income is encoded as two magnitudes.
#[no_mangle]
pub extern "C" fn tax_core_federal_return(
    year: u32, filing_status: u32, options: u32, wages: i64, other_income: i64,
    net_profit: i64, covered_wages: i64, adjustments: i64, deduction: i64,
    withholding: i64, estimated_payments: i64, field: u32,
) -> i64 {
    if options > 3 {
        return TaxError::InvalidField as i64;
    }
    FilingStatus::try_from(filing_status)
        .and_then(|status| estimate_federal_return(FederalReturnInputs {
            year,
            filing_status: status,
            wages_cents: wages,
            other_ordinary_income_cents: other_income,
            net_profit_cents: net_profit,
            covered_wages_cents: covered_wages,
            other_adjustments_cents: adjustments,
            deduction: if options & 1 != 0 { Deduction::ConfirmedBaseStandard } else { Deduction::EnteredCents(deduction) },
            payments: if options & 2 != 0 { Some(FederalPayments { withholding_cents: withholding, estimated_payments_cents: estimated_payments }) } else { None },
        }))
        .and_then(|result| estimate_field(result, field))
        .unwrap_or_else(|error| error as i64)
}
