'use strict';

const { readFile } = require('node:fs/promises');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

function listening(port) {
  return new Promise(resolve => {
    const socket = net.connect(port,'127.0.0.1');
    const done = ok => { socket.destroy(); resolve(ok); };
    socket.once('connect',()=>done(true)).once('error',()=>done(false));
    socket.setTimeout(600,()=>done(false));
  });
}

function start(exe,args,cwd) {
  const child = spawn(exe,args,{cwd,windowsHide:true,stdio:'ignore',shell:false});
  child.on('error',()=>console.warn('Server lokal belum tersedia.'));
  child.unref();
}

let attempted = 0;
async function localServer(work) {
  if (Date.now()-attempted < 30000) return;
  attempted = Date.now();
  const db = path.join(work,'db');
  const backend = path.join(work,'repo','backend');
  if (!await listening(3317)) {
    start(path.join(db,'mysql-8.4.10-winx64','bin','mysqld.exe'),['--defaults-file='+path.join(db,'mysql.ini')],db);
  }
  if (!await listening(18765)) {
    const publicDir = path.join(backend,'public');
    start('C:\\xampp\\php\\php.exe',['-S','127.0.0.1:18765','-t',publicDir,path.join(publicDir,'index.php')],publicDir);
  }
  for (let attempt=0;attempt<30;attempt++) {
    if (await listening(3317) && await listening(18765)) break;
    await new Promise(resolve=>setTimeout(resolve,200));
  }
}

// Only this process reads the token. The renderer cannot choose a URL or headers.
async function syncDocuments(file,batch) {
  let config;
  try {
    config = JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
    const url = new URL(config.url);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1')) return {error:'configuration'};
    if (typeof config.token !== 'string' || config.token.length < 32) return {error:'configuration'};
    if (url.origin === 'http://127.0.0.1:18765' && config.localWork) await localServer(config.localWork);
    const result = await fetch(url,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+config.token,Accept:'application/json','Content-Type':'application/json'},
      body:JSON.stringify(batch)
    });
    if (!result.ok) return {error:String(result.status)};
    return await result.json();
  } catch (error) {
    return {error:error.code === 'ENOENT' ? 'configuration' : 'offline'};
  }
}
module.exports = {syncDocuments};
