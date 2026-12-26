import { api } from '../services/api';
import { validateRequest, type CloudRequest } from './request';
import { disclosureProblem, type Alias } from './aliases';
import { readReport } from './report';

// The only network call in the review. Validate again immediately before serialization.
export async function getCloudAnswer(preview: CloudRequest, aliases: Alias[]) {
    const payload = validateRequest(preview, aliases.map(item => item.alias));
    if (disclosureProblem(payload.question, aliases)) throw new Error('Unresolved private details');
    const data = await api.runPrivateReview(payload);
    return readReport(JSON.stringify(data.output));
}
