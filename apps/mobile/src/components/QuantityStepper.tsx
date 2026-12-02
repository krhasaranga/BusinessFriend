import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface QuantityStepperProps {
  label?: string;
  value: number;
  onChange: (nextValue: number) => void;
  inputMinWidth?: number;
}

/**
 * Reusable numeric stepper with +/- buttons and direct number-pad input.
 */
export function QuantityStepper({
  label,
  value,
  onChange,
  inputMinWidth = 38,
}: QuantityStepperProps) {
  function handleTextChange(raw: string) {
    const parsed = parseInt(raw.replace(/[^0-9]/g, ''), 10);
    onChange(Number.isNaN(parsed) ? 0 : Math.max(0, parsed));
  }

  return (
    <View style={styles.group}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.btn}
          onPress={() => onChange(Math.max(0, value - 1))}
        >
          <Text style={styles.btnText}>-</Text>
        </TouchableOpacity>
        <TextInput
          style={[styles.input, { minWidth: inputMinWidth }]}
          keyboardType="number-pad"
          value={String(value)}
          onChangeText={handleTextChange}
          selectTextOnFocus
        />
        <TouchableOpacity
          style={styles.btn}
          onPress={() => onChange(Math.max(0, value + 1))}
        >
          <Text style={styles.btnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { alignItems: 'center' },
  label: { fontSize: 11, color: '#64748b', marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  btn: {
    backgroundColor: '#e2e8f0',
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 18, fontWeight: '700' },
  input: {
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 4,
    backgroundColor: '#f8fafc',
  },
});
