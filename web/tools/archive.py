"""Download permitted non-commercial Coin Metrics daily series."""
import csv, urllib.request, json, io, math, concurrent.futures, gzip
from pathlib import Path
US_REVISION = 'f6a731c6b08b6271fa36874d54fa2898e7b1efca'
US_RAW = f'https://raw.githubusercontent.com/securities-js/market-data/{US_REVISION}/us/symbol/'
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
    # US stocks are frozen separately by coverage.py.
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for result in concurrent.futures.as_completed([pool.submit(coin,s) for s in 'BTC ETH SOL XRP DOGE LTC ADA'.split()]):
            if result.exception():print(result.exception())
