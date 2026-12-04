//! Ordinary federal individual income tax rate-schedule estimates.
//! Inputs are integer cents; the rate-schedule result is rounded once to cents.
//! The caller supplies taxable ordinary income after applicable deductions.

mod rules;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum FilingStatus {
    Single = 0,
    MarriedFilingJointly = 1,
    MarriedFilingSeparately = 2,
    HeadOfHousehold = 3,
    QualifyingSurvivingSpouse = 4,
}

impl TryFrom<u32> for FilingStatus {
    type Error = TaxError;

    fn try_from(value: u32) -> Result<Self, Self::Error> {
        match value {
            0 => Ok(Self::Single),
            1 => Ok(Self::MarriedFilingJointly),
            2 => Ok(Self::MarriedFilingSeparately),
            3 => Ok(Self::HeadOfHousehold),
            4 => Ok(Self::QualifyingSurvivingSpouse),
            _ => Err(TaxError::InvalidFilingStatus),
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(i64)]
pub enum TaxError {
    UnsupportedYear = -1,
    InvalidFilingStatus = -2,
    NegativeTaxableIncome = -3,
}

/// Apply the ordinary federal income tax rate schedule to taxable income.
///
/// This estimate excludes other taxes, credits, special rates, and IRS Tax Table
/// rounding. It does not determine gross income, deduction eligibility or residency.
pub fn ordinary_tax_cents(
    year: u32,
    filing_status: FilingStatus,
    taxable_income_cents: i64,
) -> Result<i64, TaxError> {
    let rules = rules::for_year(year, filing_status)?;
    if taxable_income_cents < 0 {
        return Err(TaxError::NegativeTaxableIncome);
    }

    // Accumulate in hundredths of a cent, avoiding intermediate cent rounding.
    // i128 also prevents overflow when the i64 input is multiplied by a rate.
    let income = i128::from(taxable_income_cents);
    let mut previous = 0;
    let mut tax = 0;

    for (index, rate) in rules::RATES_PERCENT.iter().enumerate() {
        let upper = rules
            .upper_bounds
            .get(index)
            .map_or(income, |dollars| i128::from(*dollars) * 100);
        let band = (income.min(upper) - previous).max(0);
        tax += band * i128::from(*rate);
        if income <= upper {
            break;
        }
        previous = upper;
    }

    // Nonnegative amounts are rounded half up to cents. Since the top rate
    // is below 100%, the rounded result always fits in i64.
    Ok(((tax + 50) / 100) as i64)
}

/// Published base standard deduction, before individual eligibility adjustments.
pub fn base_standard_deduction_cents(
    year: u32,
    filing_status: FilingStatus,
) -> Result<i64, TaxError> {
    Ok(rules::for_year(year, filing_status)?.base_deduction * 100)
}

// Small, dependency-free WebAssembly ABI. Valid amounts are nonnegative;
// negative i64 return values are stable error codes.
#[no_mangle]
pub extern "C" fn tax_core_ordinary_tax(
    year: u32,
    filing_status: u32,
    taxable_income_cents: i64,
) -> i64 {
    FilingStatus::try_from(filing_status)
        .and_then(|status| ordinary_tax_cents(year, status, taxable_income_cents))
        .unwrap_or_else(|error| error as i64)
}

#[no_mangle]
pub extern "C" fn tax_core_base_standard_deduction(year: u32, filing_status: u32) -> i64 {
    FilingStatus::try_from(filing_status)
        .and_then(|status| base_standard_deduction_cents(year, status))
        .unwrap_or_else(|error| error as i64)
}

/// Rate of the bracket containing the supplied taxable income.
pub fn marginal_rate_percent(year: u32, status: FilingStatus, cents: i64) -> Result<i64, TaxError> {
    let rules = rules::for_year(year, status)?;
    if cents < 0 {
        return Err(TaxError::NegativeTaxableIncome);
    }
    let index = rules
        .upper_bounds
        .iter()
        .position(|upper| cents <= upper * 100)
        .unwrap_or(6);
    Ok(rules::RATES_PERCENT[index])
}

/// Additional standard deduction per qualifying age/blindness condition.
pub fn additional_deduction_cents(year: u32, status: FilingStatus) -> Result<i64, TaxError> {
    rules::for_year(year, status)?;
    let unmarried = matches!(status, FilingStatus::Single | FilingStatus::HeadOfHousehold);
    let amount = match (year, unmarried) {
        (2024, true) => 1950,
        (2024, false) => 1550,
        (2025, true) => 2000,
        (2025, false) => 1600,
        (2026, true) => 2050,
        (2026, false) => 1650,
        (2027, true) => 2100,
        (2027, false) => 1700,
        _ => return Err(TaxError::UnsupportedYear),
    };
    Ok(amount * 100)
}

#[no_mangle]
pub extern "C" fn tax_core_marginal_rate(year: u32, status: u32, cents: i64) -> i64 {
    FilingStatus::try_from(status)
        .and_then(|status| marginal_rate_percent(year, status, cents))
        .unwrap_or_else(|error| error as i64)
}

#[no_mangle]
pub extern "C" fn tax_core_additional_deduction(year: u32, status: u32) -> i64 {
    FilingStatus::try_from(status)
        .and_then(|status| additional_deduction_cents(year, status))
        .unwrap_or_else(|error| error as i64)
}
