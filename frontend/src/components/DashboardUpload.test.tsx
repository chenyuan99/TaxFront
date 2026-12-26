import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';

const m = vi.hoisted(() => ({
    auth: { currentUser: { uid: 'owner' } }, upload: vi.fn(), url: vi.fn(), write: vi.fn(),
    read: vi.fn(), docs: vi.fn(), process: vi.fn(),
}));
vi.mock('../firebase', () => ({ auth: m.auth, storage: {}, db: {} }));
vi.mock('firebase/storage', () => ({ ref: (_s: unknown, path: string) => path, uploadBytes: m.upload, getDownloadURL: m.url }));
vi.mock('firebase/firestore', () => ({ doc: (_db: unknown, collection: string, id: string) => collection + '/' + id,
    setDoc: m.write, getDocFromServer: m.read, getDoc: async () => ({ exists: () => false }) }));
vi.mock('../services/api', () => ({ api: { getTaxDocuments: m.docs, getTaxSummary: async () => null, processDocument: m.process } }));
vi.mock('./Chat', () => ({ Chat: () => null }));

describe('dashboard uploads', () => {
    let host: HTMLDivElement;
    let root: Root;
    let oldAct: boolean | undefined;
    const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const pdf = () => new File(['PDF'], 'return.pdf', { type: 'application/pdf' });
    const picker = () => host.querySelector<HTMLInputElement>('input[type=file]')!;

    async function select(...files: File[]) {
        const input = picker();
        Object.defineProperty(input, 'files', { value: files, configurable: true });
        await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    }

    const target = () => host.querySelector<HTMLLabelElement>('label[for="document-upload"]')!;

    async function drag(type: string, ...files: File[]) {
        const event = new Event(type, { bubbles: true, cancelable: true });
        const dataTransfer = { files, types: files.length ? ['Files'] : ['text/plain'], dropEffect: 'none' };
        Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
        await act(async () => { target().dispatchEvent(event); });
        return { prevented: event.defaultPrevented, effect: dataTransfer.dropEffect };
    }

    beforeEach(async () => {
        oldAct = environment.IS_REACT_ACT_ENVIRONMENT;
        environment.IS_REACT_ACT_ENVIRONMENT = true;
        vi.resetAllMocks();
        m.auth.currentUser = { uid: 'owner' };
        m.url.mockResolvedValue('https://example.test/private');
        m.docs.mockResolvedValue({ documents: [{ id: 'queued', name: 'Pending upload', status: 'pending' }] });
        host = document.createElement('div');
        root = createRoot(host);
        await act(async () => root.render(<Dashboard />));
    });
    afterEach(async () => {
        await act(async () => root.unmount());
        environment.IS_REACT_ACT_ENVIRONMENT = oldAct;
    });

    //= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
    //= type=test
    //# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
    it('hands eligible files to automatic extraction and immediately allows another selection', async () => {
        await select(pdf(), pdf());
        expect(m.write).toHaveBeenCalledTimes(2);
        expect(m.write.mock.calls[0][1]).toMatchObject({ userId: 'owner', status: 'pending', type: 'application/pdf' });
        expect(m.upload.mock.calls[0][0]).not.toBe(m.upload.mock.calls[1][0]);
        expect(m.write.mock.calls[0][0]).not.toBe(m.write.mock.calls[1][0]);
        expect(picker().disabled).toBe(false);
        await select(pdf());
        expect(m.write).toHaveBeenCalledTimes(3);
        expect(host.textContent).toContain('Submitted for automatic extraction.');
        expect(host.querySelector('a[href="/jobs"]')).toBeTruthy();
        expect(m.process).not.toHaveBeenCalled();
    });

    it('highlights only file drags and clears feedback on leave without uploading', async () => {
        expect(target().control).toBe(picker());
        expect(target().querySelector('svg[aria-hidden=true]')).not.toBeNull();
        expect(picker().tabIndex).toBe(0);
        expect(picker().multiple).toBe(true);
        await drag('dragover');
        expect(target().textContent).toBe('Select a document to upload');
        await drag('drop');
        expect(await drag('dragover', pdf())).toEqual({ prevented: true, effect: 'copy' });
        expect(target().textContent).toContain('Drop to upload');
        await drag('dragleave');
        expect(target().textContent).toBe('Select a document to upload');
        expect(m.upload).not.toHaveBeenCalled();
    });

    it('validates mixed drops and accepts the same file again through the picker', async () => {
        const file = pdf();
        await drag('dragover', file);
        const dropped = await drag('drop', file, new File(['x'], 'notes.txt', { type: 'text/plain' }));
        expect(dropped.prevented).toBe(true);
        expect(host.textContent).toContain('matching file type');
        expect(host.textContent).toContain('Submitted for automatic extraction.');
        expect(target().textContent).toBe('Select a document to upload');
        expect(m.upload).toHaveBeenCalledTimes(1);
        expect(m.write.mock.calls[0][1]).toMatchObject({ userId: 'owner', name: 'return.pdf' });
        await select(file);
        expect(m.upload).toHaveBeenCalledTimes(2);
        expect(m.process).not.toHaveBeenCalled();
    });

    it('blocks overlapping drops and reopens the target when the active batch finishes', async () => {
        let release!: () => void;
        m.upload.mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }));
        await select(pdf());
        expect(picker().disabled).toBe(true);
        expect(target().textContent).toBe('Uploading...');
        expect(await drag('dragover', pdf())).toEqual({ prevented: true, effect: 'none' });
        expect((await drag('drop', pdf())).prevented).toBe(true);
        expect(m.upload).toHaveBeenCalledTimes(1);
        await act(async () => release());
        expect(picker().disabled).toBe(false);
        await drag('drop', pdf());
        expect(m.write).toHaveBeenCalledTimes(2);
    });

    it('rejects a drop after sign-out before any transfer', async () => {
        m.auth.currentUser = { uid: '' };
        await drag('drop', pdf());
        expect(host.textContent).toContain('Sign in to upload documents.');
        expect(m.upload).not.toHaveBeenCalled();
    });

    it('rejects invalid files before transfer and continues with a valid sibling', async () => {
        const big = new File(['x'], 'large.pdf', { type: 'application/pdf' });
        Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 });
        await select(new File([], 'empty.pdf'), new File(['x'], 'file.png', { type: 'image/jpeg' }), big,
            new File(['x'], 'notes.txt'), new File(['x'], 'scan.JPEG'));
        expect(m.upload).toHaveBeenCalledTimes(1);
        expect(m.write.mock.calls[0][1].type).toBe('image/jpeg');
        expect(host.textContent).toContain('The file is empty');
        expect(host.textContent).toContain('10 MiB or less');
        expect(host.textContent).toContain('matching file type');
    });

    it('reconciles an unacknowledged write without resetting a processed record', async () => {
        m.write.mockRejectedValueOnce(new Error('lost acknowledgement'));
        await select(pdf());
        const recordId = m.write.mock.calls[0][0];
        m.read.mockResolvedValue({ exists: () => true, data: () => ({ userId: 'owner', url: 'https://example.test/private', status: 'processed' }) });
        const retry = Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Retry return.pdf')!;
        await act(async () => retry.click());
        expect(m.read).toHaveBeenCalledWith(recordId);
        expect(m.upload).toHaveBeenCalledTimes(1);
        expect(m.write).toHaveBeenCalledTimes(1);
        expect(host.textContent).toContain('Submitted for automatic extraction.');
    });

    it('reuses uploaded bytes and the original ID when the record is confirmed missing', async () => {
        m.write.mockRejectedValueOnce(new Error('offline'));
        await select(pdf());
        m.read.mockResolvedValue({ exists: () => false });
        const retry = Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Retry return.pdf')!;
        await act(async () => retry.click());
        expect(m.upload).toHaveBeenCalledTimes(1);
        expect(m.url).toHaveBeenCalledTimes(1);
        expect(m.write.mock.calls[1][0]).toBe(m.write.mock.calls[0][0]);
    });

    it('stops before registering uploaded bytes when the account changes mid-transfer', async () => {
        m.upload.mockImplementationOnce(async () => { m.auth.currentUser = { uid: 'different' }; });
        await select(pdf());
        expect(m.url).not.toHaveBeenCalled();
        expect(m.write).not.toHaveBeenCalled();
        expect(host.textContent).toContain('account changed');
    });
});
