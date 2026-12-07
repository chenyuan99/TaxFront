use std::{hint::black_box, time::Instant};
use tax_core::{ordinary_tax_cents, self_employment_tax, FilingStatus};

const RATE_COUNT: usize = 200_000;
const SE_COUNT: usize = 20_000;
const YEAR: u32 = 2026;
const TRIALS: usize = 7;

fn measure(name: &str, count: usize, work: impl Fn() -> i64) {
    for _ in 0..2 {
        black_box(work());
    }
    let mut expected = None;
    for _ in 0..TRIALS {
        let start = Instant::now();
        let checksum = black_box(work());
        let elapsed = start.elapsed().as_secs_f64() * 1000.0;
        if let Some(previous) = expected {
            assert_eq!(checksum, previous);
        }
        expected = Some(checksum);
        println!("native\t{name}\t{count}\t{elapsed:.6}\t{checksum}");
    }
}

fn main() {
    let rates: Vec<_> = (0..RATE_COUNT)
        .map(|i| {
            let status = FilingStatus::try_from((i % 5) as u32).unwrap();
            (status, ((i * 7919 % 1_000_001) * 100) as i64)
        })
        .collect();
    let se: Vec<_> = (0..SE_COUNT)
        .map(|i| {
            let profit = ((i * 7 % 19) as i64 - 2) * 2_000_000;
            let covered = (i * 11 % 240 * 100_000) as i64;
            (profit, covered)
        })
        .collect();

    measure("rate", RATE_COUNT, || {
        black_box(&rates).iter().map(|&(status, income)| {
            ordinary_tax_cents(YEAR, status, income).unwrap()
        }).sum()
    });
    measure("se", SE_COUNT, || {
        black_box(&se).iter().map(|&(profit, covered)| {
            self_employment_tax(YEAR, profit, covered).unwrap().tax_cents
        }).sum()
    });
}
