import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from '../firebase';

const formats = new Map([
    ['pdf', 'application/pdf'], ['png', 'image/png'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'],
]);

export function validateUpload(file: File): string | undefined {
    if (!file.size) return 'The file is empty.';
    if (file.size > 10 * 1024 * 1024) return 'Choose a file of 10 MiB or less.';
    const mime = uploadMime(file);
    if (!mime || (file.type && file.type !== mime)) return 'Choose a PDF, PNG or JPEG with a matching file type.';
}

function uploadMime(file: File) {
    const ext = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
    return ext ? formats.get(ext) : undefined;
}

export type Submission = {
    owner: string;
    id: string;
    file: File;
    stored?: boolean;
    url?: string;
    writeAttempted?: boolean;
};

export class SubmissionError extends Error {}

//= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
//# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
export async function submitDocument(task: Submission, active: () => boolean): Promise<void> {
    const assertOwner = () => {
        if (!active() || auth.currentUser?.uid !== task.owner) throw new SubmissionError('Upload stopped because the account changed.');
    };
    assertOwner();
    const mime = uploadMime(task.file);
    if (!mime) throw new SubmissionError('Unsupported document type.');
    const object = ref(storage, `users/${task.owner}/${task.id}_${task.file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`);
    if (!task.stored) {
        await uploadBytes(object, task.file, { contentType: mime, customMetadata: { originalName: task.file.name, uploadedBy: task.owner } });
        task.stored = true;
    }
    assertOwner();
    task.url ??= await getDownloadURL(object);
    assertOwner();
    const record = doc(db, 'taxDocuments', task.id);
    if (task.writeAttempted) {
        // A previous write may have committed even when the client missed its acknowledgement.
        const existing = await getDocFromServer(record);
        assertOwner();
        if (existing.exists()) {
            const data = existing.data();
            if (data.userId !== task.owner || data.url !== task.url) throw new SubmissionError('Unable to confirm the original upload. Check your documents.');
            return;
        }
    }
    task.writeAttempted = true;
    await setDoc(record, {
        name: task.file.name, originalName: task.file.name, size: task.file.size, type: mime,
        uploadDate: new Date().toISOString(), url: task.url, userId: task.owner, status: 'pending',
    });
}
