import { auth, functions } from '../firebase';
import { httpsCallable } from 'firebase/functions';
import type { components } from '../api/schema.d.ts';

const FUNCTIONS_BASE_URL = 'https://us-central1-taxfront-1e142.cloudfunctions.net';
const REQUEST_TIMEOUT = 30000;
let cachedToken: { value: string; expiry: number } | null = null;

// Re-export generated types for use across the app
export type UserProfile = components['schemas']['UserProfile'];
export type TaxDocument = components['schemas']['TaxDocument'] & {
    documentType?: string;
    taxYear?: number | null;
    extractedData?: Record<string, unknown>;
    extractionEvidence?: {
        model?: string;
        schemaVersion?: number;
        reviewReasons?: string[];
        discardedFieldCount?: number;
    };
};
export type TaxSummary = Pick<components['schemas']['TaxSummary'], 'totalDocuments' | 'lastUpdated' | 'documentTypes'>;
export type ProcessingResult = components['schemas']['ProcessingResult'];
export type DocumentMetadata = components['schemas']['DocumentMetadata'];
export type DocumentStatusResponse = components['schemas']['DocumentStatusResponse'];
export type AgentRequest = components['schemas']['AgentRequest'];
export type AnalysisYear = components['schemas']['AnalysisYear'];
export type AccountantAgentRequest = components['schemas']['AccountantAgentRequest'];
export type AgentReport = components['schemas']['AgentReport'];
export type AgentResponse = components['schemas']['AgentResponse'];

async function getIdToken(): Promise<string> {
    const user = auth.currentUser;
    if (!user) {
        throw new Error('No user logged in');
    }

    const now = Date.now();
    if (cachedToken && cachedToken.expiry - 300000 > now) {
        return cachedToken.value;
    }

    const token = await user.getIdToken(true);
    cachedToken = {
        value: token,
        expiry: now + 3600000,
    };

    return token;
}

async function callFunction<T>(endpoint: string, method: 'GET' | 'POST' = 'GET', data?: unknown): Promise<T> {
    const token = await getIdToken();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    try {
        const response = await fetch(`${FUNCTIONS_BASE_URL}${endpoint}`, {
            method,
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            credentials: 'include',
            mode: 'cors',
            signal: controller.signal,
            ...(data ? { body: JSON.stringify(data) } : {}),
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`API call failed: ${errorText}`);
        }

        return response.json() as Promise<T>;
    } catch (error) {
        if (error instanceof Error) {
            if (error.name === 'AbortError') {
                throw new Error(`Request timeout after ${REQUEST_TIMEOUT / 1000} seconds`, { cause: error });
            }
            throw error;
        }
        throw new Error('Unknown error occurred', { cause: error });
    } finally {
        clearTimeout(timeoutId);
    }
}

export interface FullAnalysisResponse {
    status: 'ok';
    userId: string;
    accountant: string;
    auditor: string;
    reports?: { accountant: AgentReport; auditor: AgentReport };
}

export const api = {
    worksheetDraft: async (data: components['schemas']['WorksheetDraftRequest']) => {
        if (auth.currentUser?.uid !== data.expectedUid) throw new Error('Account changed.');
        const callable = httpsCallable<typeof data, components['schemas']['WorksheetDraftResponse']>(
            functions, 'worksheetDraft');
        return (await callable(data)).data;
    },
    runPrivateReview: async (data: components['schemas']['PrivateReviewRequest']) => {
        const callable = httpsCallable<typeof data, components['schemas']['PrivateReviewResponse']>(
            functions, 'runPrivateReview');
        return (await callable(data)).data;
    },
    runFullAnalysis: async (data: { filingStatus: string; taxYear: AnalysisYear }) => {
        const callable = httpsCallable<typeof data, FullAnalysisResponse>(functions, 'runFullAnalysis', {
            timeout: 300_000,
        });
        return (await callable(data)).data;
    },

    createUserProfile: (profile: UserProfile) =>
        callFunction<string>('/create_user_profile', 'POST', profile),

    getTaxDocuments: async () => {
        const callable = httpsCallable<Record<string, never>, { documents: TaxDocument[] }>(functions, 'getTaxDocuments');
        return (await callable({})).data;
    },

    getTaxSummary: async () => {
        const callable = httpsCallable<Record<string, never>, TaxSummary>(functions, 'getTaxSummary');
        return (await callable({})).data;
    },

    processDocument: (documentId: string) =>
        callFunction<ProcessingResult>('/process_document', 'POST', { documentId }),

    getDocumentStatus: (documentId: string) =>
        callFunction<DocumentStatusResponse>(`/get_document_status?documentId=${encodeURIComponent(documentId)}`),

    runAccountant: async (data: { filingStatus: string; task: string; taxYear: AnalysisYear }) => {
        const callable = httpsCallable(functions, 'runAccountant');
        const result = await callable({
            ...data,
            userId: auth.currentUser?.uid
        });
        return result.data as AgentResponse;
    },

    runAuditor: async (data: { task: string; taxYear: AnalysisYear }) => {
        const callable = httpsCallable(functions, 'runAuditor');
        const result = await callable({
            ...data,
            userId: auth.currentUser?.uid
        });
        return result.data as AgentResponse;
    }
};
