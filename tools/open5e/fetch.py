"""Download Open5e API v2 data (all documents) into CACHE_DIR as <endpoint>.json."""
import json, sys, time, urllib.request, pathlib
if len(sys.argv) < 2: sys.exit('usage: python3 tools/open5e/fetch.py CACHE_DIR [endpoint ...]')
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
EPS = sys.argv[2:] or ['documents','licenses','publishers','spells','creatures','items','magicitems','weapons','armor','backgrounds','feats','species','classes','conditions','languages','rules','rulesets','images','weaponproperties','itemcategories','damagetypes','skills','abilities','spellschools','sizes','creaturetypes','itemrarities','alignments','environments','itemsets','creaturesets','services']
for ep in EPS:
    url = f'https://api.open5e.com/v2/{ep}/?limit=200&format=json'
    res = []
    while url:
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'dnd-app-content-builder (github)'})
                d = json.load(urllib.request.urlopen(req, timeout=60)); break
            except Exception as e:
                print('retry', ep, e, file=sys.stderr); time.sleep(3)
        else: raise SystemExit('fail '+url)
        res += d.get('results', []); url = d.get('next')
    (OUT / f'{ep}.json').write_text(json.dumps(res, ensure_ascii=False))
    print(ep, len(res), flush=True)
