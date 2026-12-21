"""Regenerate the offline execution checks from the checked-in demo."""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path.cwd()))
from core.backtest_engine import Simulation
from core.strategies import Strategy, STRATEGIES

web = Path("web")
market = json.loads((web / "public/gfc.json").read_text())
prices = pd.DataFrame(market["prices"], columns=market["symbols"],
                      index=pd.to_datetime(market["dates"]))
ledger = {}
for name in STRATEGIES:
    period = "Daily" if name == "Moving Average Trend" else "Monthly"
    sim = Simulation(prices, prices.index[0], prices.index[-1],
                     strategy=Strategy(name, lookback=20, frequency=period))
    sim.advance_to(prices.index[-1])
    ledger[name] = sorted([
        [str(t.signal_date.date()), str(t.execution_date.date()), t.asset,
         round(t.signed_notional, 6), round(t.costs, 6)]
        for t in sim.ledger.itertuples() if abs(t.signed_notional) >= 1e-9
    ])
    print(name, len(ledger[name]), sim.decisions.status.value_counts().to_dict())
(web / "tests/ledger.json").write_text(json.dumps(ledger, separators=(",", ":")), encoding="utf8")
