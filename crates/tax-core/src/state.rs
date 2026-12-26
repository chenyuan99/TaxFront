//! New Jersey resident ordinary income tax rate-schedule estimates.
//! Rates are thousandths of one percent (e.g. 5.525% = 5525).
use crate::{progressive_tax_cents, FilingStatus, TaxError};

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum State {
    NewJersey = 0,
}

impl TryFrom<u32> for State {
    type Error = TaxError;
    fn try_from(code: u32) -> Result<Self, TaxError> {
        match code {
            0 => Ok(Self::NewJersey),
            _ => Err(TaxError::UnsupportedState),
        }
    }
}

pub fn supports_state_year(year: u32, state: State) -> bool {
    match state {
        State::NewJersey => (2024..=2027).contains(&year),
    }
}

// NJ Division of Taxation: rate schedules 2020 and after (Table A and B).
// https://www.nj.gov/treasury/taxation/taxtables.shtml
fn new_jersey(status: FilingStatus, cents: i64) -> i64 {
    use FilingStatus::*;
    let (bounds, rates): (&[i64], &[i64]) = match status {
        Single | MarriedFilingSeparately => (
            &[20000, 35000, 40000, 75000, 500000, 1000000],
            &[1400, 1750, 3500, 5525, 6370, 8970, 10750],
        ),
        _ => (
            &[20000, 50000, 70000, 80000, 150000, 500000, 1000000],
            &[1400, 1750, 2450, 3500, 5525, 6370, 8970, 10750],
        ),
    };
    let tax = progressive_tax_cents(cents, bounds, rates, 100_000);
    // Table B's published subtraction in the $70k–$80k band differs by
    // $0.50 from a continuous marginal-rate calculation. Match the official
    // worksheet (and N.J.S.A. 54A:2-1), including its boundary convention.
    if !matches!(status, Single | MarriedFilingSeparately)
        && cents > 7_000_000
        && cents <= 8_000_000
    {
        tax + 50
    } else {
        tax
    }
}

/// Estimate ordinary state tax before credits using already-computed *state*
/// taxable income. Excludes residency allocation, tax tables, local and special
/// taxes and state-specific liability adjustments. Only New Jersey is supported.
pub fn state_income_tax_cents(
    year: u32,
    state: State,
    status: FilingStatus,
    cents: i64,
) -> Result<i64, TaxError> {
    if !supports_state_year(year, state) {
        return Err(TaxError::UnsupportedYear);
    }
    if cents < 0 {
        return Err(TaxError::NegativeTaxableIncome);
    }
    let tax = match state {
        State::NewJersey => new_jersey(status, cents),
    };
    Ok(tax)
}

#[no_mangle]
pub extern "C" fn tax_core_state_supported(year: u32, state: u32) -> i64 {
    State::try_from(state)
        .map(|s| i64::from(supports_state_year(year, s)))
        .unwrap_or_else(|e| e as i64)
}

#[no_mangle]
pub extern "C" fn tax_core_state_income_tax(year: u32, state: u32, status: u32, cents: i64) -> i64 {
    State::try_from(state)
        .and_then(|s| {
            FilingStatus::try_from(status).and_then(|f| state_income_tax_cents(year, s, f, cents))
        })
        .unwrap_or_else(|e| e as i64)
}
