import { Redirect } from 'expo-router';
import { useAuth } from '../auth';
export default function Index() { const { token } = useAuth(); return <Redirect href={token ? '/(protected)/(tabs)' : '/login'} />; }
