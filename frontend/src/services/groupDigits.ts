/** Group whole-number digits without converting them to a numeric value. */
export function groupDigits(digits: string): string {
    if (digits.length <= 3) return digits;
    const first = digits.length % 3 || 3;
    const groups = [digits.slice(0, first)];
    for (let i = first; i < digits.length; i += 3) groups.push(digits.slice(i, i + 3));
    return groups.join(',');
}
