"use strict";
const col=s=>[...s].reduce((v,c)=>26*v+c.charCodeAt(0)-64,0);
const letter=n=>n>0?letter(Math.floor((n-1)/26))+String.fromCharCode(65+(n-1)%26):'';
const iso=n=>new Date((n-25569)*86400000).toISOString().slice(0,10);
const serial=s=>Date.parse(s)/86400000+25569;
const prec={'=':1,'<>':1,'>':1,'<':1,'>=':1,'<=':1,'&':2,'+':3,'-':3,'*':4,'/':4,':':6};
function compile(f,s,row,dx,dy,names){
 let t=f.match(/"[^"]*"|'[^']+'!|[\u0900-\u097f]+!|\$?[A-Z]+(?:\$?\d+)?|\d+(?:\.\d+)?|<>|>=|<=|[^\s]/g),i=0;
 function expr(min=1,sh=s){
  let k=t[i++],a;
  if(k.endsWith('!')){sh=names.indexOf(k.slice(0,-1).replaceAll("'",""));if(sh<0)throw Error(k);k=t[i++]}
  if(k==='('){a=expr();if(t[i++]!==')')throw Error(f)}
  else if(k==='-')a=['-',0,expr(5)];
  else if(t[i]==='('){
   i++;a=[k];if(t[i]!==')'){a.push(expr());while(t[i]===','){i++;a.push(expr())}}
   if(t[i++]!==')')throw Error(f);
   if(k==='ROW')a=row;
  }else if(k[0]==='"')a=k.slice(1,-1);
  else if(!isNaN(+k))a=+k;
  else{
   let [,cx,c,cy,r]=k.match(/^(\$?)([A-Z]+)(\$?)(\d*)$/);
   a={s:sh,x:col(c)+(cx?0:dx),y:r?+r+(cy?0:dy):1,whole:!r}
  }
  while(prec[t[i]]>=min){
   let op=t[i++],b=expr(prec[op]+1,op===':'?sh:s);
   a=[op,a,b]
  }
  return a
 }
 let result=expr();if(i!==t.length)throw Error(f);return result
}
function calculator(book){
 const num=Number.isFinite,txt=v=>v??'',map=(v,fn)=>Array.isArray(v)?v.map(fn):fn(v);
 const time=x=>new Date((x-25569)*86400000);
 function bin(op,a,b){
  if(Array.isArray(a))return a.map((v,i)=>bin(op,v,Array.isArray(b)?b[i]:b));
  if(Array.isArray(b))return b.map(v=>bin(op,a,v));
  if(op==='&')return String(txt(a))+txt(b);
  if(a==null)a=typeof b==='string'?'':0;
  if(b==null)b=typeof a==='string'?'':0;
  if(typeof a!==typeof b && [1].includes(prec[op])){a=+(typeof a==='string');b=+(typeof b==='string')}
  switch(op){
   case '+':return +a + +b;case '-':return a-b;case '*':return a*b;case '/':if(!+b)throw Error('DIV');return a/b;
   case '=':return a===b;case '<>':return a!==b;case '<':return a<b;case '>':return a>b;case '<=':return a<=b;case '>=':return a>=b
  }
 }
 function cell(s,k){
  let c=book[s].cells[k];if(!c)return null;
  if(!c.f)return c.v;
  if(c.done)return c.val;
  if(c.busy)throw Error('cycle '+s+k);
  c.busy=true;
  try{let v=ev(c.a);if(typeof v==='number'&&!num(v))throw Error(k);c.val=v??0;c.done=true;return c.val}finally{c.busy=false}
 }
 function range(a){
  let l=ev(a[1],true),r=ev(a[2],true);
  return {...l,end:r.whole?book[l.s].nr:r.y,right:r.x}
 }
 function ev(a,ref=false){
  if(a==null||typeof a!=='object')return a;
  if(a.x)return ref?a:cell(a.s,letter(a.x)+a.y);
  let [k,p,q,r]=a;
  if(k==='IF')return ev(p)?ev(q):ev(r);
  if(k==='IFERROR'){try{return ev(p)}catch{return ev(q)}}
  if(k===':'){
   let h=range(a);if(ref)return h;
   let {s,x,y,end,right}=h,key=[x,y,end,right].join(),cache=book[s].cache;
   if(cache[key])return cache[key];
   let v=[];for(let j=y;j<=end;j++)for(let i=x;i<=right;i++)v.push(cell(s,letter(i)+j));
   return cache[key]=v
  }
  if(k==='INDEX'){
   let h=ev(p,true),x=h.x+(r===undefined?0:+ev(r)-1),y=h.y+ +ev(q)-1;
   if(x>h.right||y>h.end||y<h.y||x<h.x)throw Error('index');
   return ref?{s:h.s,x,y}:cell(h.s,letter(x)+y)
  }
  if(prec[k])return bin(k,ev(p),ev(q));
  let args=a.slice(1).map(n=>ev(n)),[x,y,z]=args;
  switch(k){
   case 'SUMPRODUCT':case 'SUM':return args.flat().reduce((v,n)=>num(n)?v+n:v,0);
   case 'MIN':case 'MAX':return Math[k.toLowerCase()](...args.flat().filter(num));
   case 'COUNT':return args.flat().filter(num).length;
   case 'AND':return args.every(Boolean);case 'OR':return args.some(Boolean);
   case 'N':return num(x)?x:0;
   case 'ISNUMBER':return map(x,num);
   case 'SEARCH':{let n=String(y).indexOf(x);return n<0?null:n+1}
   case 'MATCH':{let n=y.indexOf(x);if(n<0)throw Error('match');return n+1}
   case 'INT':return Math.floor(x);case 'MOD':return ((x%y)+y)%y;
   case 'ROUND':case 'ROUNDUP':{let m=10**y,b=+(Math.abs(x)*m).toPrecision(15);return Math.sign(x)*(k==='ROUND'?Math.round(b):Math.ceil(b))/m}
   case 'DATE':return Date.UTC(x,y-1,z)/86400000+25569;
   case 'EDATE':case 'EOMONTH':{
    let d=time(x),last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+y+1,0));
    if(k==='EDATE')last.setUTCDate(Math.min(last.getUTCDate(),d.getUTCDate()));return +last/86400000+25569}
   case 'MONTH':return time(x).getUTCMonth()+1;case 'DAY':return time(x).getUTCDate();case 'YEAR':return time(x).getUTCFullYear();
   case 'WEEKDAY':return y===2?(time(x).getUTCDay()||7):time(x).getUTCDay()+1;
   case 'TEXT':return iso(x).split('-').reverse().join(y[2]);
   case 'COUNTIFS':case 'COUNTIF':case 'SUMIFS':{
    let values=k==='SUMIFS'?args.shift():null,total=0,tests=[];
    for(let j=0;j<args.length;j+=2){
     let a=args[j],b=args[j+1],m=String(b).match(/^(<=|>=|<>|>|<|=)(.*)$/);
     tests.push(m?i=>num(a[i])&&bin(m[1],a[i],+m[2]):i=>a[i]===b)
    }
    outer:for(let i=0;i<args[0].length;i++){
     for(let t of tests)if(!t(i))continue outer;
     total+=values?(num(values[i])?values[i]:0):1
    }return total}
   default:throw Error(k)
  }
 }
 return function recalc(){
  for(let sh of book){sh.cache={};for(let c of sh.fs)c.done=false}
  for(let [s,sh] of book.entries())for(let c of sh.fs)try{cell(s,c.key)}catch(e){throw Error([sh.name,c.key,c.f,e.message].join(' '))}
 }
}
