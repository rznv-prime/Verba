import { useMemo } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { FlatList, Text, View } from 'react-native';
import { useRoomMembers } from '../../../src/hooks/useRoomMembers';
import { useRoomProgress } from '../../../src/hooks/useRoomProgress';
import { useDebouncedValue } from '../../../src/hooks/useDebouncedValue';

export default function RoomDetail() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const { data: members, isLoading: membersLoading } = useRoomMembers(roomId);
  const studentIds = useMemo(() => members?.map((m) => m.student_id) ?? [], [members]);
  const { data: progress } = useRoomProgress(roomId, studentIds);

  const rawStats = useMemo(() => {
    const byStudent = new Map<string, { total: number; mastered: number }>();
    for (const row of progress ?? []) {
      const stat = byStudent.get(row.student_id) ?? { total: 0, mastered: 0 };
      stat.total += 1;
      if (row.correct_count > 0 && row.wrong_count === 0) stat.mastered += 1;
      byStudent.set(row.student_id, stat);
    }
    return byStudent;
  }, [progress]);

  // DESIGN.md §5: debounce recomputing the aggregate so a burst of Realtime
  // events doesn't thrash the list.
  const stats = useDebouncedValue(rawStats, 300);

  if (membersLoading) return <Text className="p-6">Loading…</Text>;

  return (
    <FlatList
      className="flex-1 bg-white"
      contentContainerClassName="gap-3 p-6"
      data={members ?? []}
      keyExtractor={(member) => member.student_id}
      renderItem={({ item }) => {
        const stat = stats.get(item.student_id);
        const pct = stat && stat.total > 0 ? Math.round((stat.mastered / stat.total) * 100) : 0;
        return (
          <View className="flex-row items-center justify-between rounded-xl border border-gray-200 p-4">
            <Text className="text-base">{item.name}</Text>
            <Text className="text-gray-500">{pct}% mastered</Text>
          </View>
        );
      }}
    />
  );
}
