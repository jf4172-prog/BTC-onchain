"""Build only public runtime assets, validating before Pages upload."""
from pathlib import Path
import hashlib,json,subprocess,sys,re,shutil
root=Path(__file__).resolve().parents[1]
out=root/'_site'
feed=json.loads((root/'macro-insights.json').read_text())
import datetime
datetime.date.fromisoformat(feed['updated'])
if set(feed['overview'])!=set(feed['posts']):
    raise ValueError('Missing event summary')
for key,items in feed['posts'].items():
    if not re.fullmatch(r'[a-z0-9_]+:\d{4}-\d{2}-\d{2}',key) or not items or not feed['overview'][key].strip():
        raise ValueError('Invalid event '+key)
    seen=set()
    for post in items:
        if post['author'] not in ('TraderS18','qinbafrank') or not re.fullmatch('https://x.com/'+post['author']+'/status/[0-9]+',post['url']):
            raise ValueError('Invalid attribution')
        if post['url'] in seen or post['rank'] not in ('A','B') or post['type'] not in ('前瞻','解读','市场反应'):
            raise ValueError('Duplicate or invalid note')
        if not all(isinstance(post[k],str) and post[k].strip() for k in ('summary','topic','time','title','body')) or post['summary']==post['body']:
            raise ValueError('Missing summary or body')
        seen.add(post['url'])
(root/'macro-insights.js').write_text('window.MACRO_FEED='+json.dumps(feed,allow_nan=False)+';\nwindow.MACRO_INSIGHTS=window.MACRO_FEED.posts;\n')
for name in ('macro-data','macro-watch-data'):
    raw=(root/(name+'.json')).read_text()
    json.loads(raw)
    (root/(name+'.js')).write_text('window.'+name.upper().replace('-','_')+'='+raw.strip()+';\n')
subprocess.run([sys.executable,str(root/'scripts/validate_static_site.py')],check=True)
out.mkdir(exist_ok=True)
for page in ('index.html','etf.html','valuation.html','supply-demand.html','macro.html'):
    html=(root/page).read_text()
    def version(match):
        path=match[1]
        asset=root/path
        shutil.copyfile(asset,out/path)
        return '"'+path+'?v='+hashlib.sha256(asset.read_bytes()).hexdigest()[:14]+'"'
    html=re.sub(r'"([a-zA-Z0-9_-]+\.(?:js|css))"',version,html)
    (out/page).write_text(html)
for name in ['utxo','strategy-data','supply-demand-data','valuation-data','etf-data','macro-data','macro-watch-data']:
    shutil.copyfile(root/(name+'.json'),out/(name+'.json'))
