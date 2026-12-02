import React from 'react';

interface StatusBannerProps {
  message: string;
}

export function StatusBanner({ message }: StatusBannerProps) {
  if (!message) return null;
  return (
    <div
      className="card"
      style={{
        background: '#fff7ed',
        borderColor: '#fdba74',
        padding: 12,
      }}
    >
      {message}
    </div>
  );
}
