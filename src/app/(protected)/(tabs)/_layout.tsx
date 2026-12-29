import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../../ui';

const destinations = [
  { name: 'index', title: 'Inicio', mark: 'IN' },
  { name: 'clientes', title: 'Clientes', mark: 'CL' },
  { name: 'productos', title: 'Productos', mark: 'PR' },
  { name: 'cotizaciones', title: 'Cotizaciones', mark: 'CO' },
  { name: 'facturas', title: 'Facturas', mark: 'FA' },
];

export default function AppLayout() {
  const insets = useSafeAreaInsets();
  return <Tabs screenOptions={{
    headerShown: false,
    tabBarStyle: { backgroundColor: colors.navy, borderTopColor: '#1D2A49', height: 68 + insets.bottom, paddingTop: 7, paddingBottom: Math.max(7, insets.bottom) },
    tabBarActiveTintColor: colors.white,
    tabBarInactiveTintColor: '#A7B2C9',
    tabBarLabelStyle: { fontSize: 9, fontWeight: '700', marginTop: 1 },
  }}>
    {destinations.map(tab => <Tabs.Screen key={tab.name} name={tab.name} options={{
      title: tab.title,
      tabBarIcon: ({ focused }) => <View style={{ width: 28, height: 25, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.blue : 'transparent', borderBottomWidth: focused ? 2 : 0, borderBottomColor: colors.orange }}><Text style={{ color: focused ? colors.white : '#A7B2C9', fontSize: 9, fontWeight: '900' }}>{tab.mark}</Text></View>,
    }} />)}
  </Tabs>;
}
