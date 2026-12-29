import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../auth';
import { FeedbackProvider } from '../feedback';
import { colors } from '../ui';

function NavigationGuard() {
  const { token, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (loading) return;
    const inApp = segments[0] === '(protected)';
    if (!token && inApp) router.replace('/login');
    else if (token && !inApp && segments[0] !== undefined && segments[0] !== 'login') router.replace('/(protected)/(tabs)');
    else if (token && segments[0] === 'login') router.replace('/(protected)/(tabs)');
  }, [token, loading, segments, router]);
  if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pale }}><ActivityIndicator color={colors.green} /></View>;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.pale } }}><Stack.Screen name="index" /><Stack.Screen name="login" /><Stack.Screen name="(protected)" /></Stack>;
}

export default function RootLayout() {
  return <SafeAreaProvider><FeedbackProvider><StatusBar style="dark" /><AuthProvider><NavigationGuard /></AuthProvider></FeedbackProvider></SafeAreaProvider>;
}
