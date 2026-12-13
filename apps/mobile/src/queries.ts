import type {
  AiUsage,
  AssistantInput,
  CaptureInput,
  CaptureJob,
  Category,
  Comment,
  Commitment,
  CommitmentAction,
  CommitmentDetail,
  CommitmentEvent,
  Contact,
  ContactInput,
  ContactUpdate,
  CreateCommitmentInput,
  Dashboard,
  Me,
  UpdateCommitment,
  UpdateMeInput,
} from '@commit/core';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { api, queryClient } from './session';

export const useMe = (enabled = true) =>
  useQuery({ queryKey: ['me'], queryFn: () => api.request<Me>('/users/me'), enabled });

export const useUpdateMe = () =>
  useMutation({
    mutationFn: (body: UpdateMeInput) => api.request<Me>('/users/me', { method: 'PATCH', body }),
    onSuccess: (me) => queryClient.setQueryData(['me'], me),
  });

// ---------- Phase 3: commitments and people ----------

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

const qs = (params: Record<string, string | undefined>) => {
  const s = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
    .join('&');
  return s ? `?${s}` : '';
};

/** After any write, everything derived from commitments is stale. */
const refreshAll = () =>
  Promise.all(
    ['commitments', 'commitment', 'dashboard', 'timeline', 'contacts', 'contact'].map((k) =>
      queryClient.invalidateQueries({ queryKey: [k] }),
    ),
  );

export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: () => api.request<{ items: Category[] }>('/categories'),
    staleTime: Infinity,
  });

export const useDashboard = () =>
  useQuery({ queryKey: ['dashboard'], queryFn: () => api.request<Dashboard>('/dashboard') });

export type CommitmentFilters = Record<string, string | undefined>;
export const useCommitments = (filters: CommitmentFilters, path = '/commitments') =>
  useInfiniteQuery({
    queryKey: ['commitments', path, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.request<Page<Commitment>>(`${path}${qs({ ...filters, cursor: pageParam })}`),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

export const useCommitment = (id: string) =>
  useQuery({
    queryKey: ['commitment', id],
    queryFn: () => api.request<CommitmentDetail>(`/commitments/${id}`),
  });

export const useEvents = (id: string) =>
  useInfiniteQuery({
    queryKey: ['commitment', id, 'events'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.request<Page<CommitmentEvent>>(
        `/commitments/${id}/events${qs({ limit: '20', cursor: pageParam })}`,
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

export const useComments = (id: string) =>
  useQuery({
    queryKey: ['commitment', id, 'comments'],
    queryFn: () => api.request<{ items: Comment[] }>(`/commitments/${id}/comments`),
  });

export const useTimeline = () =>
  useInfiniteQuery({
    queryKey: ['timeline'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.request<Page<CommitmentEvent>>(`/timeline${qs({ cursor: pageParam })}`),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

export const useCreateCommitment = () =>
  useMutation({
    mutationFn: ({ body, key }: { body: CreateCommitmentInput; key: string }) =>
      api.request<CommitmentDetail>('/commitments', {
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': key },
      }),
    onSuccess: refreshAll,
  });

export const useUpdateCommitment = (id: string) =>
  useMutation({
    mutationFn: (body: UpdateCommitment) =>
      api.request<CommitmentDetail>(`/commitments/${id}`, { method: 'PATCH', body }),
    onSettled: refreshAll, // a 409 also means our copy is stale
  });

export const useTransition = (id: string) =>
  useMutation({
    mutationFn: (body: { action: CommitmentAction; version: number; note?: string }) =>
      api.request<CommitmentDetail>(`/commitments/${id}/transitions`, { method: 'POST', body }),
    onSettled: refreshAll,
  });

export const useDeleteCommitment = (id: string) =>
  useMutation({
    mutationFn: () => api.request<void>(`/commitments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['commitment', id] });
      return refreshAll();
    },
  });

export const useAddComment = (id: string) =>
  useMutation({
    mutationFn: (body: string) =>
      api.request<Comment>(`/commitments/${id}/comments`, { method: 'POST', body: { body } }),
    onSuccess: refreshAll,
  });

export const useDependency = (id: string) =>
  useMutation({
    mutationFn: ({ dependsOnId, remove }: { dependsOnId: string; remove?: boolean }) =>
      remove
        ? api.request<CommitmentDetail>(`/commitments/${id}/dependencies/${dependsOnId}`, {
            method: 'DELETE',
          })
        : api.request<CommitmentDetail>(`/commitments/${id}/dependencies`, {
            method: 'POST',
            body: { dependsOnId },
          }),
    onSettled: refreshAll,
  });

export const useContacts = (q = '') =>
  useQuery({
    queryKey: ['contacts', q],
    queryFn: () => api.request<{ items: Contact[] }>(`/contacts${qs({ q })}`),
  });

export const useContact = (id: string) =>
  useQuery({ queryKey: ['contact', id], queryFn: () => api.request<Contact>(`/contacts/${id}`) });

export const useSaveContact = (id?: string) =>
  useMutation({
    mutationFn: (body: ContactInput | ContactUpdate) =>
      api.request<Contact>(id ? `/contacts/${id}` : '/contacts', {
        method: id ? 'PATCH' : 'POST',
        body,
      }),
    onSuccess: refreshAll,
  });

export const useDeleteContact = (id: string) =>
  useMutation({
    mutationFn: () => api.request<void>(`/contacts/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['contact', id] });
      return refreshAll();
    },
  });

// ---------- Phase 4: AI capture and assistant ----------

export const useAiUsage = () =>
  useQuery({ queryKey: ['ai-usage'], queryFn: () => api.request<AiUsage>('/ai/usage') });

const refreshUsage = () => queryClient.invalidateQueries({ queryKey: ['ai-usage'] });

export const useCapture = () =>
  useMutation({
    mutationFn: ({ body, key }: { body: CaptureInput; key: string }) =>
      api.request<CaptureJob>('/capture', {
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': key },
      }),
    onSettled: refreshUsage,
  });

/** Polls until the worker has finished the job. */
export const useCaptureJob = (id: string | undefined) =>
  useQuery({
    queryKey: ['capture', id],
    queryFn: () => api.request<CaptureJob>(`/capture/${id}`),
    enabled: !!id,
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      return status === 'succeeded' || status === 'failed' ? false : 1500;
    },
  });

export const useAssistant = () =>
  useMutation({
    mutationFn: (body: AssistantInput) =>
      api.request<{ reply: string }>('/assistant', { method: 'POST', body }),
    onSettled: refreshUsage,
  });
