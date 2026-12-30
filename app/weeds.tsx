// 水槽の水草(画面設計書 7章)。見本の「標準」(docs/prototype/design/water-weeds.html)と同じ絵

const round = (n: number) => Math.round(n * 10) / 10;

// 根元を (0,0) にして上へ伸びる茎。at は、根元から先まで(0〜1)の位置を返す
function stem(height: number, bend: number) {
  const points = [
    [0, 0],
    [-bend, -height * 0.35],
    [bend, -height * 0.65],
    [-bend * 0.3, -height],
  ];
  const at = (t: number) =>
    [0, 1].map((i) =>
      round((1 - t) ** 3 * points[0][i] + 3 * (1 - t) ** 2 * t * points[1][i] + 3 * (1 - t) * t * t * points[2][i] + t ** 3 * points[3][i]),
    );
  const [, a, b, c] = points.map(([x, y]) => `${round(x)} ${round(y)}`);
  return { d: `M0 0C${a} ${b} ${c}`, at };
}

const line = (d: string, color: string, width: number, key?: number) => (
  <path key={key} d={d} stroke={color} strokeWidth={width} fill="none" strokeLinecap="round" />
);
const steps = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

// k は葉の大きさ。低い水槽では小さくする
type Plant = (height: number, color: string, k: number) => React.ReactNode;

// 葉を左右に付けた茎
const leafy: Plant = (height, color, k) => {
  const { d, at } = stem(height, 12);
  const count = Math.floor(height / (13 * k));
  return (
    <>
      {line(d, color, 4 * k)}
      {steps(count).map((i) => {
        const [x, y] = at(i / (count + 1));
        const side = i % 2 ? 1 : -1;
        return <path key={i} transform={`translate(${x} ${y}) rotate(${side * -35}) scale(${side * k} ${k})`} d="M0 0C5-7 15-7 20 0C15 6 5 6 0 0Z" fill={color} />;
      })}
    </>
  );
};

// 丸い葉
const roundLeaf: Plant = (height, color, k) => {
  const { d, at } = stem(height, 9);
  const count = Math.floor(height / (14 * k));
  return (
    <>
      {line(d, color, 2.5 * k)}
      {steps(count).map((i) => {
        const [x, y] = at(i / count);
        return <circle key={i} cx={round(x + (i % 2 ? 7 : -7) * k)} cy={y} r={round((i === count ? 5 : 7) * k)} fill={color} />;
      })}
    </>
  );
};

// 羽のような葉
const feather: Plant = (height, color, k) => {
  const { d, at } = stem(height, 10);
  const count = Math.floor(height / (7 * k));
  return (
    <>
      {line(d, color, 3 * k)}
      {steps(count).map((i) => {
        const [x, y] = at(i / (count + 1));
        const length = round((14 - (8 * i) / count) * k);
        return line(`M${x} ${y}q${length} 0 ${length} ${-length}M${x} ${y}q${-length} 0 ${-length} ${-length}`, color, 1.8 * k, i);
      })}
    </>
  );
};

// 手前の草。height は 220px の水槽での高さ。中央は魚と小物が見えるように空ける
const FRONT = [
  { x: 48, height: 112, plant: leafy, color: "#2f9c7a" },
  { x: 96, height: 62, plant: roundLeaf, color: "#5aa65a" },
  { x: 790, height: 125, plant: leafy, color: "#1f7a66" },
  { x: 846, height: 80, plant: feather, color: "#2f9c7a" },
  { x: 24, height: 76, plant: feather, color: "#1f7a66" },
  { x: 122, height: 40, plant: leafy, color: "#3fb58c" },
  { x: 752, height: 58, plant: roundLeaf, color: "#5aa65a" },
  { x: 878, height: 104, plant: leafy, color: "#3fb58c" },
];
// 奥の細長い草の位置
const BACK = [14, 36, 82, 115, 764, 808, 862];

// tankHeight は水槽の高さ。根元は y=200 にそろえる
export function Weeds({ tankHeight }: { tankHeight: number }) {
  const grow = tankHeight / 220;
  const k = tankHeight < 150 ? 0.7 : 1;

  return (
    <>
      <g fill="#1c6b60" opacity=".55">
        {BACK.map((x, i) => {
          const height = round((70 + ((i * 37) % 60)) * grow);
          const lean = i % 2 ? 14 : -14;
          const middle = round(200 - height * 0.5);
          return <path key={x} d={`M${x - 5} 200Q${x + lean} ${middle} ${x - lean / 2} ${200 - height}Q${x + lean + 6} ${middle} ${x + 5} 200Z`} />;
        })}
      </g>
      {FRONT.map(({ x, height, plant, color }, i) => (
        // 外側で根元の位置に移し、内側を根元を支点に揺らす
        <g key={x} transform={`translate(${x} 200)`}>
          <g className="sway" style={{ animationDelay: `-${round((i * 1.7) % 7)}s` }}>
            {plant(round(height * grow), color, k)}
          </g>
        </g>
      ))}
    </>
  );
}
