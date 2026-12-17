import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,deleteDoc,serverTimestamp,writeBatch,collection,query,where,getDocs} from 'firebase/firestore';
const e=await initializeTestEnvironment({projectId:'demo-portfolio',firestore:{host:'localhost',port:8080}});
const owner=e.authenticatedContext('admin',{email:'info@dominikphotofficial.lt',email_verified:true}).firestore();
const staff=e.authenticatedContext('staff',{email:'staff@example.org',email_verified:true}).firestore(),guest=e.unauthenticatedContext().firestore();
try{
const path='client_documents/service_fixture_contract';
await assertSucceeds(setDoc(doc(owner,path),{html:'Žąsis',updatedAt:serverTimestamp()}));
await assertFails(getDoc(doc(guest,path)));await assertFails(setDoc(doc(guest,path),{html:'test',updatedAt:serverTimestamp()}));
const member={name:'Test',active:true,permissions:['Užsakymai'],role:'manager',status:'invited',email:'staff@example.org'};
await setDoc(doc(owner,'admin_team/invite'),member);
await assertSucceeds(getDocs(query(collection(staff,'admin_team'),where('email','==',member.email))));
const batch=writeBatch(staff);batch.set(doc(staff,'admin_team/staff'),{...member,inviteId:'invite',status:'active',uid:'staff'});batch.delete(doc(staff,'admin_team/invite'));await assertSucceeds(batch.commit());
await assertSucceeds(getDoc(doc(staff,path)));
await assertFails(setDoc(doc(guest,'portfolio_albums/test'),{title:'Test'}));
console.log('PASS private document access, legitimate invitation activation, album ownership');
}finally{await e.cleanup();}
