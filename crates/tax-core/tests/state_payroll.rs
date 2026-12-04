use tax_core::{
    self_employment_tax, state_income_tax_cents, supports_state_year, FilingStatus::*, State::*,
    TaxError,
};

// Independent published worksheet examples / formulas, with amounts in cents.
#[test]
fn state_schedules() {
    let cases = [
        (2024, NewJersey, Single, 100_000, 424_375),
        (2025, NewJersey, Single, 100_000, 424_375),
        (2026, NewJersey, Single, 100_000, 424_375),
        (2027, NewJersey, Single, 100_000, 424_375),
        (2026, NewJersey, MarriedFilingJointly, 100_000, 275_000),
        (2026, NewJersey, HeadOfHousehold, 100_000, 275_000),
        (2026, NewJersey, MarriedFilingSeparately, 100_000, 424_375),
        (2026, NewJersey, QualifyingSurvivingSpouse, 100_000, 275_000),
        (2027, NewJersey, Single, 1_100_000, 8_532_375),
    ];
    for (year, state, status, income, expected) in cases {
        assert_eq!(
            state_income_tax_cents(year, state, status, income * 100),
            Ok(expected),
            "{state:?} {year} {status:?}"
        );
    }
}

#[test]
fn state_boundaries_and_errors() {
    for year in 2024..=2027 {
        assert!(supports_state_year(year, NewJersey));
        for status in [
            Single,
            MarriedFilingJointly,
            MarriedFilingSeparately,
            HeadOfHousehold,
            QualifyingSurvivingSpouse,
        ] {
            assert_eq!(state_income_tax_cents(year, NewJersey, status, 0), Ok(0));
            let mut previous = 0;
            for income in [
                1,
                100,
                2_000_000,
                2_000_001,
                10_000_000,
                100_000_000,
                100_000_001,
                i64::MAX,
            ] {
                let tax = state_income_tax_cents(year, NewJersey, status, income).unwrap();
                assert!(tax >= previous && tax <= income);
                previous = tax;
            }
        }
    }
    assert!(!supports_state_year(2028, NewJersey));
    assert_eq!(
        state_income_tax_cents(2028, NewJersey, Single, 0),
        Err(TaxError::UnsupportedYear)
    );
    assert_eq!(
        state_income_tax_cents(2026, NewJersey, Single, -1),
        Err(TaxError::NegativeTaxableIncome)
    );
    assert_eq!(
        state_income_tax_cents(2026, NewJersey, Single, 7_500_100),
        Ok(265_131)
    );
    assert_eq!(
        tax_core::State::try_from(1),
        Err(TaxError::UnsupportedState)
    );
}

#[test]
fn schedule_se_wage_bases_and_wages() {
    for (year, base) in [
        (2024, 168600),
        (2025, 176100),
        (2026, 184500),
        (2027, 192300),
    ] {
        let result = self_employment_tax(year, 10_000_000, 0).unwrap();
        assert_eq!(result.net_earnings_cents, 9_235_000);
        assert_eq!(result.wage_base_cents, base * 100);
        assert_eq!(result.tax_cents, 1_412_955);
        assert_eq!(result.deductible_half_cents, 706_478);
        let capped = self_employment_tax(year, 100_000_000, 0).unwrap();
        assert_eq!(capped.social_security_tax_cents, base * 124 / 10);
        let fully_covered = self_employment_tax(year, 10_000_000, base * 100).unwrap();
        assert_eq!(fully_covered.social_security_tax_cents, 0);
        assert_eq!(fully_covered.tax_cents, 267_815);
        let partial = self_employment_tax(year, 10_000_000, (base - 1000) * 100).unwrap();
        assert_eq!(partial.social_security_tax_cents, 12_400);
    }
}

#[test]
fn schedule_se_threshold_and_errors() {
    for profit in [i64::MIN, -1, 0, 43_313] {
        assert_eq!(self_employment_tax(2027, profit, 0).unwrap().tax_cents, 0);
    }
    assert_eq!(
        self_employment_tax(2027, 43_314, 0).unwrap().tax_cents,
        6120
    );
    assert!(self_employment_tax(2027, i64::MAX, 0).is_ok());
    assert_eq!(
        self_employment_tax(2028, 0, 0),
        Err(TaxError::UnsupportedYear)
    );
    assert_eq!(
        self_employment_tax(2027, 0, -1),
        Err(TaxError::NegativeTaxableIncome)
    );
}

#[test]
fn new_jersey_matches_published_worksheet_at_every_bracket() {
    // Table A/B worksheet: taxable income × rate − published subtraction.
    // Each row gives a lower bound in dollars, rate in thousandths of a
    // percent and subtraction in cents. Use $100 above each breakpoint.
    let table_a = [
        (0, 1400, 0),
        (20000, 1750, 7000),
        (35000, 3500, 68250),
        (40000, 5525, 149250),
        (75000, 6370, 212625),
        (500000, 8970, 1512625),
        (1000000, 10750, 3292625),
    ];
    let table_b = [
        (0, 1400, 0),
        (20000, 1750, 7000),
        (50000, 2450, 42000),
        (70000, 3500, 115450),
        (80000, 5525, 277500),
        (150000, 6370, 404250),
        (500000, 8970, 1704250),
        (1000000, 10750, 3484250),
    ];
    for (status, table) in [
        (Single, table_a.as_slice()),
        (MarriedFilingJointly, table_b.as_slice()),
    ] {
        for &(lower, rate, subtraction) in table {
            let cents = (lower + 100) * 100;
            let expected = (cents * rate + 50_000) / 100_000 - subtraction;
            assert_eq!(
                state_income_tax_cents(2027, NewJersey, status, cents),
                Ok(expected)
            );
        }
    }
}

#[test]
fn published_nj_table_b_boundary_constants() {
    for (income, tax) in [
        (7_000_000, 129_500),
        (7_000_001, 129_550),
        (8_000_000, 164_550),
        (8_000_001, 164_500),
    ] {
        assert_eq!(
            state_income_tax_cents(2027, NewJersey, MarriedFilingJointly, income),
            Ok(tax)
        );
    }
}
