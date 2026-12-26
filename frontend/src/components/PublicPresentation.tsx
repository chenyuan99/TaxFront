import type { Ref } from 'react';
import type { LucideIcon } from 'lucide-react';
import taxDocuments from '../assets/tax-documents.jpg';

export function HeroTitle({ title, accent, headingRef }: Readonly<{
    title: string; accent: string; headingRef?: Ref<HTMLHeadingElement>;
}>) {
    return (
        <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}
            className="mt-1 text-4xl tracking-tight font-extrabold sm:text-5xl xl:text-6xl text-gray-900">
            {title} <span className="block text-blue-600">{accent}</span>
        </h1>
    );
}

export function TaxHeroPhoto() {
    return (
        <div className="relative mx-auto w-full rounded-lg shadow-xl max-w-md overflow-hidden group">
            <img className="w-full motion-safe:transition-transform motion-safe:group-hover:scale-105 duration-300"
                width={800} height={600} src={taxDocuments} alt="Tax documents and a calculator on a desk" />
            <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 to-indigo-600/20" />
        </div>
    );
}

export function PublicFeature({ title, description, icon: Icon }: Readonly<{
    title: string; description: string; icon: LucideIcon;
}>) {
    return (
        <div className="relative bg-white p-6 rounded-xl shadow-sm hover:shadow-lg motion-safe:transition-all duration-300 motion-safe:hover:-translate-y-1">
            <div className="absolute -top-4 -left-4 bg-primary rounded-xl p-3">
                <Icon aria-hidden="true" className="h-6 w-6 text-white" />
            </div>
            <h3 className="mt-4 text-xl font-semibold text-dark">{title}</h3>
            <p className="mt-2 text-gray-600">{description}</p>
        </div>
    );
}
