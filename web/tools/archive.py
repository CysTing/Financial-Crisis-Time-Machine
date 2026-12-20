"""Download permitted non-commercial Coin Metrics daily series and a catalogue of US price files."""
import csv, urllib.request, json, io, math, concurrent.futures, gzip
from pathlib import Path
def pull(url):
    req=urllib.request.Request(url,headers={'User-Agent':'Financial-Time-Machine/2.0','Accept-Encoding':'gzip'})
    with urllib.request.urlopen(req,timeout=50) as resp:
        data=resp.read()
        if resp.headers.get('Content-Encoding')=='gzip': data=gzip.decompress(data)
        return data.decode('utf-8-sig')
def save(name,data):
    Path('web/public/'+name+'.json').write_text(json.dumps(data,separators=(',',':'),allow_nan=False))
def coin(name):
    data=pull('https://raw.githubusercontent.com/coinmetrics/data/master/csv/'+name.lower()+'.csv')
    rows=[[r['time'][:10],float(r['PriceUSD'])] for r in csv.DictReader(io.StringIO(data)) if r.get('PriceUSD') and float(r['PriceUSD'])>0]
    if rows:
        save(name,rows)
        print(name,len(rows),rows[-1],flush=True)
    else: print('missing',name,flush=True)
if __name__=='__main__':
    catalog=json.loads(pull('https://securities-js.github.io/market-data/index.json'))['symbols']
    symbols={s:r['lastDate'] for s,r in catalog.items() if r.get('country')=='US' and r.get('lastDate')}
    Path('web/src/us.json').write_text(json.dumps(symbols,separators=(',',':')))
    print(list(symbols),flush=True)
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for result in concurrent.futures.as_completed([pool.submit(coin,s) for s in 'BTC ETH SOL XRP DOGE LTC ADA'.split()]):
            if result.exception():print(result.exception())
