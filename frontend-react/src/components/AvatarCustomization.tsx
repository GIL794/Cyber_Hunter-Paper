import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../queryKeys';
import api from '../api';
import './AvatarCustomization.css';

interface AvatarData {
  appearance?: Record<string, unknown>;
  owned_items?: unknown[];
  equipped?: Record<string, unknown>;
}

interface AvatarCustomizationProps {
  userId: string | number | null | undefined;
}

export default function AvatarCustomization({ userId }: AvatarCustomizationProps): JSX.Element {
  const queryClient = useQueryClient();
  const userIdStr = userId != null ? String(userId) : null;

  const { data: avatarData } = useQuery({
    queryKey: queryKeys.avatar(userIdStr),
    enabled: !!userIdStr,
    queryFn: () => api.get<AvatarData>('/api/avatars/me'),
  });

  const appearance = (avatarData as AvatarData | undefined)?.appearance ?? {};
  const ownedItems = (avatarData as AvatarData | undefined)?.owned_items ?? [];
  const equipped = (avatarData as AvatarData | undefined)?.equipped ?? {};

  const equipMutation = useMutation({
    mutationFn: ({ slot, item_id }: { slot: string; item_id: unknown }) =>
      api.post<AvatarData>('/api/avatars/equip', { slot, item_id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.avatar(userIdStr) });
    },
  });

  const handleEquip = (slot: string, itemId: unknown): void => {
    equipMutation.mutate({ slot, item_id: itemId });
  };

  void appearance;

  return (
    <div className="avatar-customization">
      <h2>Avatar Customization</h2>
      <div className="avatar-preview">
        <div className="avatar-image">
          <img src={`/assets/avatars/${(equipped.head as string) || 'default-head'}.png`} alt="Avatar Head" />
          <img src={`/assets/avatars/${(equipped.torso as string) || 'default-torso'}.png`} alt="Avatar Torso" />
          <img src={`/assets/avatars/${(equipped.legs as string) || 'default-legs'}.png`} alt="Avatar Legs" />
          <img src={`/assets/avatars/${(equipped.feet as string) || 'default-feet'}.png`} alt="Avatar Feet" />
        </div>
      </div>
      <div className="item-list">
        <h3>Owned Items</h3>
        {ownedItems.map((itemId, idx) => (
          <button
            key={idx}
            type="button"
            className="item-btn"
            onClick={() => handleEquip('head', itemId)}
          >
            {String(itemId)}
          </button>
        ))}
      </div>
    </div>
  );
}
