import { collection, doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase';

export interface Contact {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    wechatId: string;
}

function questionnaire(uid: string) {
    if (auth.currentUser?.uid !== uid) throw new Error('Account changed');
    return doc(db, 'taxQuestionnaires', uid);
}

function text(value: unknown) {
    return typeof value === 'string' ? value : '';
}

export async function loadContact(uid: string) {
    const snapshot = await getDoc(questionnaire(uid));
    const stored = snapshot.data();
    const info = stored?.personalInfo;
    const contact: Contact = {
        firstName: text(info?.firstName),
        lastName: text(info?.lastName),
        email: text(info?.email),
        phoneNumber: text(info?.phoneNumber),
        wechatId: text(info?.wechatId),
    };
    const reference = stored?.metadata?.status === 'submitted' ? text(stored.metadata.referenceNumber) : '';
    return { contact, reference };
}

export async function saveContact(uid: string, personalInfo: Contact) {
    await setDoc(questionnaire(uid), {
        personalInfo, metadata: { status: 'draft', updatedAt: serverTimestamp() },
    }, { merge: true });
}

export async function submitContact(uid: string, personalInfo: Contact) {
    const owner = questionnaire(uid);
    const review = doc(collection(db, 'questionnaireSubmissions'));
    const timestamp = serverTimestamp();
    const batch = writeBatch(db);
    batch.set(owner, {
        personalInfo,
        metadata: { status: 'submitted', updatedAt: timestamp, completedAt: timestamp, referenceNumber: review.id },
    }, { merge: true });
    batch.set(review, { userId: uid, referenceNumber: review.id, submittedAt: timestamp, status: 'pending_review' });
    await batch.commit();
    return review.id;
}
