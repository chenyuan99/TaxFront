import React, { useState, useEffect } from 'react';
import { auth, db } from '../firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuthUser } from '../useAuthUser';
import { PresenceDayCalculator } from './PresenceDayCalculator';

interface TaxProfile {
    // Personal Information
    firstName: string;
    lastName: string;
    ssn: string;
    dateOfBirth: string;
    occupation: string;

    // Contact Information
    phoneNumber: string;
    address: string;
    city: string;
    state: string;
    zipCode: string;

    // Filing Status
    filingStatus: 'single' | 'married_joint' | 'married_separate' | 'head_household' | 'qualifying_widow';
    residencyStatus?: '' | 'citizen' | 'resident_alien' | 'nonresident_alien';
    residencyTaxYear?: number;
    claimsExemptPresenceDays?: boolean;
    spouseName?: string;
    spouseSSN?: string;

    // Dependents
    hasDependents: boolean;
    numberOfDependents: number;

    // Income Sources
    employmentIncome: boolean;
    selfEmploymentIncome: boolean;
    rentalIncome: boolean;
    investmentIncome: boolean;
    cryptoIncome: boolean;
    otherIncome: boolean;

    // Tax Situations
    hasHealthInsurance: boolean;
    hasMortgage: boolean;
    hasStudentLoans: boolean;
    hasCharitableDonations: boolean;
    hasRetirementAccounts: boolean;
    hasForeignAccounts: boolean;
    hasStockOptions: boolean;

    // Preferences
    preferredLanguage: string;
    receiveUpdates: boolean;
}

const defaultProfile: TaxProfile = {
    firstName: '',
    lastName: '',
    ssn: '',
    dateOfBirth: '',
    occupation: '',
    phoneNumber: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    filingStatus: 'single',
    hasDependents: false,
    numberOfDependents: 0,
    employmentIncome: false,
    selfEmploymentIncome: false,
    rentalIncome: false,
    investmentIncome: false,
    cryptoIncome: false,
    otherIncome: false,
    hasHealthInsurance: false,
    hasMortgage: false,
    hasStudentLoans: false,
    hasCharitableDonations: false,
    hasRetirementAccounts: false,
    hasForeignAccounts: false,
    hasStockOptions: false,
    preferredLanguage: 'English',
    receiveUpdates: true
};

export function Profile() {
    const user = useAuthUser();
    if (!user) return <p>Please sign in to view your profile.</p>;
    return <UserProfile key={user.uid} uid={user.uid} />;
}

function UserProfile({ uid }: Readonly<{ uid: string }>) {
    const [profile, setProfile] = useState<TaxProfile>(defaultProfile);
    const [residencyYearInput, setResidencyYearInput] = useState<string>();
    const residencyYear = profile.residencyTaxYear ?? new Date().getFullYear() - 1;
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

    const [loadFailed, setLoadFailed] = useState(false);
    useEffect(() => {
        let active = true;
        getDoc(doc(db, 'userProfiles', uid)).then(snapshot => {
            if (active && snapshot.exists()) setProfile({ ...defaultProfile, ...snapshot.data() });
        }).catch(() => {
            if (active) setLoadFailed(true);
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, [uid]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (auth.currentUser?.uid !== uid) return;

        setSaving(true);
        try {
            await setDoc(doc(db, 'userProfiles', uid), { ...profile, residencyTaxYear: residencyYear });
            setMessage({ type: 'success', text: 'Profile saved successfully' });
        } catch (error) {
            console.error('Error saving profile:', error);
            setMessage({ type: 'error', text: 'Failed to save profile' });
        } finally {
            setSaving(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        const checked = (e.target as HTMLInputElement).checked;

        setProfile(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    if (loading) {
        return <div className="flex justify-center items-center min-h-screen">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
        </div>;
    }

    if (loadFailed) return <p role="alert">Could not load your profile. Refresh the page to try again.</p>;

    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="max-w-3xl mx-auto">
                <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-3xl font-bold text-gray-900">Tax Profile</h1>
                    <a href="/questionnaire" className="text-indigo-700 underline">Contact questionnaire / 联系信息问卷</a>
                </div>

                {message && (
                    <div className={`mb-4 p-4 rounded-md ${
                        message.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
                    }`}>
                        {message.text}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-8">
                    {/* Personal Information */}
                    <div className="bg-white shadow rounded-lg p-6">
                        <h2 className="text-xl font-semibold text-gray-900 mb-4">Personal Information</h2>
                        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                            <div>
                                <label htmlFor="profile-firstName" className="block text-sm font-medium text-gray-700">First Name</label>
                                <input
                                    type="text"
                                    id="profile-firstName" name="firstName"
                                    value={profile.firstName}
                                    onChange={handleChange}
                                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label htmlFor="profile-lastName" className="block text-sm font-medium text-gray-700">Last Name</label>
                                <input
                                    type="text"
                                    id="profile-lastName" name="lastName"
                                    value={profile.lastName}
                                    onChange={handleChange}
                                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label htmlFor="profile-ssn" className="block text-sm font-medium text-gray-700">SSN</label>
                                <input
                                    type="password"
                                    id="profile-ssn" name="ssn"
                                    value={profile.ssn}
                                    onChange={handleChange}
                                    placeholder="XXX-XX-XXXX"
                                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label htmlFor="profile-dateOfBirth" className="block text-sm font-medium text-gray-700">Date of Birth</label>
                                <input
                                    type="date"
                                    id="profile-dateOfBirth" name="dateOfBirth"
                                    value={profile.dateOfBirth}
                                    onChange={handleChange}
                                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Filing Status */}
                    <div className="bg-white shadow rounded-lg p-6">
                        <h2 className="text-xl font-semibold text-gray-900 mb-4">Filing Status</h2>
                        <div className="space-y-4">
                            <select
                                name="filingStatus"
                                value={profile.filingStatus}
                                onChange={handleChange}
                                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                            >
                                <option value="single">Single</option>
                                <option value="married_joint">Married Filing Jointly</option>
                                <option value="married_separate">Married Filing Separately</option>
                                <option value="head_household">Head of Household</option>
                                <option value="qualifying_widow">Qualifying Widow(er)</option>
                            </select>
                        </div>
                    </div>

                    <fieldset className="bg-white shadow rounded-lg p-6 space-y-4">
                        <legend className="text-xl font-semibold text-gray-900">U.S. Tax Residency</legend>
                        <label className="block">
                            <span>Tax year</span>
                            <input
                                className="block rounded-md border-gray-300"
                                type="number" min="1902" max="2200" required value={residencyYearInput ?? residencyYear}
                                onChange={(event) => {
                                    setResidencyYearInput(event.target.value);
                                    setProfile({
                                        ...profile,
                                        residencyTaxYear: event.target.valueAsNumber,
                                        residencyStatus: '',
                                        claimsExemptPresenceDays: false,
                                    });
                                }}
                            />
                        </label>
                        <label className="block">
                            <span>Confirmed tax residency status</span>
                            <select
                                className="block rounded-md border-gray-300"
                                name="residencyStatus" value={profile.residencyStatus ?? ''} onChange={handleChange}
                            >
                                <option value="">Select status</option>
                                <option value="citizen">U.S. citizen</option>
                                <option value="resident_alien">Resident alien</option>
                                <option value="nonresident_alien">Nonresident alien</option>
                            </select>
                        </label>
                        {profile.residencyStatus && (
                            <p>Typical federal return for this status{' '}
                                {profile.residencyStatus === 'nonresident_alien'
                                    ? <a className="underline" href="https://www.irs.gov/forms-pubs/about-form-1040-nr">Form 1040-NR</a>
                                    : <a className="underline" href="https://www.irs.gov/forms-pubs/about-form-1040">Form 1040</a>}.</p>
                        )}
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox" name="claimsExemptPresenceDays"
                                checked={profile.claimsExemptPresenceDays ?? false} onChange={handleChange}
                            />
                            <span>I am excluding days as an exempt individual for this tax year</span>
                        </label>
                        {profile.claimsExemptPresenceDays && <p>Review <a className="underline" href="https://www.irs.gov/forms-pubs/about-form-8843">Form 8843</a> for your excluded days.</p>}
                        {Number.isInteger(residencyYear) && residencyYear >= 1902 && residencyYear <= 2200 &&
                            <PresenceDayCalculator key={residencyYear} year={residencyYear} />}
                    </fieldset>

                    {/* Income Sources */}
                    <div className="bg-white shadow rounded-lg p-6">
                        <h2 className="text-xl font-semibold text-gray-900 mb-4">Income Sources</h2>
                        <div className="space-y-4">
                            <div className="flex items-start">
                                <div className="flex items-center h-5">
                                    <input
                                        type="checkbox"
                                        id="profile-employmentIncome" name="employmentIncome"
                                        checked={profile.employmentIncome}
                                        onChange={handleChange}
                                        className="focus:ring-indigo-500 h-4 w-4 text-indigo-600 border-gray-300 rounded"
                                    />
                                </div>
                                <div className="ml-3 text-sm">
                                    <label htmlFor="profile-employmentIncome" className="font-medium text-gray-700">Employment Income (W-2)</label>
                                </div>
                            </div>
                            <div className="flex items-start">
                                <div className="flex items-center h-5">
                                    <input
                                        type="checkbox"
                                        id="profile-selfEmploymentIncome" name="selfEmploymentIncome"
                                        checked={profile.selfEmploymentIncome}
                                        onChange={handleChange}
                                        className="focus:ring-indigo-500 h-4 w-4 text-indigo-600 border-gray-300 rounded"
                                    />
                                </div>
                                <div className="ml-3 text-sm">
                                    <label htmlFor="profile-selfEmploymentIncome" className="font-medium text-gray-700">Self-Employment Income (1099-NEC)</label>
                                </div>
                            </div>
                            <div className="flex items-start">
                                <div className="flex items-center h-5">
                                    <input
                                        type="checkbox"
                                        id="profile-investmentIncome" name="investmentIncome"
                                        checked={profile.investmentIncome}
                                        onChange={handleChange}
                                        className="focus:ring-indigo-500 h-4 w-4 text-indigo-600 border-gray-300 rounded"
                                    />
                                </div>
                                <div className="ml-3 text-sm">
                                    <label htmlFor="profile-investmentIncome" className="font-medium text-gray-700">Investment Income (1099-B, 1099-DIV)</label>
                                </div>
                            </div>
                            <div className="flex items-start">
                                <div className="flex items-center h-5">
                                    <input
                                        type="checkbox"
                                        id="profile-cryptoIncome" name="cryptoIncome"
                                        checked={profile.cryptoIncome}
                                        onChange={handleChange}
                                        className="focus:ring-indigo-500 h-4 w-4 text-indigo-600 border-gray-300 rounded"
                                    />
                                </div>
                                <div className="ml-3 text-sm">
                                    <label htmlFor="profile-cryptoIncome" className="font-medium text-gray-700">Cryptocurrency Transactions</label>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Tax Situations */}
                    <div className="bg-white shadow rounded-lg p-6">
                        <h2 className="text-xl font-semibold text-gray-900 mb-4">Tax Situations</h2>
                        <div className="space-y-4">
                            <div className="flex items-start">
                                <div className="flex items-center h-5">
                                    <input
                                        type="checkbox"
                                        id="profile-hasHealthInsurance" name="hasHealthInsurance"
                                        checked={profile.hasHealthInsurance}
                                        onChange={handleChange}
                                        className="focus:ring-indigo-500 h-4 w-4 text-indigo-600 border-gray-300 rounded"
                                    />
                                </div>
                                <div className="ml-3 text-sm">
                                    <label htmlFor="profile-hasHealthInsurance" className="font-medium text-gray-700">Health Insurance (1095-A, B, or C)</label>
                                </div>
                            </div>
                            <div className="flex items-start">
                                <div className="flex items-center h-5">
                                    <input
                                        type="checkbox"
                                        id="profile-hasMortgage" name="hasMortgage"
                                        checked={profile.hasMortgage}
                                        onChange={handleChange}
                                        className="focus:ring-indigo-500 h-4 w-4 text-indigo-600 border-gray-300 rounded"
                                    />
                                </div>
                                <div className="ml-3 text-sm">
                                    <label htmlFor="profile-hasMortgage" className="font-medium text-gray-700">Mortgage Interest (1098)</label>
                                </div>
                            </div>
                            <div className="flex items-start">
                                <div className="flex items-center h-5">
                                    <input
                                        type="checkbox"
                                        id="profile-hasStudentLoans" name="hasStudentLoans"
                                        checked={profile.hasStudentLoans}
                                        onChange={handleChange}
                                        className="focus:ring-indigo-500 h-4 w-4 text-indigo-600 border-gray-300 rounded"
                                    />
                                </div>
                                <div className="ml-3 text-sm">
                                    <label htmlFor="profile-hasStudentLoans" className="font-medium text-gray-700">Student Loan Interest (1098-E)</label>
                                </div>
                            </div>
                            <div className="flex items-start">
                                <div className="flex items-center h-5">
                                    <input
                                        type="checkbox"
                                        id="profile-hasRetirementAccounts" name="hasRetirementAccounts"
                                        checked={profile.hasRetirementAccounts}
                                        onChange={handleChange}
                                        className="focus:ring-indigo-500 h-4 w-4 text-indigo-600 border-gray-300 rounded"
                                    />
                                </div>
                                <div className="ml-3 text-sm">
                                    <label htmlFor="profile-hasRetirementAccounts" className="font-medium text-gray-700">Retirement Accounts (5498, 1099-R)</label>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end space-x-4">
                        <button
                            type="submit"
                            disabled={saving}
                            className={`inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white ${
                                saving ? 'bg-indigo-400' : 'bg-indigo-600 hover:bg-indigo-700'
                            } focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500`}
                        >
                            {saving ? (
                                <>
                                    <svg aria-hidden="true" className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                    </svg>
                                    Saving...
                                </>
                            ) : (
                                'Save Profile'
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
