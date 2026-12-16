'use strict';
// No page scripts, shared cookies, or user-provided URLs.
// Respect explicit system proxies in restricted networks. Keep TLS verification
// enabled with system roots in addition to Node's bundled CA certificates.
const http=require('node:http'),tls=require('node:tls');
const explicitProxy=process.env.HTTPS_PROXY||process.env.https_proxy;
let proxyReady=false;
function transport(url,options){
 if(explicitProxy&&http.setGlobalProxyFromEnv&&tls.setDefaultCACertificates){
  if(!proxyReady){
   tls.setDefaultCACertificates([...tls.getCACertificates('default'),...tls.getCACertificates('system')]);
   http.setGlobalProxyFromEnv();
   proxyReady=true;
  }
  return fetch(url,options);
 }
 return require('electron').session.fromPartition('balagan-data',{cache:false}).fetch(url,options);
}
const routes=new Map([
 ['shum','https://shumworld.com/dota/'],
 ['svit','https://sweetdotahub.com/balagan/'],
 ['steam','https://steamcommunity.com/sharedfiles/filedetails/?id=3855898861']
]);
function address(page){
 if(typeof page!=='string')throw Error('page');
 if(routes.has(page))return routes.get(page);
 if(/^(?:relikvii|geroi(?:\/[a-z0-9-]{1,48})?)$/.test(page))
  return 'https://battlepass.ru/dota2/temnyy-karnaval/balagan-bezumiya/'+page;
 const m=/^valve\/(english|russian)\/(\d{1,6})$/.exec(page);
 if(m)return 'https://www.dota2.com/datafeed/itemdata?language='+m[1]+'&item_id='+m[2];
 throw Error('page');
}
async function request(page){
 const url=address(page),limit=page.startsWith('valve/')?128000:3200000;
 const res=await transport(url,{
  credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(16000)});
 if(!res.ok)throw Error('HTTP '+res.status);
 if(Number(res.headers.get('content-length'))>limit)throw Error('size');
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let html='',bytes=0;
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  if((bytes+=value.length)>limit){await reader.cancel();throw Error('size')}
  html+=decoder.decode(value,{stream:true});
 }
 return html+decoder.decode();
}
module.exports={request,address};
