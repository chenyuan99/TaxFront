import { Cloud, ShieldCheck } from 'lucide-react';

export function ReviewMode({ privateMode = false }: Readonly<{ privateMode?: boolean }>) {
    return <nav aria-label="Review mode" className="grid w-full grid-cols-2 gap-1 rounded-xl border bg-slate-100 p-1 sm:w-auto">
        {[{ href: '/', label: 'Standard', Icon: Cloud }, { href: '/private', label: 'Private Mode', Icon: ShieldCheck }]
            .map(({ href, label, Icon }) => {
                const active = privateMode === (href === '/private');
                return <a key={href} href={href} aria-current={active ? 'page' : undefined}
                    className={'flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold sm:px-4 ' +
                        (active ? 'bg-white text-slate-900 shadow-sm ring-1 ring-black/5' : 'text-slate-600 hover:bg-white/60')}>
                    <Icon size={17} /> {label}
                </a>;
            })}
    </nav>;
}
