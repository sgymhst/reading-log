// 読書の記録から水槽の状態を決める(画面設計書 7章)

// 読了がこの冊数になると、小物が1つ増える。fish があれば、魚の色も増える
const STAGES = [
  { done: 3, item: "stone" },
  { done: 5, item: "shell", fish: "blue" },
  { done: 10, item: "coral", fish: "pink" },
  { done: 15, item: "chest", fish: "yellow" },
  { done: 20, item: "ship" },
  { done: 30, item: "palace" },
] as const;

// 最後に登録・更新してから、この日数がたつと汚れが1段階進む
const CLOUDY_DAYS = 14;
const MOSSY_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

type Stage = (typeof STAGES)[number];
export type TankItem = Stage["item"];
export type FishColor = "orange" | Extract<Stage, { fish: string }>["fish"];
// 0: きれい、1: にごる、2: 苔も出る
export type Dirt = 0 | 1 | 2;
export type TankState = { fish: FishColor[]; items: TankItem[]; dirt: Dirt };

export function tankState(books: readonly { status: string; updated_at: string }[], now: Date): TankState {
  const done = books.filter((book) => book.status === "done").length;
  const reached = STAGES.filter((stage) => done >= stage.done);
  // 記録が無ければ、汚れない
  const latest = Math.max(...books.map((book) => Date.parse(book.updated_at)));
  const days = books.length === 0 ? 0 : Math.floor((now.getTime() - latest) / DAY);

  return {
    fish: ["orange", ...reached.flatMap((stage) => ("fish" in stage ? [stage.fish] : []))],
    items: reached.map((stage) => stage.item),
    dirt: days >= MOSSY_DAYS ? 2 : days >= CLOUDY_DAYS ? 1 : 0,
  };
}
