'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomUUID} = require('node:crypto');
const match = require('./match.js');
const root = path.resolve(__dirname,'../..');
const at = file => path.join(root,file);
const read = file => fs.readFileSync(at(file),'utf8');
function catalog() {
  const data = JSON.parse(read('.library/library.json'));
  for (const item of data) {
    for (const key of ['source','attachment','linkFile']) {
      const file=item[key];
      if (!file && key!=='source') continue;
      if (typeof file!=='string' || !/^(原始收藏|\.library\/资料)\//.test(file) || file.includes('\\') || file.split('/').includes('..')) {
        throw Error('来源路径必须位于本库的原始收藏或资料目录中。');
      }
      if (!fs.realpathSync(at(file)).startsWith(fs.realpathSync(root)+path.sep)) throw Error('来源文件不应指向库外。');
    }
  }
  return data;
}
const hash = body => createHash('sha256').update(body).digest('hex');

function original(entry) {
  if (!entry) throw Error('找不到该条目。');
  const body = read(entry.source);
  if (hash(body) !== entry.sha256) throw Error(entry.title + ' 的来源与归档校验值不同，请先核对原文。');
  return body;
}
function show(id) {
  const entry = catalog().find(e=>e.id===id);
  if (!entry?.enabled) throw Error('该条目已停用或不存在，请勿应用。');
  return original(entry);
}
function route(text) {
  const data = catalog();
  return match(text,data).map(({id,reason})=>{
    const e=data.find(r=>r.id===id);
    return {id,title:e.title,reason,skill:e.skill?at('skills/'+e.skill+'/SKILL.md'):null,source:at(e.source)};
  });
}

function render(data) {
  const entries = data.map(e=>({
    ...e,body:original(e),link:e.linkFile?read(e.linkFile).trim():e.link,
    attachment:e.attachment ? 'data:image/'+path.extname(e.attachment).slice(1).toLowerCase().replace(/^jpg$/,'jpeg')+';base64,'+fs.readFileSync(at(e.attachment)).toString('base64') : undefined
  }));
  const embedded=JSON.stringify({entries}).replaceAll('<','\\u003c');
  return read('.library/tools/app.html')
    .replace('/*MATCHER*/',()=>read('.library/tools/match.js'))
    .replace('/*APP*/',()=>read('.library/tools/client.js')).replace('/*DATA*/',()=>embedded);
}
function write(file,body) {
  const tmp=at('.library/.'+path.basename(file)+'.'+randomUUID());
  fs.writeFileSync(tmp,body,{flag:'wx',mode:0o600});
  fs.renameSync(tmp,at(file));
}
// 只给本地匹配提供必要信息。专项正文在命中后单独读取。
function rebuild(data,saveIndex=false) {
  const html = render(data);
  const compact=data.filter(e=>e.enabled).map(e=>e.isDefault
    ? '默认 · '+e.title+'\n'+original(e)
    : [e.title,e.source,e.triggers.join('、')].join(' | ')).join('\n');
  const cache=at('.library/.local');
  fs.mkdirSync(cache,{recursive:true,mode:0o700});
  if(fs.realpathSync(cache)!==path.join(fs.realpathSync(root),'.library','.local'))throw Error('本地缓存目录异常。');
  if(saveIndex)write('.library/library.json',JSON.stringify(data,null,2)+'\n');
  write('.library/.local/context.txt',compact+'\n');
  write('提示词库.html',html);
  write('.library/.local/index.sha256',hash(read('.library/library.json')));
}
function save(data) {rebuild(data,true);}
function tags(input) {
  if (!Array.isArray(input)) throw Error('请提供匹配短语。');
  const list = Array.from(new Set(input.map(x=>String(x).trim()).filter(Boolean)));
  if (!list.length || list.length>50 || list.some(x=>x.length>100)) throw Error('请填写 1 至 50 条短语，每条最多 100 字。');
  return list;
}
function update(action,p) {
  const lock=at('.editing');
  try { fs.mkdirSync(lock); } catch {throw Error('正在保存更改，请稍后重试。');}
  try {
    const data=catalog();
    if (action==='rules') {
      const item = data.find(d=>d.id===p.id);
      if (!item || typeof p.enabled!=='boolean') throw Error('条目或状态不正确。');
      item.triggers=tags(p.triggers);
      item.enabled=p.enabled;
      save(data);
      return {id:item.id,title:item.title,enabled:item.enabled};
    }
    if (action!=='add') throw Error('不支持的操作。');
    const title=String(p.title||'').trim(), body=p.body;
    if (!title || title.length>60 || /[\n\r]/.test(title)) throw Error('请填写 60 字以内的单行名称。');
    if (typeof body!=='string' || !body.trim()) throw Error('请填入完整原文。');
    const digest=hash(body);
    const dup=data.find(e=>e.sha256===digest);
    if (dup) {
      original(dup);
      if (p.attachment && (!dup.attachment || typeof p.attachment!=='string' ||
        !/^原始收藏\/[^/\\]+\.(jpe?g|png|gif|webp)$/i.test(p.attachment) ||
        !fs.lstatSync(at(p.attachment)).isFile() ||
        !fs.realpathSync(at(p.attachment)).startsWith(fs.realpathSync(root)+path.sep) ||
        !fs.readFileSync(at(dup.attachment)).equals(fs.readFileSync(at(p.attachment))))){
        throw Error('正文已存在，本次附带的原图尚未收录。');
      }
      return {id:dup.id,title:dup.title,duplicate:true};
    }
    if (data.some(e=>e.title===title)) throw Error('已有同名条目。请给新版本另起名称，旧版会保留。');
    const id='item-'+digest.slice(0,16);
    const source='原始收藏/'+id+'.md';
    const item={id,title,source,enabled:p.enabled!==false,triggers:tags(p.triggers),kind:'原文',sha256:digest};
    if(p.isDefault===true) item.isDefault=true;
    if (p.link) {
      if (!/^https?:\/\//i.test(p.link)) throw Error('请填写完整的 http 或 https 来源链接。');
      item.link=String(p.link);
    }
    if (p.attachment) {
      if (typeof p.attachment!=='string'||!/^原始收藏\/[^/\\]+\.(jpe?g|png|gif|webp)$/i.test(p.attachment)||!fs.existsSync(at(p.attachment))||!fs.realpathSync(at(p.attachment)).startsWith(fs.realpathSync(root)+path.sep)) throw Error('请使用原始收藏目录内的 JPG、PNG、GIF 或 WebP 图片。');
      item.attachment=p.attachment; item.kind='截图转录';
    }
    if (item.enabled) {
      if(!p.check)throw Error('需要 check.yes 和 check.no 来验证匹配条件。');
      const {yes,no}=p.check;
      if (!yes?.trim() || !no?.trim()) throw Error('请准备正例和反例。');
      const hits=text=>match(text,[...data,item]).some(e=>e.id===id);
      if (!hits(yes)||hits(no)) throw Error('匹配验证失败，仅调整匹配条件后重试。');
      item.check={yes,no};
    }
    if (fs.existsSync(at(source))) {
      if (read(source)!==body) throw Error('该文件名已被占用。');
    } else fs.writeFileSync(at(source),body,{flag:'wx',mode:0o600});
    data.push(item);
    save(data);
    return {id,title,source,sha256:digest,enabled:item.enabled};
  } finally {fs.rmdirSync(lock);}
}
if (require.main===module) {
  const [cmd,...args]=process.argv.slice(2);
  const json=v=>console.log(JSON.stringify(v,null,2));
  try {
    if (cmd==='build') rebuild(catalog());
    else if (cmd==='match') json(route(args.length?args.join(' '):fs.readFileSync(0,'utf8')));
    else if (cmd==='show') process.stdout.write(show(args[0]));
    else if (cmd==='list') json(catalog().map(({id,title,enabled,triggers,isDefault})=>({id,title,enabled,triggers,isDefault:!!isDefault})));
    else if (cmd==='add'||cmd==='rules') {
      const p=JSON.parse(fs.readFileSync(args[0]||0,'utf8'));
      if (cmd==='add' && args[1]) p.body=fs.readFileSync(args[1],'utf8');
      json(update(cmd,p));
    }
    else throw Error('可用操作为 build / match / show / list / add / rules');
  } catch(err) {console.error(err.message); process.exitCode=1;}
}
module.exports={catalog,original,show,route,render,update};
