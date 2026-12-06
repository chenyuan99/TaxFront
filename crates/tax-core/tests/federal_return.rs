use tax_core::{estimate_federal_return, tax_core_federal_return, Deduction, FederalPayments,
    FederalReturnInputs, FilingStatus, TaxError};

fn input() -> FederalReturnInputs {
    FederalReturnInputs {
        year: 2026, filing_status: FilingStatus::Single, wages_cents: 6_650_000,
        other_ordinary_income_cents: 0, net_profit_cents: 0, covered_wages_cents: 0,
        other_adjustments_cents: 0, deduction: Deduction::ConfirmedBaseStandard,
        payments: None,
    }
}

#[test]
fn wages_and_payments() {
    let estimate = estimate_federal_return(FederalReturnInputs {
        payments: Some(FederalPayments { withholding_cents: 580_000, estimated_payments_cents: 1 }),
        ..input()
    }).unwrap();
    assert_eq!(estimate.adjusted_gross_income_cents, 6_650_000);
    assert_eq!(estimate.deduction_cents, 1_610_000);
    assert_eq!(estimate.taxable_income_cents, 5_040_000);
    assert_eq!(estimate.ordinary_income_tax_cents, 580_000);
    assert_eq!(estimate.included_federal_tax_cents, 580_000);
    assert_eq!(estimate.payments.unwrap().excess_cents, 1);
    assert_eq!(estimate_federal_return(input()).unwrap().payments, None);
}

#[test]
fn self_employment_deduction_once_and_shortfall() {
    let estimate = estimate_federal_return(FederalReturnInputs {
        year: 2027, wages_cents: 0, net_profit_cents: 10_000_000,
        other_adjustments_cents: 100_000, deduction: Deduction::EnteredCents(1_500_000),
        payments: Some(FederalPayments { withholding_cents: 0, estimated_payments_cents: 100_000 }),
        ..input()
    }).unwrap();
    assert_eq!(estimate.self_employment.tax_cents, 1_412_955);
    assert_eq!(estimate.adjusted_gross_income_cents, 9_193_522);
    assert_eq!(estimate.taxable_income_cents, 7_693_522);
    assert_eq!(estimate.included_federal_tax_cents, estimate.ordinary_income_tax_cents + 1_412_955);
    assert_eq!(estimate.payments.unwrap().shortfall_cents, estimate.included_federal_tax_cents - 100_000);
}

#[test]
fn loss_and_errors() {
    let estimate = estimate_federal_return(FederalReturnInputs { wages_cents: 0,
        net_profit_cents: -1, ..input() }).unwrap();
    assert_eq!(estimate.ordinary_income_cents, -1);
    assert_eq!(estimate.adjusted_gross_income_cents, -1);
    assert_eq!(estimate.taxable_income_cents, 0);
    assert_eq!(tax_core_federal_return(2026, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1), 1);
    assert_eq!(tax_core_federal_return(2026, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 3), 1);
    assert_eq!(tax_core_federal_return(2026, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 14), -5);
    assert_eq!(estimate_federal_return(FederalReturnInputs { year: 2023, ..input() }), Err(TaxError::UnsupportedYear));
    assert_eq!(estimate_federal_return(FederalReturnInputs { wages_cents: -1, ..input() }), Err(TaxError::InvalidAmount));
    assert_eq!(estimate_federal_return(FederalReturnInputs { wages_cents: i64::MAX, other_ordinary_income_cents: 1, ..input() }), Err(TaxError::AmountOverflow));
    assert_eq!(estimate_federal_return(FederalReturnInputs { payments: Some(FederalPayments { withholding_cents: i64::MAX, estimated_payments_cents: 1 }), ..input() }), Err(TaxError::AmountOverflow));
}
