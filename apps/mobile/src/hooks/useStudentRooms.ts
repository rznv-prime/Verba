import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export function useStudentRooms(studentId: string | null) {
  return useQuery({
    queryKey: ['rooms', 'student', studentId],
    enabled: !!studentId,
    queryFn: async () => {
      const { data: memberships, error } = await supabase
        .from('room_members')
        .select('room_id')
        .eq('student_id', studentId as string);
      if (error) throw error;
      if (memberships.length === 0) return [];

      const { data: rooms, error: roomsError } = await supabase
        .from('rooms')
        .select('id, name')
        .in(
          'id',
          memberships.map((m) => m.room_id),
        );
      if (roomsError) throw roomsError;
      return rooms;
    },
  });
}
