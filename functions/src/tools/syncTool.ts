/** Adapt a synchronous calculation to Genkit's promise-returning tool contract. */
export function syncTool<Input, Output>(calculate: (input: Input) => Output) {
  return (input: Input) => Promise.resolve().then(() => calculate(input));
}
