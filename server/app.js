import express from 'express';
import session from 'express-session';
import {randomBytes} from 'node:crypto';
import {createStore,uid} from './store.js';
import {storage} from './storage.js';
import {thumbnails,unavailablePreview} from './thumbnails.js';
import fs from 'node:fs';
import path from 'node:path';
const DAY=86400000;
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function createApp({dir='data',demo=false,seed=true}={}) {
 const app=express(),s=createStore(dir),files=storage(dir,demo);
 const previews=thumbnails(dir,files,v=>s.get('videos',v.id)?.fileId===v.fileId);
 app.disable('x-powered-by');app.set('trust proxy',1);
 app.use((req,res,next)=>{res.set({'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});next()});
 class SessionStore extends session.Store {get(id,cb){try{const r=s.db.prepare('SELECT value FROM sessions WHERE id=? AND expires>?').get(id,Date.now());cb(null,r?JSON.parse(r.value):null)}catch(e){cb(e)}}set(id,v,cb){try{s.db.prepare('INSERT OR REPLACE INTO sessions VALUES (?,?,?)').run(id,JSON.stringify(v),Date.now()+DAY);cb?.()}catch(e){cb?.(e)}}destroy(id,cb){s.db.prepare('DELETE FROM sessions WHERE id=?').run(id);cb?.()}}
 if(!demo&&!process.env.SESSION_SECRET)throw new Error('SESSION_SECRET is required');
 app.use(session({secret:process.env.SESSION_SECRET||randomBytes(32).toString('hex'),store:new SessionStore(),resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:!demo,maxAge:DAY}}));
 app.use('/api',(req,res,next)=>{res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});if(!['GET','HEAD','OPTIONS'].includes(req.method)){if(req.headers.origin&&req.headers.origin!==(process.env.APP_URL||`${req.protocol}://${req.get('host')}`))return res.status(403).json({error:'Request origin is not allowed'});if(req.path!='/demo/login'&&(!req.session.csrf||req.get('X-CSRF-Token')!==req.session.csrf))return res.status(403).json({error:'Refresh the page and try again'})}next()});
 app.use(express.json());
 const user=req=>s.get('users',req.session.userId);
 const signed=(req,res,next)=>user(req)?next():next(fail(401,'Sign in to continue'));
 const admin=(req,res,next)=>user(req)?.role==='admin'?next():next(fail(403,'Administrator access required'));
 function allowed(req,id){const u=user(req);if(!u)throw fail(401,'Sign in to continue');if(u.role==='admin')return null;const grant=s.all('grants').find(g=>g.collectionId===id&&g.userId===u.id&&!g.revoked&&g.expiresAt>Date.now());if(!grant)throw fail(403,'This account does not have active access');return grant}
 function videoFor(req,id){const v=s.get('videos',id);if(!v)throw fail(404,'Video unavailable');allowed(req,v.collectionId);if(user(req).role!=='admin'&&!v.permission)throw fail(404,'Video unavailable');return v}
 function grant(payment,userId){if(!payment?.verified)throw fail(400,'Verify payment before granting access');if(s.all('grants').some(g=>g.paymentId===payment.id))throw fail(409,'This payment already has a grant');if(!s.get('users',userId)||s.get('users',userId).role==='admin')throw fail(400,'Choose a verified customer account');return s.put('grants',{id:uid(),paymentId:payment.id,collectionId:payment.collectionId,userId,activatedAt:Date.now(),expiresAt:Date.now()+14*DAY,revoked:false})}
 app.get('/api/session',(req,res)=>{req.session.csrf??=randomBytes(24).toString('hex');res.json({user:user(req),csrf:req.session.csrf,demo,providers:{google:!!process.env.GOOGLE_CLIENT_ID,facebook:!!process.env.FACEBOOK_CLIENT_ID}})});
 app.post('/api/logout',(req,res)=>req.session.destroy(()=>res.json({ok:true})));
 if(demo) app.post('/api/demo/login',(req,res,next)=>{const u=s.get('users',req.body.userId);if(!u)return next(fail(400,'Unknown demo account'));req.session.regenerate(e=>{if(e)return next(e);req.session.userId=u.id;req.session.csrf=randomBytes(24).toString('hex');res.json({ok:true})})});
 app.get('/auth/:provider',(req,res)=>{
 const p=req.params.provider;if(!['google','facebook'].includes(p))throw fail(404,'Provider unavailable');const id=process.env[`${p.toUpperCase()}_CLIENT_ID`];if(!id)throw fail(503,'Sign-in provider is not configured');
 const state=randomBytes(32).toString('hex');req.session.oauth={state,provider:p,returnTo:typeof req.query.returnTo==='string'&&/^\/(c|invite)\/[a-zA-Z0-9-]+$/.test(req.query.returnTo)?req.query.returnTo:'/'};
 const url=new URL(p==='google'?'https://accounts.google.com/o/oauth2/v2/auth':`https://www.facebook.com/${process.env.FACEBOOK_API_VERSION||'v23.0'}/dialog/oauth`);
 url.search=new URLSearchParams({client_id:id,redirect_uri:`${process.env.APP_URL}/auth/${p}/callback`,response_type:'code',scope:p==='google'?'openid email profile':'public_profile,email',state});res.redirect(url.toString());
 });
 app.get('/auth/:provider/callback',async(req,res)=>{
 const o=req.session.oauth,p=req.params.provider;if(!o||o.provider!==p||o.state!==req.query.state||!req.query.code)throw fail(400,'Sign-in expired. Try again.');delete req.session.oauth;
 const version=process.env.FACEBOOK_API_VERSION||'v23.0';const params=new URLSearchParams({code:req.query.code,client_id:process.env[`${p.toUpperCase()}_CLIENT_ID`],client_secret:process.env[`${p.toUpperCase()}_CLIENT_SECRET`],redirect_uri:`${process.env.APP_URL}/auth/${p}/callback`,grant_type:'authorization_code'});
 const tr=await fetch(p==='google'?'https://oauth2.googleapis.com/token':`https://graph.facebook.com/${version}/oauth/access_token`,{method:'POST',body:params});const t=await tr.json();if(!tr.ok||!t.access_token)throw fail(401,'Could not verify sign-in');
 const ur=await fetch(p==='google'?'https://openidconnect.googleapis.com/v1/userinfo':`https://graph.facebook.com/${version}/me?fields=id,name,email`,{headers:{Authorization:`Bearer ${t.access_token}`}});const u=await ur.json();if(!ur.ok||!(u.sub||u.id))throw fail(401,'Could not verify account');
 const id=`${p}:${u.sub||u.id}`;s.put('users',{id,name:u.name||'Customer',email:u.email||'',provider:p,role:(process.env.ADMIN_ACCOUNT_IDS||'').split(',').includes(id)?'admin':'customer'});
 await new Promise((resolve,reject)=>req.session.regenerate(e=>e?reject(e):resolve()));req.session.userId=id;req.session.csrf=randomBytes(24).toString('hex');res.redirect(o.returnTo);
 });
 app.get('/api/admin',admin,(req,res)=>res.json({collections:s.all('collections').map(c=>({...c,videos:s.all('videos').filter(v=>v.collectionId===c.id).map(({fileId,...v})=>v)})),users:s.all('users').filter(u=>u.role!=='admin'),payments:s.all('payments'),grants:s.all('grants'),invites:s.all('invites').map(({token,...i})=>i),uploads:s.all('uploads').map(({location,...u})=>u)}));
 app.post('/api/collections',admin,(req,res)=>{const name=String(req.body.name||'').trim();if(!name||name.length>120)throw fail(400,'Enter a collection name up to 120 characters');res.json(s.put('collections',{id:uid(),name,description:String(req.body.description||'').slice(0,500),createdAt:Date.now(),color:s.all('collections').length%4}))});
 function sendPreview(res,jpeg){if(jpeg)res.type('jpeg').send(jpeg);else res.type('svg').send(unavailablePreview)}
 app.get('/api/collections/:id/cover',signed,async(req,res)=>{
  allowed(req,req.params.id);if(!s.get('collections',req.params.id))throw fail(404,'Collection unavailable');
  const v=s.all('videos').find(v=>v.collectionId===req.params.id&&(v.permission||user(req).role==='admin'));
  if(!v)return sendPreview(res,null);
  const jpeg=await previews.get(v);
  allowed(req,req.params.id);
  const current=s.get('videos',v.id);
  sendPreview(res,current?.collectionId===req.params.id&&(current.permission||user(req).role==='admin')?jpeg:null);
 });
 app.patch('/api/collections/:id',admin,(req,res)=>{const c=s.get('collections',req.params.id);if(!c)throw fail(404,'Collection unavailable');const name=String(req.body.name||'').trim();if(!name||name.length>120)throw fail(400,'Enter a valid name');res.json(s.put('collections',{...c,name}))});
 app.post('/api/payments',admin,(req,res)=>{const {customer,collectionId,amount,method,reference}=req.body;if(!String(customer||'').trim()||!s.get('collections',collectionId)||!Number.isFinite(Number(amount))||Number(amount)<=0||!['GCash','Cash'].includes(method))throw fail(400,'Add customer, collection, a positive amount, and payment method');res.json(s.put('payments',{id:uid(),customer:String(customer).slice(0,100),collectionId,amount:Number(amount),method,reference:String(reference||'').slice(0,100),verified:false,createdAt:Date.now()}))});
 app.post('/api/payments/:id/verify',admin,(req,res)=>{const p=s.get('payments',req.params.id);if(!p)throw fail(404,'Payment unavailable');res.json(s.put('payments',{...p,verified:true,verifiedAt:Date.now(),verifiedBy:user(req).id}))});
 app.post('/api/grants',admin,(req,res)=>{const g=grant(s.get('payments',req.body.paymentId),req.body.userId);res.json({...g,url:`/c/${g.collectionId}`})});
 app.post('/api/grants/:id/revoke',admin,(req,res)=>{const g=s.get('grants',req.params.id);if(!g)throw fail(404,'Grant unavailable');s.put('grants',{...g,revoked:true});res.json({ok:true})});
 app.post('/api/invites',admin,(req,res)=>{const p=s.get('payments',req.body.paymentId);if(!p?.verified)throw fail(400,'Verify the payment first');if(s.all('grants').some(g=>g.paymentId===p.id)||s.all('invites').some(i=>i.paymentId===p.id&&!i.used&&i.expiresAt>Date.now()))throw fail(409,'An invitation or grant already exists for this payment');const i=s.put('invites',{id:uid(),token:randomBytes(32).toString('hex'),paymentId:p.id,expiresAt:Date.now()+7*DAY,used:false,requests:[]});res.json({url:`/invite/${i.token}`})});
 app.get('/api/invites/:token',signed,(req,res)=>{const i=s.all('invites').find(i=>i.token===req.params.token);if(i?.used){const g=s.all('grants').find(g=>g.paymentId===i.paymentId&&g.userId===user(req).id);if(g){allowed(req,g.collectionId);return res.json({redirect:'/c/'+g.collectionId})}}if(!i||i.used||i.expiresAt<=Date.now())throw fail(404,'Invitation expired or already used');res.json({requested:i.requests.includes(user(req).id),expiresAt:i.expiresAt})});
 app.post('/api/invites/:token/request',signed,(req,res)=>{const i=s.all('invites').find(i=>i.token===req.params.token&&!i.used&&i.expiresAt>Date.now());if(!i)throw fail(404,'Invitation expired or already used');s.put('invites',{...i,requests:[...new Set([...i.requests,user(req).id])]});res.json({ok:true})});
 app.post('/api/invites/:id/approve',admin,(req,res)=>{const g=s.transaction(()=>{const i=s.get('invites',req.params.id);if(!i||i.used||i.expiresAt<=Date.now()||!i.requests.includes(req.body.userId))throw fail(400,'Choose a signed-in account that requested approval');const g=grant(s.get('payments',i.paymentId),req.body.userId);s.put('invites',{...i,used:true});return g});res.json({...g,url:`/c/${g.collectionId}`})});
 app.get('/api/collections/:id',signed,(req,res)=>{const g=allowed(req,req.params.id),c=s.get('collections',req.params.id);if(!c)throw fail(404,'Collection unavailable');res.json({...c,expiresAt:g?.expiresAt,videos:s.all('videos').filter(v=>v.collectionId===c.id&&(v.permission||user(req).role==='admin')).map(({fileId,...v})=>v)})});
 app.patch('/api/videos/:id',admin,async(req,res)=>{const v=s.get('videos',req.params.id);if(!v)throw fail(404,'Video unavailable');const c=req.body.collectionId??v.collectionId;if(!s.get('collections',c))throw fail(400,'Choose a collection');const name=String(req.body.name??v.name).trim();if(!name||name.length>150)throw fail(400,'Enter a valid video name');const updated={...v,name,collectionId:c,permission:req.body.permission===undefined?v.permission:req.body.permission===true};if(v.name!==name)await files.rename(updated);s.put('videos',updated);res.json({ok:true})});
 app.delete('/api/videos/:id',admin,async(req,res)=>{const v=s.get('videos',req.params.id);if(!v)throw fail(404,'Video unavailable');s.del('videos',v.id);await previews.remove(v);await files.remove(v);res.json({ok:true})});
 app.get('/api/videos/:id/thumbnail',signed,async(req,res)=>{
  const v=videoFor(req,req.params.id);
  const jpeg=await previews.get(v);
  videoFor(req,req.params.id); // Recheck after extraction in case access or membership changed.
  sendPreview(res,jpeg);
 });
 app.get('/api/videos/:id/download',signed,async(req,res)=>{
 const v=videoFor(req,req.params.id);let start=0,end=v.size-1;const range=req.get('Range');if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return res.status(416).set('Content-Range',`bytes */${v.size}`).end();if(!m[1])start=Math.max(0,v.size-Number(m[2]));else {start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]))}if(start>end||start>=v.size)return res.status(416).set('Content-Range',`bytes */${v.size}`).end()}
 const stream=await files.read(v,start,end);res.status(range?206:200).set({'Content-Type':v.mime,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(v.name.replace(/[\r\n]/g,''))}`});if(range)res.set('Content-Range',`bytes ${start}-${end}/${v.size}`);stream.on('error',()=>res.destroy());req.on('close',()=>stream.destroy());stream.pipe(res);
 });
 app.post('/api/uploads',admin,async(req,res)=>{const {name,size,mime,collectionId,fingerprint}=req.body;if(!s.get('collections',collectionId)||!Number.isSafeInteger(size)||size<=0||size>100*1024**3||!String(mime).startsWith('video/')||!name)throw fail(400,'Choose a video and collection (up to 100 GB)');const existing=s.all('uploads').find(u=>u.fingerprint===fingerprint&&u.collectionId===collectionId&&!u.completed);if(existing)return res.json({id:existing.id,offset:existing.offset});const u={id:uid(),name:String(name).slice(0,150),size,mime,collectionId,fingerprint:String(fingerprint).slice(0,300),offset:0,createdAt:Date.now()};Object.assign(u,await files.initialize(u));s.put('uploads',u);res.json({id:u.id,offset:0})});
 app.delete('/api/uploads/:id',admin,(req,res)=>{const u=s.get('uploads',req.params.id);if(!u||u.completed)throw fail(400,'Upload unavailable');if(busy.has(u.id))throw fail(409,'Pause the upload before removing it');s.del('uploads',u.id);if(demo)fs.rmSync(path.join(dir,u.id),{force:true});res.json({ok:true})});
 const busy=new Set();
 app.get('/api/uploads/:id',admin,async(req,res)=>{const u=s.get('uploads',req.params.id);if(!u)throw fail(404,'Upload unavailable');if(u.completed)return res.json({offset:u.size,completed:true});const n=await files.offset(u);if(typeof n==='number'){u.offset=n;s.put('uploads',u)}else if(n.done)finishUpload(u,n.fileId);res.json({offset:u.offset,completed:u.completed||false})});
 function finishUpload(u,fileId){s.transaction(()=>{s.put('videos',{id:u.id,name:u.name,size:u.size,mime:u.mime,collectionId:u.collectionId,fileId,permission:false,createdAt:Date.now()});s.put('uploads',{...u,offset:u.size,completed:true})});u.offset=u.size;u.completed=true}
 app.put('/api/uploads/:id',admin,express.raw({type:'application/octet-stream',limit:'8mb'}),async(req,res)=>{const u=s.get('uploads',req.params.id);if(!u||u.completed)throw fail(400,'Upload unavailable');if(busy.has(u.id))throw fail(409,'Upload already in progress');const offset=Number(req.get('Upload-Offset'));const buf=req.body;if(!Buffer.isBuffer(buf)||!buf.length||offset!==u.offset||offset+buf.length>u.size||(offset+buf.length<u.size&&buf.length%(256*1024)!==0))throw fail(409,'Resume the upload to synchronize progress');busy.add(u.id);try{const result=await files.chunk(u,buf,offset);u.offset=result.offset;if(u.offset===u.size)finishUpload(u,result.fileId);else s.put('uploads',u);res.json({offset:u.offset,completed:!!u.completed})}finally{busy.delete(u.id)}});
 app.use('/api',(req,res)=>res.status(404).json({error:'Not found'}));
 app.use((err,req,res,next)=>{if(res.headersSent)return next(err);if(!err.status)console.error(err.message);res.status(err.status||500).json({error:err.status?err.message:'Something went wrong. Please try again.'})});
 if(demo&&seed&&s.all('collections').length===0){
  for(const u of [{id:'demo-admin',name:'Alex Rivera',email:'alex@courtvault.local',role:'admin'},{id:'demo-customer',name:'Miguel Santos',email:'miguel@example.test',role:'customer'},{id:'demo-other',name:'Jamie Cruz',email:'jamie@example.test',role:'customer'}])s.put('users',{...u,provider:'demo'});
  ['Friday Night Hoops','Weekend League · Finals','Sunday Open Run','Training Sessions'].forEach((name,i)=>s.put('collections',{id:`collection-${i+1}`,name,description:['San Isidro Court · December 18, 2026','Championship game · December 19, 2026','Community court · December 20, 2026','Practice footage · December 21, 2026'][i],createdAt:Date.now()-i*DAY,color:i}));
  const fixture=path.resolve('server/synthetic.webm');if(fs.existsSync(fixture)){fs.copyFileSync(fixture,path.join(dir,'synthetic.webm'));s.put('videos',{id:'synthetic-video',name:'CourtVault test game.webm',collectionId:'collection-1',size:fs.statSync(fixture).size,mime:'video/webm',fileId:'synthetic.webm',permission:true,createdAt:Date.now()})}
 }
 return {app,store:s};
}
