# 產生兩科離線測驗：電腦用單一 .html（雙擊開）＋手機用 AppPages 網頁（service worker 離線快取、可加到主畫面）
import json, sys, pathlib, random
H = pathlib.Path(__file__).resolve().parent
A = H.parent
T = (H / 'template.html').read_text(encoding='utf-8')

# ---------- 科技論文寫作 Quiz 2
R = pathlib.Path(r'D:/Joseph整理/01_虎科課業/科技論文寫作')
sys.path.insert(0, str(R / 'Quiz2_原始檔'))
from bank4 import B4, TOPICS4
from bank3 import B as B3, TOPICS as T3
def conv(q, pre, i):
    if q['k'] == 'sc':
        return dict(id=f'{pre}{i}', c=pre + q['t'], k='sc', q=q['q'], o=q['o'], a=[0], e=q['e'])
    return dict(id=f'{pre}{i}', c=pre + q['t'], k='mc', q=q['q'], o=[o.lstrip('*') for o in q['o']],
                a=[j for j, o in enumerate(q['o']) if o.startswith('*')], e=q['e'])
rq = [conv(q, 'm4', i) for i, q in enumerate(B4)] + [conv(q, 'm3', i) for i, q in enumerate(B3)]
rc = [dict(id='m4' + k, name=v, group='Module 4 Method') for k, v in TOPICS4.items()] + \
     [dict(id='m3' + k, name=v, group='Module 3 Introduction') for k, v in T3.items()]
RWST = dict(id='rwst2', title='科技論文寫作 Quiz 2', sub='Module 3＋4 選擇題（單選＋複選）',
            exam=dict(n=30, mins=40), cats=rc, qs=rq)

# ---------- IoT 期末證照 EPCIE
d = json.load(open(r'C:/Users/newto/StudyDash/js/quiz-iot.json', encoding='utf-8'))
iq, ic = [], []
ep = [q for q in d['questions'] if q['g'] == 'epcie']
for s in range(0, len(ep), 20):
    chunk = ep[s:s + 20]; cid = f'e{s // 20 + 1}'
    ic.append(dict(id=cid, name=f'EPCIE 題庫 第 {chunk[0]["n"]}–{chunk[-1]["n"]} 題', group='EPCIE 題庫 V.250901（官方答案）'))
    iq += [dict(id=q['id'], c=cid, k='sc', q=q['q'], o=q['o'], a=[q['a']], e=q['e']) for q in chunk]
ic.append(dict(id='x', name='正式卷 M／N 版：題庫沒有的 18 題', group='正式卷補充（參考答案）'))
iq += [dict(id=q['id'], c='x', k='sc', q=q['q'], o=q['o'], a=[q['a']], e=q['e'], ref=1) for q in d['questions'] if q['g'] == 'epx']
# M／N 正式卷考過、EPCIE 題庫沒有、但舊題庫有的 8 題（答案取自舊題庫；M35 用正式卷的題目文字）
byid = {q['id']: q for q in d['questions']}
PAPER_OLD = {'M22': 'a1-214', 'M27': 'a1-208', 'M35': 'a1-173', 'N6': 'prac-75', 'N12': 'ipas-12', 'N14': 'ipas-31', 'N22': 'a1-197', 'N23': 'a1-248'}
for tag, i in PAPER_OLD.items():
    q = dict(byid[i])
    if tag == 'M35':
        q.update(q='物聯網中有許多智慧裝置，其所使用的通訊協定，大都運行在 ISM 頻段上。請問大量的智慧裝置在 ISM 頻段上通訊會產生什麼問題？', o=['降低雜訊問題', '造成碰撞干擾', '增加傳輸效能', '充份使用頻寬'], a=1)
    iq.append(dict(id=q['id'], c='x', k='sc', q=q['q'], o=q['o'], a=[q['a']], e=q['e'], ref=1))
IOT = dict(id='iotepcie', title='IoT 期末證照 EPCIE', sub='12/22 證照｜EPCIE 題庫 171＋正式卷補充 18',
           exam=dict(n=40, mins=50), cats=ic, qs=iq)

for D in (RWST, IOT):
    for q in D['qs']:
        assert len(q['o']) >= 2 and q['a'] and all(0 <= a < len(q['o']) for a in q['a']), q
    assert len({q['id'] for q in D['qs']}) == len(D['qs'])

def page(D, pwa):
    h = T.replace('__TITLE__', D['title']).replace('/*DATA*/', json.dumps(D, ensure_ascii=False))
    if pwa:
        h = h.replace('<!--PWA-->', '<link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icon.png">')
        h = h.replace('<!--SW-->', "<script>if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js');</script>")
    return h

OUT_PC = [(RWST, R / 'Quiz2_離線測驗.html'),
          (IOT, pathlib.Path(r'D:/Joseph整理/01_虎科課業/人工智慧物聯網/06_證照考古題/IoT期末證照_離線測驗.html'))]
for D, p in OUT_PC:
    p.write_text(page(D, False), encoding='utf-8')
    print('PC', p, len(D['qs']), 'q')

ICON = (H / 'icon.png').read_bytes() if (H / 'icon.png').exists() else None
for D, folder, short in [(RWST, 'rwst-quiz2-offline', 'Quiz 2'), (IOT, 'iot-epcie-offline', 'IoT 證照')]:
    o = A / folder; o.mkdir(exist_ok=True)
    (o / 'index.html').write_text(page(D, True), encoding='utf-8')
    (o / 'manifest.json').write_text(json.dumps(dict(name=D['title'], short_name=short, start_url='./', display='standalone',
        background_color='#f4f6f9', theme_color='#1d5fa8', icons=[dict(src='icon.png', sizes='180x180', type='image/png')]), ensure_ascii=False), encoding='utf-8')
    ver = f'{folder}-{random.randrange(10**8)}'
    (o / 'sw.js').write_text(
        f"const C='{ver}';const F=['./','index.html','manifest.json','icon.png'];\n"
        "self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});\n"
        "self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});\n"
        "self.addEventListener('fetch',e=>{e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});\n",
        encoding='utf-8')
    if ICON: (o / 'icon.png').write_bytes(ICON)
    print('phone', o)
