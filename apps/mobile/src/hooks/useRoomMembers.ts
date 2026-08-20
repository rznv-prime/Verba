import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export function useRoomMembers(roomId: string) {
  return useQuery({
    queryKey: ['room-members', roomId],
    queryFn: async () => {
      const { data: members, error: membersError } = await supabase
        .from('room_members')
        .select('student_id, joined_at')
        .eq('room_id', roomId);
      if (membersError) throw membersError;
      if (members.length === 0) return [];

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, name')
        .in(
          'id',
          members.map((m) => m.student_id),
        );
      if (profilesError) throw profilesError;

      const nameById = new Map(profiles.map((p) => [p.id, p.name]));
      return members.map((m) => ({ ...m, name: nameById.get(m.student_id) ?? 'Unknown' }));
    },
  });
}
