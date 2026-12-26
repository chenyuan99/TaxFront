import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Auth } from './Auth';
import { AuthProvider } from '../AuthProvider';
import { Profile } from './Profile';

vi.mock('../firebase', () => ({
    auth: {
        currentUser: { uid: 'profile-test' },
        onAuthStateChanged(listener: (user: { uid: string }) => void) {
            listener({ uid: 'profile-test' });
            return () => {};
        },
    },
    db: {},
}));
vi.mock('firebase/firestore', () => ({
    doc: vi.fn(),
    getDoc: vi.fn().mockResolvedValue({ exists: () => false }),
    setDoc: vi.fn(),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
});

it('associates the sign-in labels with their credential fields', async () => {
    await act(async () => root.render(<MemoryRouter><Auth /></MemoryRouter>));
    const signIn = Array.from(container.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Sign In');
    expect(signIn).toBeDefined();
    act(() => signIn!.click());
    for (const type of ['email', 'password']) {
        const field = container.querySelector<HTMLInputElement>(`input[type="${type}"]`)!;
        const label = container.querySelector<HTMLLabelElement>(`label[for="${field.id}"]`);
        expect(label?.textContent?.trim()).toBe(type === 'email' ? 'Email address' : 'Password');
    }
});

it('connects all twelve personal, income and tax situation labels to their profile controls', async () => {
    await act(async () => root.render(<AuthProvider><Profile /></AuthProvider>));
    const names = ['firstName', 'lastName', 'ssn', 'dateOfBirth', 'employmentIncome',
        'selfEmploymentIncome', 'investmentIncome', 'cryptoIncome', 'hasHealthInsurance',
        'hasMortgage', 'hasStudentLoans', 'hasRetirementAccounts'];
    for (const name of names) {
        const field = container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
        expect(field.id).toBeTruthy();
        expect(container.querySelector(`label[for="${field.id}"]`)?.textContent?.trim()).toBeTruthy();
    }
    const employment = container.querySelector<HTMLInputElement>('[name="employmentIncome"]')!;
    act(() => container.querySelector<HTMLLabelElement>(`label[for="${employment.id}"]`)!.click());
    expect(employment.checked).toBe(true);
});
