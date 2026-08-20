import { FlatList, Pressable, Text, View } from 'react-native';
import { Link } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { useSessionStore } from '../../../src/store/useSessionStore';
import { useTeacherRooms } from '../../../src/hooks/useTeacherRooms';

export default function TeacherRooms() {
  const userId = useSessionStore((s) => s.userId);
  const { data: rooms, isLoading } = useTeacherRooms(userId);

  if (isLoading) return <Text className="p-6">Loading…</Text>;

  return (
    <FlatList
      className="flex-1 bg-white"
      contentContainerClassName="gap-4 p-6"
      data={rooms ?? []}
      keyExtractor={(room) => room.id}
      renderItem={({ item: room }) => (
        <Link href={`/(teacher)/rooms/${room.id}`} asChild>
          <Pressable className="flex-row items-center justify-between rounded-xl border border-gray-200 p-4">
            <View>
              <Text className="text-lg font-medium">{room.name}</Text>
              <Text className="text-gray-500">verba://join/{room.invite_code}</Text>
            </View>
            <QRCode value={`verba://join/${room.invite_code}`} size={64} />
          </Pressable>
        </Link>
      )}
    />
  );
}
