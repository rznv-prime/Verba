import { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { supabase } from '../src/lib/supabase';

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

type FormValues = z.infer<typeof schema>;

export default function SignIn() {
  const [authError, setAuthError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) setAuthError(error.message);
  };

  return (
    <View className="flex-1 justify-center gap-4 bg-white px-6">
      <Text className="text-2xl font-semibold">Sign in</Text>

      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <TextInput
            className="rounded-lg border border-gray-300 px-4 py-3"
            placeholder="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            onChangeText={field.onChange}
            value={field.value ?? ''}
          />
        )}
      />
      {errors.email && <Text className="text-red-600">{errors.email.message}</Text>}

      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <TextInput
            className="rounded-lg border border-gray-300 px-4 py-3"
            placeholder="Password"
            secureTextEntry
            onChangeText={field.onChange}
            value={field.value ?? ''}
          />
        )}
      />
      {errors.password && <Text className="text-red-600">{errors.password.message}</Text>}

      {authError && <Text className="text-red-600">{authError}</Text>}

      <Pressable
        className="items-center rounded-lg bg-black py-3"
        disabled={isSubmitting}
        onPress={handleSubmit(onSubmit)}
      >
        <Text className="font-medium text-white">Sign in</Text>
      </Pressable>
    </View>
  );
}
