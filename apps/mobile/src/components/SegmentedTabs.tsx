import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export interface TabOption<T extends string> {
  key: T;
  label: string;
}

interface SegmentedTabsProps<T extends string> {
  options: TabOption<T>[];
  activeKey: T;
  onChange: (key: T) => void;
}

/**
 * Reusable segmented tab bar for mobile screens.
 */
export function SegmentedTabs<T extends string>({
  options,
  activeKey,
  onChange,
}: SegmentedTabsProps<T>) {
  return (
    <View style={styles.row}>
      {options.map((opt) => {
        const active = opt.key === activeKey;
        return (
          <TouchableOpacity
            key={opt.key}
            style={[styles.tab, active && styles.tabActive]}
            onPress={() => onChange(opt.key)}
          >
            <Text style={active ? styles.textActive : styles.text}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
  },
  tabActive: { backgroundColor: '#0f172a' },
  text: { color: '#334155', fontWeight: '600', fontSize: 13 },
  textActive: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
