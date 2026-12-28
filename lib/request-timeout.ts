// API の呼び出しを打ち切るまでの時間。返事が無いと、ボタンが押せないままになる。
// 打ち切ると fetch が失敗するので、各画面の失敗の扱いがそのまま働く
export const requestTimeout = () => AbortSignal.timeout(10_000);
