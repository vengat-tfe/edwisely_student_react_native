// CRUD endpoints via the core request helper only.
import { api } from '@core/api';

import type { SampleInput, SampleItem } from '../types';

const BASE = '/samples';

export const sampleApi = {
  list: (): Promise<SampleItem[]> => api.get<SampleItem[]>(BASE),
  detail: (id: string): Promise<SampleItem> => api.get<SampleItem>(`${BASE}/${id}`),
  create: (input: SampleInput): Promise<SampleItem> => api.post<SampleItem>(BASE, input),
  update: (id: string, input: SampleInput): Promise<SampleItem> =>
    api.put<SampleItem>(`${BASE}/${id}`, input),
};
