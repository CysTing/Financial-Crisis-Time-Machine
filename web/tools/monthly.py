"""DataHub monthly benchmark observations. Timestamp at month end, never before."""
from archive import pull, save
from calendar import monthrange
import csv
from io import StringIO
for sym, path in [('GOLD','gold-prices/main/data/monthly.csv'),('WTI','oil-prices/main/data/wti-monthly.csv')]:
    csv_data = pull('https://raw.githubusercontent.com/datasets/' + path)
    rows=[]
    for item in csv.DictReader(StringIO(csv_data)):
        y,m=map(int,item['Date'].split('-')[:2])
        if y>=1970 and item['Price']:
            rows.append([f'{y}-{m:02}-{monthrange(y,m)[1]}',float(item['Price'])])
    assert min(v for d,v in rows)>0
    print(sym,len(rows),rows[0],rows[-1])
    save(sym,rows)
