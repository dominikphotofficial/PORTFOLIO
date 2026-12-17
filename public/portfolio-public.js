import { db } from '/firebase-config.js';
import {collection, query, where, getDocs, doc, getDoc, documentId, onSnapshot} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

const page = document.querySelector('script[data-page]').dataset.page;
const rawHtmlLang = (document.documentElement.lang || 'lt').toLowerCase();
const activeLang = rawHtmlLang === 'ko' ? 'kr' : (['lt', 'en', 'pl', 'ru', 'kr'].includes(rawHtmlLang) ? rawHtmlLang : 'lt');
const langDirPrefix = activeLang === 'lt' ? '' : `${activeLang}/`;
const contentPrefix = activeLang === 'lt' ? `${page}-` : `${activeLang}-${page}-`;
const fields = new Map(Array.from(document.querySelectorAll('[data-copy], [data-price-copy]'), el => [el.dataset.copy || el.dataset.priceCopy, el]));
// The HTML remains the default while Firebase is offline.
getDocs(query(collection(db,'portfolio_content'),where(documentId(),'>=',contentPrefix),where(documentId(),'<=',contentPrefix+'\uf8ff'))).then(snapshot => {
    for (const item of snapshot.docs) {
        const fieldKey = activeLang === 'lt' ? item.id : item.id.slice(activeLang.length + 1);
        const el = fields.get(fieldKey);
        if (!el) continue;
        const value = item.data().text;
        if (!el.dataset.priceCopy) { el.textContent = value; continue; }
        const i = [...document.querySelectorAll('.service-price')].indexOf(el);
        const option = document.querySelectorAll('#srv-type option[data-price]')[i];
        if (!option || !/^\d{1,5}(\.\d{1,2})?$/.test(value)) continue;
        el.textContent = value + ' €';
        option.dataset.price = value;
        option.textContent = option.textContent.replace(/\d+(?:\.\d+)? €/, el.textContent);
        if (option.selected) option.parentElement.dispatchEvent(new Event('change'));
    }
    if(page==='services' && !snapshot.empty){
        document.querySelectorAll('.service-card').forEach((card,i)=>{
            const option=document.querySelectorAll('#srv-type option[data-price]')[i];
            if(option)option.textContent=card.querySelector('.service-title').textContent+' ('+option.dataset.price+' €)';
        });
    }
}).catch(() => {});

const horse=document.querySelector('[data-horse-sample]');
if(horse)onSnapshot(doc(db,'portfolio_content',page+'-horse-sample'),snap=>{
    horse.hidden=(snap.metadata.fromCache && !snap.exists()) || snap.data()?.text==='hidden';
},()=>{horse.hidden=true;});
const section = document.querySelector('.portfolio-additions');
let albumKey=page;
if(page==='collection'){
    albumKey=null;
    const id=new URLSearchParams(location.search).get('id');
    if(id && /^[A-Za-z0-9]{20}$/.test(id)){
        const record=await getDoc(doc(db,'portfolio_albums',id));
        if(record.exists()){albumKey='custom-'+id;document.querySelector('#collection-title').textContent=record.data().title;}
    }
    if(!albumKey){
        const notFoundMap = { lt: 'Albumas nerastas', en: 'Album not found', pl: 'Nie znaleziono albumu', ru: 'Альбом не найден', kr: '앨범을 찾을 수 없습니다' };
        document.querySelector('#collection-title').textContent=notFoundMap[activeLang] || 'Albumas nerastas';
    }
}
if(page==='index')getDocs(collection(db,'portfolio_albums')).then(snap=>{
    const box=document.querySelector('#custom-albums');
    snap.forEach(d=>{const link=document.createElement('a');link.className='btn-primary';link.href='/'+langDirPrefix+'albums/collection/?id='+encodeURIComponent(d.id);link.textContent=d.data().title;box.lastElementChild.append(link);});
    box.hidden=snap.empty;
}).catch(()=>{});
function showPhotos(target,key,grid){
    onSnapshot(query(collection(db,'portfolio_photos'),where('published','==',true),where('consent','==',true),where('album','==',key)), snapshot => {
        const cards = snapshot.docs.sort((a,b)=>(a.data().position??0)-(b.data().position??0)||a.id.localeCompare(b.id)).map(doc => {
            const {image,caption} = doc.data();
            const figure = document.createElement('figure'), img = new Image(), label = document.createElement('figcaption');
            img.loading = 'lazy'; img.src = image; img.alt = caption; label.textContent = caption;
            figure.append(img,label); return figure;
        });
        grid.replaceChildren(...cards);
        target.hidden = !cards.length;
    }, () => {target.hidden = true;});
}
if(section && albumKey)showPhotos(section,albumKey,section.querySelector('.portrait-grid'));
for(const grid of document.querySelectorAll('.service-photos'))showPhotos(grid,grid.dataset.album,grid);
