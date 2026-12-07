import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import type {OverlayProps} from '../config';
import {easeIn, easeInOut, easeOut, prog, sampleKeyframes, useT} from '../anim';
import {useLayout} from '../layout';
import {LABEL_FONT} from '../fonts';

export const Callout: React.FC<OverlayProps> = ({config: cfg}) => {
  const {t} = useT();
  const L = useLayout(cfg);
  const {w, u, safeX, barH, h, key} = L;
  const {colors, text, timing} = cfg;
  const tIn = timing.callout.in;
  const tOut = timing.callout.out;
  if (t < tIn - 0.01 || t > tOut + 0.01) return null;

  const a = sampleKeyframes(cfg.anchors[key], t);
  const ax = a.x * w;
  const ay = a.y * h;

  // in: marker -> leader line -> tag unfolds. out: tag folds, line retracts, marker closes.
  const marker = prog(t, tIn, 0.35, easeOut) * (1 - prog(t, tOut - 0.2, 0.2, easeIn));
  const line = prog(t, tIn + 0.1, 0.45, easeInOut) * (1 - prog(t, tOut - 0.4, 0.3, easeInOut));
  const tag = prog(t, tIn + 0.3, 0.55, easeOut) * (1 - prog(t, tOut - 0.55, 0.3, easeIn));

  const H = 172 * u;
  const W = 430 * u + H;
  const gapX = 120 * u;
  const gapY = 100 * u;
  const toLeft = ax > w * 0.6 || (L.portrait && ax > w * 0.5);
  let tx = toLeft ? ax - gapX - W : ax + gapX;
  let ty = ay - gapY - H;
  tx = Math.max(safeX, Math.min(w - safeX - W, tx));
  ty = Math.max(barH + h * 0.03, Math.min(h - barH - H - h * 0.05, ty));
  // attach to the bottom corner of the tag nearest the anchor
  const attachX = tx + W / 2 > ax ? tx : tx + W;
  const attachY = ty + H;

  // leader starts at the marker ring edge
  const R = 24 * u;
  const dx = attachX - ax;
  const dy = attachY - ay;
  const len = Math.hypot(dx, dy) || 1;
  const sx = ax + (dx / len) * R;
  const sy = ay + (dy / len) * R;
  const ex = sx + (attachX - sx) * line;
  const ey = sy + (attachY - sy) * line;
  const fromLeftEdge = attachX === tx;
  // tag reveals outward from the side the leader attaches to
  const clip = fromLeftEdge ? `inset(0 ${(1 - tag) * 100}% 0 0)` : `inset(0 0 0 ${(1 - tag) * 100}%)`;
  const pulse = ((t - tIn) % 1.2) / 1.2;

  return (
    <AbsoluteFill>
      <svg width={w} height={h} style={{position: 'absolute', left: 0, top: 0}}>
        {/* soft pulse ring (semi-transparent, no blur) */}
        <circle
          cx={ax}
          cy={ay}
          r={R * (1 + pulse * 0.9)}
          fill="none"
          stroke={colors.accent}
          strokeWidth={2 * u}
          opacity={marker * (1 - pulse) * 0.55}
        />
        <circle cx={ax} cy={ay} r={R * marker} fill="rgba(8,12,28,0.28)" stroke={colors.accent} strokeWidth={3.5 * u} />
        <circle cx={ax} cy={ay} r={5 * u * marker} fill={colors.ink} />
        {line > 0.001 && (
          <>
            <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="rgba(8,12,28,0.55)" strokeWidth={6 * u} />
            <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={colors.ink} strokeWidth={2.5 * u} />
          </>
        )}
      </svg>
      <div
        style={{
          position: 'absolute',
          left: tx,
          top: ty,
          width: W,
          height: H,
          clipPath: clip,
          background: colors.panel,
          display: 'flex',
        }}
      >
        <div style={{width: 10 * u, background: colors.accent}} />
        <div style={{width: H - 28 * u, height: H - 28 * u, margin: `${14 * u}px 0 ${14 * u}px ${18 * u}px`, borderRadius: '50%', border: `${4 * u}px solid ${colors.accent}`, boxSizing: 'content-box', flex: 'none', overflow: 'hidden', background: '#bfe3ff'}}>
          <Img src={staticFile('headshot_circle.png')} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
        </div>
        <div style={{padding: `${14 * u}px ${28 * u}px`, display: 'flex', flexDirection: 'column', justifyContent: 'center'}}>
          <div
            style={{
              fontFamily: LABEL_FONT,
              fontWeight: 800,
              fontSize: 108 * u,
              lineHeight: 0.98,
              letterSpacing: '0.01em',
              color: colors.ink,
              transform: `translateY(${(1 - tag) * 14 * u}px)`,
            }}
          >
            {text.athlete}
            {text.number && (
              <span
                style={{
                  fontSize: 44 * u,
                  letterSpacing: '0.04em',
                  color: colors.accent,
                  marginLeft: 18 * u,
                  verticalAlign: '0.28em',
                }}
              >
                #{text.number}
              </span>
            )}
          </div>
          <div
            style={{
              fontFamily: LABEL_FONT,
              fontWeight: 600,
              fontSize: 32 * u,
              letterSpacing: '0.22em',
              lineHeight: 1,
              color: colors.accent,
              marginTop: 6 * u,
            }}
          >
            {text.team}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
