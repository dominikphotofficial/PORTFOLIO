import {initializeTestEnvironment,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,setDoc,updateDoc,writeBatch,serverTimestamp,Timestamp} from 'firebase/firestore';
const e=await initializeTestEnvironment({projectId:'demo-portfolio',firestore:{host:'127.0.0.1',port:8080}});
const owner=e.authenticatedContext('admin',{email:'info@dominikphotofficial.lt',email_verified:true}).firestore();
const staff=e.authenticatedContext('staff',{email:'staff@example.org',email_verified:true}).firestore(),guest=e.unauthenticatedContext().firestore();
// The fullest invitation the admin panel can create. Firestore stops a request after 1000 rule
// expressions, so photos have to be tested together with every optional field.
const invite=(token,extra={})=>({token,clientName:'Laura',type:'service',sessionTag:'Portretai',location:'Kaunas',socialNetwork:'instagram',sessionDate:'2026-12-20',orderId:'order1',orderCollection:'manual',language:'lt',galleryUrl:'https://example.org/g',reviewLink:'https://instagram.com/x',externalLinks:Array.from({length:5},(_,i)=>({label:'Link '+i,url:'https://example.org/'+i})),personalNote:'Note',allowClientPhotos:true,used:false,reviewId:'',expiresAt:Timestamp.fromMillis(Date.now()+864e5),createdAt:serverTimestamp(),updatedAt:serverTimestamp(),...extra});
const photo=(token,n=0)=>`https://firebasestorage.googleapis.com/v0/b/tfp-form.firebasestorage.app/o/review_token_uploads%2F${token}%2F${n}.webp?alt=media&token=abc`;
const review=(token,extra={})=>({clientName:'Laura',rating:5,comment:'Labai patiko',date:'2026-12-20',type:'service',sessionTag:'Portretai',location:'Kaunas',socialNetwork:'instagram',reviewLink:'https://instagram.com/x',status:'pending',publicationStatus:'pending',verificationStatus:'verified',verificationMethod:'invitation_token',consentToPublish:true,visible:false,createdAt:serverTimestamp(),submittedAt:serverTimestamp(),token,orderId:'order1',photos:[0,1,2].map(n=>photo(token,n)),photoConsent:true,...extra});
let n=0;
async function submit(inviteExtra={},reviewExtra={},tokenExtra={}){
 const token='invitation'+(++n),b=writeBatch(guest);
 await setDoc(doc(owner,'review_tokens/'+token),invite(token));
 if(Object.keys(inviteExtra).length)await e.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),'review_tokens/'+token),inviteExtra));
 b.set(doc(guest,'reviews/r'+n),review(token,typeof reviewExtra==='function'?reviewExtra(token):reviewExtra));
 b.update(doc(guest,'review_tokens/'+token),{used:true,usedAt:serverTimestamp(),reviewId:'r'+n,...tokenExtra});
 return b.commit();
}
try{
await yes(submit());
await yes(submit({}, {photos:[]}));
await no(submit({used:true}));
await no(submit({expiresAt:Timestamp.fromMillis(Date.now()-1000)}));
await no(submit({allowClientPhotos:false}));
await no(submit({type:'tfp'}));
await no(submit({}, {photoConsent:false}));
await no(submit({}, {visible:true}));
await no(submit({}, {status:'published'}));
await no(submit({}, {featured:true}));
await no(submit({}, {photos:['https://example.org/a.jpg']}));
await no(submit({}, {photos:[photo('anotherinvite')]}));
await no(submit({}, t=>({photos:[photo(t),'https://example.org/a.jpg']})));
await no(submit({}, t=>({photos:[0,1,2,3].map(i=>photo(t,i))})));
await no(submit({}, {}, {clientName:'Changed'}));
await no(submit({}, {}, {reviewId:'other'}));
await no(updateDoc(doc(guest,'review_tokens/invitation1'),{used:false}));
await setDoc(doc(owner,'admin_team/staff'),{name:'Test',active:true,permissions:['Atsiliepimai'],role:'manager',status:'active',email:'staff@example.org',uid:'staff'});
for(const db of [owner,staff]){
 await yes(updateDoc(doc(db,'reviews/r1'),{photos:[0,1,2,3].map(i=>photo('invitation1',i)),updatedAt:serverTimestamp()}));
 await no(updateDoc(doc(db,'reviews/r1'),{photos:['javascript:alert(1)']}));
 await no(updateDoc(doc(db,'reviews/r1'),{photos:Array(5).fill(photo('invitation1'))}));
 await yes(updateDoc(doc(db,'review_tokens/invitation1'),{personalNote:'Edited',updatedAt:serverTimestamp()}));
 await no(updateDoc(doc(db,'review_tokens/invitation1'),{language:'xx'}));
}
// Every field and five links, created by a team member rather than the owner.
await yes(setDoc(doc(staff,'review_tokens/staffinvite1'),invite('staffinvite1')));
await no(setDoc(doc(staff,'review_tokens/staffinvite2'),invite('staffinvite2',{externalLinks:[{label:'x',url:'javascript:alert(1)'}]})));
await no(setDoc(doc(staff,'review_tokens/staffinvite2'),invite('staffinvite2',{externalLinks:Array(6).fill({label:'x',url:'https://example.org'})})));
await no(setDoc(doc(staff,'review_tokens/staffinvite2'),invite('staffinvite2',{unknown:1})));
await no(setDoc(doc(guest,'review_tokens/guestinvite1'),invite('guestinvite1')));
// Permissions: other sections, inactive members and strangers have no access.
await no(updateDoc(doc(staff,'settings/reviews'),{visible:'yes'}));
for(const [id,member] of [['limited',{active:true,permissions:['VMI']}],['inactive',{active:false,permissions:['all']}],['stranger',null]]){
 if(member)await setDoc(doc(owner,'admin_team/'+id),{name:'Test',role:'manager',status:'active',email:id+'@example.org',uid:id,...member});
 const db=e.authenticatedContext(id,{email:id+'@example.org',email_verified:true}).firestore();
 await no(updateDoc(doc(db,'reviews/r1'),{visible:true}));
 await no(setDoc(doc(db,'review_tokens/'+id+'invite1'),invite(id+'invite1')));
}
await no(updateDoc(doc(guest,'reviews/r1'),{visible:true}));
console.log('PASS invited reviews with photos, invitation limits, moderation');
}finally{await e.cleanup();}
