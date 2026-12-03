# Builds FREE vs FULL comparison images for itch free pages.
from PIL import Image, ImageDraw, ImageFont, ImageOps
import os
OUT=os.path.dirname(os.path.abspath(__file__))
F='F:/UnityProject2026/BluePuddingKitTemplate/BlenderModels/fonts/LilitaOne-Regular.ttf'
BODY='C:/Windows/Fonts/segoeuib.ttf'
def font(p,s): return ImageFont.truetype(p,s)
PACKS={
 'konbini':dict(free='D:/Joseph整理/04_遊戲與素材包/免費版_挑選總覽/04_便利商店_正面.png',
  full='C:/Users/newto/AppPages/itch-art/konbini/big/s_store1.jpg',
  fl=['Snack aisle + end cap','Instant noodles & 2 L drinks','Baskets + demo scene'],
  ul=['400+ products, 4 store brands','Fridges, freezers, checkout','Full store + 3 layouts','Opening doors & lids']),
 'ramen':dict(free='F:/UnityProject2026/AsianStreetMarketKit/Release/itch/shot01_sampler_overview.png',
  full='C:/Users/newto/AppPages/itch-art/ramen/big/01.jpg',
  fl=['Complete bowl of shoyu ramen','Bowl, chopsticks, spoon, cup','Lantern, ticket + coin'],
  ul=['Modular shop: walls, counter','Working kitchen + noodle boiler','Layered bowls & toppings','Day + night demo scene']),
}
W,H=1200,730; PW=570; PH=340
for k,p in PACKS.items():
  im=Image.new('RGB',(W,H),(16,24,43)); d=ImageDraw.Draw(im)
  t='FREE VERSION  vs  FULL PACK'
  tf=font(F,58); tw=d.textlength(t,font=tf); d.text(((W-tw)/2,26),t,font=tf,fill=(255,255,255))
  for i,(src,tag,col,lines,mark) in enumerate([(p['free'],'FREE  -  THIS DOWNLOAD',(46,178,94),p['fl'],'+'),(p['full'],'FULL PACK',(255,181,71),p['ul'],'+')]):
    x=20+i*(PW+40); y=120
    s=ImageOps.fit(Image.open(src).convert('RGB'),(PW,PH),centering=(0.5,0.5))
    d.rounded_rectangle((x-6,y-6,x+PW+6,y+PH+6),14,fill=col); im.paste(s,(x,y))
    bf=font(F,32); bw=d.textlength(tag,font=bf)
    d.rounded_rectangle((x+14,y+14,x+34+bw,y+64),10,fill=col); d.text((x+24,y+18),tag,font=bf,fill=(16,24,43))
    lf=font(BODY,30); ly=y+PH+28
    for l in lines:
      d.ellipse((x+4,ly+8,x+26,ly+30),fill=col); d.text((x+40,ly),l,font=lf,fill=(235,240,250)); ly+=50
  # arrow between
  d.polygon([(W/2-16,290),(W/2+16,310),(W/2-16,330)],fill=(255,181,71))
  im.save(os.path.join(OUT,f'{k}.jpg'),quality=88)
  print('ok',k)
