"""Build only public runtime assets, validating before Pages upload."""
from pathlib import Path
import hashlib,json,subprocess,sys,re,shutil
root=Path(__file__).resolve().parents[1]
out=root/'_site'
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
