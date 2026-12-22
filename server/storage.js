import {GoogleAuth} from 'google-auth-library';
import fs from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
export function storage(dir,demo) {
 const folder=process.env.DRIVE_FOLDER_ID;
 const auth=demo?null:new GoogleAuth({scopes:['https://www.googleapis.com/auth/drive'],keyFile:process.env.GOOGLE_APPLICATION_CREDENTIALS});
 async function token(){return auth.getAccessToken()}
 return {
  async initialize(u){
   if(demo){fs.writeFileSync(path.join(dir,u.id),Buffer.alloc(0));return {location:u.id}}
   if(!folder) throw new Error('Private Drive folder is not configured');
   const response=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',{method:'POST',headers:{Authorization:`Bearer ${await token()}`,'Content-Type':'application/json','X-Upload-Content-Type':u.mime,'X-Upload-Content-Length':String(u.size)},body:JSON.stringify({name:u.name,parents:[folder],mimeType:u.mime})});
   if(!response.ok)throw new Error('Drive could not start upload');
   return {location:response.headers.get('location')};
  },
  async offset(u){
   if(demo)return fs.statSync(path.join(dir,u.id)).size;
   const r=await fetch(u.location,{method:'PUT',headers:{Authorization:`Bearer ${await token()}`,'Content-Range':`bytes */${u.size}`,'Content-Length':'0'}});
   if(r.status===200||r.status===201){const f=await r.json();return {done:true,fileId:f.id}}
   if(r.status!==308)throw new Error('Drive upload expired. Start a new upload.');
   return Number(r.headers.get('range')?.split('-')[1]??-1)+1;
  },
  async chunk(u,buf,offset){
   if(demo){fs.appendFileSync(path.join(dir,u.id),buf);return {offset:offset+buf.length,fileId:u.id}}
   const r=await fetch(u.location,{method:'PUT',headers:{Authorization:`Bearer ${await token()}`,'Content-Type':u.mime,'Content-Range':`bytes ${offset}-${offset+buf.length-1}/${u.size}`},body:buf});
   if(r.status===200||r.status===201)return {offset:u.size,fileId:(await r.json()).id};
   if(r.status!==308)throw new Error('Drive upload interrupted. Resume to retry.');
   return {offset:Number(r.headers.get('range')?.split('-')[1]??-1)+1};
  },
  async read(video,start,end,{signal}={}){
   if(demo)return fs.createReadStream(path.join(dir,video.fileId),{start,end,signal});
   const r=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(video.fileId)}?alt=media&supportsAllDrives=true`,{headers:{Authorization:`Bearer ${await token()}`,Range:`bytes=${start}-${end}`},signal});
   if(!r.ok)throw new Error('Original is temporarily unavailable');
   return Readable.fromWeb(r.body);
  },
  async remove(v){if(demo){fs.rmSync(path.join(dir,v.fileId),{force:true});return}const r=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(v.fileId)}?supportsAllDrives=true`,{method:'DELETE',headers:{Authorization:`Bearer ${await token()}`}});if(!r.ok)throw new Error('Could not remove original from Drive')},
  async rename(v){if(!demo){const r=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(v.fileId)}?supportsAllDrives=true`,{method:'PATCH',headers:{Authorization:`Bearer ${await token()}`,'Content-Type':'application/json'},body:JSON.stringify({name:v.name})});if(!r.ok)throw new Error('Could not rename original in Drive')}}
 };
}
