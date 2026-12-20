"""Rebuild the directory audit. Only aggregate the Nasdaq directory and flag overlaps with archive tickers."""
import argparse
import csv
import datetime
import json
import math
import re
import urllib.request
import zipfile
from pathlib import Path
from archive import pull, US_REVISION

parser = argparse.ArgumentParser()
parser.add_argument('--cache', type=Path, required=True)
cache = parser.parse_args().cache
cache.mkdir(parents=True, exist_ok=True)
cutoff = '2025-12-31'
root = Path('web/public')
(root / 'stocks').mkdir(exist_ok=True)
nas_rev = '02beb1dd4ee4d529dec30c3662743476af38d98a'
sp_rev = '3193134985da92dbde3a4c4eba57359193989f5e'


def download(project, revision, path):
    target = cache / (revision + '.csv')
    if not target.exists():
        target.write_text(pull(f'https://raw.githubusercontent.com/datasets/{project}/{revision}/data/{path}.csv'), encoding='utf8')
    return csv.DictReader(target.read_text(encoding='utf-8-sig').splitlines())


def save(path, value):
    path.write_text(json.dumps(value, separators=(',', ':'), allow_nan=False), encoding='utf8')


sp = download('s-and-p-500-companies', sp_rev, 'constituents')
sp500 = {row['Symbol']: [row['Security'], row['GICS Sector'], row['Exchange'], row['CIK']] for row in sp}
nas = download('nasdaq-listings', nas_rev, 'nasdaq-listed')
nasdaq = {row['Symbol'] for row in nas if row['Symbol'] and row['Security Name'] and 'File Creation' not in row['Symbol']}
calendar = [d for d in json.loads((root/'calendar.json').read_text()) if '1970' <= d <= cutoff]
sessions = [d for d in calendar if d.startswith('2025')]
archive = cache / (US_REVISION + '.zip')
if not archive.exists():
    with urllib.request.urlopen('https://codeload.github.com/securities-js/market-data/zip/' + US_REVISION, timeout=90) as resp:
        archive.write_bytes(resp.read())
us, windows, status, external = {}, {}, {}, {}
with zipfile.ZipFile(archive) as z:
    base = 'market-data-' + US_REVISION + '/'
    for sym, meta in json.loads(z.read(base + 'index.json'))['symbols'].items():
        if meta.get('country') != 'US' or not meta.get('lastDate'):
            continue
        assert re.fullmatch(r'[A-Z0-9.-]+', sym)
        prefix = base + 'us/symbol/' + sym + '/'
        valid, local, remote = set(), [], []
        for year in range(1970, 2026):
            name = prefix + f'prices/{year}.json'
            if name not in z.NameToInfo:
                continue
            doc = json.loads(z.read(name))
            assert doc['symbol'] == sym
            embed = [p['source'] for p in doc['provenance']] == ['legacy']
            if not embed:
                remote.append(year)
            for row in doc['prices']:
                date = row['date']
                assert date.startswith(str(year)) and date not in valid
                if not (math.isfinite(row['close']) and row['close'] > 0):
                    continue
                valid.add(date)
                if embed:
                    local.append([date, row['close'], row.get('hi'), row.get('lo'), row.get('volume'), row.get('open')])
        events = json.loads(z.read(prefix + 'events.json'))
        splits = [s for s in events.get('splits', []) if '1970' <= s['date'] <= cutoff]
        save(root/'stocks'/(sym+'.json'), dict(symbol=sym, quotes=local, splits=splits, remote=remote))
        if remote:
            external[sym] = len(remote)
        us[sym] = max(valid)
        status[sym] = ('complete' if valid.issuperset(sessions) else
                       'ended' if us[sym] < sessions[0] else 'incomplete')
        # Keep each contiguous run of two or more trading sessions.
        spans = []
        start = None
        for i, day in enumerate(calendar + ['']):
            if day in valid:
                if start is None:
                    start = i
            elif start is not None:
                if i - start >= 2:
                    spans.append([calendar[start], calendar[i-1]])
                start = None
        windows[sym] = spans
save(Path('web/src/us.json'), us)
complete = {key for key, value in status.items() if value == 'complete'}


def counts(symbols):
    return dict(directory=len(symbols), archive=len(us.keys() & symbols), complete=len(complete & symbols))


audit = dict(checked=datetime.date.today().isoformat(), year=2025, sessions=len(sessions), cutoff=cutoff,
             revision=US_REVISION, nasdaqRevision=nas_rev, spRevision=sp_rev,
             externalYears=external, windows=windows,
             sp500=counts(set(sp500)), nasdaq=counts(nasdaq), combined=counts(set(sp500) | nasdaq),
             us=counts(set(us)), nasdaqArchive=sorted(nasdaq & us.keys()), status=status)
print({k: v for k, v in audit.items() if k not in ('status', 'nasdaqArchive', 'externalYears', 'windows')})
(root/'audit.json').write_text(json.dumps(audit, separators=(',', ':')), encoding='utf8')
(root/'sp500.json').write_text(json.dumps(dict(
    source='Wikipedia, List of S&P 500 companies via datasets/s-and-p-500-companies. Selected fields and rekeyed by ticker.',
    license='https://creativecommons.org/licenses/by-sa/4.0/', checked=audit['checked'],
    entries=sp500), separators=(',', ':')), encoding='utf8')
