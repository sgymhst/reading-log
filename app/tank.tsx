"use client";

// 画面の上の水槽(画面設計書 7章)。読書の記録で育ち、間が空くと汚れる。絵は仮のもの
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { requestTimeout } from "../lib/request-timeout";
import { type FishColor, type TankItem, type TankState, tankState } from "../lib/tank-state";
import { Weeds } from "./weeds";

const WIDTH = 904;

function Fish({ name, x, y, size, color, flip, className }: { name: FishColor; x: number; y: number; size: number; color: string; flip?: boolean; className: string }) {
  return (
    <g data-fish={name} transform={`translate(${x} ${y}) scale(${flip ? -size : size} ${size})`}>
      <g className={className}>
        <path d="M-16 0C-9-10 8-10 17 0C8 10-9 10-16 0Z" fill={color} />
        <path d="M-14 0L-27-9L-24 0L-27 9Z" fill={color} />
        <circle cx="9" cy="-2" r="1.8" fill="#0b1d2a" />
      </g>
    </g>
  );
}

// 色ごとの泳ぐ場所。y は水槽の高さに対する割合
const FISH = {
  orange: { x: 298, y: 0.3, size: 1.3, color: "#ffb26b", className: "swim" },
  blue: { x: 542, y: 0.35, size: 1, color: "#8fe3ff", flip: true, className: "swim slow" },
  pink: { x: 425, y: 0.45, size: 0.8, color: "#ff9ec4", className: "swim late" },
  yellow: { x: 660, y: 0.28, size: 0.9, color: "#ffe066", flip: true, className: "swim slow late" },
};

// 小物は底に置く。低い水槽(110px)でも収まる高さにする
const ITEMS: Record<TankItem, React.ReactNode> = {
  stone: (
    <>
      <ellipse cx="651" cy="194" rx="26" ry="13" fill="#76858f" />
      <ellipse cx="687" cy="198" rx="16" ry="9" fill="#5f6e79" />
    </>
  ),
  shell: (
    <g transform="translate(352 202)">
      <path d="M-20 0C-22-30 22-30 20 0Z" fill="#f3d9c4" />
      <path d="M0 0V-22M0 0L-13-18M0 0L13-18" stroke="#b98d76" strokeWidth="2" />
    </g>
  ),
  coral: (
    <path
      transform="translate(566 204)"
      d="M0 0V-44M0-16L-18-32V-46M0-26L17-40V-52M-18-32L-28-40M17-40L28-44"
      stroke="#ff7f6e"
      strokeWidth="6"
      strokeLinecap="round"
      fill="none"
    />
  ),
  chest: (
    <g transform="translate(428 204)">
      <rect x="-24" y="-20" width="48" height="20" fill="#8a5a2b" />
      <path d="M-24-20C-24-40 24-40 24-20Z" fill="#a66f37" />
      <path d="M-24-20H24M-12-34V0M12-34V0" stroke="#e8c15a" strokeWidth="3" fill="none" />
      <rect x="-5" y="-23" width="10" height="9" fill="#e8c15a" />
    </g>
  ),
  // 竜宮城。ほかの小物と魚の後ろに描く。低い水槽では小さくして、屋根が切れないようにする
  palace: (
    <>
      <path d="M-50 0V-8H50V0Z" fill="#d8cfc0" />
      <path d="M-36-8V-38H36V-8Z" fill="#f1e3cf" />
      <path d="M-32-8V-38M-13-8V-38M13-8V-38M32-8V-38" stroke="#d9483b" strokeWidth="5" />
      <path d="M-8-8V-22Q0-32 8-22V-8Z" fill="#14222e" />
      <path d="M-56-36Q-40-40-32-52H32Q40-40 56-36Z" fill="#2f8f7d" />
      <path d="M-20-52V-66H20V-52Z" fill="#f1e3cf" />
      <path d="M-17-52V-66M0-52V-66M17-52V-66" stroke="#d9483b" strokeWidth="4" />
      <path d="M-40-64Q-26-68-18-80H18Q26-68 40-64Z" fill="#2f8f7d" />
      <path d="M-18-80H18M-56-36H56M-40-64H40" stroke="#e8c15a" strokeWidth="2.5" />
      <circle cy="-86" r="5" fill="#e8c15a" />
    </>
  ),
  ship: (
    <g transform="translate(205 206) rotate(-8)">
      <path d="M-62-30H66L44 0H-40Z" fill="#5b4636" />
      <path d="M-4-30V-78M28-30V-60" stroke="#5b4636" strokeWidth="5" />
      <path d="M-2-74L22-52L-2-46Z" fill="#c9c2b0" />
      <g fill="#14222e">
        <circle cx="-26" cy="-17" r="5" />
        <circle cx="0" cy="-17" r="5" />
        <circle cx="26" cy="-17" r="5" />
      </g>
    </g>
  ),
};

// 気泡。底の3か所から列になって上る。delay は上り始めをずらす秒数
const BUBBLES = [
  { x: 176, y: 196, r: 3.5, delay: 0 },
  { x: 182, y: 176, r: 2, delay: 2.3 },
  { x: 172, y: 154, r: 2.5, delay: 4.6 },
  { x: 394, y: 192, r: 2.5, delay: 1.2 },
  { x: 388, y: 170, r: 1.8, delay: 3.5 },
  { x: 397, y: 146, r: 3, delay: 5.8 },
  { x: 723, y: 190, r: 4, delay: 0.6 },
  { x: 738, y: 172, r: 2.5, delay: 2 },
  { x: 718, y: 152, r: 2, delay: 3.9 },
  { x: 731, y: 132, r: 3, delay: 5.3 },
];

// 記録を読み込めるまでと、読み込めないときの水槽
const INITIAL = tankState([], new Date(0));

async function fetchTank(): Promise<TankState> {
  const response = await fetch("/api/books", { cache: "no-store", signal: requestTimeout() });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const body = await response.json();
  if (!Array.isArray(body?.books)) throw new Error("unexpected body");
  return tankState(body.books, new Date());
}

// 登録、編集、削除の後は必ず画面が移るので、移るたびに読み直す
function useTank(pathname: string) {
  const [state, setState] = useState(INITIAL);
  useEffect(() => {
    // 画面を移った後に届いた古い返事は使わない
    let stale = false;
    fetchTank().then(
      (next) => !stale && setState(next),
      // 水槽は飾りなので、失敗は知らせない
      () => !stale && setState(INITIAL),
    );
    return () => {
      stale = true;
    };
  }, [pathname]);
  return state;
}

export function Tank() {
  // 一覧だけ大きくする。下の端をそろえ、上の端で高さを変える
  const pathname = usePathname();
  const { fish, items, dirt } = useTank(pathname);
  const height = pathname === "/" ? 220 : 110;
  const top = 220 - height;
  const at = (ratio: number) => top + height * ratio;
  const small = height < 150;

  return (
    // 飾りなので、読み上げの対象にしない
    <div className="tank" style={{ height }} data-dirt={dirt} aria-hidden="true">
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
        <Weeds tankHeight={height} />
        <path d="M0 196Q226 180 452 194T904 190V220H0Z" fill="#6b6450" />
        {/* 大きい竜宮城を先に描いて、ほかの小物の後ろにする */}
        {[...items].sort((a, b) => Number(b === "palace") - Number(a === "palace")).map((item) => (
          <g key={item} data-item={item} transform={item === "palace" ? `translate(508 200) scale(${small ? 0.85 : 1})` : undefined}>
            {ITEMS[item]}
          </g>
        ))}
        {fish.map((name) => {
          const { y, size, ...look } = FISH[name];
          return <Fish key={name} name={name} {...look} y={at(y)} size={small ? size * 0.75 : size} />;
        })}
        <g fill="#fff" opacity=".55">
          {BUBBLES.map(({ x, y, r, delay }) => (
            <circle key={`${x}-${y}`} className="bubble" cx={x} cy={y} r={r} style={{ animationDelay: `-${delay}s` }} />
          ))}
        </g>
        {/* 汚れは一番手前に重ねる */}
        {dirt > 0 && <rect y={top} width={WIDTH} height={height} fill="#6f7a2a" opacity={dirt === 1 ? 0.35 : 0.5} />}
        {dirt === 2 && (
          <g fill="#4f7d24" opacity=".85">
            <path d={`M0 ${top}H60Q40 ${at(0.2)} 18 ${at(0.25)}T0 ${at(0.55)}Z`} />
            <path d={`M904 ${top}H830Q860 ${at(0.15)} 884 ${at(0.3)}T904 ${at(0.65)}Z`} />
            <path d="M0 220V192Q60 176 120 196T260 198T420 190T580 200T750 188T904 196V220Z" />
          </g>
        )}
      </svg>
    </div>
  );
}
