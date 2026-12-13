import type {
  DataExport,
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
  CreatedEvidence,
  CreatedInvitation,
  CreateEvidence,
  CreateInvitation,
  Dashboard,
  Evidence,
  InvitationPreview,
  Me,
  AppNotification,
  NotificationPreferences,
  RegisterDevice,
  Sharing,
  SubscriptionStatus,
  SupportTicket,
  SupportTicketDetail,
  CreateTicket,
  Usage,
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
    [
      'commitments',
      'commitment',
      'dashboard',
      'timeline',
      'contacts',
      'contact',
      'shared',
      'inbox',
      'usage',
    ].map((k) => queryClient.invalidateQueries({ queryKey: [k] })),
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

// ---------- Phase 5: sharing, notifications, evidence ----------

export const useSharing = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: ['commitment', id, 'sharing'],
    queryFn: () => api.request<Sharing>(`/commitments/${id}/sharing`),
    enabled,
  });

export const useInvite = (id: string) =>
  useMutation({
    mutationFn: (body: CreateInvitation) =>
      api.request<CreatedInvitation>(`/commitments/${id}/invitations`, { method: 'POST', body }),
    onSettled: refreshAll,
  });

export const useRevokeInvitation = (id: string) =>
  useMutation({
    mutationFn: (invitationId: string) =>
      api.request<void>(`/commitments/${id}/invitations/${invitationId}`, { method: 'DELETE' }),
    onSettled: refreshAll,
  });

/** The owner removes someone, or a member leaves (userId = their own id). */
export const useRemoveMember = (id: string) =>
  useMutation({
    mutationFn: (userId: string) =>
      api.request<void>(`/commitments/${id}/members/${userId}`, { method: 'DELETE' }),
    onSettled: refreshAll,
  });

export const useSharedWithMe = () =>
  useQuery({
    queryKey: ['shared'],
    queryFn: () => api.request<{ items: CommitmentDetail[] }>('/shared-commitments'),
  });

export const useInvitation = (token: string) =>
  useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api.request<InvitationPreview>(`/invitations/${token}`),
    retry: false,
  });

export const useAnswerInvitation = (token: string) =>
  useMutation({
    mutationFn: (answer: 'accept' | 'reject') =>
      api.request<{ commitmentId: string } | undefined>(`/invitations/${token}/${answer}`, {
        method: 'POST',
      }),
    onSettled: () =>
      Promise.all([refreshAll(), queryClient.invalidateQueries({ queryKey: ['invitation'] })]),
  });

export const useInbox = () =>
  useQuery({
    queryKey: ['inbox'],
    queryFn: () =>
      api.request<{ items: AppNotification[]; unread: number; nextCursor: string | null }>(
        '/notifications',
      ),
  });

export const useMarkRead = () =>
  useMutation({
    mutationFn: (id?: string) =>
      api.request<void>(id ? `/notifications/${id}/read` : '/notifications/read', {
        method: 'POST',
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['inbox'] }),
  });

export const useNotificationPrefs = () =>
  useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () => api.request<NotificationPreferences>('/notifications/preferences'),
  });

export const useUpdateNotificationPrefs = () =>
  useMutation({
    mutationFn: (body: Partial<NotificationPreferences>) =>
      api.request<NotificationPreferences>('/notifications/preferences', {
        method: 'PATCH',
        body,
      }),
    onSuccess: (p) => queryClient.setQueryData(['notification-prefs'], p),
  });

export const registerDevice = (body: RegisterDevice) =>
  api.request<void>('/devices', { method: 'PUT', body });

export const useEvidence = (id: string) =>
  useQuery({
    queryKey: ['commitment', id, 'evidence'],
    queryFn: () => api.request<{ items: Evidence[] }>(`/commitments/${id}/evidence`),
    // While a file is being scanned, check again shortly.
    refetchInterval: (q) =>
      q.state.data?.items.some((e) => e.status === 'scanning') ? 2000 : false,
  });

/** Reserve, upload straight to storage, then ask the server to scan it. */
export const useUploadEvidence = (id: string) =>
  useMutation({
    mutationFn: async ({ uri, ...body }: CreateEvidence & { uri: string }) => {
      const created = await api.request<CreatedEvidence>(`/commitments/${id}/evidence`, {
        method: 'POST',
        body,
      });
      const file = await (await fetch(uri)).blob();
      const put = await fetch(created.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'content-type': body.mimeType },
      });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      return api.request<Evidence>(`/commitments/${id}/evidence/${created.id}/complete`, {
        method: 'POST',
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['commitment', id, 'evidence'] }),
  });

export const evidenceUrl = (id: string, evidenceId: string) =>
  api.request<{ url: string }>(`/commitments/${id}/evidence/${evidenceId}/url`);

export const useDeleteEvidence = (id: string) =>
  useMutation({
    mutationFn: (evidenceId: string) =>
      api.request<void>(`/commitments/${id}/evidence/${evidenceId}`, { method: 'DELETE' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['commitment', id, 'evidence'] }),
  });

// ---------- Phase 6: subscriptions ----------

export const useSubscription = () =>
  useQuery({
    queryKey: ['subscription'],
    queryFn: () => api.request<SubscriptionStatus>('/subscriptions'),
  });

export const useUsage = () =>
  useQuery({ queryKey: ['usage'], queryFn: () => api.request<Usage>('/subscriptions/usage') });

/** After a purchase or store restore: the server re-reads RevenueCat and decides the plan. */
export const useSyncSubscription = () =>
  useMutation({
    mutationFn: () => api.request<SubscriptionStatus>('/subscriptions/restore', { method: 'POST' }),
    onSuccess: (s) => {
      queryClient.setQueryData(['subscription'], s);
      return Promise.all(
        ['usage', 'ai-usage'].map((k) => queryClient.invalidateQueries({ queryKey: [k] })),
      );
    },
  });

// ---------- Phase 7: support ----------

export const useTickets = () =>
  useQuery({
    queryKey: ['tickets'],
    queryFn: () => api.request<{ items: SupportTicket[] }>('/support/tickets'),
  });

export const useTicket = (id: string) =>
  useQuery({
    queryKey: ['ticket', id],
    queryFn: () => api.request<SupportTicketDetail>(`/support/tickets/${id}`),
  });

const ticketSaved = (t: SupportTicketDetail) => {
  queryClient.setQueryData(['ticket', t.id], t);
  return queryClient.invalidateQueries({ queryKey: ['tickets'] });
};

export const useCreateTicket = () =>
  useMutation({
    mutationFn: (body: CreateTicket) =>
      api.request<SupportTicketDetail>('/support/tickets', { method: 'POST', body }),
    onSuccess: ticketSaved,
  });

export const useReplyTicket = (id: string) =>
  useMutation({
    mutationFn: (body: string) =>
      api.request<SupportTicketDetail>(`/support/tickets/${id}/messages`, {
        method: 'POST',
        body: { body },
      }),
    onSuccess: ticketSaved,
  });

// ---------- Phase 8: privacy ----------

export const useDataExport = () =>
  useQuery({
    queryKey: ['export'],
    queryFn: () => api.request<{ export: DataExport | null }>('/users/me/export'),
    // While the worker builds the ZIP, check every few seconds.
    refetchInterval: (q) =>
      ['queued', 'building'].includes(q.state.data?.export?.status ?? '') ? 4000 : false,
  });

export const useRequestExport = () =>
  useMutation({
    mutationFn: () => api.request<DataExport>('/users/me/export', { method: 'POST' }),
    onSuccess: (e) => queryClient.setQueryData(['export'], { export: e }),
  });

export const exportUrl = (id: string) =>
  api.request<{ url: string }>(`/users/me/export/${id}/download`);

export const useDeleteAccount = () =>
  useMutation({
    mutationFn: (password: string) =>
      api.request<{ scheduledFor: string }>('/users/me/delete', {
        method: 'POST',
        body: { password },
      }),
  });
