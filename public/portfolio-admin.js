import { db } from '/firebase-config.js';
import {collection,doc,getDoc,getDocs,setDoc,addDoc,updateDoc,deleteDoc,writeBatch,query,where} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
const root = document.querySelector('#content-tab'), el = id => root.querySelector('#'+id);
const status = message => {el('content-status').textContent = message;};
const pages = await fetch('/portfolio-fields.json').then(r=>r.json());
const page=el('content-page'), field=el('content-field'), text=el('content-value'), album=el('photo-album');
for (const path of Object.keys(pages)) {
    page.add(new Option(path,path));
    if (['index.html','services.html','tfp-booking.html','biography.html'].includes(path)||path.startsWith('albums/')) album.add(new Option(({'services.html':'Paslaugos · bendri pavyzdžiai','tfp-booking.html':'TFP · pavyzdžiai','biography.html':'Biografija','index.html':'Pradžia'})[path]||path,path.split('/').pop().replace('.html','')));
}
album.add(new Option('Frozen Time','frozen-time'));
for(const [key,name] of Object.entries({photo_mini:'Mini fotosesija',photo_standard:'Standartinė fotosesija',photo_maxi:'Maksi fotosesija',video_basic:'Vaizdo filmavimas'}))album.add(new Option('Paslaugos · '+name,'service-'+key));
album.onchange=()=>photos().catch(()=>status('Nepavyko įkelti nuotraukų.'));
let photoRequest=0;
let request=0;
async function loadValue(){
    const n=++request, id=field.value;
    text.value=''; text.disabled=true;
    try {
        const snap=await getDoc(doc(db,'portfolio_content',id));
        if(n===request){text.value=snap.exists()?snap.data().text:pages[page.value].find(([k])=>k===id)[1];text.disabled=false;}
    }catch{if(n===request)status('Nepavyko perskaityti pasirinkto teksto.');}
}
page.onchange=()=>{field.replaceChildren(...pages[page.value].map(([id,value])=>new Option(value.slice(0,75),id)));loadValue();};
field.onchange=loadValue;
async function photos(){
    const n=++photoRequest;
    el('photo-list').replaceChildren();
    const group=album.value;
    const horseSetting=el('horse-setting'), toggle=el('horse-visible');
    horseSetting.hidden=!['services','tfp-booking'].includes(group);
    if(!horseSetting.hidden){
        toggle.disabled=true;
        const setting=doc(db,'portfolio_content',group+'-horse-sample');
        const snap=await getDoc(setting);
        if(n!==photoRequest)return;
        toggle.checked=snap.data()?.text!=='hidden';
        toggle.disabled=false;
        toggle.onchange=()=>run(toggle,async()=>{
            try{await setDoc(setting,{text:toggle.checked?'visible':'hidden'});}
            catch(e){toggle.checked=!toggle.checked;throw e;}
        });
    }
    const snap=await getDocs(query(collection(db,'portfolio_photos'),where('album','==',album.value)));
    if(n!==photoRequest)return;
    const docs=snap.docs.sort((a,b)=>(a.data().position??0)-(b.data().position??0)||a.id.localeCompare(b.id));
    async function move(i,j){
        const order=docs.slice();[order[i],order[j]]=[order[j],order[i]];
        const batch=writeBatch(db);order.forEach((item,k)=>{if(item.data().position!==k)batch.update(item.ref,{position:k});});await batch.commit();
    }
    const cards=docs.map((d,i)=>{
        const data=d.data(), row=document.createElement('article'), label=document.createElement('p'), img=new Image();
        img.src=data.image;img.alt=data.caption;img.width=100;
        label.textContent=data.caption+' · '+data.album+(data.published?' · Rodoma':' · Paslėpta');
        const caption=document.createElement('input'), replace=document.createElement('input');
        caption.value=data.caption;caption.maxLength=200;caption.setAttribute('aria-label','Aprašymas');
        replace.type='file';replace.accept='image/*';replace.setAttribute('aria-label','Pakeisti nuotrauką');
        replace.onchange=()=>run(replace,async()=>{if(replace.files[0])await updateDoc(d.ref,{image:await encodePhoto(replace.files[0]),published:false,consent:false});await photos();});
        row.append(img,label,caption,replace);
        for(const [name,action] of [
            ['Išsaugoti aprašymą',()=>{if(!caption.value.trim())throw Error('Įrašykite aprašymą.');return updateDoc(d.ref,{caption:caption.value.trim()});}],
            ...(i?[['Aukštyn',()=>move(i,i-1)]]:[]),...(i+1<docs.length?[['Žemyn',()=>move(i,i+1)]]:[]),
            [data.consent?'Atšaukti sutikimą':'Sutikimas gautas',()=>updateDoc(d.ref,{consent:!data.consent,published:false})],
            [data.published?'Paslėpti':'Skelbti',()=>updateDoc(d.ref,{published:!data.published})],
            ['Ištrinti',()=>confirm('Ištrinti šią nuotrauką?')&&deleteDoc(d.ref)]
        ]){
            const b=document.createElement('button');b.textContent=name;b.disabled=name==='Skelbti'&&!data.consent;
            b.onclick=()=>run(b,async()=>{await action();await photos();});row.append(b);
        }return row;
    });el('photo-list').replaceChildren(...cards);
}
async function run(button,fn){button.disabled=true;try{await fn();status('Atlikta.');}catch(e){status('Nepavyko: '+e.message);}finally{button.disabled=false;}}
el('save-copy').onclick=e=>run(e.target,async()=>{
    if(text.disabled||!text.value.trim())throw Error('Pasirinkite lauką ir įrašykite tekstą.');
    const initial=pages[page.value].find(([k])=>k===field.value)[1];
    if(page.value==='services.html'&&/^\d+$/.test(initial)&&!/^\d{1,5}(\.\d{1,2})?$/.test(text.value.trim()))throw Error('Įveskite kainą eurais.');
    await setDoc(doc(db,'portfolio_content',field.value),{text:text.value.trim()});
});
async function encodePhoto(file){
    const url=URL.createObjectURL(file), img=new Image();
    try{
        img.src=url;await img.decode();const canvas=document.createElement('canvas');
        const scale=Math.min(1,1400/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
        canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
        const image=canvas.toDataURL('image/jpeg',0.8);if(image.length>=850000)throw Error('Pasirinkite mažesnę nuotrauką.');
        return image;
    }finally{URL.revokeObjectURL(url);}
}
el('photo-form').onsubmit=e=>{e.preventDefault();run(el('photo-save'),async()=>{
        const draft={album:album.value,caption:el('photo-caption').value.trim(),consent:el('photo-consent').checked,published:false,position:Date.now()};
        const image=await encodePhoto(el('photo-file').files[0]);
        await addDoc(collection(db,'portfolio_photos'),{...draft,image});
        el('photo-file').value='';el('photo-caption').value='';el('photo-consent').checked=false;await photos();
});};
el('horse-draft').onclick=e=>run(e.target,async()=>{
    const target=album.value;
    await addDoc(collection(db,'portfolio_photos'),{album:target,image:'https://i.postimg.cc/PqvGXfk5/zirgai-zeimenos-02.jpg',caption:'Žeimenos žirgai',consent:false,published:false,position:Date.now()});
    await photos();
});
document.querySelector('[data-tab="content"]').addEventListener('click',()=>{page.onchange();photos().catch(()=>status('Reikia savininko teisių.'));});

const albumsRef=collection(db,'portfolio_albums'), manage=el('manage-album'), title=el('album-name');
async function refreshAlbums(){
    const docs=await getDocs(albumsRef);
    manage.length=1;album.querySelectorAll('[data-custom]').forEach(option=>option.remove());
    docs.forEach(d=>{
        manage.add(new Option(d.data().title,d.id));
        const option=new Option(d.data().title,'custom-'+d.id);option.dataset.custom='';album.add(option);
    });
    title.value='';
}
manage.onchange=()=>{title.value=manage.value?manage.selectedOptions[0].text:'';};
el('album-save').onclick=e=>run(e.target,async()=>{
    const name=title.value.trim();if(!name)throw Error('Įrašykite pavadinimą.');
    await setDoc(manage.value?doc(albumsRef,manage.value):doc(albumsRef),{title:name});
    await refreshAlbums();
});
el('album-delete').onclick=e=>run(e.target,async()=>{
    if(!manage.value)return;
    const id=manage.value;
    const {query,where,limit}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js');
    if(!(await getDocs(query(collection(db,'portfolio_photos'),where('album','==','custom-'+id),limit(1)))).empty)throw Error('Pirmiausia pašalinkite albumo nuotraukas.');
    if(confirm('Ištrinti albumą?'))await deleteDoc(doc(albumsRef,id));
    await refreshAlbums();
});
document.querySelector('[data-tab="content"]').addEventListener('click',()=>refreshAlbums().catch(()=>status('Albumų įkelti nepavyko.')));

for(const table of document.querySelectorAll('.vmi-table,.audit-log-table,.sheets-table')){
    function labelRows(){
        const labels=[...table.querySelectorAll('thead th')].map(th=>th.textContent.trim());
        for(const row of table.querySelectorAll('tbody tr'))[...row.cells].forEach((cell,i)=>{cell.dataset.label=cell.colSpan>1?'':labels[i]||'';});
    }
    labelRows();new MutationObserver(labelRows).observe(table,{childList:true,subtree:true});
}
