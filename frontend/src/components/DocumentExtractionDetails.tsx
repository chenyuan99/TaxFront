import type { TaxDocument } from '../services/api';
import { retainedFields, reviewFlags } from '../services/documentEvidence';

export function DocumentExtractionDetails({ document }: Readonly<{ document: TaxDocument }>) {
    const flags = reviewFlags(document);
    const fields = retainedFields(document);
    const evidence = document.extractionEvidence;
    return <div className="mt-2 space-y-2 text-sm">
        {flags.length > 0 && <div>
            <p className="font-medium text-amber-800">Needs review</p>
            <ul className="list-disc pl-5">{flags.map(flag => <li key={flag}>{flag}</li>)}</ul>
        </div>}
        <details>
            <summary className="cursor-pointer text-indigo-700">Extraction details</summary>
            <dl className="mt-2 space-y-1">
                {typeof document.documentType === 'string' && <div><dt>Form</dt><dd>{document.documentType}</dd></div>}
                {typeof document.taxYear === 'number' && <div><dt>Tax year</dt><dd>{document.taxYear}</dd></div>}
                {fields.map(([key, value]) => <div key={key}>
                    <dt className="font-medium">{key.split('_').join(' ')}</dt><dd>{value}</dd>
                </div>)}
            </dl>
            {fields.length === 0 && <p>No retained fields available.</p>}
            {typeof evidence?.model === 'string' && <p>Extraction model: {evidence.model}</p>}
            {typeof evidence?.schemaVersion === 'number' && <p>Field schema version: {evidence.schemaVersion}</p>}
            {typeof evidence?.discardedFieldCount === 'number' && <p>Fields omitted: {evidence.discardedFieldCount}</p>}
            {!Array.isArray(evidence?.reviewReasons) && <p>Extraction review information is unavailable for this record.</p>}
        </details>
    </div>;
}
