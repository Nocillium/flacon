/**
 * Runs inline, before any bundle: on a first visit the welcome is painted straight from the HTML, with a picture of
 * the bottle exactly where the 3D one will appear. `__poster` mirrors place() in stage.ts; keep the two in step.
 */
export const BOOT = `(()=>{try{
var d=document.documentElement,g=function(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}};
window.__poster=function(el,step){var w=innerWidth,h=innerHeight,V=4.8231,a=V*w/h,wide=w>860||w>h*1.25,side=step%2?1:-1,s,y,x=side*a*(wide?.245:.07);
if(wide){s=Math.min(1.12,a*.4/1.9);y=-.12}else{var t=el.parentElement.querySelector(".wsay section > :first-child"),f=t?t.getBoundingClientRect().top+scrollY:h*.55,room=Math.max(120,f-88),u=V/h;s=Math.min(room*u/2.95,a*.66/1.7);y=V/2-(66+room/2)*u-.03*s}
var H=3.6*s/V*h;el.style.height=H+"px";el.style.width=H*.9+"px";el.style.left=(w/2+x/V*h)+"px";el.style.top=(h/2-(y+.08*s)/V*h)+"px";var r=el.parentElement.style;r.setProperty("--gx",(w/2+x/V*h)+"px");r.setProperty("--gy",(h/2-(y+.1)/V*h)+"px");r.setProperty("--gr",(wide?.8:.614)*h+"px")};
if(/^\\/(privacy|rules)$/.test(location.pathname)||localStorage.getItem("flacon.welcomed")!==null||g("flacon.owner")||(g("flacon.cabinet.v1")||{}).profile)return;
var n=new Date().getHours(),p=n>=5&&n<12?"morning":n>=12&&n<17?"afternoon":n>=17&&n<21?"evening":"night";
d.dataset.first=p;addEventListener("DOMContentLoaded",function(){var t=document.querySelector("meta[name=theme-color]");if(t)t.content={morning:"#352d25",afternoon:"#2c3c36",evening:"#37231c",night:"#151d2c"}[p]});var l=document.createElement("link");l.rel="preload";l.as="image";l.href="/welcome/"+p+".webp";l.fetchPriority="high";document.head.appendChild(l);var m=document.createElement("link");m.rel="preload";m.as="image";m.crossOrigin="anonymous";m.href="/welcome/studio.webp";document.head.appendChild(m);
addEventListener("click",function(e){if(e.target.closest&&e.target.closest(".wboot .btn"))window.__queued=true},true);
}catch(e){}})()`;
/** Placed right after the boot markup, so the picture is in position at the very first paint. */
export const BOOT_PLACE = `(()=>{try{var p=document.documentElement.dataset.first,b=document.querySelector(".wboot .wposter");if(p&&b){b.firstElementChild.src="/welcome/"+p+".webp";b.closest(".wboot").dataset.light=p;var put=function(){if(b.isConnected)window.__poster(b,0)};put();addEventListener("resize",put);document.fonts&&document.fonts.ready.then(put);document.fonts&&document.fonts.addEventListener&&document.fonts.addEventListener("loadingdone",put)}}catch(e){}})()`;
