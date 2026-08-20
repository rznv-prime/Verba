import { FlatList, Pressable, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { useSessionStore } from '../../../src/store/useSessionStore';
import { useStudentRooms } from '../../../src/hooks/useStudentRooms';

export default function StudentRooms() {
  const userId = useSessionStore((s) => s.userId);
  const { data: rooms, isLoading } = useStudentRooms(userId);

  if (isLoading) return <Text className="p-6">Loading…</Text>;

  return (
    <View className="flex-1 bg-white">
      <FlatList
        contentContainerClassName="gap-3 p-6"
        data={rooms ?? []}
        keyExtractor={(room) => room.id}
        ListEmptyComponent={<Text className="text-gray-500">No rooms yet — scan an invite to join one.</Text>}
        renderItem={({ item: room }) => (
          <View className="rounded-xl border border-gray-200 p-4">
            <Text className="text-lg font-medium">{room.name}</Text>
          </View>
        )}
      />
      <Link href="/(student)/scan" asChild>
        <Pressable className="m-6 items-center rounded-lg bg-black py-3">
          <Text className="font-medium text-white">Scan invite QR</Text>
        </Pressable>
      </Link>
    </View>
  );
}
