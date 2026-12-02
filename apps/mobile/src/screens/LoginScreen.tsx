import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { UserRole } from '@businessfriend/shared';

export interface RiderSession {
  token: string;
  user: {
    id: string;
    name: string;
    role: UserRole;
    producerName: string;
    currencySymbol: string;
  };
}

interface LoginScreenProps {
  apiBase: string;
  onLogin: (session: RiderSession) => void;
}

export function LoginScreen({ apiBase, onLogin }: LoginScreenProps) {
  const [phone, setPhone] = useState('0771111111');
  const [pin, setPin] = useState('1111');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin }),
      });
      if (!res.ok) {
        setError('Invalid phone or PIN');
        return;
      }
      const data = (await res.json()) as RiderSession;
      onLogin(data);
    } catch {
      setError('Cannot reach server. Check your connection.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.brand}>BusinessFriend</Text>
      <Text style={styles.subtitle}>Staff App (Rider · Producer · Manager)</Text>

      <TextInput
        style={styles.input}
        placeholder="Phone Number"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
      />
      <TextInput
        style={styles.input}
        placeholder="4-Digit PIN"
        keyboardType="number-pad"
        secureTextEntry
        value={pin}
        onChangeText={setPin}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <TouchableOpacity style={styles.button} onPress={handleSubmit} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Signing In...' : 'Sign In'}</Text>
      </TouchableOpacity>
      <Text style={styles.serverUrl}>Server: {apiBase}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#f8fafc' },
  brand: { fontSize: 28, fontWeight: '800', color: '#ea580c', textAlign: 'center' },
  subtitle: { fontSize: 15, color: '#64748b', textAlign: 'center', marginBottom: 28 },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    marginBottom: 12,
  },
  error: { color: '#dc2626', marginBottom: 12, textAlign: 'center' },
  button: {
    backgroundColor: '#ea580c',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  serverUrl: { color: '#94a3b8', fontSize: 12, textAlign: 'center', marginTop: 16 },
});
