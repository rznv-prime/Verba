import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import type { JoinRoomResult } from '@verba/shared-types';
import { supabase } from '../../src/lib/supabase';

export default function JoinRoom() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const [message, setMessage] = useState('Joining room…');

  useEffect(() => {
    let cancelled = false;

    supabase.rpc('join_room', { p_invite_code: code }).then(({ data, error }) => {
      if (cancelled) return;

      if (error) {
        setMessage(error.message);
        return;
      }

      const result = data as JoinRoomResult;
      if (result.status === 'not_found') {
        setMessage('Invite code not found.');
        return;
      }

      router.replace('/(student)/rooms');
    });

    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <View className="flex-1 items-center justify-center bg-white p-6">
      <Text>{message}</Text>
    </View>
  );
}
