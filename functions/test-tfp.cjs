// Run against the Firestore emulator; no SMTP credentials or production data.
const assert = require('node:assert/strict');
if (!process.env.FIRESTORE_EMULATOR_HOST || process.env.GCLOUD_PROJECT!=='demo-portfolio') throw Error('Local demo emulator required');
process.env.TFP_MAIL_DATABASE_ID='(default)';
process.env.TFP_NOTIFY_EMAIL='owner@example.test';
const {tfprequestsReceived}=require('./index.js');
const {getFirestore}=require('firebase-admin/firestore');
(async()=>{
    const id=require('node:crypto').randomUUID(),db=getFirestore(),email='client@example.test';
    const booking=db.doc('tfp_requests/'+id);
    await booking.set({email});
    const event={data:await booking.get(),params:{id}};
    await tfprequestsReceived.run(event);
    await tfprequestsReceived.run(event);
    for (const [prefix,address] of [['owner_',process.env.TFP_NOTIFY_EMAIL],['',email]]){
        const mail=(await db.doc('mail/'+prefix+'tfp_requests_'+id).get()).data();
        assert.equal(mail.to,address);
        assert.ok(mail.message.subject && mail.message.text);
    }
    console.log('PASS owner and applicant messages queued, retry handled');
})().catch(e=>{console.error(e);process.exitCode=1});
