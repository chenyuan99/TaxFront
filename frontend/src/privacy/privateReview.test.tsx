import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PrivateReview } from '../components/PrivateReview';
import { getCloudAnswer } from './cloud';
import { localPages } from './document';
import type { CloudRequest } from './request';

const { call, callable } = vi.hoisted(() => {
    const call = vi.fn();
    return { call, callable: vi.fn(() => call) };
});
vi.mock('firebase/functions', () => ({ httpsCallable: callable }));
vi.mock('../firebase', () => ({ functions: {}, auth: { currentUser: { uid: 'test-user' } } }));

const categories = { form: 'W-2', year: '2025', topic: 'Withholding' } as const;
const draft = { ...categories, entities: [], question: 'How should I compare federal withholding?', readable: true };
const report = (answer: string) => JSON.stringify({ answer, checks: ['Check the original record.'] });
const secret = 'Synthetic taxpayer 000-00-0000';
const prompt = vi.fn();
const destroy = vi.fn();
const create = vi.fn();
const available = vi.fn();
let root: Root;
let container: HTMLDivElement;

beforeEach(async () => {
    vi.resetAllMocks();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('LanguageModel', { availability: available, create });
    available.mockResolvedValue('available');
    create.mockResolvedValue({ prompt, destroy });
    call.mockResolvedValue({ data: { output: JSON.parse(report('Check interest against your records.')) } });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
        root.render(<MemoryRouter initialEntries={['/private']}>
            <Routes>
                <Route path="/private" element={<PrivateReview />} />
            </Routes>
        </MemoryRouter>);
    });
});

afterEach(async () => {
    vi.useRealTimers();
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
});

function button(label: string) {
    const found = Array.from(container.querySelectorAll('button')).find(b =>
        b.textContent === label || b.querySelector('strong')?.textContent === label);
    if (!found) throw new Error('Missing button ' + label);
    return found;
}

async function click(label: string) {
    await act(async () => button(label).click());
}

async function enterQuestion() {
    const input = container.querySelector('textarea')!;
    await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, secret);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
}

async function selectFile(name: string) {
    const input = container.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File(['data'], name, { type: 'image/png' })] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
}

it('links back to the standard dashboard and clears inputs when leaving', async () => {
    await enterQuestion();
    await selectFile('private.png');
    expect(container.querySelector('nav a')?.getAttribute('href')).toBe('/');
    await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    expect(container.querySelector('textarea')?.value).toBe('');
    expect(container.textContent).not.toContain('private.png');
    expect(callable).not.toHaveBeenCalled();
});

it('keeps a local answer private and releases the model and rendered result', async () => {
    prompt.mockResolvedValueOnce(JSON.stringify(draft)).mockResolvedValueOnce(report('Local result'));
    await enterQuestion();
    await click('Prepare preview on device');
    expect(JSON.stringify(prompt.mock.calls[0])).toContain(secret);
    expect(container.textContent).not.toContain(secret);
    await click('Answer on device');
    expect(container.textContent).toContain('Local result');
    expect(destroy).toHaveBeenCalledOnce();
    await click('Clear review');
    expect(container.textContent).not.toContain('Local result');
    expect(callable).not.toHaveBeenCalled();
});

it('sends exactly the read-only preview, then restores names locally on request', async () => {
    prompt.mockResolvedValueOnce(JSON.stringify({ ...draft, entities: [{ name: 'Synthetic', role: 'person' }],
        question: 'How should Synthetic check federal withholding for Synthetic?' }));
    await click('Auditor');
    await enterQuestion();
    await click('Prepare preview on device');
    expect(container.querySelector('select, textarea, [contenteditable]')).toBeNull();
    const alias = container.querySelector('details dt')!.textContent!.split(' (')[0];
    const question = 'How should ' + alias + ' check federal withholding for ' + alias + '?';
    expect(container.textContent).toContain(question);
    expect(callable).not.toHaveBeenCalled();
    call.mockResolvedValueOnce({ data: { output: { answer: alias + ' should compare records.', checks: ['Check with ' + alias + '.'] } } });
    await click('Send to cloud Gemini');
    expect(callable).toHaveBeenCalledWith({}, 'runPrivateReview');
    expect(call.mock.calls).toEqual([[{ review: 'Auditor', ...categories, question }]]);
    expect(container.textContent).not.toContain('Synthetic');
    await click('Show original names');
    expect(container.textContent).toContain('Synthetic should compare records.');
    expect(container.textContent).toContain('Check with Synthetic.');
    await click('Show aliases');
    expect(container.textContent).not.toContain('Synthetic');
    expect(prompt).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledOnce();
});

it('returns to the original question and file without sending', async () => {
    prompt.mockResolvedValueOnce(JSON.stringify(draft)).mockResolvedValueOnce('{"fields":[]}');
    await enterQuestion();
    await selectFile('private.png');
    await click('Prepare preview on device');
    await click('Back to question');
    expect(container.querySelector('textarea')!.value).toBe(secret);
    expect(container.textContent).toContain('private.png');
    expect(destroy).toHaveBeenCalledOnce();
    expect(callable).not.toHaveBeenCalled();
});

it('tries one local rewrite and blocks a second unsafe draft', async () => {
    prompt.mockResolvedValue(JSON.stringify({ ...draft, question: 'What should I check for ' + secret + '?' }));
    await enterQuestion();
    await click('Prepare preview on device');
    expect(prompt).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role=alert]')).toBeTruthy();
    expect(container.textContent).not.toContain('Send to cloud Gemini');
    expect(callable).not.toHaveBeenCalled();
});

it('blocks extra fields and invalid enum values before invoking Firebase', async () => {
    for (const invalid of [{ aliases: [] }, { question: secret }, { question: "What should Red Panda report?" }, { year: 2025 }, { review: secret }, { topic: [secret] }]) {
        await expect(getCloudAnswer({ review: 'Accountant', ...categories, question: draft.question, ...invalid } as CloudRequest, [])).rejects.toThrow();
    }
    expect(callable).not.toHaveBeenCalled();
});

it('keeps image readings separate and does not pass the answer back to Nano', async () => {
    prompt.mockResolvedValueOnce(JSON.stringify({ ...draft, form: '1099-INT' }))
        .mockResolvedValueOnce('{"fields":[{"label":"Box 1 Interest income","amount":"425"}]}');
    await selectFile('synthetic-interest.png');
    await click('Prepare preview on device');
    expect(call).not.toHaveBeenCalled();
    await click('Send to cloud Gemini');
    expect(call).toHaveBeenCalledOnce();
    expect(JSON.stringify(call.mock.calls)).not.toMatch(/425|synthetic|fields/);
    expect(container.textContent).toContain('$425.00');
    expect(container.textContent).toContain('Check interest against your records.');
    expect(container.textContent).not.toMatch(/Box 8|\{"answer"/);
    expect(prompt).toHaveBeenCalledTimes(2);
});

it('never displays raw output when the on-device repair fails', async () => {
    prompt.mockResolvedValueOnce(JSON.stringify(draft)).mockResolvedValue('### invalid report');
    await enterQuestion();
    await click('Prepare preview on device');
    await click('Answer on device');
    expect(container.querySelector('[role=alert]')).toBeTruthy();
    expect(container.textContent).not.toContain('###');
    expect(prompt).toHaveBeenCalledTimes(3);
    expect(call).not.toHaveBeenCalled();
});

it('rejects unexpected model output and never sends it to the cloud', async () => {
    prompt.mockResolvedValueOnce(JSON.stringify({ ...categories, name: secret }));
    await enterQuestion();
    await click('Prepare preview on device');
    expect(container.querySelector('[role=alert]')).toBeTruthy();
    expect(destroy).toHaveBeenCalledOnce();
    expect(callable).not.toHaveBeenCalled();
});

it('handles unavailable Nano without falling back to an upload', async () => {
    vi.stubGlobal('LanguageModel', undefined);
    await click('Clear review');
    await enterQuestion();
    expect(button('Prepare preview on device').disabled).toBe(true);
    expect(create).not.toHaveBeenCalled();
    expect(callable).not.toHaveBeenCalled();
});

it('allows retry if Chrome never completes the capability check', async () => {
    vi.useFakeTimers();
    available.mockImplementationOnce(() => new Promise(() => {}));
    await click('Clear review');
    await enterQuestion();
    await act(async () => { vi.advanceTimersByTime(15000); });
    expect(button('Prepare preview on device').disabled).toBe(true);
    await click('Retry');
    expect(button('Prepare preview on device').disabled).toBe(false);
    expect(callable).not.toHaveBeenCalled();
});

it('requires a click for the initial model download and clears the preview on page exit', async () => {
    available.mockResolvedValueOnce('downloadable');
    prompt.mockResolvedValueOnce(JSON.stringify(draft));
    await click('Clear review');
    await enterQuestion();
    expect(create).not.toHaveBeenCalled();
    await click('Download Nano and prepare preview');
    expect(container.textContent).toContain('Send to cloud Gemini');
    await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    expect(destroy).toHaveBeenCalledOnce();
    expect(container.textContent).not.toContain('Send to cloud Gemini');
    expect(callable).not.toHaveBeenCalled();
});

it('cancels an unfinished preview and ignores late results', async () => {
    let complete!: (response: string) => void;
    prompt.mockImplementationOnce(() => new Promise<string>(resolve => { complete = resolve; }));
    await enterQuestion();
    await click('Prepare preview on device');
    await click('Stop and clear review');
    expect(create.mock.calls[0][0].signal.aborted).toBe(true);
    expect(destroy).toHaveBeenCalledOnce();
    await act(async () => complete(JSON.stringify(draft)));
    expect(container.textContent).not.toContain('Send to cloud Gemini');
    expect(callable).not.toHaveBeenCalled();
});

it('lets users finish locally after a failed cloud request without resending', async () => {
    call.mockRejectedValueOnce(new Error(secret));
    prompt.mockResolvedValueOnce(JSON.stringify(draft)).mockResolvedValueOnce(report('Local result'));
    await enterQuestion();
    await click('Prepare preview on device');
    await click('Send to cloud Gemini');
    expect(container.textContent).not.toContain(secret);
    await click('Answer on device');
    expect(container.textContent).toContain('Local result');
    expect(call).toHaveBeenCalledOnce();
});

it('removes filenames from local image input and rejects unsupported files', async () => {
    const signal = new AbortController().signal;
    const file = new File(['synthetic'], secret, { type: 'image/png' });
    const [page] = await localPages(file, signal);
    expect(page.type).toBe('image');
    expect(page.value).not.toHaveProperty('name');
    await expect(localPages(new File(['text'], secret), signal)).rejects.toThrow();
    expect(callable).not.toHaveBeenCalled();
});
