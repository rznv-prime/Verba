import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Database } from '@verba/shared-types';
import { supabase } from '../lib/supabase';

type ProgressRow = Database['public']['Tables']['progress']['Row'];

// DESIGN.md §5: subscribe to `progress` filtered to a room's members, and
// merge each event into the TanStack Query cache instead of refetching.
export function useRoomProgress(roomId: string, studentIds: string[]) {
  const queryClient = useQueryClient();
  const queryKey = ['progress', 'room', roomId] as const;
  const studentIdsKey = studentIds.join(',');

  const query = useQuery({
    queryKey,
    enabled: studentIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('progress')
        .select('student_id, word_id, interval, ease_factor, next_review_at, correct_count, wrong_count, last_result')
        .in('student_id', studentIds);
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (studentIds.length === 0) return;

    const rowKey = (r: Pick<ProgressRow, 'student_id' | 'word_id'>) => `${r.student_id}:${r.word_id}`;

    const channel = supabase
      .channel(`room-progress-${roomId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'progress',
          filter: `student_id=in.(${studentIdsKey})`,
        },
        (payload) => {
          queryClient.setQueryData<ProgressRow[]>(queryKey, (rows = []) => {
            if (payload.eventType === 'DELETE') {
              const old = payload.old as Partial<ProgressRow>;
              return rows.filter((r) => rowKey(r) !== rowKey(old as ProgressRow));
            }
            const next = payload.new as ProgressRow;
            return [...rows.filter((r) => rowKey(r) !== rowKey(next)), next];
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, studentIdsKey, queryClient]);

  return query;
}
