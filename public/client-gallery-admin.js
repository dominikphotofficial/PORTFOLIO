import {db, storage} from '/firebase-config.js';
import {doc,writeBatch} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import {ref,uploadBytes,getDownloadURL,deleteObject} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js';

document.addEventListener('click', event => {
    const button=event.target.closest('button[data-gallery-order]');
    if (!button) return;
    const picker=document.createElement('input');
    picker.type='file'; picker.accept='image/jpeg,image/png,image/webp'; picker.multiple=true;
    picker.onchange=async()=>{
        const files=Array.from(picker.files);
        if (!files.length) return;
        if (files.length>50 || files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>=15*1024*1024)){
            alert('Pasirinkite iki 50 JPG, PNG arba WebP nuotraukų, kiekvieną mažesnę nei 15 MB.');return;
        }
        button.disabled=true;
        const token=crypto.randomUUID(), uploaded=[], images=[];
        try {
            for(const [i,file] of files.entries()){
                button.textContent='Įkeliama '+(i+1)+' / '+files.length;
                const object=ref(storage,'client_delivery/'+token+'/'+i);
                await uploadBytes(object,file); uploaded.push(object);
                images.push(await getDownloadURL(object));
            }
            const link=new URL('/client-gallery/',location.origin);
            link.hash=token;
            const batch=writeBatch(db);
            batch.set(doc(db,'client_galleries',token),{images});
            batch.update(doc(db,button.dataset.galleryKind,button.dataset.galleryOrder),{galleryUrl:link.href});
            await batch.commit();
            window.prompt('Galerija sukurta. Nukopijuokite privačią kliento nuorodą:',link.href);
        }catch{
            await Promise.allSettled(uploaded.map(object=>deleteObject(object)));
            alert('Galerijos sukurti nepavyko. Patikrinkite ryšį ir prieigos teises.');
        }finally{button.disabled=false;button.textContent='Sukurti nuorodą iš nuotraukų';}
    };
    picker.click();
});
