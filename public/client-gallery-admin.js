import {db, storage} from '/firebase-config.js';
import {doc,writeBatch} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import {ref,uploadBytes,getDownloadURL,deleteObject} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js';
import {compressPhoto,PHOTO_PRESETS} from '/photo-compress.js';

const MAX_INPUT_MB=60, MAX_STORED=15*1024*1024;

document.addEventListener('click', event => {
    const button=event.target.closest('button[data-gallery-order]');
    if (!button) return;
    const picker=document.createElement('input');
    picker.type='file'; picker.accept='image/jpeg,image/png,image/webp'; picker.multiple=true;
    picker.onchange=async()=>{
        const files=Array.from(picker.files);
        if (!files.length) return;
        if (files.length>50 || files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>MAX_INPUT_MB*1024*1024)){
            alert('Pasirinkite iki 50 JPG, PNG arba WebP nuotraukų, kiekvieną iki '+MAX_INPUT_MB+' MB.');return;
        }
        button.disabled=true;
        const token=crypto.randomUUID(), uploaded=[], images=[];
        try {
            for(const [i,file] of files.entries()){
                button.textContent='Suspaudžiama ir įkeliama '+(i+1)+' / '+files.length;
                const object=ref(storage,'client_delivery/'+token+'/'+i);
                const photo=await compressPhoto(file,PHOTO_PRESETS.delivery);
                if(photo.size>=MAX_STORED)throw Object.assign(Error(),{userMessage:'Nuotraukos „'+file.name+'“ šis įrenginys negali suspausti iki 15 MB. Bandykite kompiuteryje.'});
                await uploadBytes(object,photo); uploaded.push(object);
                images.push(await getDownloadURL(object));
            }
            const link=new URL('/client-gallery/',location.origin);
            link.hash=token;
            const batch=writeBatch(db);
            batch.set(doc(db,'client_galleries',token),{images});
            batch.update(doc(db,button.dataset.galleryKind,button.dataset.galleryOrder),{galleryUrl:link.href});
            await batch.commit();
            window.prompt('Galerija sukurta. Nukopijuokite privačią kliento nuorodą:',link.href);
        }catch(error){
            await Promise.allSettled(uploaded.map(object=>deleteObject(object)));
            alert(error?.userMessage||'Galerijos sukurti nepavyko. Patikrinkite ryšį ir prieigos teises.');
        }finally{button.disabled=false;button.textContent='Sukurti nuorodą iš nuotraukų';}
    };
    picker.click();
});
