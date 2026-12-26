import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Chat } from './Chat';

const stream = vi.hoisted(() => vi.fn());
const startChat = vi.hoisted(() => vi.fn(() => ({ sendMessageStream: stream })));
vi.mock('../firebase', () => ({ geminiModel: { startChat } }));
vi.mock('../useAuthUser', () => ({ useAuthUser: () => ({ uid: 'owner' }) }));

it('keeps repeated messages and their streamed replies distinct when submitting with Enter', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    try {
        await act(async () => root.render(<Chat />));
        await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Chat with us"]')!.click());
        expect(startChat).toHaveBeenCalledWith({
            history: [], systemInstruction: expect.stringContaining('tax assistant'),
        });
        const input = host.querySelector('input')!;
        const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        for (const ending of ['first', 'second']) {
            stream.mockResolvedValueOnce({ stream: [{ text: () => 'Answer ' }, { text: () => ending }] });
            await act(async () => {
                setValue.call(input, 'Same question');
                input.dispatchEvent(new Event('input', { bubbles: true }));
            });
            await act(async () => {
                input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            });
        }
        expect(stream.mock.calls).toEqual([['Same question'], ['Same question']]);
        expect(Array.from(host.querySelectorAll('.whitespace-pre-wrap'), node => node.textContent))
            .toEqual(['Same question', 'Answer first', 'Same question', 'Answer second']);
    } finally {
        await act(async () => root.unmount());
        if (originalScroll) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScroll);
        else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    }
});
