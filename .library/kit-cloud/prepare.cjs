'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const importOnce=require('./import-once.cjs');
const root=fs.realpathSync(path.resolve(__dirname,'../..'));
const worker=fs.readFileSync(path.join(__dirname,'worker.mjs'),'utf8');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
function readLocal(base,relative){
  check(typeof relative==='string'&&!relative.includes('\\')&&!path.isAbsolute(relative)
    &&!relative.split('/').includes('..'),'库内文件路径不合法。');
  const absolute=path.resolve(base,relative);
  check(fs.realpathSync(absolute)===absolute&&absolute.startsWith(base+path.sep),'不允许链接到其他资料。');
  return fs.readFileSync(absolute);
}
function collect(base=root){
  const read=p=>readLocal(base,p);
  const catalog=JSON.parse(read('.library/library.json').toString('utf8'));
  const known=new Set(),files=new Map(),items=[];
  for (const e of catalog){
    if(e.enabled===false)continue;
    check(typeof e.id==='string'&&/^[a-z0-9_-]{1,80}$/i.test(e.id)&&!known.has(e.id),'条目 ID 无效或重复。');
    known.add(e.id);
    check(typeof e.title==='string'&&Array.isArray(e.triggers)&&e.triggers.every(t=>typeof t==='string'),'条目描述不完整。');
    const load=p=>{
      check(typeof p==='string'&&/^(原始收藏|[.]library\/资料)\//.test(p),'只导入原始收藏或库内资料。');
      return read(p);
    };
    const body=load(e.source).toString('utf8');
    check(body.trim()&&sha(body)===e.sha256,'原文未通过校验。');
    const refs=[];
    const addFile=(bytes,ext)=>{
      const sha256=sha(bytes),key=sha256+'.'+ext;
      if(!files.has(key))files.set(key,{key,sha256,base64:bytes.toString('base64')});
      refs.push(key);
    };
    if (e.attachment) addFile(load(e.attachment),'image');
    if (e.linkFile) addFile(load(e.linkFile),'txt');
    if (e.source==='.library/资料/AgentFigureGallery/上游指引.md') {
      for(const name of ['README.zh-CN.md','LICENSE']) addFile(load('.library/资料/AgentFigureGallery/'+name),'txt');
    }
    const link=e.linkFile?load(e.linkFile).toString('utf8').trim():e.link||null;
    check(link===null||typeof link==='string'&&/^https?:\/\//i.test(link),'来源地址无效。');
    items.push({id:e.id,title:e.title,body,sha256:e.sha256,triggers:e.triggers,
      kind:typeof e.kind==='string'?e.kind:'原文',link,isDefault:e.isDefault===true,files:refs});
  }
  return {items,files:[...files.values()]};
}
function build(snapshot){
  const plain=Buffer.from(JSON.stringify(snapshot));
  check(plain.length<=5000000,'初始资料超出此模板的单次导入容量。请先精简待迁移集合，保留原库。');
  const key=crypto.randomBytes(32),iv=crypto.randomBytes(12);
  const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
  const payload=Buffer.concat([iv,cipher.update(plain),cipher.final(),cipher.getAuthTag()]).toString('base64');
  const hook="if(msg.params?.name==='prompt_catalog' && !await env.BUCKET.head(LIB)) await importOnce(env.BUCKET,viewer,env.ARCHIVE_IMPORT_KEY,'"+payload+"');";
  check(worker.includes('// BOOTSTRAP_HOOK'),'缺少模板标记。');
  return {code:worker.replace('// BOOTSTRAP_HOOK',hook)+'\n'+importOnce.toString()+'\n',secret:key.toString('base64')};
}
function writeStage(stage,dir) {
  const target=fs.realpathSync(dir);
  check(target!==root&&!target.startsWith(root+path.sep)&&!root.startsWith(target+path.sep),'请选择在库外新建的独立 Sites 工作目录。');
  const file=path.join(target,'worker','index.js');
  readLocal(target,'worker/index.js');
  const manifestPath=path.join(target,'.openai','hosting.json');
  const manifest=JSON.parse(readLocal(target,'.openai/hosting.json').toString('utf8'));
  check(manifest.project_id&&!manifest.d1&&(!manifest.r2||manifest.r2==='BUCKET'),'需要新建且已注册的独立 Worker 站点。');
  const marker=path.join(target,'.openai','prompt-import.stage');
  const prev=fs.readFileSync(file,'utf8');
  if(stage==='prepare'){
    check(!process.stdout.isTTY,'不要在交互终端展示临时密钥。由编排工具在内存中接收。');
    check(!fs.existsSync(marker)&&!prev.includes('ARCHIVE_IMPORT_KEY'),'已准备过临时版本，请勿覆盖。');
    const {code,secret}=build(collect());
    manifest.r2='BUCKET';
    manifest.capabilities=['mcp'];
    fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
    fs.writeFileSync(marker,sha(code),{flag:'wx'});
    fs.writeFileSync(file,code);
    process.stdout.write(secret);
  } else {
    check(readLocal(target,'.openai/prompt-import.stage').toString('utf8')===sha(prev),'工作文件已变动，停止替换。');
    fs.writeFileSync(file,worker);
    fs.unlinkSync(marker);
    console.log('已清除一次性导入逻辑及加密资料，请移除临时密钥并重新私有发布。');
  }
}
if (require.main===module) {
  const [stage,dir]=process.argv.slice(2);
  if (stage==='check'){
    const {items,files}=collect();
    console.log(JSON.stringify({entries:items.map(e=>({id:e.id,title:e.title,sha256:e.sha256,isDefault:e.isDefault})),files:files.length},null,2));
  } else if (['prepare','finalize'].includes(stage)&&dir) writeStage(stage,dir);
  else throw new Error('用法：node prepare.cjs check | prepare <新站点目录> | finalize <新站点目录>');
}
module.exports={build,collect,worker,sha};
