use tax_core::{
    base_standard_deduction_cents, ordinary_tax_cents, tax_core_base_standard_deduction,
    tax_core_ordinary_tax, FilingStatus::*, TaxError,
};

#[test]
fn rate_schedule_boundary_amounts_match_irs() {
    // Expected cumulative taxes (cents) and bracket endpoints (dollars).
    // Independently transcribed from Rev. Proc. 2025-32 and 2026-35.
    let cases = [
        (
            2026,
            Single,
            [12_400, 50_400, 105_700, 201_775, 256_225, 640_600],
            [
                124_000, 580_000, 1_796_600, 4_102_400, 5_844_800, 19_297_925,
            ],
        ),
        (
            2026,
            MarriedFilingJointly,
            [24_800, 100_800, 211_400, 403_550, 512_450, 768_700],
            [
                248_000, 1_160_000, 3_593_200, 8_204_800, 11_689_600, 20_658_350,
            ],
        ),
        (
            2026,
            MarriedFilingSeparately,
            [12_400, 50_400, 105_700, 201_775, 256_225, 384_350],
            [
                124_000, 580_000, 1_796_600, 4_102_400, 5_844_800, 10_329_175,
            ],
        ),
        (
            2026,
            HeadOfHousehold,
            [17_700, 67_450, 105_700, 201_750, 256_200, 640_600],
            [
                177_000, 774_000, 1_615_500, 3_920_700, 5_663_100, 19_117_100,
            ],
        ),
        (
            2027,
            Single,
            [12_800, 52_025, 109_125, 208_325, 264_550, 661_375],
            [
                128_000, 598_700, 1_854_900, 4_235_700, 6_034_900, 19_923_775,
            ],
        ),
        (
            2027,
            MarriedFilingJointly,
            [25_600, 104_050, 218_250, 416_650, 529_100, 793_650],
            [
                256_000, 1_197_400, 3_709_800, 8_471_400, 12_069_800, 21_329_050,
            ],
        ),
        (
            2027,
            MarriedFilingSeparately,
            [12_800, 52_025, 109_125, 208_325, 264_550, 396_825],
            [
                128_000, 598_700, 1_854_900, 4_235_700, 6_034_900, 10_664_525,
            ],
        ),
        (
            2027,
            HeadOfHousehold,
            [18_250, 69_650, 109_100, 208_300, 264_550, 661_350],
            [
                182_500, 799_300, 1_667_200, 4_048_000, 5_848_000, 19_736_000,
            ],
        ),
    ];

    let rates = [10, 12, 22, 24, 32, 35, 37];

    for (year, status, upper_bounds, expected_tax) in cases {
        for (index, (upper, expected)) in upper_bounds.into_iter().zip(expected_tax).enumerate() {
            let boundary = upper * 100;
            assert_eq!(ordinary_tax_cents(year, status, boundary), Ok(expected));
            assert_eq!(
                ordinary_tax_cents(year, status, boundary - 100),
                Ok(expected - rates[index])
            );
            assert_eq!(
                ordinary_tax_cents(year, status, boundary + 100),
                Ok(expected + rates[index + 1])
            );
        }
    }
}

#[test]
fn base_deductions_match_published_values() {
    for (year, values) in [
        (2026, [16_100, 32_200, 16_100, 24_150, 32_200]),
        (2027, [16_600, 33_200, 16_600, 24_925, 33_200]),
    ] {
        for (index, dollars) in values.into_iter().enumerate() {
            assert_eq!(
                tax_core_base_standard_deduction(year, index as u32),
                dollars * 100
            );
        }
        assert_eq!(
            ordinary_tax_cents(year, QualifyingSurvivingSpouse, 25_000_000),
            ordinary_tax_cents(year, MarriedFilingJointly, 25_000_000),
        );
    }
}

#[test]
fn rounding_and_validation() {
    assert_eq!(ordinary_tax_cents(2027, Single, 0), Ok(0));
    assert_eq!(ordinary_tax_cents(2027, Single, 4), Ok(0));
    assert_eq!(ordinary_tax_cents(2027, Single, 5), Ok(1));
    assert_eq!(
        ordinary_tax_cents(2027, Single, -1),
        Err(TaxError::NegativeTaxableIncome)
    );
    assert_eq!(
        ordinary_tax_cents(2028, Single, 100),
        Err(TaxError::UnsupportedYear)
    );
    assert_eq!(
        base_standard_deduction_cents(2022, Single),
        Err(TaxError::UnsupportedYear)
    );
    assert_eq!(tax_core_ordinary_tax(2027, 99, 100), -2);
    assert_eq!(tax_core_ordinary_tax(2027, 0, -100), -3);
    assert_eq!(tax_core_base_standard_deduction(2028, 0), -1);
    let max_tax = ordinary_tax_cents(2027, Single, i64::MAX).unwrap();
    assert!(max_tax > 0 && max_tax < i64::MAX);
}

#[test]
fn historical_rates_and_additional_deductions() {
    use tax_core::{additional_deduction_cents, marginal_rate_percent};
    assert_eq!(ordinary_tax_cents(2024, Single, 10_000_000), Ok(1_705_300));
    assert_eq!(ordinary_tax_cents(2025, Single, 10_000_000), Ok(1_691_400));
    assert_eq!(base_standard_deduction_cents(2024, Single), Ok(1_460_000));
    assert_eq!(base_standard_deduction_cents(2025, Single), Ok(1_575_000));
    assert_eq!(additional_deduction_cents(2024, Single), Ok(195_000));
    assert_eq!(
        additional_deduction_cents(2027, QualifyingSurvivingSpouse),
        Ok(170_000)
    );
    assert_eq!(marginal_rate_percent(2027, Single, 5_202_500), Ok(12));
    assert_eq!(marginal_rate_percent(2027, Single, 5_202_501), Ok(22));
}

#[test]
fn historical_2023_rate_schedule() {
    use tax_core::{additional_deduction_cents, SUPPORTED_TAX_YEARS};
    assert!(SUPPORTED_TAX_YEARS.contains(&2023));
    for (status, bounds, taxes, deduction, additional) in [
        (
            Single,
            [11_000, 44_725, 95_375, 182_100, 231_250, 578_125],
            [
                110_000, 514_700, 1_629_000, 3_710_400, 5_283_200, 17_423_825,
            ],
            13_850,
            1850,
        ),
        (
            MarriedFilingJointly,
            [22_000, 89_450, 190_750, 364_200, 462_500, 693_750],
            [
                220_000, 1_029_400, 3_258_000, 7_420_800, 10_566_400, 18_660_150,
            ],
            27_700,
            1500,
        ),
        (
            MarriedFilingSeparately,
            [11_000, 44_725, 95_375, 182_100, 231_250, 346_875],
            [110_000, 514_700, 1_629_000, 3_710_400, 5_283_200, 9_330_075],
            13_850,
            1500,
        ),
        (
            HeadOfHousehold,
            [15_700, 59_850, 95_350, 182_100, 231_250, 578_100],
            [
                157_000, 686_800, 1_467_800, 3_549_800, 5_122_600, 17_262_350,
            ],
            20_800,
            1850,
        ),
    ] {
        for (bound, tax) in bounds.into_iter().zip(taxes) {
            assert_eq!(ordinary_tax_cents(2023, status, bound * 100), Ok(tax));
        }
        assert_eq!(
            base_standard_deduction_cents(2023, status),
            Ok(deduction * 100)
        );
        assert_eq!(
            additional_deduction_cents(2023, status),
            Ok(additional * 100)
        );
    }
    assert_eq!(
        ordinary_tax_cents(2023, QualifyingSurvivingSpouse, 22_000_00),
        Ok(220_000)
    );
}
