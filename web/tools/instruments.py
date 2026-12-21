"""Read identity hints from the immutable securities-js snapshot. No alias joins."""
import argparse
import json
import zipfile
from pathlib import Path
from archive import US_REVISION

root = Path('web/public')
args = argparse.ArgumentParser()
args.add_argument('--cache', type=Path, required=True)
archive = args.parse_args().cache / (US_REVISION + '.zip')
records = {}
audit = json.loads((root/'audit.json').read_text())
with zipfile.ZipFile(archive) as z:
    def meta(key):
        name = 'market-data-' + US_REVISION + '/' + key + '/meta.json'
        return json.loads(z.read(name)) if name in z.NameToInfo else {}

    for sym in audit['status']:
        stock = json.loads((root/'stocks'/(sym+'.json')).read_text())
        row = records[sym] = dict(id='us/symbol/' + sym, splits=len(stock['splits']))
        links = [e for e in meta(row['id']).get('entity', []) if not e.get('rejected')]
        if len(links) != 1:
            continue
        link = links[0]
        doc = meta(link['entity'])
        classes = [s for s in doc.get('securities', [])
                   if ('security' not in link or s['id'] == link['security'])
                   and any(t['symbol'] == sym for t in s.get('listings', []))]
        if len(classes) != 1:
            continue
        security = classes[0]
        listings = security['listings']
        matches = [t for t in listings if t['symbol'] == sym]
        # Multiple symbols for one record can identify unrelated issuers.
        if len(matches) != len(listings) or len(matches) != 1:
            continue
        listing = matches[0]
        series = next((s for s in doc.get('series', []) if s['id'] == security.get('series')), doc)
        names = [n['name'] for n in series.get('names', []) if n.get('name')]
        if not names:
            continue
        row.update(issuer=link['entity'], security=security['id'], name=names[0],
                   kind=security.get('type'), exchange=listing.get('exchange_mic'))
        for key in ('start', 'end'):
            if listing.get(key) and listing[key] <= audit['cutoff']:
                row[key] = listing[key]
print(len(records), 'records,', sum('name' in r for r in records.values()), 'single-listing links')
(root/'instruments.json').write_text(json.dumps(records, separators=(',', ':')), encoding='utf8')
