import React from 'react';

export type BadgeTone = 'green' | 'amber' | 'red' | 'blue' | 'purple' | 'gray';

const TONE_STYLES: Record<BadgeTone, { bg: string; color: string }> = {
  green: { bg: '#dcfce7', color: '#166534' },
  amber: { bg: '#fef3c7', color: '#92400e' },
  red: { bg: '#fee2e2', color: '#991b1b' },
  blue: { bg: '#e0f2fe', color: '#075985' },
  purple: { bg: '#ede9fe', color: '#5b21b6' },
  gray: { bg: '#f1f5f9', color: '#334155' },
};

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

export function Badge({ label, tone = 'gray' }: BadgeProps) {
  const palette = TONE_STYLES[tone];
  return (
    <span
      style={{
        padding: '3px 9px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 700,
        background: palette.bg,
        color: palette.color,
      }}
    >
      {label}
    </span>
  );
}
