import {createApp} from './app.js';
import path from 'node:path';
const demo=process.env.DEMO_MODE==='true'||(process.env.NODE_ENV!=='production'&&process.env.DEMO_MODE!=='false');
const {app}=createApp({demo,dir:process.env.DATA_DIR||'data'});
if(process.env.NODE_ENV==='production'){const {default:express}=await import('express');app.use(express.static('dist'));app.get('/{*path}',(req,res)=>res.sendFile(path.resolve('dist/index.html')))}else{const {createServer}=await import('vite');const vite=await createServer({server:{middlewareMode:true,hmr:{port:Number(process.env.PORT||3000)+21678}},appType:'spa'});app.use(vite.middlewares)}
app.listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log(`CourtVault http://localhost:${process.env.PORT||3000} (${demo?'LOCAL DEMO':'production'})`));
