"""Build the three daily US campaigns. Run from the repository root.

Only use years identified by the archive as legacy and supplied under CC BY 4.0.
The pinned campaign symbols have no splits inside any of the three windows.
"""
import argparse
import json
import hashlib
import math
from pathlib import Path
from archive import pull, US_RAW as BASE
SYMBOLS = ['VTSMX', 'VBTLX', 'MSFT', 'JPM', 'JNJ', 'KO']
OUT = Path('web/public')


def fetch(symbol, year, cache):
    action = year == 'events'
    name = symbol + ('.events.json' if action else '-' + year + '.json')
    link = BASE + symbol + ('/events.json' if action else f'/prices/{year}.json')
    if cache:
        file = cache / name
        if not file.exists():
            file.write_text(pull(link), encoding='utf8')
        return json.loads(file.read_text(encoding='utf-8-sig'))
    return json.loads(pull(link))


def campaign(key, cache):
    dates = json.loads((OUT / f'{key}.json').read_text())['dates']
    years = sorted({d[:4] for d in dates})
    rows = []
    bars = {}
    income = {}
    for i, sym in enumerate(SYMBOLS):
        series = {}
        for year in years:
            doc = fetch(sym, year, cache)
            assert doc['symbol'] == sym and [p['source'] for p in doc['provenance']] == ['legacy']
            for p in doc['prices']:
                day = p['date']
                assert day.startswith(year) and day not in series
                assert math.isfinite(p['close']) and p['close'] > 0
                series[day] = p
        assert sorted(series) == dates, (sym, sorted(set(dates) ^ set(series)))
        rows.append([series[d]['close'] for d in dates])
        if i >= 2:
            bars[sym] = []
            for day in dates:
                p = series[day]
                assert p['volume'] >= 0
                bars[sym].append(dict(volume=p['volume']))
        events = fetch(sym, 'events', cache)
        assert not any(dates[0] <= e['date'] <= dates[-1] for e in events.get('splits', []))
        for event in events.get('dividends', []):
            day, amount = event['date'], event['amount']
            if dates[0] <= day <= dates[-1]:
                assert day in series and amount >= 0 and math.isfinite(amount)
                income.setdefault(day, [0] * len(SYMBOLS))[i] += amount
    market = dict(label='Historical', dates=dates, symbols=SYMBOLS, prices=list(zip(*rows)),
                  bars=bars, income=income, balancedPair=SYMBOLS[:2])
    version = hashlib.sha256(json.dumps(market, sort_keys=True).encode()).hexdigest()[:16]
    market['version'] = f'history-{key}-{version}'
    target = OUT / f'history-{key}.json'
    target.write_text(json.dumps(market, separators=(',', ':'), allow_nan=False), encoding='utf8')
    print(key, len(dates), market['version'], target.stat().st_size)


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--cache', type=Path)
    cache = args.parse_args().cache
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
    for key in ('gfc', 'covid', 'inflation'):
        campaign(key, cache)
