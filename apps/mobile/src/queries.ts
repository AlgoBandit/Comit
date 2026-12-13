import type { Me, UpdateMeInput } from '@commit/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, queryClient } from './session';

export const useMe = (enabled = true) =>
  useQuery({ queryKey: ['me'], queryFn: () => api.request<Me>('/users/me'), enabled });

export const useUpdateMe = () =>
  useMutation({
    mutationFn: (body: UpdateMeInput) => api.request<Me>('/users/me', { method: 'PATCH', body }),
    onSuccess: (me) => queryClient.setQueryData(['me'], me),
  });
