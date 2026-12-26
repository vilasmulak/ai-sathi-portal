export function serviceState({service,user,plan,admin,request,offering,failed=false,now=Date.now()}){
 const price=service==='poshan'?299:(offering?.enabled===true&&Number.isSafeInteger(offering.amountINR)&&offering.amountINR>0?offering.amountINR:(!user||user.emailVerified!==true)?299:null);
 const common={price,active:false,owner:false,expires:null,action:'सेवा उघडा'};
 if(!user)return {...common,kind:'guest',label:'लॉगिन आवश्यक',detail:'एकाच AI साथी खात्यातून प्रवेश करा.',action:'लॉगिन करा'};
 if(failed)return {...common,kind:'unknown',label:'स्थिती तपासता आली नाही',detail:'नोंदी सुरक्षित आहेत. सेवेत जाऊन पुन्हा तपासा.',action:'स्थिती तपासा'};
 const verified=user.emailVerified===true, isOwner=verified&&!!user.email&&admin?.email===user.email;
 if(isOwner)return {...common,price:0,kind:'owner',label:'आजीवन मोफत',detail:'व्यवस्थापक खाते • शुल्क नाही',active:true,owner:true,action:'सेवा उघडा'};
 if(!verified&&service==='cce')return {...common,kind:'verify',label:'ई-मेल पडताळणी आवश्यक',detail:'डेमो व सुरक्षित प्रवेशासाठी ई-मेल पडताळा.',action:'सेवा उघडा'};
 const ms=x=>{try{return typeof x?.toMillis==='function'?x.toMillis():typeof x==='number'?x:NaN}catch{return NaN}};
 const trial=plan?.trial===true, expiry=trial?ms(plan.startsAt)+7*86400000:ms(plan?.expiresAt);
 const active=(trial?verified:plan?.active===true)&&Number.isFinite(expiry)&&expiry>now;
 if(active)return {...common,kind:trial?'trial':'paid',label:trial?'मोफत डेमो सक्रिय':'सदस्यत्व सक्रिय',detail:'वैधता',expires:expiry,active:true,action:'सेवा उघडा'};
 if(service==='cce'&&offering?.enabled!==true)return {...common,kind:'closed',label:'सदस्यत्व सध्या बंद',detail:'तुमची जतन केलेली माहिती सुरक्षित आहे. नवीन पैसे भरू नका.',action:'स्थिती पाहा'};
 if(request?.status==='pending')return {...common,kind:'pending',label:'पेमेंट पडताळणी प्रलंबित',detail:'पुन्हा पैसे भरू नका. संबंधित सेवेत स्थिती पाहा.',action:'विनंतीची स्थिती'};
 if(!verified&&!plan)return {...common,kind:'verify',label:'ई-मेल पडताळणी आवश्यक',detail:'डेमो व सुरक्षित प्रवेशासाठी ई-मेल पडताळा.',action:'सेवा उघडा'};
 if(plan)return {...common,kind:'expired',label:'सदस्यत्वाची मुदत संपली',detail:'जतन केलेल्या नोंदी कायम आहेत. नूतनीकरण स्वतंत्र आहे.',action:'नूतनीकरण करा'};
 if(request?.status==='declined')return {...common,kind:'declined',label:'मागील विनंती मंजूर नाही',detail:'संबंधित सेवेत विनंतीची स्थिती तपासा.',action:'स्थिती पाहा'};
 return {...common,kind:'available',label:'सदस्यत्व उपलब्ध',detail:'फक्त ही सुविधा निवडा. पात्र असल्यास ७ दिवस मोफत डेमो.',action:'डेमो / सदस्यत्व'};
}
export const accessUrl={poshan:'pm-poshan.html',cce:'cce.html?v=299-preview1'};
export function selectedLogin(service){return 'login.html?next='+encodeURIComponent(accessUrl[service]||'education.html')}
export function servicesFor(filter,states){return ['poshan','cce','pat','hpc','management'].filter(id=>filter==='all'||(filter==='active'&&states[id]?.active===true)||(filter==='other'&&states[id]?.active!==true))}
