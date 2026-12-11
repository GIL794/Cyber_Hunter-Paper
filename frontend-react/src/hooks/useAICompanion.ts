import { useState, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api';
import { queryKeys } from '../queryKeys';

export interface CompanionMessage {
  user_message?: string;
  companion_response?: string;
  timestamp?: Date;
  [key: string]: unknown;
}

export interface CompanionData {
  conversation_history?: CompanionMessage[];
  [key: string]: unknown;
}

export interface UseAICompanionReturn {
  companion: CompanionData | null;
  messages: CompanionMessage[];
  loading: boolean;
  error: string | null;
  sendMessage: (message: string, context?: Record<string, unknown>) => Promise<unknown>;
  reloadCompanion: () => Promise<void>;
}

export function useAICompanion(userId: string | number | null | undefined): UseAICompanionReturn {
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<CompanionMessage[]>([]);

  const { data: companion = null, isLoading: loading, error: queryError, refetch } = useQuery({
    queryKey: queryKeys.companion(userId),
    enabled: !!userId,
    queryFn: async () => {
      const data = await api.get<CompanionData>('/api/ai-companion/me');
      setMessages(data.conversation_history || []);
      return data;
    }
  });

  const error = queryError ? 'Failed to load sentinel profile' : null;

  const sendMessage = useCallback(
    async (message: string, context: Record<string, unknown> = {}) => {
      if (!message.trim() || !userId) return;

      const response = await api.post<{
        response?: string;
        companion_gained_xp?: boolean;
        [key: string]: unknown;
      }>('/api/ai-companion/me/interact', { message, context });

      const newMessage: CompanionMessage = {
        user_message: message,
        companion_response: response.response,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, newMessage]);

      if (response.companion_gained_xp) {
        queryClient.invalidateQueries({ queryKey: queryKeys.companion(userId) });
      }

      return response;
    },
    [userId, queryClient]
  );

  const reloadCompanion = async (): Promise<void> => {
    await refetch();
  };

  return {
    companion,
    messages,
    loading,
    error,
    sendMessage,
    reloadCompanion,
  };
}
