export type Bar = {
  open?: number;
  high?: number;
  low?: number;
  volume?: number;
};
export type Identity = {
  symbol: string;
  sector?: string;
  membership?: string;
  exchange?: string;
};
export type Market = {
  label: string;
  symbols: string[];
  dates: string[];
  prices: number[][];
  bars?: Record<string, (Bar | null)[]>;
  closed?: boolean[][];
  monthly?: boolean;
  normalized?: string[];
  balancedPair?: [string, string];
  income?: Record<string, number[]>;
  daily?: boolean;
  exits?: ({ date: string; amount: number } | null)[];
  identities?: Record<string, (Identity | null)[]>;
  version?: string;
};
export const strategies = [
  "Buy and Hold",
  "Traditional 60/40",
  "Moving Average Trend",
  "Momentum Rotation",
  "Inverse Volatility",
  "User-Defined Allocation",
] as const;
export type Policy = "Proportional" | "Priority" | "Manual" | "Cash only";
export type Flow = {
  date: string;
  amount: number;
  repeat: "Once" | "Weekly" | "Monthly" | "Yearly";
  until: string;
  policy: Policy;
  order: number[];
};
export type Plan = {
  strategy: string;
  weights: number[];
  lookback: number;
  frequency: string;
  rule?: string;
  otherwise?: string;
};
export type Change = {
  at: number;
  plan?: Plan;
  order?: number[];
  trade?: { asset: number; amount: number };
  flows?: Flow[];
  afterClose?: boolean;
  cancel?: boolean;
  cover?: number[];
  note?: string;
};
export type Branch = {
  name: string;
  parent: number;
  split: number;
  changes: Change[];
};
export type Run = {
  v: 2;
  id: string;
  mode: "Sandbox" | "Hardcore" | "Personal";
  key: string;
  title: string;
  start: number;
  clock: number;
  capital: number;
  bps: number;
  rate: number;
  branches: Branch[];
  active: number;
  against?: number;
  finished?: string;
  source?: Source;
  version: string;
  score?: number;
};
export type Source = {
  kind: "archive" | "csv" | "demo";
  symbols: string[];
  from: string;
  to: string;
  calendar?: string;
  dailySymbols?: string[];
  adjusted?: boolean;
  splitAware?: boolean;
  currency?: string;
  usdPerUnit?: number;
  columns?: string[];
  scenario?: string;
};
export type Fill = {
  date: string;
  signal: string;
  asset: string;
  amount: number;
  fee: number;
  reason: string;
};
export type Point = {
  value: number;
  cash: number;
  held: number[];
  fees: number;
  net: number;
  interest: number;
  distributions: number;
  performance: number;
  draw: number;
  profit: number;
  realized: number;
  open: number;
  pnl: number[];
  flow: number;
  deposits: number;
  withdrawals: number;
  returns: number;
  pending: string;
  owed: number;
  manual: boolean;
  notice: string;
  plan: Plan;
  flows: Flow[];
};
export type Result = { points: Point[]; fills: Fill[] };
export const total = (a: number[]) => a.reduce((s, v) => s + v, 0);
export const avg = (a: number[]) => total(a) / a.length;
export const sd = (a: number[]) => {
  const m = avg(a);
  return Math.sqrt(total(a.map((v) => (v - m) ** 2)) / (a.length - 1));
};
export const clamp = (n: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, n));
export const money = (v: number, d = 0) =>
  Number.isFinite(v)
    ? v.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      })
    : "—";
export const pct = (v: number) =>
  Number.isFinite(v) ? (v * 100).toFixed(2) + "%" : "—";
export const dateText = (s: string, year = true) =>
  new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
export function weights(m: Market, i = 0) {
  return m.symbols.map((_, j) => +(i === j));
}
export function basePlan(m: Market): Plan {
  const [stock, bond] = m.balancedPair ?? ["SPY", "AGG"];
  const balanced = m.symbols.includes(stock) && m.symbols.includes(bond);
  return {
    strategy: balanced ? "Traditional 60/40" : "Buy and Hold",
    weights: balanced
      ? m.symbols.map((s) => (s === stock ? 0.6 : s === bond ? 0.4 : 0))
      : weights(m),
    lookback: 50,
    frequency: balanced ? "Monthly" : "None",
  };
}
export const modes = [
  "Parallel Timelines",
  "Market Analysis",
  "Risk Laboratory",
  "Portfolio Anatomy",
  "Investment Performance",
  "Historical Events",
];
export function makeRun(
  m: Market,
  mode: Run["mode"],
  key: string,
  title: string,
  clock: number,
  capital: number,
  bps: number,
  source?: Source,
): Run {
  return {
    v: 2,
    id: crypto.randomUUID(),
    mode,
    key,
    title,
    clock,
    start: 0,
    capital,
    bps,
    rate: 0,
    source,
    version: m.version || "demo-1",
    active: 0,
    branches: [
      {
        name:
          basePlan(m).strategy === "Traditional 60/40" ? "60/40" : m.symbols[0],
        parent: -1,
        split: 0,
        changes: [],
      },
    ],
  };
}
export function edit(r: Run, a: Change, fork = false, name = "") {
  if (
    r.finished ||
    a.at > r.clock ||
    a.at < 0 ||
    (r.mode === "Hardcore" && (fork || a.at !== r.clock))
  )
    throw Error("This decision is locked.");
  const branches = r.branches.slice(),
    p = branches[r.active];
  if (fork && branches.length >= 12) throw Error("Up to twelve paths per run.");
  const active = fork ? branches.length : r.active;
  branches[active] = {
    name: name.trim() || (fork ? "Path " + (active + 1) : p.name),
    split: fork ? a.at : p.split,
    parent: fork ? r.active : p.parent,
    changes: [...p.changes.filter((x) => x.at <= a.at), a],
  };
  return { ...r, active, branches, against: fork ? r.active : r.against };
}
export function score(points: Point[], benchmark: Point[], days = 252) {
  const rs = points.slice(1).map((p) => p.returns),
    ret = points.at(-1)!.performance - 1,
    dd = Math.min(...points.map((p) => p.draw)),
    sharpe = sd(rs) > 0 ? (avg(rs) / sd(rs)) * Math.sqrt(days) : NaN;
  const excess = ret - (benchmark.at(-1)!.performance - 1);
  const factors = [
    clamp(ret + 1),
    clamp(1 + dd / 0.6),
    isFinite(sharpe) ? clamp((sharpe + 1) / 3) : 0.5,
    clamp(0.5 + excess / 0.4),
  ];
  return {
    ret,
    dd,
    sharpe,
    excess,
    vol: sd(rs) * Math.sqrt(days),
    factors,
    score: total(factors.map((v, i) => v * (i < 2 ? 35 : 15))),
  };
}
