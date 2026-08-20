import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export function useTeacherRooms(teacherId: string | null) {
  return useQuery({
    queryKey: ['rooms', 'teacher', teacherId],
    enabled: !!teacherId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('rooms')
        .select('id, name, invite_code, created_at')
        .eq('teacher_id', teacherId as string)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}
