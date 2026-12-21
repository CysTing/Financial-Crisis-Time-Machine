import {
  basePlan,
  total,
  weights,
  type Market,
  type Run,
  type Branch,
  type Result,
  type Plan,
  type Change,
  type Flow,
  type Fill,
  type Point,
} from "./model.ts";
import { scheduled, signal, testRule, parseRule } from "./rules.ts";

function due(flow: Flow, date: string, previous: string) {
  const first = flow.date;
  if (date < first || flow.until < first) return 0;
  const limit = date < flow.until ? date : flow.until;
  if (limit <= previous) return 0;
  if (flow.repeat === "Weekly") {
    const count = (s: string) =>
      s < first
        ? 0
        : 1 + Math.floor((Date.parse(s) - Date.parse(first)) / 604800000);
    return count(limit) - count(previous);
  }
  if (first > previous) return 1;
  if (flow.repeat === "Once") return 0;

  const count = (s: string) => {
    const d = new Date(s),
      f = new Date(first);
    const y = d.getUTCFullYear(),
      m = flow.repeat === "Monthly" ? d.getUTCMonth() : f.getUTCMonth();
    const day = Math.min(
      f.getUTCDate(),
      new Date(Date.UTC(y, m + 1, 0)).getUTCDate(),
    );
    return (
      (flow.repeat === "Monthly" ? y * 12 + m : y) -
      Number(Date.UTC(y, m, day) > +d)
    );
  };
  return count(limit) - count(previous);
}
export function rebalance(
  old: number[],
  value: number,
  w: number[],
  rate: number,
) {
  if (
    w.length !== old.length ||
    w.some((x) => x < 0 || !Number.isFinite(x)) ||
    total(w) > 1.00000001
  )
    throw Error("Allocation exceeds available funds.");
  let low = 0,
    high = value;
  for (let k = 0; k < 60; k++) {
    const mid = (low + high) / 2;
    if (
      mid + rate * total(old.map((v, j) => Math.abs(v - mid * w[j]))) <=
      value
    )
      low = mid;
    else high = mid;
  }
  return old.map((v, j) => low * w[j] - v);
}
type Pending = {
  at: number;
  reason: string;
  target?: number[];
  trade?: Change["trade"];
};
export function replay(m: Market, r: Run, b: Branch): Result {
  const symbols = m.symbols,
    zero = () => symbols.map(() => 0),
    rate = r.bps / 10000;
  const points: Point[] = [],
    fills: Fill[] = [],
    units = zero(),
    basis = zero(),
    pnl = zero();
  let deposits = 0,
    withdrawals = 0;
  let cash = r.capital,
    net = cash,
    fees = 0,
    realized = 0,
    performance = 1,
    peak = 1,
    distributions = 0,
    interest = 0;
  let plan = basePlan(m),
    pending: Pending | undefined,
    flows: Flow[] = [],
    owed = 0,
    request: Flow | undefined,
    cover: number[] | undefined,
    coverAt = 0;
  const changes = new Map<number, Change[]>();
  for (const a of b.changes)
    changes.set(a.at, [...(changes.get(a.at) || []), a]);
  let rule: ReturnType<typeof parseRule> = [],
    otherwise: typeof rule = [];
  for (let i = 0; i <= r.clock; i++) {
    const date = m.dates[i],
      prev = m.dates[i - 1] || "0000-01-01",
      px = m.prices[i];
    const holds = () => units.map((u, j) => u * px[j]);
    const equity = () => cash + total(holds());
    const available = (j: number) => !m.closed?.[i][j];
    const allOpen = symbols.every((_, j) => available(j));
    const retired = (j: number) => !!m.exits?.[j] && m.exits[j]!.date <= date;
    let flow = 0,
      notice = "",
      manual = false;
    if (i > 0) {
      const earned =
        cash *
        ((1 + r.rate / 100) **
          ((Date.parse(date) - Date.parse(prev)) / 31557600000) -
          1);
      cash += earned;
      interest += earned;
      // Only units held before this close earn the day's published distribution.
      units.forEach((u, j) => {
        const income = u * (m.income?.[date]?.[j] ?? 0);
        cash += income;
        distributions += income;
        realized += income;
        pnl[j] += u * (px[j] - m.prices[i - 1][j]) + income;
      });
    }
    const fill = (j: number, amount: number, at: number, reason: string) => {
      if (Math.abs(amount) < 1e-9) return;
      const fee = Math.abs(amount) * rate;
      if (amount < 0) {
        const sold = basis[j] * Math.min(1, -amount / (units[j] * px[j]));
        realized += -amount - sold - fee;
        basis[j] -= sold;
      } else basis[j] += amount + fee;
      units[j] = Math.max(0, units[j] + amount / px[j]);
      cash -= amount + fee;
      fees += fee;
      fills.push({
        asset: symbols[j],
        date,
        signal: m.dates[at],
        amount,
        fee,
        reason,
      });
    };
    m.exits?.forEach((exit, j) => {
      if (exit?.date !== date || !units[j]) return;
      const paid = exit.amount * units[j];
      pnl[j] += paid - units[j] * px[j];
      cash += paid;
      realized += paid - basis[j];
      units[j] = basis[j] = 0;
      fills.push({
        asset: symbols[j],
        date,
        signal: date,
        amount: -paid,
        fee: 0,
        reason: "Cash settlement",
      });
      notice = symbols[j] + " settled";
    });
    const actions = changes.get(i) || [];
    // Older saves applied schedule edits before fills. Keep that convention for
    // unmarked edits. New instructions use the balance shown at the close.
    let closingSchedule: Flow[] | undefined;
    for (const a of actions) {
      if (!a.flows) continue;
      if (a.afterClose) closingSchedule = a.flows;
      else flows = a.flows;
    }
    let contributed = false;
    for (const f of flows) {
      const count = due(f, date, prev);
      if (!count) continue;
      if (f.amount > 0) {
        deposits += f.amount * count;
        cash += f.amount * count;
        flow += f.amount * count;
        contributed = true;
      } else {
        owed -= f.amount * count;
        if (!request) {
          request = f;
          coverAt = i;
        }
      }
    }
    if (
      request &&
      owed > cash + 1e-6 &&
      i > coverAt &&
      allOpen &&
      (cover || ["Proportional", "Priority"].includes(request.policy))
    ) {
      const need = (owed - cash) / (1 - rate),
        held = holds();
      if (need <= total(held) + 1e-6) {
        let left = need;
        const order = cover || request.order;
        if (cover || request.policy === "Priority") {
          for (const j of order) {
            const v = Math.min(held[j], left);
            fill(j, -v, coverAt, "Withdrawal");
            left -= v;
            if (left < 1e-6) break;
          }
        } else
          held.forEach((v, j) =>
            fill(j, (-v * need) / total(held), coverAt, "Withdrawal"),
          );
      } else notice = "Not enough invested value for this withdrawal.";
      cover = undefined;
    }
    if (request && cash + 1e-6 >= owed) {
      withdrawals += owed;
      cash -= owed;
      flow -= owed;
      owed = 0;
      request = undefined;
      cover = undefined;
      notice = "Withdrawal paid";
    }
    if (
      pending &&
      i > pending.at &&
      (!pending.trade ? allOpen : available(pending.trade.asset))
    ) {
      const { at, trade, reason, target } = pending;
      if (owed > 0) notice = "Order cancelled • cash reserved for withdrawal";
      else if (trade) {
        const { asset: j, amount: v } = trade;
        if (
          retired(j) ||
          (v > 0 && v * (1 + rate) > cash + 1e-6) ||
          (v < 0 && -v > holds()[j] + 1e-6)
        )
          notice = "Trade rejected • insufficient funds or holdings";
        else fill(j, v, at, reason);
      } else if (target) {
        const delta = rebalance(
          holds(),
          equity(),
          target.map((v, k) => (retired(k) ? 0 : v)),
          rate,
        );
        delta
          .map((v, j) => ({ v, j }))
          .sort((a, b) => a.v - b.v)
          .forEach(({ v, j }) => fill(j, v, at, reason));
      }
      pending = undefined;
    }
    const scheduledFlow = flow;
    if (closingSchedule) {
      const alreadyPaid = flows
        .filter((f) => f.date === date)
        .map((f) => JSON.stringify(f));
      flows = closingSchedule;
      for (const f of flows) {
        if (f.date !== date) continue;
        const existing = alreadyPaid.indexOf(JSON.stringify(f));
        if (existing !== -1) {
          alreadyPaid.splice(existing, 1);
          continue;
        }
        if (f.amount > 0) {
          deposits += f.amount;
          cash += f.amount;
          flow += f.amount;
          contributed = true;
        } else {
          owed -= f.amount;
          if (!request) {
            request = f;
            coverAt = i;
          }
        }
      }
      if (request && cash + 1e-6 >= owed) {
        withdrawals += owed;
        cash -= owed;
        flow -= owed;
        owed = 0;
        request = undefined;
        cover = undefined;
        notice = "Withdrawal paid";
      }
    }
    if (cash < -0.00001) throw Error("Cash reconciliation failed");
    cash = Math.max(0, cash);
    const next = m.dates[i + 1],
      freq = plan.frequency;
    const dueAtClose = (frequency: string) => scheduled(m, i, frequency);
    const period = dueAtClose(freq);
    function queue(p: Plan, reason: string) {
      pending = { at: i, reason, target: signal(p, m, i) };
    }
    if (!pending && !owed && (i === 0 || contributed || period) && !plan.rule)
      queue(plan, plan.strategy);
    if (rule.length && period && !pending && !owed && allOpen) {
      const result = testRule(rule, m, i);
      if (result.hit)
        pending = { at: i, reason: result.detail, target: plan.weights };
      else if (otherwise.length && testRule(otherwise, m, i).hit)
        pending = {
          at: i,
          reason: "Return · " + testRule(otherwise, m, i).detail,
          target: basePlan(m).weights,
        };
      else if (result.detail.startsWith("Waiting")) notice = result.detail;
    }
    for (const a of actions) {
      if (a.cancel) {
        pending = undefined;
        request = undefined;
        owed = 0;
        cover = undefined;
        notice = "Pending instruction cancelled";
      }
      if (a.cover && request) {
        cover = a.cover;
        coverAt = i;
      }
      if (a.trade) pending = { at: i, trade: a.trade, reason: "Manual trade" };
      if (a.order) pending = { at: i, target: a.order, reason: "Allocation" };
      if (a.plan) {
        plan = a.plan;
        rule = plan.rule ? parseRule(plan.rule, symbols) : [];
        otherwise = plan.otherwise ? parseRule(plan.otherwise, symbols) : [];
        if (rule.length) {
          const test = testRule(rule, m, i);
          notice = test.detail;
          const back = otherwise.length ? testRule(otherwise, m, i) : undefined;
          pending =
            !owed && allOpen && dueAtClose(plan.frequency)
              ? test.hit
                ? { at: i, target: plan.weights, reason: test.detail }
                : back?.hit
                  ? {
                      at: i,
                      target: basePlan(m).weights,
                      reason: "Return · " + back.detail,
                    }
                  : undefined
              : undefined;
        } else queue(plan, plan.strategy);
      }
      if (a.note && !notice) notice = a.note;
    }
    if (request?.policy === "Manual" && !cover) manual = true;
    if (!next && owed > 0) {
      pending = undefined;
      manual = false;
      notice = "Withdrawal unfilled · no later close";
    }
    if (!next && pending) {
      notice = "Order cancelled • no later close";
      pending = undefined;
    }
    const value = equity(),
      last = points.at(-1)?.value ?? r.capital;
    const returns =
      (value - flow - last) / (last + Math.max(scheduledFlow, 0) || 1);
    performance *= 1 + returns;
    peak = Math.max(peak, performance);
    net += flow;
    const held = holds();
    points.push({
      cash,
      held,
      net,
      deposits,
      withdrawals,
      fees,
      interest,
      distributions,
      realized,
      profit: value - net,
      open: total(held) - total(basis),
      value,
      draw: performance / peak - 1,
      performance,
      returns,
      flow,
      owed,
      manual,
      pnl: pnl.slice(),
      notice,
      plan,
      flows,
      pending: pending?.reason || "",
    });
    if (manual) break;
  }
  return { points, fills };
}
export function calculate(m: Market, r: Run) {
  const results = r.branches.map((b) => replay(m, r, b));
  const end = Math.min(...results.map((d) => d.points.length)) - 1;
  const benchmark = replay(
    m,
    { ...r, clock: end, rate: 0 },
    {
      name: "Benchmark",
      parent: -1,
      split: 0,
      changes: [
        {
          at: 0,
          plan: {
            strategy: "Buy and Hold",
            frequency: "None",
            weights: weights(m),
            lookback: 20,
          },
        },
      ],
    },
  );
  return {
    results:
      end === r.clock
        ? results
        : r.branches.map((b) => replay(m, { ...r, clock: end }, b)),
    benchmark,
    end,
  };
}
