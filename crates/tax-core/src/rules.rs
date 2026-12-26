use crate::{FilingStatus, TaxError};

pub(crate) struct Rules {
    // Six finite upper bounds in dollars; the seventh bracket is unbounded.
    pub(crate) upper_bounds: [i64; 6],
    pub(crate) base_deduction: i64,
}

pub(crate) const RATES_PERCENT: [i64; 7] = [10, 12, 22, 24, 32, 35, 37];

// Each row is ordered by tax year, 2024 through 2027.
// Sources: IRS Rev. Proc. 2023-34, 2024-40, 2025-32 and 2026-35.
// The 2025 base deductions incorporate the revisions in Rev. Proc. 2025-32.
const FIRST_YEAR: u32 = 2024;
const SINGLE_BOUNDS: [[i64; 6]; 4] = [
    [11_600, 47_150, 100_525, 191_950, 243_725, 609_350],
    [11_925, 48_475, 103_350, 197_300, 250_525, 626_350],
    [12_400, 50_400, 105_700, 201_775, 256_225, 640_600],
    [12_800, 52_025, 109_125, 208_325, 264_550, 661_375],
];
const JOINT_BOUNDS: [[i64; 6]; 4] = [
    [23_200, 94_300, 201_050, 383_900, 487_450, 731_200],
    [23_850, 96_950, 206_700, 394_600, 501_050, 751_600],
    [24_800, 100_800, 211_400, 403_550, 512_450, 768_700],
    [25_600, 104_050, 218_250, 416_650, 529_100, 793_650],
];
const HOUSEHOLD_BOUNDS: [[i64; 6]; 4] = [
    [16_550, 63_100, 100_500, 191_950, 243_700, 609_350],
    [17_000, 64_850, 103_350, 197_300, 250_500, 626_350],
    [17_700, 67_450, 105_700, 201_750, 256_200, 640_600],
    [18_250, 69_650, 109_100, 208_300, 264_550, 661_350],
];
// Separate filers share the first five single brackets and base deduction.
const SEPARATE_TOP_BOUND: [i64; 4] = [365_600, 375_800, 384_350, 396_825];
const SINGLE_DEDUCTION: [i64; 4] = [14_600, 15_750, 16_100, 16_600];
const JOINT_DEDUCTION: [i64; 4] = [29_200, 31_500, 32_200, 33_200];
const HOUSEHOLD_DEDUCTION: [i64; 4] = [21_900, 23_625, 24_150, 24_925];

pub(crate) fn for_year(year: u32, filing_status: FilingStatus) -> Result<Rules, TaxError> {
    use FilingStatus::*;
    // IRS Rev. Proc. 2022-38, sections 3.01 and 3.15.
    if year == 2023 {
        let (upper_bounds, base_deduction) = match filing_status {
            Single => ([11_000, 44_725, 95_375, 182_100, 231_250, 578_125], 13_850),
            MarriedFilingJointly | QualifyingSurvivingSpouse => {
                ([22_000, 89_450, 190_750, 364_200, 462_500, 693_750], 27_700)
            }
            MarriedFilingSeparately => {
                ([11_000, 44_725, 95_375, 182_100, 231_250, 346_875], 13_850)
            }
            HeadOfHousehold => ([15_700, 59_850, 95_350, 182_100, 231_250, 578_100], 20_800),
        };
        return Ok(Rules {
            upper_bounds,
            base_deduction,
        });
    }
    let index = year
        .checked_sub(FIRST_YEAR)
        .filter(|&offset| offset < SINGLE_BOUNDS.len() as u32)
        .ok_or(TaxError::UnsupportedYear)? as usize;

    let (upper_bounds, base_deduction) = match filing_status {
        Single => (SINGLE_BOUNDS[index], SINGLE_DEDUCTION[index]),
        MarriedFilingSeparately => {
            let mut bounds = SINGLE_BOUNDS[index];
            bounds[5] = SEPARATE_TOP_BOUND[index];
            (bounds, SINGLE_DEDUCTION[index])
        }
        MarriedFilingJointly | QualifyingSurvivingSpouse => {
            (JOINT_BOUNDS[index], JOINT_DEDUCTION[index])
        }
        HeadOfHousehold => (HOUSEHOLD_BOUNDS[index], HOUSEHOLD_DEDUCTION[index]),
    };
    Ok(Rules {
        upper_bounds,
        base_deduction,
    })
}
