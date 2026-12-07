import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, Search, ExternalLink, Info } from 'lucide-react';
import { FederalFormResources } from './FederalFormResources';
import { findForms } from '../services/taxFormCatalog';

export function TaxForms() {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const filteredForms = findForms(searchTerm, selectedCategory);
    return (
        <div className="min-h-screen bg-gray-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                <div className="bg-white rounded-lg shadow-lg p-8 mb-8">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h1 className="text-3xl font-bold text-dark mb-2">Tax Forms Guide</h1>
                            <p className="text-gray-600">
                                Find and understand the tax forms you need for your situation.
                            </p>
                        </div>
                        <Link
                            to="/dashboard"
                            className="inline-flex items-center px-4 py-2 text-sm font-medium text-dark hover:text-primary transition-colors"
                        >
                            <ArrowLeft className="w-4 h-4 mr-2" />
                            Back to Dashboard
                        </Link>
                    </div>

                    <FederalFormResources />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                            <input
                                type="text"
                                aria-label="Search forms"
                                placeholder="Search forms by name or description..."
                                className="pl-10 pr-4 py-3 w-full border border-gray-300 rounded-lg focus:ring-primary focus:border-primary bg-white shadow-sm"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div>
                            <select aria-label="Form category"
                                className="w-full border border-gray-300 rounded-lg py-3 pl-4 pr-8 focus:ring-primary focus:border-primary bg-white shadow-sm"
                                value={selectedCategory}
                                onChange={(e) => setSelectedCategory(e.target.value)}
                            >
                                <option value="all">All Categories</option>
                                <option value="individual">Individual Tax Forms</option>
                                <option value="business">Business Tax Forms</option>
                                <option value="employment">Employment Forms</option>
                                <option value="specialized">Specialized Forms</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-6">
                        {filteredForms.map((form) => (
                            <div
                                key={form.id}
                                className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow"
                            >
                                <div className="flex items-start justify-between">
                                    <div>
                                        <div className="flex items-center mb-2">
                                            <FileText className="h-5 w-5 text-primary mr-2" />
                                            <h3 className="text-lg font-semibold text-dark">
                                                {form.name}
                                            </h3>
                                        </div>
                                        <p className="text-gray-600 mb-4">{form.description}</p>
                                    </div>
                                </div>

                                <div className="mt-4">
                                    <h4 className="text-sm font-medium text-dark mb-2 flex items-center">
                                        <Info className="h-4 w-4 mr-1" />
                                        Common Uses
                                    </h4>
                                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                        {form.commonUses.map((use, index) => (
                                            <li
                                                key={index}
                                                className="flex items-center text-sm text-gray-600"
                                            >
                                                <span className="w-1.5 h-1.5 rounded-full bg-primary mr-2"></span>
                                                {use}
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="mt-4 pt-4 border-t border-gray-100">
                                    <a
                                        href={form.officialPage}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center text-sm text-primary hover:text-dark transition-colors"
                                    >
                                        <ExternalLink className="h-4 w-4 mr-1" />
                                        IRS form information and instructions
                                    </a>
                                </div>
                            </div>
                        ))}
                    </div>

                    {filteredForms.length === 0 && (
                        <div className="text-center py-12">
                            <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                            <h3 className="text-lg font-medium text-gray-900 mb-2">No forms found</h3>
                            <p className="text-gray-600">
                                Try adjusting your search or filter to find what you're looking for.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}