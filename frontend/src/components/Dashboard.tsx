import { useState, useEffect } from 'react';
import { db, storage, auth } from '../firebase';
import { deleteDoc, doc, getDoc } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
import { RefreshCcw } from 'lucide-react';
import { DocumentExtractionDetails } from './DocumentExtractionDetails';
import type { FilingStatus } from '../services/taxCore';
import { reviewFlags } from '../services/documentEvidence';
import { DashboardUpload } from './DashboardUpload';
import { Chat } from './Chat';
import { api, type AnalysisYear, FullAnalysisResponse, TaxDocument, TaxSummary } from '../services/api';

import { ReviewMode } from './ReviewMode';

const analysisYears: readonly AnalysisYear[] = [2024, 2025, 2026, 2027];

// Profile stores shorter names than the accountant's tax tools accept.
const profileStatusAliases = new Map<string, FilingStatus>([
    ['married_joint', 'married_filing_jointly'],
    ['married_separate', 'married_filing_separately'],
    ['head_household', 'head_of_household'],
    ['qualifying_widow', 'qualifying_surviving_spouse'],
]);

export function Dashboard() {
    // State Management
    const [flaggedOnly, setFlaggedOnly] = useState(false);
    const [documents, setDocuments] = useState<TaxDocument[]>([]);
    const [summary, setSummary] = useState<TaxSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [archivingDocId, setArchivingDocId] = useState<string | null>(null);
    const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
    const [selectedDocToArchive, setSelectedDocToArchive] = useState<TaxDocument | null>(null);
    const [aiResponse, setAiResponse] = useState<FullAnalysisResponse | null>(null);
    const [analysisYear, setAnalysisYear] = useState<AnalysisYear>();
    const [analysisError, setAnalysisError] = useState(false);
    const [isAiLoading, setIsAiLoading] = useState(false);
    const [profileFilingStatus, setProfileFilingStatus] = useState<string>();

    const flaggedDocuments = documents.filter(document => reviewFlags(document).length > 0);
    const visibleDocuments = flaggedOnly ? flaggedDocuments : documents;

    // Utility Functions
    //= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
    //# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
    const handleRunAi = async () => {
        if (!analysisYear) return;
        const savedStatus = profileFilingStatus || 'single';
        const filingStatus = profileStatusAliases.get(savedStatus) ?? savedStatus;
        setIsAiLoading(true);
        setAiResponse(null);
        setAnalysisError(false);
        try {
            setAiResponse(await api.runFullAnalysis({ filingStatus, taxYear: analysisYear }));
        } catch {
            setAnalysisError(true);
        } finally {
            setIsAiLoading(false);
        }
    };

    // Data Fetching
    const fetchData = async () => {
        try {
            const user = auth.currentUser;
            const [docsResponse, summaryResponse, profileSnap] = await Promise.all([
                api.getTaxDocuments(),
                api.getTaxSummary(),
                user ? getDoc(doc(db, 'userProfiles', user.uid)) : Promise.resolve(null),
            ]);
            setDocuments(docsResponse.documents);
            setSummary(summaryResponse);
            const profile = profileSnap?.exists() ? profileSnap.data() : undefined;
            setAnalysisYear(previous => previous ?? analysisYears.find(year => year === profile?.residencyTaxYear));
            setProfileFilingStatus(profile?.filingStatus);
        } catch (error) {
            console.error('Error fetching data:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        void fetchData();
    }, []);

    const handleArchiveClick = (doc: TaxDocument) => {
        setSelectedDocToArchive(doc);
        setShowArchiveConfirm(true);
    };

    const handleArchive = async () => {
        if (!selectedDocToArchive || !auth.currentUser) return;
        
        try {
            setArchivingDocId(selectedDocToArchive.id);
            
            // Delete from Firestore
            const docRef = doc(db, 'taxDocuments', selectedDocToArchive.id);
            await deleteDoc(docRef);

            // Delete from Storage if URL exists
            if (selectedDocToArchive.url) {
                const storageRef = ref(storage, selectedDocToArchive.url);
                await deleteObject(storageRef);
            }

            // Update local state
            setDocuments(prev => prev.filter(d => d.id !== selectedDocToArchive.id));
            
            // Close modal and reset states
            setShowArchiveConfirm(false);
            setSelectedDocToArchive(null);
        } catch (error) {
            console.error('Archive error:', error);
        } finally {
            setArchivingDocId(null);
        }
    };


    // Render Loading State
    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            </div>
        );
    }

    // Main Render
    return (
        <div className="min-h-screen bg-gray-50">
            {/* Header Section */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                <div className="mb-5 flex sm:justify-end"><ReviewMode /></div>
                <div className="flex justify-between items-center mb-8">
                    <h1 className="text-3xl font-bold text-gray-900">Tax Documents</h1>
                    <div className="flex items-center space-x-4">
                        <button
                            onClick={fetchData}
                            className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                        >
                            <RefreshCcw className="h-4 w-4 mr-2" />
                            Refresh
                        </button>
                    </div>
                </div>

                {summary && (
                    <div className="bg-white rounded-lg shadow p-6 mb-8">
                        <h2 className="text-lg font-medium mb-4">Document Summary</h2>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <p className="text-sm text-gray-500">Total Documents</p>
                                <p className="text-2xl font-semibold">{summary.totalDocuments}</p>
                            </div>
                            <div>
                                <p className="text-sm text-gray-500">Last Updated</p>
                                <p className="text-2xl font-semibold">
                                    {summary.lastUpdated ? new Date(summary.lastUpdated).toLocaleDateString() : 'Never'}
                                </p>
                            </div>
                            <div>
                                <p className="text-sm text-gray-500">Document Types</p>
                                <div className="text-sm">
                                    {Object.entries(summary.documentTypes).map(([type, count]) => (
                                        <div key={type} className="flex justify-between">
                                            <span>{type}:</span>
                                            <span className="font-medium">{count}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div className="bg-white rounded-lg shadow p-6 mb-8">
                    <h2 className="text-lg font-medium mb-4">AI Tax Analysis</h2>
                    {!profileFilingStatus && (
                        <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md flex items-center justify-between text-sm text-yellow-800">
                            <span>Filing status not set — defaulting to Single. <a href="/profile" className="underline font-medium">Complete your profile</a> for accurate analysis.</span>
                        </div>
                    )}
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="text-sm font-medium text-gray-700">
                            <span>Tax year</span>
                            <select
                                value={analysisYear ?? ''}
                                disabled={isAiLoading}
                                onChange={event => {
                                    setAnalysisYear(analysisYears.find(year => String(year) === event.target.value));
                                    setAiResponse(null);
                                    setAnalysisError(false);
                                }}
                                className="mt-1 block rounded-md border border-gray-300 bg-white px-3 py-2 text-base"
                            >
                                <option value="">Select a year</option>
                                {analysisYears.map(year => <option key={year} value={year}>{year}</option>)}
                            </select>
                        </label>
                        <button
                            onClick={handleRunAi}
                            disabled={isAiLoading || !analysisYear}
                            className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 disabled:bg-indigo-300"
                        >
                            {isAiLoading ? 'Analyzing...' : 'Analyze My Taxes'}
                        </button>
                    </div>
                    <p className="mt-2 text-sm text-gray-600">
                        Both reports use only documents for the selected year. Documents without a year are excluded.
                    </p>
                    {analysisError && (
                        <p role="alert" className="mt-4 text-red-700">Tax analysis failed. Please try again.</p>
                    )}
                    {aiResponse && (
                        <div className="mt-4 space-y-4" aria-live="polite">
                            <section className="bg-gray-50 p-6 rounded-lg border border-gray-200">
                                <h3 className="font-semibold mb-2">Accountant Summary</h3>
                                <div className="whitespace-pre-wrap">{aiResponse.accountant}</div>
                            </section>
                            <section className="bg-gray-50 p-6 rounded-lg border border-gray-200">
                                <h3 className="font-semibold mb-2">Auditor Findings</h3>
                                <div className="whitespace-pre-wrap">{aiResponse.auditor}</div>
                            </section>
                        </div>
                    )}
                </div>

                <div className="bg-white rounded-lg shadow p-6 mb-8">
                    <DashboardUpload onSubmitted={fetchData} />

                    <div className="mt-8">
                        <h3 className="text-lg font-medium mb-4">Uploaded Documents</h3>
                        <label className="mb-4 flex items-center gap-2">
                            <input type="checkbox" checked={flaggedOnly} onChange={event => setFlaggedOnly(event.target.checked)} />
                            Show flagged documents ({flaggedDocuments.length})
                        </label>
                        {flaggedOnly && flaggedDocuments.length === 0 && <output className="block">No flagged documents in this list.</output>}
                        <div className="space-y-4">
                            {visibleDocuments.map((doc) => (
                                <div key={doc.id} className="flex flex-wrap items-start justify-between gap-3 p-4 bg-gray-50 rounded-lg">
                                    <div>
                                        <p className="font-medium">{doc.name}</p>
                                        <p className="text-sm text-gray-500">
                                            Status: {doc.status}
                                        </p>
                                        {doc.status === 'processed' && <DocumentExtractionDetails document={doc} />}
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        {doc.url && (
                                            <a
                                                href={doc.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center px-3 py-1 text-sm font-medium text-gray-700 bg-white rounded-md border border-gray-300 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                                            >
                                                <svg aria-hidden="true" 
                                                    className="h-4 w-4 mr-1.5" 
                                                    fill="none" 
                                                    stroke="currentColor" 
                                                    viewBox="0 0 24 24"
                                                >
                                                    <path 
                                                        strokeLinecap="round" 
                                                        strokeLinejoin="round" 
                                                        strokeWidth={2} 
                                                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" 
                                                    />
                                                    <path 
                                                        strokeLinecap="round" 
                                                        strokeLinejoin="round" 
                                                        strokeWidth={2} 
                                                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" 
                                                    />
                                                </svg>
                                                View
                                            </a>
                                        )}
                                        {doc.status === 'pending' && <a className="text-indigo-700 underline" href="/jobs">Track processing in Jobs</a>}
                                        <button
                                            onClick={() => handleArchiveClick(doc)}
                                            disabled={archivingDocId === doc.id}
                                            className={`inline-flex items-center px-3 py-1 text-sm font-medium ${
                                                archivingDocId === doc.id
                                                    ? 'text-gray-400 cursor-not-allowed'
                                                    : 'text-red-600 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500'
                                            }`}
                                        >
                                            <svg aria-hidden="true" 
                                                className="h-4 w-4 mr-1.5" 
                                                fill="none" 
                                                stroke="currentColor" 
                                                viewBox="0 0 24 24"
                                            >
                                                <path 
                                                    strokeLinecap="round" 
                                                    strokeLinejoin="round" 
                                                    strokeWidth={2} 
                                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" 
                                                />
                                            </svg>
                                            {archivingDocId === doc.id ? 'Archiving...' : 'Archive'}
                                        </button>
                                    </div>
                                </div>
                            ))}
                            {documents.length === 0 && !flaggedOnly && (
                                <div className="text-center py-12 bg-gray-50 rounded-lg">
                                    <svg aria-hidden="true"
                                        className="mx-auto h-12 w-12 text-gray-400"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={1}
                                            d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                        />
                                    </svg>
                                    <h3 className="mt-2 text-sm font-medium text-gray-900">No documents</h3>
                                    <p className="mt-1 text-sm text-gray-500">Upload a document to get started</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Archive Confirmation Modal */}
            {showArchiveConfirm && selectedDocToArchive && (
                <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
                        <div className="sm:flex sm:items-start">
                            <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-red-100 sm:mx-0 sm:h-10 sm:w-10">
                                <svg aria-hidden="true" className="h-6 w-6 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left">
                                <h3 className="text-lg font-medium text-gray-900">Archive Document</h3>
                                <div className="mt-2">
                                    <p className="text-sm text-gray-500">
                                        Are you sure you want to archive "{selectedDocToArchive.name}"? This action cannot be undone.
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="mt-5 sm:mt-4 sm:flex sm:flex-row-reverse">
                            <button
                                type="button"
                                onClick={handleArchive}
                                disabled={!!archivingDocId}
                                className={`w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 text-base font-medium text-white sm:ml-3 sm:w-auto sm:text-sm ${
                                    archivingDocId
                                        ? 'bg-red-400 cursor-not-allowed'
                                        : 'bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500'
                                }`}
                            >
                                {archivingDocId ? (
                                    <>
                                        <svg aria-hidden="true" className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                        </svg>
                                        Archiving...
                                    </>
                                ) : (
                                    'Archive'
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowArchiveConfirm(false);
                                    setSelectedDocToArchive(null);
                                }}
                                className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:w-auto sm:text-sm"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <Chat />
        </div>
    );
}