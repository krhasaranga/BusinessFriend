import React from 'react';

interface PageHeaderProps {
  title: string;
  right?: React.ReactNode;
}

export function PageHeader({ title, right }: PageHeaderProps) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
        gap: 12,
        flexWrap: 'wrap',
      }}
    >
      <h1 style={{ margin: 0, fontSize: 22 }}>{title}</h1>
      {right ? <div>{right}</div> : null}
    </div>
  );
}
