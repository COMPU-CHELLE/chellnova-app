import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../auth';
import { API_BASE_URL, ApiError, Company, explainError } from '../api';
import { BrandHeader } from '../components/BrandHeader';
import { colors, styles } from '../ui';

export default function LoginScreen() {
  const router = useRouter(); const { signIn, notice } = useAuth();
  const [login, setLogin] = useState(''); const [password, setPassword] = useState('');
  const [companies, setCompanies] = useState<Company[]>([]); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(companyId?: number) {
    setBusy(true); setError('');
    try { await signIn(login, password, companyId); router.replace('/(protected)/(tabs)'); }
    catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.status === 409 && apiErr.body?.code === 'company_required') { setCompanies(apiErr.body.empresas ?? []); setError('Selecciona la empresa para continuar.'); }
      else setError(explainError(err));
    } finally { setBusy(false); }
  }
  return <View style={styles.safe}><BrandHeader centered />
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={[styles.content, { flexGrow: 1, justifyContent: 'center' }]} keyboardShouldPersistTaps="handled">
      <View style={styles.card}><Text style={styles.eyebrow}>ACCESO OPERATIVO</Text><Text style={styles.title}>Inicia sesión</Text><Text style={styles.muted}>Usa tu correo o código de usuario del ERP.</Text>
        <Text style={styles.label}>Usuario</Text><TextInput autoCapitalize="none" autoCorrect={false} value={login} onChangeText={setLogin} placeholder="Correo o código" placeholderTextColor="#8b9691" style={styles.input} />
        <Text style={styles.label}>Contraseña</Text><TextInput value={password} onChangeText={setPassword} placeholder="Contraseña" placeholderTextColor="#8b9691" secureTextEntry style={styles.input} onSubmitEditing={() => submit()} />
        {!!(error || notice) && <Text style={styles.error}>{error || notice}</Text>}
        {companies.length > 0 && <View><Text style={styles.label}>Empresa</Text>{companies.map(company => <Pressable key={company.id} onPress={() => submit(company.id)} style={[styles.buttonOutline, { marginTop: 7 }]}><Text style={{ color: colors.forest, fontWeight: '700' }}>{company.nombre} · {company.codigo}</Text></Pressable>)}</View>}
        <Pressable disabled={busy || !login.trim() || !password} onPress={() => submit()} style={[styles.button, (busy || !login.trim() || !password) && { opacity: 0.5 }]}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Ingresar</Text>}</Pressable>
        <Text style={styles.apiHint}>API: {API_BASE_URL}</Text>
      </View>
    </ScrollView></KeyboardAvoidingView>
  </View>;
}
