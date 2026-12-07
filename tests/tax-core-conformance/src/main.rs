//! TSV adapter for the independent synthetic reference suite.
use std::io::{self, BufRead};
use tax_core::{
    additional_deduction_cents, base_standard_deduction_cents, estimate_federal_return,
    ordinary_tax_cents, self_employment_tax, Deduction, FederalReturnInputs, FilingStatus,
};

fn main() {
    for line in io::stdin().lock().lines() {
        let line = line.expect("read case");
        let fields: Vec<_> = line.split('\t').collect();
        assert_eq!(fields.len(), 6, "case width: {line}");
        let id = fields[0];
        let operation = fields[1];
        let year = fields[2].parse::<u32>().expect("year");
        let status = FilingStatus::try_from(fields[3].parse::<u32>().expect("status") - 1)
            .expect("known filing status");
        let a = fields[4].parse::<i64>().expect("amount a");
        let b = fields[5].parse::<i64>().expect("amount b");

        let values = match operation {
            "ordinary" => vec![ordinary_tax_cents(year, status, a).expect(id)],
            "deductions" => vec![
                base_standard_deduction_cents(year, status).expect(id),
                additional_deduction_cents(year, status).expect(id),
            ],
            "se" => {
                let se = self_employment_tax(year, a, b).expect(id);
                vec![se.wage_base_cents, se.tax_cents, se.deductible_half_cents]
            }
            "wages" => {
                let estimate = estimate_federal_return(FederalReturnInputs {
                    year,
                    filing_status: status,
                    wages_cents: a,
                    other_ordinary_income_cents: 0,
                    net_profit_cents: 0,
                    covered_wages_cents: 0,
                    other_adjustments_cents: 0,
                    deduction: Deduction::ConfirmedBaseStandard,
                    payments: None,
                }).expect(id);
                vec![
                    estimate.ordinary_income_cents,
                    estimate.adjusted_gross_income_cents,
                    estimate.deduction_cents,
                    estimate.taxable_income_cents,
                    estimate.ordinary_income_tax_cents,
                ]
            }
            _ => panic!("unknown operation {operation}"),
        };
        let values = values.iter().map(i64::to_string).collect::<Vec<_>>().join("\t");
        println!("{id}\t{values}");
    }
}
