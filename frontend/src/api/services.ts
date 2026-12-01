import axios from 'axios';
import api, { API_BASE_URL } from './axios';
import type {
  Collection, Community, FacetsResponse, InboxResponse, Item, Observation, Pagination, ReviewCheck,
  StatsOverview, AdminStats, User, WorkflowLog, HistoryEntry,
} from '../types';

const unwrap = <T>(res: any): T => (res?.data?.data ?? res?.data ?? res) as T;

export interface ListParams extends Record<string, string | number | boolean | undefined> {}

export const reviewApi = {
  inbox: async (params: ListParams): Promise<InboxResponse> =>
    unwrap(await api.get('/review/inbox', { params })),
  detail: async (itemId: string): Promise<Item> => unwrap(await api.get(`/review/items/${itemId}`)),
  checks: async (itemId: string): Promise<ReviewCheck[]> => unwrap(await api.get(`/review/items/${itemId}/checks`)),
  saveChecks: async (itemId: string, checks: Array<{ key: string; passed: boolean; notes?: string }>): Promise<ReviewCheck[]> =>
    unwrap(await api.post(`/review/items/${itemId}/checks`, { checks })),
  observations: async (itemId: string): Promise<Observation[]> => unwrap(await api.get(`/review/items/${itemId}/observations`)),
  createObservation: async (itemId: string, data: { type: string; description: string }): Promise<Observation> =>
    unwrap(await api.post(`/review/items/${itemId}/observations`, data)),
  resolveObservation: async (id: string, response: string): Promise<Observation> =>
    unwrap(await api.patch(`/review/observations/${id}/resolve`, { response })),
  start: async (itemId: string): Promise<Item> => unwrap(await api.post(`/review/items/${itemId}/start`)),
  returnForCorrection: async (itemId: string, comment: string): Promise<any> =>
    unwrap(await api.post(`/review/items/${itemId}/return`, { comment })),
  reject: async (itemId: string, comment: string): Promise<any> =>
    unwrap(await api.post(`/review/items/${itemId}/reject`, { comment })),
  approve: async (itemId: string, data: { comment: string; embargoDate?: string }): Promise<any> =>
    unwrap(await api.post(`/review/items/${itemId}/approve`, data)),
  history: async (itemId: string): Promise<HistoryEntry[]> => unwrap(await api.get(`/review/items/${itemId}/history`)),
};

export const itemsApi = {
  list: async (params: ListParams): Promise<{ items: Item[]; pagination: Pagination }> =>
    unwrap(await api.get('/items', { params })),
  get: async (id: string): Promise<Item> => unwrap(await api.get(`/items/${id}`)),
  create: async (data: { collectionId: string; metadata: Array<{ schema?: string; element: string; qualifier?: string | null; value: string }> }): Promise<Item> =>
    unwrap(await api.post('/items', data)),
  updateMetadata: async (id: string, metadata: Array<{ schema?: string; element: string; qualifier?: string | null; value: string }>): Promise<Item> =>
    unwrap(await api.patch(`/items/${id}/metadata`, { metadata })),
  remove: async (id: string): Promise<void> => { await api.delete(`/items/${id}`); },
};

export const catalogApi = {
  communities: async (options: { active?: 'true' | 'false' | 'all'; includeParents?: boolean } = {}): Promise<Community[]> =>
    unwrap(await api.get('/communities', { params: options })),
  collections: async (communityId?: string, active?: 'true' | 'false' | 'all'): Promise<Collection[]> =>
    unwrap(await api.get('/collections', { params: { communityId, active } })),
  createCollection: async (data: { name: string; communityId: string }): Promise<Collection> =>
    unwrap(await api.post('/collections', data)),
  updateCollection: async (id: string, data: Partial<{ name: string; shortDescription: string; licenseText: string; workflowEnabled: boolean; isActive: boolean; sortOrder: number }>): Promise<Collection> =>
    unwrap(await api.patch(`/collections/${id}`, data)),
  deleteCollection: async (id: string): Promise<void> => { await api.delete(`/collections/${id}`); },
  createCommunity: async (data: { name: string; parentId?: string | null; shortDescription?: string; isActive?: boolean; sortOrder?: number }): Promise<Community> =>
    unwrap(await api.post('/communities', data)),
  updateCommunity: async (id: string, data: Partial<{ name: string; parentId: string | null; shortDescription: string; isActive: boolean; sortOrder: number }>): Promise<Community> =>
    unwrap(await api.patch(`/communities/${id}`, data)),
  deleteCommunity: async (id: string): Promise<void> => { await api.delete(`/communities/${id}`); },
  facets: async (): Promise<FacetsResponse> => unwrap(await api.get('/discovery/facets')),
  stats: async (): Promise<StatsOverview> => unwrap(await api.get('/stats/overview')),
};

export const usersApi = {
  create: async (data: { email: string; fullName: string; role: string; password: string }): Promise<User> =>
    unwrap(await api.post('/users', data)),
  update: async (id: string, data: Partial<{ email: string; fullName: string; role: string; isActive: boolean; password: string }>): Promise<User> =>
    unwrap(await api.patch(`/users/${id}`, data)),
  remove: async (id: string): Promise<void> => { await api.delete(`/users/${id}`); },
};

export const depositApi = {
  upload: async (itemId: string, file: File, bundle = 'ORIGINAL', onProgress?: (progress: number) => void): Promise<any> => {
    const form = new FormData();
    form.append('file', file);
    form.append('bundle', bundle);
    return unwrap(await api.post(`/files/items/${itemId}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100));
      },
    }));
  },
  submit: async (itemId: string, publishDirectly = false): Promise<any> =>
    unwrap(await api.post(`/workflow/items/${itemId}/submit`, { publishDirectly })),
  removeFile: async (bitstreamId: string): Promise<void> => { await api.delete(`/files/${bitstreamId}`); },
};

export const adminApi = {
  stats: async (): Promise<AdminStats> => unwrap(await api.get('/stats/admin')),
  users: async (params: ListParams = {}): Promise<{ users: User[]; pagination: Pagination }> => unwrap(await api.get('/users', { params })),
  assignReviewer: async (itemId: string, reviewerId: string): Promise<any> =>
    unwrap(await api.patch(`/items/${itemId}/assign-reviewer`, { reviewerId })),
};

export async function fetchPdfBlob(bitstreamId: string, publicAccess = false): Promise<string> {
  const url = `${API_BASE_URL}/files/${encodeURIComponent(bitstreamId)}/preview`;
  const response = publicAccess
    ? await axios.get(url, { responseType: 'blob' })
    : await api.get(`/files/${encodeURIComponent(bitstreamId)}/preview`, { responseType: 'blob' });
  return URL.createObjectURL(response.data as Blob);
}

export type { WorkflowLog };
