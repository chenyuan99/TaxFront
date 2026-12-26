// Shared by the browser and the callable. Contains no names, local mappings or model code.
export const adjectives = ['Red', 'Cuddling', 'Silver', 'Amber', 'Brave', 'Gentle', 'Quiet', 'Happy',
    'Velvet', 'Golden', 'Cozy', 'Merry', 'Swift', 'Dancing', 'Sunny', 'Sleepy', 'Blue', 'Playful'];
export const animals = ['Panda', 'Bear', 'Otter', 'Robin', 'Fox', 'Koala', 'Badger', 'Finch', 'Rabbit',
    'Crane', 'Turtle', 'Lynx', 'Falcon', 'Dolphin', 'Penguin', 'Sparrow', 'Owl', 'Tiger'];

export function aliasPattern() {
    return new RegExp(String.raw`\b(?:${adjectives.join('|')}) (?:${animals.join('|')})\b`, 'g');
}

// Positive vocabulary: an omitted name, address or arbitrary OCR string must not automatically
// become valid just because a model called it anonymous. Unrecognized words block sending.
const terms = new Set((
    'a an and or at by for in its their his her i my me we our you your it they them he she him who whose ' +
    'the of on to from as is am are was were be been being do does did has have had can could should would will ' +
    'may might must need needs needed not no yes if so but yet with without within between both each all any ' +
    'more less same different other another either neither one two three multiple first second last final earlier ' +
    'previous prior current next new old this that these those there here where when whether what how which why ' +
    'much many than then also only instead about into against per over under after before during still while ' +
    'higher lower greater smaller larger equal exceeds exceed exceeded above below compared differs differ ' +
    'match matches matched mismatch mismatches agree agrees disagree disagrees consistent inconsistent ' +
    'discrepancy discrepancies difference differences correctly correct incorrect reconcile reconciled reconciliation ' +
    'missing duplicate duplicated duplicates additional revised corrected amendment amended adjustment adjustments ' +
    'adjust adjuster change changed changes cause causes possible potential resolve request get take ' +
    'steps actions process determine calculate calculating review reviewing verify verification check checks ' +
    'compare comparison comparing confirm ensure identify explain understand handle consider help prepare use using ' +
    'include includes included required apply applies applicable report reports reported reporting shows show shown ' +
    'lists listed indicates appears reflect reflected records recorded record received receives receive issued issues ' +
    'file files filing filed return returns form forms tax taxable taxes taxpayer taxpayers federal state local us ' +
    'income earnings earned wages wage salary gross net total totals sum combined amount amounts withheld withholding ' +
    'withholdings pay paid payment payments stub stubs paystub paystubs payslip payroll paycheck employer employers ' +
    'employee employees company companies business businesses organization worked works working job jobs contractor ' +
    'client payer payers recipient bank banks financial institution institutions account accounts interest dividend ' +
    'dividends ordinary qualified mortgage lender principal compensation nonemployee self employment profit loss ' +
    'expenses expense cost basis rental property retirement plan distribution distributions contributions contribution ' +
    'social security medicare benefits insurance health savings regular bonus deductions deduction itemized ' +
    'standard deduct deductible student loan education credit credits eligibility eligible dependent dependents spouse ' +
    'child children family jointly separately single married status household refund balance due owed owe estimated ' +
    'information details relevant related question questions situation given provided attached original ' +
    'statement statements document documents documentation supporting copy copies field fields value values box boxes ' +
    'entry entries part period periods date dates year years annual calendar end full partial monthly month months ' +
    'ytd time accurate accuracy errors error risks risk audit auditor accountant issue schedule ' +
    'properly appropriately treat treated treatment reconciling correcting impact affect implications ' +
    'items item non exempt source sources avoid double counting ' +
    'counted count clarify clarification follow up further investigate necessary complete ' +
    'separate respective corresponding versus vs made line lines person visible matching'
).split(/\s+/));

export function questionProblem(question: string, allowed?: readonly string[]): string | null {
    if (typeof question !== 'string' || question !== question.trim() || question.length > 800 ||
        question.length < 8 || !question.endsWith('?')) return 'Use a short question ending in a question mark.';
    if (/[^\x20-\x7e’]/.test(question) || /(?:\b(?:ssn|ein|itin|tin|phone|email|address|routing|password|passport)\b|social security number|account number)/i.test(question))
        return 'Remove contact details, addresses and identifiers.';
    if (/\d[-., ]+\d/.test(question)) return 'Remove number sequences.';
    const aliases = Array.from(question.matchAll(aliasPattern()), match => match[0]);
    if (allowed && aliases.some(alias => !allowed.includes(alias))) return 'Use only aliases assigned to this review.';
    const words = question.replace(aliasPattern(), ' taxpayer ')
        .replace(/\b(?:W-2|1099-(?:NEC|INT|DIV)|1098|1040|20(?:23|24|25|26))\b/g, ' ')
        .replace(/['’]s\b/g, '').replace(/s['’](?=\s)/g, 's');
    if (/[^a-z ,.?-]|\.[a-z]|\.\.|--/i.test(words)) return 'Remove exact amounts, numbers and special characters.';
    const tokens = words.match(/[a-z]+/gi) ?? [];
    if (tokens.length < 3) return 'Include the tax question you want answered.';
    const unknown = tokens.some(token => !terms.has(token.toLowerCase()));
    if (unknown) return 'Unsupported tax wording.';
    return null;
}
