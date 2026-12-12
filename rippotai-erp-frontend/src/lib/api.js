import { createApiClient } from './api-client.js';
import { API_BASE_URL } from './config';

export { createApiClient };
export const API = API_BASE_URL;
export default createApiClient(API);
