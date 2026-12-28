// Original music and sounds at 120 beats a minute, written to music.wav. Each sound names its moment in seconds.
// Drums: kick, hat, clap, boom. Notes: bass, pluck, pad. Moves: whoosh ends at its moment. The two notes of Blip: blip.
import fs from "node:fs";
const R=48000,T=JSON.parse(fs.readFileSync("ad.json","utf8")).seconds,N=Math.round(R*T),dry=[new Float64Array(N),new Float64Array(N)],wet=[new Float64Array(N),new Float64Array(N)],mus=[new Float64Array(N),new Float64Array(N)];
let sd=7;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/1073741823.5-1};
const add=(at,len,fn,g=1,{pan=0,send=0,bus=dry}={})=>{const a=Math.round(at*R);for(let i=0;i<len*R;i++){const n=a+i;if(n<0||n>=N)continue;const v=fn(i/R)*g;const l=v*Math.cos((pan+1)*Math.PI/4)*1.414,r=v*Math.sin((pan+1)*Math.PI/4)*1.414;bus[0][n]+=l;bus[1][n]+=r;wet[0][n]+=l*send;wet[1][n]+=r*send}};
const m=n=>440*2**((n-69)/12),S=Math.sin,P=2*Math.PI,E=Math.exp;
const kick=(t,g=.85)=>add(t,.35,x=>S(P*(48*x+ (1-E(-x*32))*5))*E(-x*9)+(x<.004?.4*rnd():0),g);
const hat=(t,g=.1,d=55)=>{let p=0;add(t,.12,x=>{const w=rnd(),o=w-p;p=w;return o*E(-x*d)},g,{pan:.25})};
const clap=(t,g=.3)=>{let a=0,b=0;add(t,.25,x=>{const w=rnd();a+=.35*(w-a);b+=.08*(a-b);return (a-b)*(E(-x*22)+(x<.03?S(x*600)**2:0))*2},g,{send:.35})};
const bass=(t,n,l=.2,g=.4)=>{const f=m(n);add(t,l+.05,x=>Math.tanh(1.6*(S(P*f*x)+.35*S(P*2*f*x)*E(-x*12)))*Math.min(1,x*200)*(x>l?1-(x-l)/.05:1)*E(-x*2.5),g,{bus:mus})};
const pluck=(t,n,g=.13,pan=0)=>{const f=m(n);add(t,.6,x=>(S(P*f*x+1.6*E(-x*14)*S(P*2*f*x))*E(-x*7))*Math.min(1,x*400),g,{pan,send:.4,bus:mus})};
const pad=(t,l,ns,g=.05)=>ns.forEach((n,i)=>[-.1,.1].forEach(d=>{const f=m(n+d);let lp=0;add(t,l,x=>{const w=((f*x)%1)*2-1;lp+=.06*(w-lp);return lp*Math.min(1,x*5)*Math.min(1,(l-x)*4)},g*2,{pan:d*6,send:.5,bus:mus})}));
const blip=(t,g=.3)=>[[0,88],[.1,95]].forEach(([d,n])=>add(t+d,.5,x=>S(P*m(n)*x+.6*E(-x*30)*S(P*3*m(n)*x))*E(-x*11)*Math.min(1,x*800),g,{send:.6}));
const whoosh=(t,l,g=.35)=>{let a=0,b=0;add(t-l,l+.12,x=>{const k=Math.min(1,x/l),c=.02+.3*k*k;const w=rnd();a+=c*(w-a);b+=c*.3*(a-b);return (a-b)*(x<l?k**2:1-(x-l)/.12)*2.5},g,{send:.2})};
const boom=(t,g=.7)=>{add(t,1.1,x=>S(P*(38*x+(1-E(-x*18))*4))*E(-x*4),g);let a=0;add(t,.3,x=>{a+=.2*(rnd()-a);return a*E(-x*16)*2},g*.6,{send:.5})};
const chords=[[45,[57,60,64,67]],[41,[57,60,65,69]],[48,[55,60,64,67]],[43,[55,59,62,67]]];
blip(.1,.34);
for(let b=0;b<17;b++){const t=b*.5,c=chords[(b>>2)%4];if(t>=.5&&!(t>=4&&t<5)){kick(t);hat(t+.25,.12);if(b%2)clap(t,.26)}
 if(t>=2&&!(t>=4.5&&t<5.5)){hat(t+.125,.05,90);hat(t+.375,.06,90);[0,.25,.375].forEach((o,i)=>bass(t+o,c[0]-12+(i===2?12:0),.13,.36));[0,.125,.25,.375].forEach((o,i)=>pluck(t+o,c[1][(i+b)%4]+12,.09,i%2?.4:-.4))}}
pad(0,2,[57,64,67],.035);pad(2,2.5,chords[1][1],.04);pad(5.5,1.5,chords[2][1],.05);pad(7,1.5,chords[3][1],.05);
whoosh(1.95,.6,.5);[2.1,2.35,2.6].forEach((t,i)=>add(t+.12,.1,x=>S(P*(190+i*40)*x)*E(-x*45),.4,{send:.2}));whoosh(3.7,.55,.4);
add(5,.05,x=>(rnd()*.5+S(P*1900*x))*E(-x*120),.45,{send:.3});whoosh(5.45,.42,.5);boom(5.5,.75);blip(6.02,.13);whoosh(6.95,.3,.4);[7,7.5,8].forEach(t=>boom(t,.32));
pad(8.5,1.7,[60,64,67,71],.045);pluck(8.5,79,.13);pluck(9,76,.09,.3);pluck(9.5,83,.07,-.3);whoosh(10,.45,.3);
boom(10,.6);blip(10.12,.32);pad(10,3.2,[45,57,60,64,71],.055);[72,76,79,83].forEach((n,i)=>pluck(10+i*.125,n,.09,i%2?.4:-.4));
const duck=n=>{const t=n/R;if(t<.5||t>8.5||(t>=4&&t<5))return 1;const p=t%.5;return .4+.6*Math.min(1,p/.2)};
const rv=[[.0297,.0371,.0411,.0437],[.0313,.0359,.0397,.0453]];
const out=rv.map((ds,c)=>{const o=new Float64Array(N);for(const d of ds){const L=Math.round(d*R),b=new Float64Array(L);let j=0,lp=0;for(let n=0;n<N;n++){const y=b[j];lp+=.4*(y-lp);b[j]=wet[c][n]+lp*.8;j=(j+1)%L;o[n]+=y*.16}}for(let n=0;n<N;n++){const f=Math.min(1,(T-n/R)/.9);o[n]=Math.tanh((o[n]+dry[c][n]+mus[c][n]*duck(n))*.85)*f}return o});
const b=Buffer.alloc(44+N*4);b.write("RIFF",0);b.writeUInt32LE(36+N*4,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(R,24);b.writeUInt32LE(R*4,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(N*4,40);
for(let n=0;n<N;n++)for(let c=0;c<2;c++)b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,out[c][n]))*32000),44+n*4+c*2);fs.writeFileSync("music.wav",b);
