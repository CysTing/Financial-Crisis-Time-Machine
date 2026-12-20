"""Generate synthetic crisis data, session labels and cross-engine expectations. Run from repo root."""
import json
from pathlib import Path
import sys
import pandas as pd
sys.path.insert(0, str(Path.cwd()))
from core.data_loader import _synthetic_prices, exchange_sessions
from core.backtest_engine import Simulation
from core.scenarios import SCENARIOS
from core.strategies import Strategy, STRATEGIES

out = Path('web/public')
test = Path('web/tests')
test.mkdir(exist_ok=True)
def dump(path, a):
    path.write_text(json.dumps(a, separators=(',', ':'), allow_nan=False))
dates=exchange_sessions('1970-01-01',str(pd.Timestamp.today().date()))
dump(out/'calendar.json', dates.strftime('%Y-%m-%d').tolist())
prices=_synthetic_prices(pd.Timestamp('2023-12-31'))
for name,s in SCENARIOS.items():
    frame=prices.loc[s.start:s.end].round(8)
    market=dict(label='Synthetic demo', symbols=list(frame.columns), dates=frame.index.strftime('%Y-%m-%d').tolist(), prices=frame.values.tolist())
    dump(out/(name+'.json'),market)
    if name!='gfc': continue
    expected={}
    for key in STRATEGIES:
        sim=Simulation(frame,s.start,s.end,strategy=Strategy(key,lookback=20,frequency='Daily' if key=='Moving Average Trend' else 'Monthly'))
        sim.advance_to(s.end)
        expected[key]=sim.history.equity.round(6).tolist()
    dump(test/'reference.json',expected)
