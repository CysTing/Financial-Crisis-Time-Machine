import { calculate } from "./engine.ts";
import type { Market, Run } from "./model.ts";
let market: Market;
self.onmessage = ({ data }: { data: { id: number; m?: Market; r: Run } }) => {
  try {
    if (data.m) market = data.m;
    self.postMessage({ id: data.id, ...calculate(market, data.r) });
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e) });
  }
};
