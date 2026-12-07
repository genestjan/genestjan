import React from 'react';

/** Renders text with each "•" in the accent colour and breathing room around it. */
export const Bullets: React.FC<{text: string; accent: string}> = ({text, accent}) => {
  const parts = text.split('•').map((p) => p.trim());
  return (
    <>
      {parts.map((p, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span style={{color: accent, margin: '0 0.55em'}}>•</span>}
          {p}
        </React.Fragment>
      ))}
    </>
  );
};
