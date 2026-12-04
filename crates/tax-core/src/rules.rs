use crate::{FilingStatus, TaxError};

pub(crate) struct Rules {
    // Six finite upper bounds in dollars; the seventh bracket is unbounded.
    pub(crate) upper_bounds: [i64; 6],
    pub(crate) base_deduction: i64,
}

pub(crate) const RATES_PERCENT: [i64; 7] = [10, 12, 22, 24, 32, 35, 37];

pub(crate) fn for_year(year: u32, filing_status: FilingStatus) -> Result<Rules, TaxError> {
    use FilingStatus::*;
    let (upper_bounds, base_deduction) = match (year, filing_status) {
        // IRS Rev. Proc. 2023-34, sections 3.01 and 3.15.
        (2024, Single) => ([11_600, 47_150, 100_525, 191_950, 243_725, 609_350], 14_600),
        (2024, MarriedFilingJointly | QualifyingSurvivingSpouse) => {
            ([23_200, 94_300, 201_050, 383_900, 487_450, 731_200], 29_200)
        }
        (2024, MarriedFilingSeparately) => {
            ([11_600, 47_150, 100_525, 191_950, 243_725, 365_600], 14_600)
        }
        (2024, HeadOfHousehold) => ([16_550, 63_100, 100_500, 191_950, 243_700, 609_350], 21_900),
        // IRS Rev. Proc. 2024-40 section 2.01, deductions revised by Rev. Proc. 2025-32.
        (2025, Single) => ([11_925, 48_475, 103_350, 197_300, 250_525, 626_350], 15_750),
        (2025, MarriedFilingJointly | QualifyingSurvivingSpouse) => {
            ([23_850, 96_950, 206_700, 394_600, 501_050, 751_600], 31_500)
        }
        (2025, MarriedFilingSeparately) => {
            ([11_925, 48_475, 103_350, 197_300, 250_525, 375_800], 15_750)
        }
        (2025, HeadOfHousehold) => ([17_000, 64_850, 103_350, 197_300, 250_500, 626_350], 23_625),
        // IRS Rev. Proc. 2025-32, sections 4.01 and 4.14.
        (2026, Single) => ([12_400, 50_400, 105_700, 201_775, 256_225, 640_600], 16_100),
        (2026, MarriedFilingJointly | QualifyingSurvivingSpouse) => (
            [24_800, 100_800, 211_400, 403_550, 512_450, 768_700],
            32_200,
        ),
        (2026, MarriedFilingSeparately) => {
            ([12_400, 50_400, 105_700, 201_775, 256_225, 384_350], 16_100)
        }
        (2026, HeadOfHousehold) => ([17_700, 67_450, 105_700, 201_750, 256_200, 640_600], 24_150),
        // IRS Rev. Proc. 2026-35, sections 3.01 and 3.15.
        (2027, Single) => ([12_800, 52_025, 109_125, 208_325, 264_550, 661_375], 16_600),
        (2027, MarriedFilingJointly | QualifyingSurvivingSpouse) => (
            [25_600, 104_050, 218_250, 416_650, 529_100, 793_650],
            33_200,
        ),
        (2027, MarriedFilingSeparately) => {
            ([12_800, 52_025, 109_125, 208_325, 264_550, 396_825], 16_600)
        }
        (2027, HeadOfHousehold) => ([18_250, 69_650, 109_100, 208_300, 264_550, 661_350], 24_925),
        _ => return Err(TaxError::UnsupportedYear),
    };

    Ok(Rules {
        upper_bounds,
        base_deduction,
    })
}
