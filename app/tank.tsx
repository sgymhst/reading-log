"use client";

// 画面の上の水槽(画面設計書 7章)。絵は仮のもの。育ち方と汚れ方は後で作る
import { usePathname } from "next/navigation";

const WIDTH = 904;

function Fish({ x, y, size, color, flip, className }: { x: number; y: number; size: number; color: string; flip?: boolean; className: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -size : size} ${size})`}>
      <g className={className}>
        <path d="M-16 0C-9-10 8-10 17 0C8 10-9 10-16 0Z" fill={color} />
        <path d="M-14 0L-27-9L-24 0L-27 9Z" fill={color} />
        <circle cx="9" cy="-2" r="1.8" fill="#0b1d2a" />
      </g>
    </g>
  );
}

const weed = (x: number, height: number, color: string) => (
  <path
    d={`M${x} 200C${x - 14} ${200 - height * 0.35} ${x + 14} ${200 - height * 0.65} ${x - 4} ${200 - height}`}
    stroke={color}
    strokeWidth="7"
    fill="none"
    strokeLinecap="round"
  />
);

export function Tank() {
  // 一覧だけ大きくする。下の端をそろえ、上の端で高さを変える
  const height = usePathname() === "/" ? 220 : 110;
  const top = 220 - height;
  const at = (ratio: number) => top + height * ratio;
  const grow = height / 220;
  const small = height < 150;

  return (
    // 飾りなので、読み上げの対象にしない
    <div className="tank" style={{ height }} aria-hidden="true">
      <svg viewBox={`0 ${top} ${WIDTH} ${height}`} preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d6f8f" />
            <stop offset="1" stopColor="#0a2a45" />
          </linearGradient>
        </defs>
        <rect y={top} width={WIDTH} height={height} fill="url(#water)" />
        <path d={`M181 ${top}L289 ${top}L199 220L36 220Z`} fill="#fff" opacity=".1" />
        <path d={`M524 ${top}L597 ${top}L560 220L434 220Z`} fill="#fff" opacity=".07" />
        {weed(63, 110 * grow, "#2f9c7a")}
        {weed(99, 70 * grow, "#1f7a66")}
        {weed(777, 130 * grow, "#1f7a66")}
        {weed(823, 85 * grow, "#2f9c7a")}
        <path d="M0 196Q226 180 452 194T904 190V220H0Z" fill="#6b6450" />
        <ellipse cx="651" cy="194" rx="26" ry="13" fill="#46525c" />
        <ellipse cx="687" cy="198" rx="16" ry="9" fill="#46525c" opacity=".8" />
        <Fish x={298} y={at(0.3)} size={small ? 0.9 : 1.3} color="#ffb26b" className="swim" />
        <Fish x={542} y={at(0.55)} size={small ? 0.8 : 1} color="#8fe3ff" flip className="swim slow" />
        <Fish x={425} y={at(0.68)} size={0.7} color="#ffb26b" className="swim late" />
        <g fill="#fff" opacity=".45">
          <circle className="bubble" cx="723" cy="170" r="4" />
          <circle className="bubble late" cx="741" cy="185" r="2.5" />
        </g>
      </svg>
    </div>
  );
}
