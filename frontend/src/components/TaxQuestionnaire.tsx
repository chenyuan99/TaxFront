import { useEffect, useRef, useState, type FormEvent } from 'react';
import { loadContact, saveContact, submitContact, type Contact } from '../services/contactQuestionnaire';

const fields = [
    ['firstName', 'First name / 名', 'text', 'given-name'],
    ['lastName', 'Last name / 姓', 'text', 'family-name'],
    ['email', 'Email / 电子邮箱', 'email', 'email'],
    ['phoneNumber', 'US phone / 美国电话号码', 'tel', 'tel-national'],
    ['wechatId', 'WeChat ID (optional) / 微信号（选填）', 'text', 'off'],
] as const;

function validationError(form: HTMLFormElement, contact: Contact) {
    for (const [key, label] of fields) {
        if (key !== 'wechatId' && !contact[key].trim()) return label + ' — Required / 必填';
    }
    const email = form.elements.namedItem('email') as HTMLInputElement;
    if (!email.validity.valid) return 'Enter a valid email address. / 请输入有效的电子邮箱。';
    const digits = contact.phoneNumber.replace(/[ ().-]/g, '');
    if (!/^\d{10}$/.test(digits)) return 'Enter a 10-digit phone number. / 请输入十位电话号码。';
    return '';
}

const messages = {
    ready: '',
    saving: 'Saving draft… / 正在保存…',
    saved: 'Draft saved / 草稿已保存',
    failed: 'Draft not saved. / 草稿保存失败。',
    submitting: 'Submitting… / 正在提交…',
    rejected: 'Submission failed. Please try again. / 提交失败，请重试。',
};

function useContactWrites(uid: string) {
    const [status, setStatus] = useState<keyof typeof messages>('ready');
    const [reference, setReference] = useState('');
    const timer = useRef<ReturnType<typeof setTimeout>>();
    const pending = useRef<() => void>();
    const revision = useRef(0);
    const writes = useRef(Promise.resolve());

    useEffect(() => () => {
        clearTimeout(timer.current);
        // Flush on navigation. The service checks the active UID before each write.
        pending.current?.();
    }, []);

    // One queue per mounted account. Only the most recent edit can acknowledge a save.
    function persist(contact: Contact, submit = false) {
        clearTimeout(timer.current);
        const version = ++revision.current;
        setStatus(submit ? 'submitting' : 'saving');
        const enqueue = () => {
            pending.current = undefined;
            writes.current = writes.current.then(async () => {
                if (version !== revision.current) return;
                if (submit) {
                    setReference(await submitContact(uid, contact));
                } else {
                    await saveContact(uid, contact);
                    if (version === revision.current) setStatus('saved');
                }
            }).catch(() => {
                if (version === revision.current) setStatus(submit ? 'rejected' : 'failed');
            });
        };
        if (submit) enqueue();
        else {
            pending.current = enqueue;
            timer.current = setTimeout(enqueue, 500);
        }
    }

    return { status, reference, persist };
}

export function TaxQuestionnaire({ uid }: Readonly<{ uid: string }>) {
    const [contact, setContact] = useState<Contact>();
    const [loadFailed, setLoadFailed] = useState(false);
    const [previous, setPrevious] = useState('');
    const [error, setError] = useState('');
    const { status, reference, persist } = useContactWrites(uid);

    useEffect(() => {
        let active = true;
        loadContact(uid).then(result => {
            if (!active) return;
            setContact(result.contact);
            setPrevious(result.reference);
        }).catch(() => {
            if (active) setLoadFailed(true);
        });
        return () => { active = false; };
    }, [uid]);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!contact || status === 'submitting') return;
        const issue = validationError(event.currentTarget, contact);
        setError(issue);
        if (!issue) persist(contact, true);
    }

    if (loadFailed) return <p role="alert">Could not load your draft. Refresh to retry. / 无法加载草稿，请刷新重试。</p>;
    if (!contact) return <output>Loading… / 加载中…</output>;

    return (
        <section className="mx-auto my-8 max-w-xl rounded-xl bg-white p-6 shadow-sm">
            <h1 className="text-2xl font-bold text-gray-900">Contact questionnaire / 联系信息问卷</h1>
            {reference || previous ? (
                <output className="mt-4 block">Submitted. Reference / 已提交，编号 {reference || previous}</output>
            ) : (
                <form className="mt-4 space-y-4" onSubmit={submit} noValidate>
                    <p className="text-sm text-gray-600">Drafts save to your account. / 草稿会自动保存到您的账户。</p>
                    {fields.map(([name, label, type, autoComplete]) => (
                        <div key={name}>
                            <label htmlFor={name} className="block font-medium">{label}</label>
                            <input id={name} name={name} type={type} autoComplete={autoComplete}
                                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2"
                                required={name !== 'wechatId'} maxLength={254} value={contact[name]}
                                disabled={status === 'submitting'} onChange={event => {
                                    const next = { ...contact, [name]: event.target.value };
                                    setError('');
                                    setContact(next);
                                    persist(next);
                                }} />
                            {name === 'phoneNumber' && <p className="text-sm text-gray-600">
                                No US phone? Enter 0000000000. / 没有美国电话号码请填 0000000000。
                            </p>}
                        </div>
                    ))}
                    {error && <p role="alert" className="text-red-700">{error}</p>}
                    <div className="flex flex-wrap items-center gap-3">
                        <button type="submit" disabled={status === 'submitting'}
                            className="rounded-md bg-indigo-700 px-4 py-2 font-medium text-white">Submit / 提交</button>
                        <output>{messages[status]}</output>
                        {status === 'failed' && <button type="button" className="underline"
                            onClick={() => persist(contact)}>Retry save / 重试保存</button>}
                    </div>
                </form>
            )}
        </section>
    );
}
