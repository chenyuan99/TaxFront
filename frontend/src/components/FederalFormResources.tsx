import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth, db } from '../firebase';
import { archiveUrl, residencyForm, revisionForms, revisionLinks, verifiedYears, type RevisionForm } from '../services/formRevisions';

function RevisionLinks({ form, year }: Readonly<{ form: RevisionForm; year: number }>) {
    const links = revisionLinks(form, year);
    if (!links) return <p>For Form {form} in {year}, check the IRS for the applicable revision.</p>;
    return <p>
        <a className="underline" href={links.form}>{year} Form {form}{links.instructions ? ' (PDF)' : ' and instructions (PDF)'}</a>
        {links.instructions && <> · <a className="underline" href={links.instructions}>{year} instructions for {form} (PDF)</a></>}
    </p>;
}

type ProfileFacts = { year?: number; status?: string; excludedDays: boolean };

//= openspec/specs/tax-filing/spec.md#requirement-profile-based-federal-form-guidance
//# TaxFront SHALL use the confirmed residency status for the saved tax year to display official federal form guidance.
function ProfileResources({ uid }: Readonly<{ uid: string }>) {
    const [profile, setProfile] = useState<ProfileFacts>();
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let active = true;
        getDoc(doc(db, 'userProfiles', uid)).then(snapshot => {
            if (!active) return;
            const data = snapshot.data();
            setProfile({
                year: Number.isInteger(data?.residencyTaxYear) ? data?.residencyTaxYear : undefined,
                status: data?.residencyStatus,
                excludedDays: data?.claimsExemptPresenceDays === true,
            });
        }).catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, [uid]);

    const route = residencyForm(profile?.status);
    return <section className="mb-6 space-y-2 rounded-md border p-4" aria-label="Saved filing profile">
        <h2 className="font-semibold">Your saved filing profile</h2>
        {failed && <output className="block">Your saved filing profile could not be loaded.</output>}
        {!failed && !profile && <output className="block">Loading saved profile…</output>}
        {profile && !profile.year && <p>Save a tax year in your profile to see year-specific guidance.</p>}
        {profile?.year && <>
            {route ? <><p>For {profile.year}, your saved residency status is {route.label}. Review Form {route.form}.</p>
                <RevisionLinks form={route.form} year={profile.year} /></> :
                <p>Confirm residency for {profile.year} in your profile to see a return suggestion.</p>}
            {profile.excludedDays && <><p>Your profile records excluded days of presence for {profile.year}. Review Form 8843.</p>
                <RevisionLinks form="8843" year={profile.year} /></>}
        </>}
        <Link className="underline" to="/profile">Review your tax year and residency status</Link>
    </section>;
}

export function FederalFormResources() {
    const [user, loading] = useAuthState(auth);
    const [year, setYear] = useState<string>(String(verifiedYears[0]));
    const [form, setForm] = useState<RevisionForm>('1040');
    return <>
        {!loading && user && <ProfileResources key={user.uid} uid={user.uid} />}
        <section className="mb-8 space-y-3 rounded-md border p-4" aria-label="IRS revision lookup">
            <h2 className="font-semibold">Find a federal form by tax year</h2>
            <p>Browse IRS publications independently of your saved profile. Check the instructions for the filing deadline that applies to your situation.</p>
            <div className="flex flex-wrap gap-4">
                <label>Tax year <select value={year} onChange={event => setYear(event.target.value)}>
                    {verifiedYears.map(value => <option key={value}>{value}</option>)}
                    <option value="other">Other year</option>
                </select></label>
                <label>IRS form <select value={form} onChange={event => setForm(event.target.value as RevisionForm)}>
                    {revisionForms.map(value => <option key={value}>{value}</option>)}
                </select></label>
            </div>
            {year === 'other' ? <p>Choose the revision for your tax year on the IRS website.</p> :
                <RevisionLinks form={form} year={Number(year)} />}
            <a className="underline" href={archiveUrl}>IRS prior-year forms and instructions</a>
            {' · '}<a className="underline" href="https://www.irs.gov/forms-instructions">IRS current forms and instructions</a>
        </section>
    </>;
}
