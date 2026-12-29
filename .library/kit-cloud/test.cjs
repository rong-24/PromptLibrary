'use strict';
// Synthetic inputs only. The tests never open the user's index or access any network.
const assert=require('node:assert/strict');
const {build,worker,sha}=require('./prepare.cjs');
if(!globalThis.crypto)globalThis.crypto=require('node:crypto').webcrypto;
class Bucket {
  map=new Map();
  async head(k){return this.map.has(k)?{etag:sha(this.map.get(k).data)}:null}
  async get(k){
    const v=this.map.get(k);
    if(!v)return null;
    return {body:v.data,etag:sha(v.data),httpMetadata:v.meta,text:async()=>v.data.toString('utf8'),
      json:async()=>JSON.parse(v.data.toString('utf8')),arrayBuffer:async()=>v.data};
  }
  async put(k,data,opt={}){
    const prev=await this.head(k);
    if(opt.onlyIf?.etagDoesNotMatch==='*'&&prev)return null;
    if(opt.onlyIf?.etagMatches&&opt.onlyIf.etagMatches!==prev?.etag)return null;
    this.map.set(k,{data:Buffer.from(data),meta:opt.httpMetadata});
    return this.head(k);
  }
  async delete(keys){for(const key of keys)this.map.delete(key)}
}
function input(n) {
  const picture=Buffer.from([255,216,255,1,255,217]);
  const filename=sha(picture)+'.image';
  const items=Array.from({length:n},(_,i)=>{
    const body='示例文字 '+i+'\n\n换行、空格与引号 “ ”  ';
    return {id:'example-'+i,title:'样本 '+i,body,sha256:sha(body),triggers:['样本 '+i],kind:'原文',link:null,isDefault:i===3,files:i?[]:[filename]};
  });
  return {items,files:n?[{key:filename,sha256:sha(picture),base64:picture.toString('base64')}]:[]};
}
const instantiate=async source=>(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
function client(handler,env,uid='owner'){
  const fetch=(path,init={})=>{
    const headers=new Headers(init.headers);
    if(uid)headers.set('oai-authenticated-user-id',uid);
    return handler.fetch(new Request('https://example.invalid'+path,{...init,headers}),env);
  };
  async function call(name,args={},status=200,error=false) {
    const res=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
      jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}
    })});
    assert.equal(res.status,status);
    if (status!==200) return;
    const {result}=await res.json();
    assert.equal(result.isError,error);
    return JSON.parse(result.content[0].text);
  }
  return {call,fetch};
}
(async()=>{
  const production=await instantiate(worker);
  for(const n of [0,3,4]){
    const snapshot=input(n);
    const {code,secret}=build(snapshot);
    assert.ok(!code.includes(secret)&&!code.includes('示例文字'));
    const temporary=await instantiate(code);
    const bucket=new Bucket();
    const env={BUCKET:bucket,ARCHIVE_IMPORT_KEY:secret};
    await client(temporary,env,'').call('prompt_catalog',{},403);
    await client(temporary,{BUCKET:bucket,ARCHIVE_IMPORT_KEY:'wrong'}).call('prompt_catalog',{},200,true);
    assert.equal(bucket.map.size,0);
    const first=await client(temporary,env).call('prompt_catalog');
    assert.equal(first.entries.length,n);
    delete env.ARCHIVE_IMPORT_KEY;
    const owner=client(production,env),other=client(production,env,'different');
    const read=await owner.call('prompt_catalog');
    assert.deepEqual(first,read);
    assert.equal(read.preferences.length,n===4?1:0);
    for(const item of snapshot.items){
      const result=await owner.call('read_prompt',{id:item.id});
      assert.equal(result.body,item.body);
      if(result.files.length){
        const url=new URL(result.files[0]).pathname;
        assert.equal((await other.fetch(url)).status,403);
        assert.equal(sha(Buffer.from(await (await owner.fetch(url)).arrayBuffer())),snapshot.files[0].sha256);
      }
    }
    await other.call('prompt_catalog',{},403);
    const extra={title:'测试说明',body:'测试新增的文字',triggers:['临时样例'],positive:'一份临时样例',negative:'天气'};
    await owner.call('save_prompt',{...extra,negative:extra.positive},200,true);
    const entry=await owner.call('save_prompt',extra);
    assert.equal(entry.status,'saved');
    assert.equal((await owner.call('save_prompt',extra)).status,'duplicate');
    const second=client(production,env);
    assert.equal((await second.call('read_prompt',{id:entry.id})).body,extra.body);
    assert.equal((await client(temporary,env).call('prompt_catalog')).entries.length,n+1);
  }
  console.log('离线模拟通过：0、3、4 条导入，身份隔离，图片回读，默认偏好，移除临时密钥，新增与查重，跨会话读取。');
})().catch(e=>{console.error(e.name,e.message);process.exitCode=1;});
