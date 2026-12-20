"""Prepare additional Coin Metrics and silver observations. Optional --cache stores source files outside the site."""
from archive import pull, save
from pathlib import Path
import argparse
import calendar
import csv
from datetime import date
from io import StringIO
import json
import math

args = argparse.ArgumentParser()
args.add_argument('--cache', type=Path)
cache = args.parse_args().cache


def read(name, url):
    if not cache:
        return pull(url)
    cache.mkdir(parents=True, exist_ok=True)
    if not (cache / name).exists():
        (cache / name).write_text(pull(url), encoding='utf8')
    return (cache / name).read_text(encoding='utf8')


for ticker in 'BNB LINK XLM BCH DOT XMR SOL AVAX'.split():
    raw = read(ticker+'.csv', 'https://raw.githubusercontent.com/coinmetrics/data/master/csv/'+ticker.lower()+'.csv')
    field = 'ReferenceRateUSD' if ticker in ('SOL', 'AVAX') else 'PriceUSD'
    data = [[r['time'][:10], float(r[field])] for r in csv.DictReader(StringIO(raw)) if r.get(field)]
    assert len(data) > 1 and all(math.isfinite(p) and p > 0 for _, p in data)
    assert all((date.fromisoformat(b[0]) - date.fromisoformat(a[0])).days == 1 for a, b in zip(data, data[1:]))
    save(ticker, data)

metals = json.loads(read('metals.json', 'https://huggingface.co/datasets/khaledAlhelwane/gold-silver-monthly-prices-1970-2026/resolve/main/monthly-gold-silver.json'))
rows = []
for row in metals['data']:
    y, m = map(int, row['month'].split('-')[:2])
    p = float(row['silver_average_usd_per_ounce'])
    assert p > 0 and math.isfinite(p) and (y - 1970) * 12 + m == len(rows) + 1
    rows.append([date(y, m, calendar.monthrange(y, m)[1]).isoformat(), p])
save('SILVER', rows)
print(len(rows), rows[0], rows[-1])
