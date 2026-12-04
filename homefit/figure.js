/* HomeFit — 2D 向量人形動畫引擎 + 動作資料
   座標：世界單位、y 向上、人面向右（+x）。角度：0=右、90=上、-90=下。 */
(function(){
const L = {torso:50, neck:12, head:11, ua:28, fa:25, th:44, sh:42, ft:16};
const R = Math.PI/180;
const pt = (P,a,l)=>[P[0]+Math.cos(a*R)*l, P[1]+Math.sin(a*R)*l];

function full(p){
  const o = Object.assign({}, p);
  o.neck = p.neck ?? p.torso;
  o.ua2 = p.ua2 ?? p.ua; o.fa2 = p.fa2 ?? p.fa;
  o.th2 = p.th2 ?? p.th; o.sh2 = p.sh2 ?? p.sh;
  o.ft = p.ft ?? 0; o.ft2 = p.ft2 ?? o.ft;
  return o;
}

function fk(p){
  const j = {};
  j.hip = [0,0];
  if (p.torso2 != null){ j.mid = pt(j.hip, p.torso, L.torso/2); j.sh = pt(j.mid, p.torso2, L.torso/2); }
  else j.sh = pt(j.hip, p.torso, L.torso);
  j.head = pt(j.sh, p.neck, L.neck + L.head);
  j.el = pt(j.sh, p.ua, L.ua);  j.wr = pt(j.el, p.fa, L.fa);
  j.el2 = pt(j.sh, p.ua2, L.ua); j.wr2 = pt(j.el2, p.fa2, L.fa);
  j.kn = pt(j.hip, p.th, L.th);  j.an = pt(j.kn, p.sh, L.sh);
  j.kn2 = pt(j.hip, p.th2, L.th); j.an2 = pt(j.kn2, p.sh2, L.sh);
  j.toe = pt(j.an, p.ft, L.ft);   j.heel = pt(j.an, p.ft+180, 4);
  j.toe2 = pt(j.an2, p.ft2, L.ft); j.heel2 = pt(j.an2, p.ft2+180, 4);
  j.ang = p;
  return j;
}

function place(anchor, p){
  const j = fk(p);
  let dx, dy;
  if (anchor.mode === 'ground'){
    dx = anchor.at[0] - j.hip[0];
    dy = anchor.at[1] - Math.min(j.an[1], j.an2[1]);
  } else {
    dx = anchor.at[0] - j[anchor.joint][0];
    dy = anchor.at[1] - j[anchor.joint][1];
  }
  for (const k in j){ const v = j[k]; if (Array.isArray(v)) j[k] = [v[0]+dx, v[1]+dy]; }
  return j;
}

const ease = u => 0.5 - 0.5*Math.cos(Math.PI*u);

function poseAt(ex, frames, ms){
  const total = frames.reduce((s,f)=>s+f.t+(f.h||0), 0);
  let t = ((ms % total) + total) % total;
  for (let i=0;i<frames.length;i++){
    const f = frames[i], nx = frames[(i+1)%frames.length];
    if (t < (f.h||0)) return f.P;
    t -= (f.h||0);
    if (t < f.t) return lerp(f.P, nx.P, ease(t/f.t));
    t -= f.t;
  }
  return frames[0].P;
}
function lerp(a,b,u){ const o={}; for (const k in a){ o[k] = (typeof a[k]==='number') ? a[k]+(b[k]-a[k])*u : a[k]; } return o; }

/* ---------- 顏色 ---------- */
const C = {
  skin:'#E9B48E', skin2:'#C98F6B', hair:'#2A2730',
  shirt:'#22A68C', shirtD:'#1B8A74',
  leg:'#34405A', leg2:'#5A6683',
  shoe:'#FFFFFF', shoe2:'#D9DCE3', sole:'#2A2D34',
  kb:'#2A2D34', db:'#6B7280', dbIn:'#3F4652',
  chair:'#C9A27A', chairD:'#A88158', block:'#7FA7E8', table:'#B8C2D4',
  mat:'#B9A8F0', wall:'#E4E0D6', floor:'#CFC9BC', accent:'#FF6B3D'
};

/* ---------- 畫 ---------- */
const P2 = v => (v[0]).toFixed(1)+','+(-v[1]).toFixed(1);
const line = (a,b,w,c) => `<line x1="${a[0].toFixed(1)}" y1="${(-a[1]).toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${(-b[1]).toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const circ = (a,r,c,extra='') => `<circle cx="${a[0].toFixed(1)}" cy="${(-a[1]).toFixed(1)}" r="${r}" fill="${c}" ${extra}/>`;

function drawKB(c){ // c = 把手位置（手）
  const b = [c[0], c[1]-15];
  return `<path d="M${P2([b[0]-6,b[1]+5])} L${P2([b[0]-6,b[1]+11])} Q${P2([b[0],b[1]+19])} ${P2([b[0]+6,b[1]+11])} L${P2([b[0]+6,b[1]+5])}" fill="none" stroke="${C.kb}" stroke-width="3.2" stroke-linecap="round"/>`
    + circ(b, 10, C.kb) + circ([b[0]-3,b[1]+3], 2.6, '#4A4F5A');
}
function drawDB(c, far){
  return circ(c, 8.5, far? '#8A909C' : C.db) + circ(c, 4.2, C.dbIn) + circ(c, 1.6, '#9CA3AF');
}
function drawHead(j){
  const h = j.head, na = j.ang.neck, r = L.head;
  let s = circ(h, r, C.skin);
  const cA = na + 45, a1 = (cA-100)*R, a2 = (cA+100)*R;
  const p1 = [h[0]+Math.cos(a1)*r, h[1]+Math.sin(a1)*r], p2 = [h[0]+Math.cos(a2)*r, h[1]+Math.sin(a2)*r];
  s += `<path d="M${P2(p1)} A${r},${r} 0 1 0 ${P2(p2)} Z" fill="${C.hair}"/>`;
  const nose = pt(h, na-90, r*0.92), eye = pt(h, na-50, r*0.55);
  s += circ(nose, 2.4, C.skin) + circ(eye, 1.3, C.hair);
  return s;
}
function drawBody(j, eq){
  let s = '';
  const off = [2.5, 1.5];
  const sh = a => [a[0]+off[0], a[1]+off[1]];
  // 遠側手腳
  s += line(sh(j.hip), sh(j.kn2), 13, C.leg2) + line(sh(j.kn2), sh(j.an2), 11, C.leg2);
  s += line(sh(j.heel2), sh(j.toe2), 9, C.sole) + line(sh(j.heel2), sh(j.toe2), 6, C.shoe2);
  s += line(j.sh, sh(j.el2), 9, C.skin2) + line(sh(j.el2), sh(j.wr2), 8, C.skin2);
  if (eq) s += drawEq(j, eq, true, sh);
  s += circ(sh(j.wr2), 4, C.skin2);
  // 身體
  if (j.mid){ s += line(j.hip, j.mid, 22, C.shirt) + line(j.mid, j.sh, 22, C.shirt) + circ(j.mid, 11, C.shirt); }
  else s += line(j.hip, j.sh, 22, C.shirt);
  s += line(j.sh, j.head, 8, C.skin);
  // 近側腳
  s += line(j.hip, j.kn, 14, C.leg) + line(j.kn, j.an, 12, C.leg);
  s += line(j.heel, j.toe, 10, C.sole) + line(j.heel, j.toe, 7, C.shoe);
  s += circ(j.hip, 12, C.leg);
  s += drawHead(j);
  // 近側手
  s += line(j.sh, j.el, 10, C.skin) + line(j.el, j.wr, 8.5, C.skin);
  s += circ(j.sh, 6, C.shirtD);
  if (eq) s += drawEq(j, eq, false, sh);
  s += circ(j.wr, 4.3, C.skin);
  return s;
}
function drawEq(j, eq, far, sh){
  if (eq === 'goblet'){ return far ? '' : drawKB([(j.wr[0]+j.wr2[0])/2, (j.wr[1]+j.wr2[1])/2]); }
  if (eq === 'kb'){ return far ? '' : drawKB(j.wr); }
  if (eq === 'db2'){ return far ? drawDB(sh(j.wr2), true) : drawDB(j.wr); }
  if (eq === 'db1'){ return far ? '' : drawDB(j.wr); }
  return '';
}

function propBox(pr, x, top){
  const w = pr.w || 36, x0 = x - w/2;
  let s = '';
  if (pr.style === 'block'){
    s += `<rect x="${x0}" y="${-top}" width="${w}" height="${top}" rx="3" fill="${C.block}"/>`;
    s += `<line x1="${x0}" y1="${-top/2}" x2="${x0+w}" y2="${-top/2}" stroke="#6690D8" stroke-width="1.5"/>`;
  } else if (pr.style === 'table'){
    s += `<rect x="${x0}" y="${-top}" width="${w}" height="5" rx="2" fill="${C.table}"/>`;
    s += `<rect x="${x0+4}" y="${-top+5}" width="4" height="${top-5}" fill="#9AA6BC"/><rect x="${x0+w-8}" y="${-top+5}" width="4" height="${top-5}" fill="#9AA6BC"/>`;
  } else { // chair
    s += `<rect x="${x0}" y="${-top}" width="${w}" height="6" rx="2.5" fill="${C.chair}"/>`;
    s += `<rect x="${x0+3}" y="${-top+6}" width="4" height="${top-6}" fill="${C.chairD}"/><rect x="${x0+w-7}" y="${-top+6}" width="4" height="${top-6}" fill="${C.chairD}"/>`;
    if (pr.back){ const bx = pr.back==='left' ? x0 : x0+w-4; s += `<rect x="${bx}" y="${-top-42}" width="4" height="42" rx="2" fill="${C.chairD}"/>`; }
  }
  return s;
}

/* ---------- 動作資料 ---------- */
const STAND = {torso:90, ua:-90, fa:-90, th:-90, sh:-90};
const S = o => full(Object.assign({}, STAND, o));
const F = (P,t,h)=>({P:full(P), t, h});

const EX = {};
EX.squat = {
  name:'箱式深蹲', gear:'8 kg 壺鈴・高腳杯握法', kind:'reps', reps:10, min:6, max:12, load:'kb',
  tempo:'下 2 秒・上 1 秒',
  cues:['臀部往椅子方向移','膝蓋跟著腳尖方向','輕碰椅面再站起'],
  mistakes:['膝蓋往內夾','坐下時整個放鬆跌坐'],
  note:'扁平足的人膝蓋容易往內倒：盯著膝蓋，對準第二根腳趾，腳跟全程貼地。',
  focus:'膝蓋對準腳尖',
  std:{ anchor:{joint:'an', at:[0,5]}, eq:'goblet', arrow:{j:'hip', a:0, b:1, off:[-20,0]},
    props:[{type:'box', under:'hip', frame:1, gap:9, w:34, back:'left', dx:-4}],
    frames:[ F(S({ua:-70, fa:75}),2000,500), F(S({torso:65, ua:-95, fa:50, th:-35, sh:-108}),1300,250) ] },
  simple:{ label:'椅子墊高', desc:'椅子加坐墊或疊書，蹲的深度變淺。',
    anchor:{joint:'an', at:[0,5]}, eq:'goblet', arrow:{j:'hip', a:0, b:1, off:[-20,0]},
    props:[{type:'box', under:'hip', frame:1, gap:9, w:34, back:'left', dx:-4}],
    frames:[ F(S({ua:-70, fa:75}),1800,500), F(S({torso:73, ua:-88, fa:57, th:-52, sh:-102}),1200,250) ] }
};
EX.deadlift = {
  name:'壺鈴硬舉', gear:'8 kg 壺鈴', kind:'reps', reps:10, min:6, max:12, load:'kb',
  tempo:'下 2 秒・上 1 秒',
  cues:['臀部往後推','壺鈴貼近身體','站起時把地板推開，不要往後仰'],
  mistakes:['蹲太低變成深蹲','站到最高時往後仰'],
  note:'雙腳站、重心放在整個腳掌，不考驗單腳平衡。',
  focus:'背部保持穩定',
  std:{ anchor:{joint:'an', at:[0,5]}, eq:'kb', arrow:{j:'hip', a:0, b:1, off:[-16,4]},
    frames:[ F(S({ua:-86, fa:-86}),2000,450), F(S({torso:40, ua:-105, fa:-105, th:-68, sh:-98, neck:30}),1300,250) ] },
  simple:{ label:'壺鈴墊高', desc:'壺鈴放在書或箱子上，下放距離變短。',
    anchor:{joint:'an', at:[0,5]}, eq:'kb', arrow:{j:'hip', a:0, b:1, off:[-16,4]},
    props:[{type:'box', under:'wr', frame:1, gap:25, w:30, style:'block', dx:0}],
    frames:[ F(S({ua:-86, fa:-86}),1800,450), F(S({torso:56, ua:-100, fa:-100, th:-76, sh:-96, neck:45}),1200,250) ] }
};
const LIE = {torso:180, neck:180, th:46, sh:-55, ft:0};
EX.floorpress = {
  name:'地板臥推', gear:'2 支啞鈴', kind:'reps', reps:10, min:6, max:12, load:'db', w0:6,
  tempo:'下 2 秒・上 1 秒',
  cues:['手腕在手肘正上方','手肘不要張成直角','上臂輕碰地面再推起'],
  mistakes:['手肘往外張開 90 度','上臂重重砸到地上'],
  note:'躺著做，完全不用顧平衡。',
  focus:'前臂保持垂直',
  std:{ anchor:{joint:'hip', at:[0,9]}, eq:'db2', mat:true, arrow:{j:'wr', a:0, b:1, off:[12,0]},
    frames:[ F(full(Object.assign({}, LIE, {ua:-8, fa:90})),1200,500), F(full(Object.assign({}, LIE, {ua:84, fa:88})),2000,300) ] },
  simple:{ label:'輕重量', desc:'換最輕的啞鈴，或先徒手做。',
    anchor:{joint:'hip', at:[0,9]}, eq:null, mat:true, arrow:{j:'wr', a:0, b:1, off:[12,0]},
    frames:[ F(full(Object.assign({}, LIE, {ua:-8, fa:90})),1200,500), F(full(Object.assign({}, LIE, {ua:84, fa:88})),2000,300) ] }
};
const HINGE = {torso:12, neck:22, th:-80, sh:-95, th2:-96, sh2:-100, ua2:-86, fa2:-86};
EX.row = {
  name:'單手划船', gear:'啞鈴・一手撐椅子', kind:'reps', reps:10, min:6, max:12, load:'db', w0:8, perSide:true,
  tempo:'拉 1 秒・放 2 秒',
  cues:['空手扶穩椅子','手肘往後拉','身體不跟著扭'],
  mistakes:['身體扭轉借力','聳肩把啞鈴拉上來'],
  note:'雙腳都踩地比單膝跪在椅子上穩，椅子要靠牆放。',
  focus:'骨盆不轉動',
  std:{ anchor:{joint:'an', at:[0,5]}, eq:'db1', arrow:{j:'el', a:0, b:1, off:[0,12]},
    props:[{type:'box', under:'wr2', frame:0, gap:4, w:34, back:'right', dx:6}],
    frames:[ F(S(Object.assign({}, HINGE, {ua:-92, fa:-92})),1000,300), F(S(Object.assign({}, HINGE, {ua:-150, fa:-96})),2000,500) ] },
  simple:{ label:'雙手划船', desc:'不用椅子，身體前傾小一點，兩手一起拉。',
    anchor:{joint:'an', at:[0,5]}, eq:'db2', arrow:{j:'el', a:0, b:1, off:[0,12]},
    frames:[ F(S({torso:42, neck:50, th:-78, sh:-98, ua:-95, fa:-95}),1000,300), F(S({torso:42, neck:50, th:-78, sh:-98, ua:-165, fa:-105}),2000,500) ] }
};
const TT = {torso:180, neck:180, th:90, sh:0, ft:90, ua:90, fa:90};
EX.deadbug = {
  name:'死蟲式', gear:'瑜珈墊', kind:'reps', reps:6, min:4, max:10, perSide:true,
  tempo:'吐氣伸出・吸氣回來',
  cues:['腰背維持舒服穩定','手腳慢慢伸，不必伸到底','吐氣伸出，吸氣回來'],
  mistakes:['腰離開地面拱起來','動作太快甩出去'],
  note:'躺著做，訓練核心又不用顧平衡。',
  focus:'腰背貼穩',
  std:{ anchor:{joint:'hip', at:[0,9]}, mat:true, arrow:{j:'wr', a:0, b:1, off:[0,10]},
    frames:[ F(full(TT),1800,300), F(full(Object.assign({}, TT, {ua:150, fa:152, th2:28, sh2:26, ft2:100})),1500,300),
             F(full(TT),1800,300), F(full(Object.assign({}, TT, {ua2:150, fa2:152, th:28, sh:26, ft:100})),1500,300) ] },
  simple:{ label:'腳跟點地', desc:'手不動，一次一隻腳的腳跟輕點地面。',
    anchor:{joint:'hip', at:[0,9]}, mat:true, arrow:{j:'an2', a:0, b:1, off:[10,0]},
    frames:[ F(full(TT),1500,300), F(full(Object.assign({}, TT, {th2:40, sh2:-50, ft2:20})),1300,300),
             F(full(TT),1500,300), F(full(Object.assign({}, TT, {th:40, sh:-50, ft:20})),1300,300) ] }
};
EX.bridge = {
  name:'臀橋', gear:'瑜珈墊（可放啞鈴在骨盆上）', kind:'reps', reps:12, min:8, max:15,
  tempo:'上 1 秒・停 1 秒・下 2 秒',
  cues:['腳踩穩，腳跟大約在膝蓋下','臀部抬到舒服的位置','不要靠拱腰抬更高'],
  mistakes:['拱腰把肚子頂很高','腳放太遠，大腿後側抽筋'],
  note:'練臀部，能讓骨盆更穩，對單腳不穩很有幫助。',
  focus:'用臀部出力',
  std:{ anchor:{joint:'an', at:[0,5]}, mat:true, arrow:{j:'hip', a:0, b:1, off:[-14,0]},
    frames:[ F(full(Object.assign({}, LIE, {ua:-3, fa:0})),1000,500), F(full({torso:205, neck:185, th:10, sh:-65, ft:0, ua:-12, fa:-5}),2000,900) ] },
  simple:{ label:'小幅度', desc:'臀部抬一點點就好，先學會用臀部出力。',
    anchor:{joint:'an', at:[0,5]}, mat:true, arrow:{j:'hip', a:0, b:1, off:[-14,0]},
    frames:[ F(full(Object.assign({}, LIE, {ua:-3, fa:0})),1000,500), F(full({torso:193, neck:183, th:28, sh:-60, ft:0, ua:-8, fa:-3}),1800,800) ] }
};
const PLANK = {torso:17.6, neck:22, th:197.6, sh:180, ft:188, ua:-90, fa:0};
EX.plank = {
  name:'跪姿棒式', gear:'瑜珈墊', kind:'hold', secs:20, min:10, max:45,
  tempo:'正常呼吸',
  cues:['手肘在肩膀正下方','頭、軀幹、骨盆排成一直線','持續呼吸，撐不住就休息'],
  mistakes:['屁股往下塌、腰凹下去','憋氣'],
  note:'膝蓋著地，比一般棒式容易，也不用顧平衡。',
  focus:'身體一直線',
  std:{ anchor:{joint:'kn', at:[0,5]}, mat:true,
    frames:[ F(full(PLANK),1600,600), F(full(Object.assign({}, PLANK, {torso:18.6, neck:23})),1600,600) ] },
  simple:{ label:'手撐桌面', desc:'雙手撐在桌面上做斜板，更輕鬆。',
    anchor:{joint:'an', at:[0,5]},
    props:[{type:'box', under:'wr', frame:0, gap:4, w:40, style:'table', dx:4}],
    frames:[ F(S({torso:42, neck:45, th:-138, sh:-138, ft:-12, ua:-62, fa:-62}),1600,600), F(S({torso:43, neck:46, th:-137, sh:-137, ft:-12, ua:-62, fa:-62}),1600,600) ] }
};
const WALL = {torso:90, th:-86, sh:-94, ua:-22, fa:-8};
EX.singleleg = {
  name:'扶牆單腳站', gear:'牆壁', kind:'hold', secs:20, min:10, max:40, perSide:true,
  tempo:'穩穩站著',
  cues:['一手扶牆','站穩後再抬另一腳','搖晃就放下，不要硬撐'],
  mistakes:['搖晃還硬撐','骨盆往一邊掉'],
  note:'這是扶著牆的平衡練習，不追求閉眼或墊高；痛或很不穩就停。',
  focus:'骨盆保持水平',
  std:{ anchor:{joint:'an', at:[0,5]}, arrow:{j:'an2', a:0, b:1, off:[-14,0]},
    props:[{type:'wall', at:'wr', frame:0, gap:5}],
    frames:[ F(S(WALL),900,700), F(S(Object.assign({}, WALL, {th2:-50, sh2:-128, ft2:-25})),900,2600) ] },
  simple:{ label:'腳尖點地', desc:'另一腳的腳尖留在地上，只抬起腳跟。',
    anchor:{joint:'an', at:[0,5]}, arrow:{j:'an2', a:0, b:1, off:[-14,0]},
    props:[{type:'wall', at:'wr', frame:0, gap:5}],
    frames:[ F(S(WALL),900,700), F(S(Object.assign({}, WALL, {th2:-80, sh2:-108, ft2:-38})),900,2600) ] }
};
EX.shortfoot = {
  name:'短足運動', gear:'赤腳', kind:'reps', reps:8, min:5, max:12, holdEach:5,
  tempo:'每下停 5 秒',
  cues:['腳掌三點輕踩地面','前腳掌往腳跟靠近一點','腳趾保持放鬆'],
  mistakes:['腳趾蜷起來抓地','用力過猛小腿抽筋'],
  note:'一般足部練習，不能矯正扁平足；要不要做鞋墊請問復健科。',
  focus:'腳趾放鬆',
  std:{ custom:'foot', seated:false, frames:[ {P:{arch:0},t:1200,h:600}, {P:{arch:1},t:1000,h:2200} ] },
  simple:{ label:'坐著做', desc:'坐在椅子上做，幅度小一點。', custom:'foot', seated:true,
    frames:[ {P:{arch:0},t:1200,h:600}, {P:{arch:0.6},t:1000,h:2200} ] }
};
const SEAT = {torso:90, neck:90, th:0, sh:-90, th2:4, sh2:-88};
EX.press = {
  name:'坐姿肩推', gear:'2 支啞鈴・椅子', kind:'reps', reps:10, min:6, max:12, load:'db', w0:4,
  tempo:'推 1 秒・放 2 秒',
  cues:['坐穩，啞鈴從肩膀旁邊開始','往上推但不要聳肩','腰背不舒服就減少幅度'],
  mistakes:['拱腰把胸口挺出去','聳肩'],
  note:'坐著推比站著穩。肩膀或腰不舒服就先跳過。',
  focus:'不要拱腰',
  std:{ anchor:{joint:'hip', at:[0,47]}, eq:'db2', arrow:{j:'wr', a:0, b:1, off:[14,0]},
    props:[{type:'box', under:'hip', frame:0, gap:9, w:34, back:'left', dx:-3}],
    frames:[ F(Object.assign({}, SEAT, {ua:-20, fa:70}),1000,450), F(Object.assign({}, SEAT, {ua:72, fa:95}),2000,300) ] },
  simple:{ label:'不拿啞鈴', desc:'先徒手做，學會不聳肩、不拱腰。',
    anchor:{joint:'hip', at:[0,47]}, eq:null, arrow:{j:'wr', a:0, b:1, off:[14,0]},
    props:[{type:'box', under:'hip', frame:0, gap:9, w:34, back:'left', dx:-3}],
    frames:[ F(Object.assign({}, SEAT, {ua:-20, fa:70}),1000,450), F(Object.assign({}, SEAT, {ua:72, fa:95}),2000,300) ] }
};
const W1 = {torso:86, neck:88, th:-68, sh:-78, ft:12, th2:-112, sh2:-128, ft2:-28, ua:-118, fa:-95, ua2:-62, fa2:-38};
const W2 = {torso:88, neck:89, th:-92, sh:-92, ft:0, th2:-72, sh2:-125, ft2:-30, ua:-90, fa:-80, ua2:-90, fa2:-80};
const swap = p => ({torso:p.torso, neck:p.neck, th:p.th2, sh:p.sh2, ft:p.ft2, th2:p.th, sh2:p.sh, ft2:p.ft, ua:p.ua2, fa:p.fa2, ua2:p.ua, fa2:p.fa});
EX.walk = {
  name:'快走', gear:'有支撐的鞋', kind:'walk',
  tempo:'能講話、不能唱歌的速度',
  cues:['穿有足弓支撐的鞋','能講話、不能唱歌的速度','手自然擺動'],
  mistakes:['穿拖鞋或很軟的鞋','一開始就走很快'],
  note:'最安全的有氧。可以在外面走，也可以在家原地走。',
  focus:'速度剛好會喘',
  std:{ anchor:{mode:'ground', at:[0,5]}, ground:true,
    frames:[ F(W1,300,0), F(W2,300,0), F(swap(W1),300,0), F(swap(W2),300,0) ] }
};
EX.walk.simple = EX.walk.std;

/* 骨盆前傾改善：仰躺骨盆後傾、半跪髖屈肌伸展 */
EX.pelvictilt = {
  name:'仰躺骨盆後傾', gear:'瑜珈墊', kind:'reps', reps:10, min:6, max:15, holdEach:3,
  tempo:'吐氣壓下・停 3 秒',
  cues:['膝蓋彎曲，腳踩地','吐氣，肚臍往下沉，讓腰貼近地面','臀部不要抬起來'],
  mistakes:['用臀部把骨盆抬離地面','憋氣'],
  note:'學會控制骨盆位置，是改善骨盆前傾的第一步。手可以放在腰下面，感覺腰把手壓住。',
  focus:'腰貼近地面',
  std:{ anchor:{joint:'hip', at:[0,9]}, mat:true, tilt:true,
    frames:[ F(full(Object.assign({}, LIE, {ua:80, fa:-80, ua2:76, fa2:-84, tilt:0})),900,500), F(full(Object.assign({}, LIE, {ua:80, fa:-80, ua2:76, fa2:-84, tilt:1})),900,2200) ] },
  simple:{ label:'小幅度', desc:'只要感覺腰稍微往下貼就好，不用壓很用力。',
    anchor:{joint:'hip', at:[0,9]}, mat:true, tilt:true,
    frames:[ F(full(Object.assign({}, LIE, {ua:80, fa:-80, ua2:76, fa2:-84, tilt:0})),900,500), F(full(Object.assign({}, LIE, {ua:80, fa:-80, ua2:76, fa2:-84, tilt:0.55})),900,2200) ] }
};
const KNEEL = {torso:90, neck:90, th:-107, sh:180, ft:180, th2:-0.1, sh2:-89.8, ft2:0, ua:-90, fa:-90, ua2:-55, fa2:-45};
EX.hipflexor = {
  name:'半跪髖屈肌伸展', gear:'瑜珈墊（膝下可墊毛巾）', kind:'hold', secs:30, min:20, max:45, perSide:true, sides:['左膝跪地','右膝跪地'],
  tempo:'慢慢呼吸',
  cues:['後腳膝蓋跪在墊子上','先夾臀、把骨盆往後捲','身體再微微往前，大腿前側有拉感'],
  mistakes:['腰往前凹、肚子頂出去','往前衝太多，膝蓋超過腳尖很多'],
  note:'久坐會讓大腿前側的髖屈肌變緊，把骨盆往前拉。重點是夾臀捲骨盆，不是往前衝。',
  focus:'夾臀、骨盆往後捲',
  std:{ anchor:{joint:'kn', at:[0,6]}, mat:true,
    frames:[ F(full(KNEEL),1400,600), F(full(Object.assign({}, KNEEL, {torso:92, th:-118, th2:3.2, sh2:-100.5, ua:95, fa:95})),1400,3200) ] },
  simple:{ label:'扶椅子', desc:'手扶前方椅子穩住身體，往前的幅度小一點。',
    anchor:{joint:'kn', at:[0,6]}, mat:true,
    props:[{type:'box', under:'wr2', frame:0, gap:4, w:30, dx:4}],
    frames:[ F(full(Object.assign({}, KNEEL, {ua2:-15, fa2:-10})),1400,600), F(full(Object.assign({}, KNEEL, {torso:91, th:-112, th2:1.2, sh2:-94.5, ua2:-14, fa2:-9})),1400,3200) ] }
};

/* 腹部 */
EX.crunch = {
  name:'捲腹', gear:'瑜珈墊', kind:'reps', reps:10, min:6, max:15,
  tempo:'吐氣捲起 1 秒・停 1 秒・下 2 秒',
  cues:['膝蓋彎曲，腳踩地','吐氣，肚子出力把肩膀捲離地面','手往膝蓋方向滑，下背留在地上'],
  mistakes:['用手抱頭把脖子往前拉','整個人坐起來，用到大腿出力'],
  note:'只捲起上背，不用坐起來。脖子痠就把一手放在頭後面輕輕托著。',
  focus:'下背貼地、肩膀捲起',
  std:{ anchor:{joint:'hip', at:[0,9]}, mat:true, arrow:{j:'sh', a:0, b:1, off:[0,14]},
    frames:[ F(full(Object.assign({}, LIE, {torso2:180, ua:-3, fa:0})),1000,500), F(full(Object.assign({}, LIE, {torso:179, torso2:152, neck:145, ua:12, fa:12})),1800,700) ] },
  simple:{ label:'小幅度', desc:'肩膀離地一點點就好，先感覺肚子出力。',
    anchor:{joint:'hip', at:[0,9]}, mat:true, arrow:{j:'sh', a:0, b:1, off:[0,14]},
    frames:[ F(full(Object.assign({}, LIE, {torso2:180, ua:-3, fa:0})),1000,500), F(full(Object.assign({}, LIE, {torso:180, torso2:162, neck:158, ua:6, fa:6})),1600,600) ] }
};
EX.reversecrunch = {
  name:'反向捲腹', gear:'瑜珈墊', kind:'reps', reps:10, min:6, max:15,
  tempo:'捲起 1 秒・下 2 秒',
  cues:['躺著，膝蓋彎曲抬起來','吐氣，用下腹把骨盆往肚臍方向捲','慢慢放回，腰不要拱起來'],
  mistakes:['用腿甩上去','放下太快、腰離開地面'],
  note:'下腹出力把骨盆往後捲，也是在練骨盆後傾。手放兩側壓地面幫忙穩住。',
  focus:'用下腹捲骨盆',
  std:{ anchor:{joint:'sh', at:[0,9]}, mat:true, arrow:{j:'kn', a:0, b:1, off:[0,12]},
    frames:[ F(full({torso:180, torso2:180, neck:180, th:90, sh:0, ft:90, ua:-2, fa:0}),1200,400), F(full({torso:212, torso2:176, neck:176, th:125, sh:25, ft:115, ua:-2, fa:0}),1300,600) ] },
  simple:{ label:'腳跟點地', desc:'膝蓋彎曲，腳跟輕點地面再抬起，幅度小。',
    anchor:{joint:'sh', at:[0,9]}, mat:true, arrow:{j:'kn', a:0, b:1, off:[0,12]},
    frames:[ F(full({torso:180, torso2:180, neck:180, th:55, sh:-65, ft:10, ua:-2, fa:0}),1200,400), F(full({torso:180, torso2:180, neck:180, th:95, sh:-5, ft:80, ua:-2, fa:0}),1300,600) ] }
};
const CRAWL = {torso:9, neck:20, th:-90, sh:180, ft:180, th2:-90, sh2:180, ft2:180, ua:-90, fa:-90, ua2:-90, fa2:-90};
EX.birddog = {
  name:'鳥狗式', gear:'瑜珈墊', kind:'reps', reps:6, min:4, max:10, perSide:true, holdEach:2,
  tempo:'伸出停 2 秒・慢慢收回',
  cues:['手在肩膀下、膝蓋在髖部下','對側的手和腳慢慢往前、往後伸','背保持平，像背上放一杯水'],
  mistakes:['腳抬太高，腰往下凹','身體歪向一邊'],
  note:'四點跪姿比站著穩，練核心也順便練平衡。晃就先只伸手。',
  focus:'背保持平',
  std:{ anchor:{mode:'ground', at:[0,6]}, mat:true,
    frames:[ F(full(CRAWL),1300,300), F(full(Object.assign({}, CRAWL, {th:176, sh:178, ft:265, ua2:12, fa2:10})),1300,1500),
             F(full(CRAWL),1300,300), F(full(Object.assign({}, CRAWL, {th2:176, sh2:178, ft2:265, ua:12, fa:10})),1300,1500) ] },
  simple:{ label:'只伸手', desc:'膝蓋都留在地上，一次只把一隻手往前伸。',
    anchor:{mode:'ground', at:[0,6]}, mat:true,
    frames:[ F(full(CRAWL),1300,300), F(full(Object.assign({}, CRAWL, {ua2:12, fa2:10})),1300,1500),
             F(full(CRAWL),1300,300), F(full(Object.assign({}, CRAWL, {ua:12, fa:10})),1300,1500) ] }
};

/* 熱身 */
const MARCH0 = {torso:90, neck:90, th:-90, sh:-90, th2:-90, sh2:-90, ft:0, ft2:0, ua:-90, fa:-90, ua2:-90, fa2:-90};
const kneeUp = (o, near, th, sh, arm) => Object.assign({}, o, near
  ? {th, sh, ft:-20, ua:-90-arm, fa:-60-arm, ua2:-90+arm, fa2:-60+arm}
  : {th2:th, sh2:sh, ft2:-20, ua2:-90-arm, fa2:-60-arm, ua:-90+arm, fa:-60+arm});
const marchFrames = (th, sh, arm, t, h) => [ F(MARCH0,t,h), F(kneeUp(MARCH0,true,th,sh,arm),t,h), F(MARCH0,t,h), F(kneeUp(MARCH0,false,th,sh,arm),t,h) ];
EX.march = {
  name:'原地踏步', gear:'有支撐的鞋或赤腳', kind:'hold', secs:60, min:30, max:120,
  tempo:'輕鬆的速度',
  cues:['抬膝蓋，腳掌輕輕放下','手跟著自然擺動','身體挺直，正常呼吸'],
  mistakes:['腳重重踩地','駝背低頭'],
  note:'讓身體變熱、心跳慢慢上來。腳不穩可以一手扶牆。',
  focus:'腳輕輕落地',
  std:{ anchor:{mode:'ground', at:[0,5]}, frames: marchFrames(-55, -120, 25, 450, 80) },
  simple:{ label:'扶牆小步', desc:'一手扶牆，膝蓋抬低一點。', anchor:{mode:'ground', at:[0,5]}, frames: marchFrames(-70, -108, 12, 500, 80) }
};
const CIRC = a => S({ua:a, fa:a, ua2:a, fa2:a});
EX.armcircle = {
  name:'手臂繞大圈', gear:'徒手', kind:'hold', secs:30, min:20, max:45,
  tempo:'慢慢繞，前後各半',
  cues:['雙腳站穩，與肩同寬','手臂伸直慢慢繞大圈','前 15 秒往前、後 15 秒往後'],
  mistakes:['聳肩','繞太快甩手'],
  note:'活動肩膀，等一下推、拉的動作會比較順。',
  focus:'肩膀放鬆',
  std:{ anchor:{joint:'an', at:[0,5]}, frames:[ F(CIRC(-90),700,0), F(CIRC(30),700,0), F(CIRC(150),700,0), F(CIRC(270),0,0) ] },
  simple:{ label:'小圈', desc:'手肘彎曲，手放肩膀上繞小圈。', anchor:{joint:'an', at:[0,5]},
    frames:[ F(S({ua:-60, fa:100, ua2:-60, fa2:100}),600,0), F(S({ua:0, fa:150, ua2:0, fa2:150}),600,0), F(S({ua:40, fa:-140, ua2:40, fa2:-140}),600,0), F(S({ua:-20, fa:120, ua2:-20, fa2:120}),600,0) ] }
};
EX.hinge = {
  name:'徒手髖關節前彎', gear:'徒手', kind:'reps', reps:8, min:6, max:12,
  tempo:'慢慢來',
  cues:['手放大腿上','屁股往後推，身體往前傾','大腿後側有拉感就站起來'],
  mistakes:['彎腰駝背','膝蓋蹲太低'],
  note:'等一下硬舉的預演，不拿重量。',
  focus:'屁股往後推',
  std:{ anchor:{joint:'an', at:[0,5]}, arrow:{j:'hip', a:0, b:1, off:[-16,4]},
    frames:[ F(S({ua:-80, fa:-75}),1600,300), F(S({torso:45, ua:-95, fa:-80, th:-70, sh:-97, neck:35}),1300,300) ] }
};
EX.hinge.simple = EX.hinge.std;
EX.bwsquat = {
  name:'徒手深蹲到椅子', gear:'椅子', kind:'reps', reps:8, min:6, max:12,
  tempo:'慢慢來',
  cues:['雙手往前伸幫忙平衡','屁股輕碰椅子就站起來','膝蓋對準腳尖'],
  mistakes:['膝蓋往內夾','整個坐下去'],
  note:'等一下深蹲的預演，不拿重量。',
  focus:'膝蓋對準腳尖',
  std:{ anchor:{joint:'an', at:[0,5]}, arrow:{j:'hip', a:0, b:1, off:[-20,0]},
    props:[{type:'box', under:'hip', frame:1, gap:9, w:34, back:'left', dx:-4}],
    frames:[ F(S({ua:-80, fa:-80}),1600,300), F(S({torso:65, ua:-10, fa:-10, th:-35, sh:-108}),1200,250) ] }
};
EX.bwsquat.simple = EX.bwsquat.std;

/* 低衝擊 HIIT：不跳、雙腳不離地太久 */
EX.hiitmarch = {
  name:'快速抬膝踏步', gear:'有支撐的鞋', kind:'hold', secs:20, min:15, max:40,
  tempo:'越快越好，但不跳',
  cues:['快速交替抬膝','手用力前後擺','腳掌輕放，不要跺地'],
  mistakes:['變成跳躍','往後仰'],
  note:'高抬腿的低衝擊版：沒有跳起來，膝蓋和腳踝不會受衝擊。',
  focus:'快，但不跳',
  std:{ anchor:{mode:'ground', at:[0,5]}, frames: marchFrames(-25, -110, 45, 220, 0) },
  simple:{ label:'正常抬膝', desc:'膝蓋抬低一點、速度慢一點。', anchor:{mode:'ground', at:[0,5]}, frames: marchFrames(-55, -120, 30, 320, 0) }
};
const PUNCH0 = S({th:-84, th2:-98, sh:-90, sh2:-90, ua:-65, fa:95, ua2:-65, fa2:95});
EX.punch = {
  name:'站姿快速出拳', gear:'徒手（可拿最輕的啞鈴）', kind:'hold', secs:20, min:15, max:40,
  tempo:'左右快速交替',
  cues:['雙腳前後站穩，膝蓋微彎','左右手快速往前出拳','肚子出力，身體不要晃'],
  mistakes:['手肘打直鎖死','聳肩'],
  note:'腳不離地，心跳一樣衝得上來。',
  focus:'腳站穩、手出力',
  std:{ anchor:{mode:'ground', at:[0,5]},
    frames:[ F(PUNCH0,160,40), F(Object.assign({}, PUNCH0, {ua:-5, fa:0}),160,40), F(PUNCH0,160,40), F(Object.assign({}, PUNCH0, {ua2:-5, fa2:0}),160,40) ] },
  simple:{ label:'慢慢出拳', desc:'速度放慢，出拳時吐氣。', anchor:{mode:'ground', at:[0,5]},
    frames:[ F(PUNCH0,300,60), F(Object.assign({}, PUNCH0, {ua:-5, fa:0}),300,60), F(PUNCH0,300,60), F(Object.assign({}, PUNCH0, {ua2:-5, fa2:0}),300,60) ] }
};
EX.squatreach = {
  name:'深蹲上舉', gear:'椅子', kind:'hold', secs:20, min:15, max:40,
  tempo:'穩穩的節奏',
  cues:['屁股往後輕碰椅子','站起來時雙手往上伸','腳跟全程貼地'],
  mistakes:['膝蓋往內夾','碰椅子時直接坐下'],
  note:'用椅子當深度標記，不跳也能讓心跳上來。',
  focus:'腳跟貼地',
  std:{ anchor:{joint:'an', at:[0,5]}, arrow:{j:'wr', a:0, b:1, off:[10,0]},
    props:[{type:'box', under:'hip', frame:0, gap:9, w:34, back:'left', dx:-4}],
    frames:[ F(S({torso:65, ua:-10, fa:-10, ua2:-10, fa2:-10, th:-35, sh:-108}),700,80), F(S({ua:95, fa:95, ua2:95, fa2:95}),700,80) ] },
  simple:{ label:'淺蹲', desc:'椅子墊高，手只舉到肩膀高度。', anchor:{joint:'an', at:[0,5]}, arrow:{j:'wr', a:0, b:1, off:[10,0]},
    props:[{type:'box', under:'hip', frame:0, gap:9, w:34, back:'left', dx:-4}],
    frames:[ F(S({torso:73, ua:-20, fa:-20, ua2:-20, fa2:-20, th:-52, sh:-102}),800,80), F(S({ua:0, fa:0, ua2:0, fa2:0}),800,80) ] }
};
const INC = {torso:42, neck:45, th:-138, sh:-138, ft:-12, th2:-138, sh2:-138, ft2:-12, ua:-62, fa:-62, ua2:-62, fa2:-62};
EX.climber = {
  name:'扶桌登山者', gear:'穩固的桌子或流理台', kind:'hold', secs:20, min:15, max:40,
  tempo:'左右交替，不跳',
  cues:['雙手撐在穩固的桌邊','膝蓋輪流往胸口拉','身體保持一直線'],
  mistakes:['用跳的換腳','屁股翹太高'],
  note:'手撐高處比趴在地上輕鬆很多，也不用跳。桌子一定要穩、不會滑。',
  focus:'膝蓋往胸口拉',
  std:{ anchor:{joint:'wr', at:[0,49]}, props:[{type:'box', under:'wr', frame:0, gap:4, w:40, style:'table', dx:4}],
    frames:[ F(INC,260,40), F(Object.assign({}, INC, {th:-40, sh:-150, ft:-60}),260,40), F(INC,260,40), F(Object.assign({}, INC, {th2:-40, sh2:-150, ft2:-60}),260,40) ] },
  simple:{ label:'慢慢抬膝', desc:'一次一腳，慢慢把膝蓋往前抬。', anchor:{joint:'wr', at:[0,49]}, props:[{type:'box', under:'wr', frame:0, gap:4, w:40, style:'table', dx:4}],
    frames:[ F(INC,500,100), F(Object.assign({}, INC, {th:-65, sh:-160, ft:-70}),500,100), F(INC,500,100), F(Object.assign({}, INC, {th2:-65, sh2:-160, ft2:-70}),500,100) ] }
};

for (const id in EX){ EX[id].id = id; }

/* ---------- 足部特寫 ---------- */
function footSVG(v, P){
  const a = P.arch, sx = -6*a;
  const seat = v.seated;
  const d = `M30,-130 L28,-40 Q18,-30 18,-15 Q18,0 35,0 Q72,${-(4+26*a)} ${108+sx},0 L${140+sx},0 Q${156+sx},0 ${156+sx},-8 Q${156+sx},-14 ${146+sx},-15 L${118+sx},-24 Q${92+sx*0.5},${-(40+6*a)} 70,-62 L64,-130 Z`;
  let s = `<rect x="-20" y="0" width="210" height="6" fill="${C.mat}" rx="2"/>`;
  s += `<path d="${d}" fill="${C.skin}" stroke="${C.skin2}" stroke-width="2"/>`;
  // 腳趾
  s += `<path d="M${120+sx},-22 Q${132+sx},-20 ${146+sx},-15" fill="none" stroke="${C.skin2}" stroke-width="1.5"/>`;
  // 接觸點
  s += `<circle cx="32" cy="2" r="5" fill="${C.accent}"/><circle cx="${112+sx}" cy="2" r="5" fill="${C.accent}"/>`;
  // 足弓箭頭
  s += `<path d="M72,${-8-26*a} l0,${-(10+8*a)}" stroke="${C.accent}" stroke-width="3" stroke-linecap="round" marker-end="url(#hfArrow)" opacity="${0.35+0.65*a}"/>`;
  s += `<path d="M${132+sx},16 l-22,0" stroke="${C.accent}" stroke-width="3" stroke-linecap="round" marker-end="url(#hfArrow)" opacity="${0.35+0.65*a}"/>`;
  if (seat){ s += `<rect x="-10" y="-150" width="70" height="8" rx="3" fill="${C.chair}" opacity=".5"/>`; }
  return {svg:s, vb:[-25,-150,215,175]};
}

/* ---------- viewBox ---------- */
function computeVB(v){
  if (v.custom === 'foot') return [-25,-150,215,175];
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  const add=(x,y)=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);};
  const tot = v.frames.reduce((s,f)=>s+f.t+(f.h||0),0);
  for (let i=0;i<=40;i++){
    const j = place(v.anchor, poseAt(null, v.frames, tot*i/40));
    for (const k in j){ const p=j[k]; if (Array.isArray(p)) add(p[0],p[1]); }
    add(j.head[0]-L.head-2, j.head[1]+L.head+2); add(j.head[0]+L.head+2, j.head[1]-L.head);
    if (v.eq==='kb'||v.eq==='goblet') add(j.wr[0], j.wr[1]-27);
    if (v.eq==='db1'||v.eq==='db2') { add(j.wr[0]+9, j.wr[1]+9); add(j.wr[0]-9, j.wr[1]-9); }
  }
  for (const pr of (v._props||[])){
    if (pr.type==='box'){ add(pr.x-(pr.w||36)/2, 0); add(pr.x+(pr.w||36)/2, pr.top + (pr.back?42:0)); }
    if (pr.type==='wall'){ add(pr.x+10, 0); }
  }
  add(x0, 0);
  const pad = 14;
  x0-=pad; x1+=pad; y1+=pad; y0 = -10;
  let w = x1-x0, h = y1-y0;
  const asp = 1.2;
  if (w/h < asp){ const nw = h*asp; x0 -= (nw-w)/2; w = nw; }
  else { const nh = w/asp; y1 += (nh-h); h = nh; }
  return [x0, -y1, w, h];
}

function prep(v){
  if (v._ready) return v;
  if (!v.custom){
    v._props = (v.props||[]).map(pr=>{
      const j = place(v.anchor, v.frames[pr.frame||0].P);
      if (pr.type==='box') return Object.assign({}, pr, {x: j[pr.under][0]+(pr.dx||0), top: j[pr.under][1]-pr.gap});
      if (pr.type==='wall') return Object.assign({}, pr, {x: j[pr.at][0]+pr.gap});
      return pr;
    });
    if (v.arrow){
      const a = v.arrow, A = v.frames[a.a].P, B = v.frames[a.b].P, pts=[];
      for (let i=0;i<=14;i++){ const j = place(v.anchor, lerp(A,B,i/14)); const p = j[a.j]; pts.push([p[0]+a.off[0], p[1]+a.off[1]]); }
      // 只取中間 75%，看起來像提示箭頭
      v._arrow = pts.slice(2, 13);
    }
  }
  v._vb = computeVB(v);
  v._ready = true;
  return v;
}

function frameSVG(v, ms){
  prep(v);
  if (v.custom === 'foot') return footSVG(v, poseAt(null, v.frames, ms)).svg;
  const [vx,vy,vw,vh] = v._vb;
  let s = '';
  // 地板
  s += `<rect x="${vx}" y="0" width="${vw}" height="${vh}" fill="#EEEAE1"/>`;
  s += `<line x1="${vx}" y1="0" x2="${vx+vw}" y2="0" stroke="${C.floor}" stroke-width="1.5"/>`;
  if (v.ground){ const o = (ms*0.06)%24; for (let x=vx-24+(24-o); x<vx+vw; x+=24) s += `<line x1="${x}" y1="4" x2="${x+10}" y2="4" stroke="${C.floor}" stroke-width="2" stroke-linecap="round"/>`; }
  if (v.mat) s += `<rect x="${vx+8}" y="-2" width="${vw-16}" height="4" rx="2" fill="${C.mat}"/>`;
  for (const pr of v._props){
    if (pr.type==='box') s += propBox(pr, pr.x, pr.top);
    if (pr.type==='wall') s += `<rect x="${pr.x}" y="${vy}" width="${vx+vw-pr.x}" height="${-vy}" fill="${C.wall}"/><line x1="${pr.x}" y1="${vy}" x2="${pr.x}" y2="0" stroke="#D2CCBE" stroke-width="2"/>`;
  }
  if (v._arrow){
    const d = 'M' + v._arrow.map(P2).join(' L');
    s += `<path d="${d}" fill="none" stroke="${C.accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 6" opacity=".9"/>`;
    const n = v._arrow.length, b = v._arrow[n-1];
    s += `<path d="M${P2(v._arrow[n-3])} L${P2(b)}" stroke="${C.accent}" stroke-width="3" marker-end="url(#hfArrow)" fill="none"/>`;
  }
  const pose = poseAt(null, v.frames, ms);
  const j = place(v.anchor, pose);
  s += drawBody(j, v.eq);
  if (v.tilt){ // 腰下的空隙（前傾）→ 貼地（後傾）
    const t = pose.tilt||0, a = 1-t, hx = j.hip[0];
    s += `<path d="M${hx-4},-1 Q${hx-20},${-1-12*a} ${hx-38},-1 Z" fill="#EEEAE1"/>`;
    s += `<rect x="${hx-36}" y="-2.5" width="32" height="5" rx="2.5" fill="${C.accent}" opacity="${(0.85*t).toFixed(2)}"/>`;
    s += `<path d="M${hx-14},-42 l0,${(14+6*t).toFixed(1)}" stroke="${C.accent}" stroke-width="3" stroke-linecap="round" marker-end="url(#hfArrow)" opacity="${(0.35+0.65*t).toFixed(2)}"/>`;
  }
  return s;
}

const DEFS = `<defs><marker id="hfArrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.accent}"/></marker></defs>`;

/* 動畫元件：mount(svgEl, variant) 回傳 {stop} */
const live = new Set();
function mount(svg, v, opts={}){
  prep(v);
  const vb = v._vb;
  svg.setAttribute('viewBox', vb.map(n=>n.toFixed(1)).join(' '));
  svg.setAttribute('preserveAspectRatio','xMidYMid meet');
  svg.innerHTML = DEFS + '<g></g>';
  const g = svg.lastChild;
  const item = {svg, v, g, t0: performance.now() - (opts.offset||0), still: opts.still};
  g.innerHTML = frameSVG(v, opts.still!=null ? opts.still : 0);
  if (opts.still == null) live.add(item);
  return { stop(){ live.delete(item); } };
}
function tick(now){
  for (const it of live){
    if (!it.svg.isConnected){ live.delete(it); continue; }
    it.g.innerHTML = frameSVG(it.v, now - it.t0);
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

window.HF = { EX, mount, frameSVG, prep, place, poseAt, DEFS, C };
})();
