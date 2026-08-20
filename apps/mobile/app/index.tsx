import { Redirect } from 'expo-router';
import { useSessionStore } from '../src/store/useSessionStore';

export default function Index() {
  const { userId, role } = useSessionStore();

  if (!userId) return <Redirect href="/sign-in" />;
  if (role === 'teacher') return <Redirect href="/(teacher)/rooms" />;
  return <Redirect href="/(student)/rooms" />;
}
