// Pure attendance helpers; no school data or persistence.
export const weekdays=["रविवार","सोमवार","मंगळवार","बुधवार","गुरुवार","शुक्रवार","शनिवार"];
export function attendanceCalendar(year=2026){
 if(!Number.isInteger(year)||year<1900||year>9998)throw new Error("Invalid year");
 const start=Date.UTC(year,3,1),end=Date.UTC(year+1,3,1),rows=[];
 for(let t=start;t<end;t+=86400000){const d=new Date(t);rows.push({date:d.toISOString().slice(0,10),weekday:weekdays[d.getUTCDay()],monthIndex:(d.getUTCMonth()+9)%12+1,sunday:d.getUTCDay()===0});}
 return rows;
}
export function attendanceTotals(rows){
 const numeric=v=>typeof v==="number"&&Number.isFinite(v)?v:0;
 return rows.reduce((a,r)=>({primary:a.primary+numeric(r.primary),upper:a.upper+numeric(r.upper)}),{primary:0,upper:0});
}
