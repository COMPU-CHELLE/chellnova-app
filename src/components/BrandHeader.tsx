import { Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth';
import { colors, styles } from '../ui';

export function BrandHeader({ centered = false, onSignOut }: { centered?: boolean; onSignOut?: () => void }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  return (
    <View style={[styles.header, {
      paddingTop: Math.max(8, insets.top + 4),
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: centered ? 'center' : 'space-between',
    }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
        <Image source={require('../../assets/chellnova-symbol.png')} resizeMode="contain" style={{ width: 48, height: 42 }} />
        {centered ? (
          <View style={{ marginLeft: 8 }}>
            <Text style={{ color: colors.navy, fontWeight: '900', fontSize: 16, letterSpacing: 0.5 }}>CHELL<Text style={{ color: colors.blue }}>NOVA</Text></Text>
            <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '600', marginTop: 1 }}>by Compuchelle</Text>
          </View>
        ) : (
          <View style={{ marginLeft: 9, flexShrink: 1 }}>
            <Text numberOfLines={1} style={{ color: colors.navy, fontWeight: '900', fontSize: 15, letterSpacing: 0.4 }}>
              {session?.empresa?.codigo ?? 'CHELLNOVA'}
            </Text>
            {!!session?.empresa?.nombre && <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 10, fontWeight: '600', marginTop: 2 }}>{session.empresa.nombre}</Text>}
          </View>
        )}
      </View>
      {!centered && onSignOut && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Salir de la sesión"
          onPress={onSignOut}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#EFF6FF', borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7, marginLeft: 8 }}
        >
          <Text style={{ color: colors.blue, fontSize: 17, fontWeight: '800', lineHeight: 18 }}>↪</Text>
          <Text style={{ color: colors.blue, fontWeight: '800', fontSize: 10, letterSpacing: 0.8 }}>SALIR</Text>
        </Pressable>
      )}
    </View>
  );
}
