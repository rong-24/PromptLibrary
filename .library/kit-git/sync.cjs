'use strict';
// 每台机器自行绑定。身份、仓库可见性和远端改变时停止写入。
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createHash,randomUUID} = require('node:crypto');
const index = '.library/library.json';
const page = '提示词库.html';

function check(ok, message) { if (!ok) throw Error(message); }
function run(cwd, bin, args, input) {
  const r = spawnSync(bin, args, {
    cwd, input, windowsHide:true, timeout:process.argv[2]==='daily' && ['ls-remote','fetch','api'].includes(args[0])?5000:60000, maxBuffer:16*1024*1024,
    env:{...process.env, GIT_LITERAL_PATHSPECS:'1', GIT_TERMINAL_PROMPT:'0', GH_PROMPT_DISABLED:'1',
      GCM_INTERACTIVE:'Never',GIT_ASKPASS:'',SSH_ASKPASS_REQUIRE:'never'}
  });
  check(!r.error, bin+' 运行失败或超时，请检查网络和安装路径。');
  check(r.status===0, bin+' '+args[0]+' 失败。'+r.stderr.toString().trim());
  return r.stdout;
}
function githubRepo(url) {
  const m=/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url);
  check(m, '请使用 GitHub 的 HTTPS 或 SSH 克隆地址，并且只保留一个 origin 地址。');
  return m[1].toLowerCase();
}
function githubCheck(cwd,repo,visibility,branch) {
  const gh = endpoint=>JSON.parse(run(cwd,'gh',['api','--hostname','github.com',endpoint]));
  const user=gh('user');
  const remote=gh('repos/'+repo);
  check(user.id && remote.owner.id===user.id && remote.full_name.toLowerCase()===repo && remote.permissions?.push,
    '只允许向本人拥有、可写的 GitHub 仓库收录。请先创建自己的副本。');
  check(remote.visibility===visibility,'GitHub 可见性与绑定范围不一致，停止收录。');
  check(remote.default_branch===branch,'请先切换到目标仓库的默认分支。');
  return {ownerId:user.id,repositoryId:remote.id,login:user.login};
}
// 用本机日历日，避免 UTC 日期在本地早晨才切换。每份克隆维护自己的标记。
function localDay(now=new Date()){
  return [now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
}
function record(cwd){
  try{return JSON.parse(fs.readFileSync(path.join(cwd,'.library/.local/day.json'),'utf8'));}
  catch{return null;}
}
function mark(cwd,day,state,revision){
  const dir=path.join(cwd,'.library/.local');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  check(fs.realpathSync(dir)===path.join(fs.realpathSync(cwd),'.library','.local'),'本地缓存路径异常。');
  const tmp=path.join(dir,'.day-'+randomUUID());
  fs.writeFileSync(tmp,JSON.stringify({day,state,revision})+'\n',{mode:0o600,flag:'wx'});
  fs.renameSync(tmp,path.join(dir,'day.json'));
}
function daily(cwd,open=librarySync,day=localDay()){
  // 热路径只读本机文件，连 git 进程都不启动。
  if(record(cwd)?.day===day)return {state:'cached'};
  return open(cwd).once(day);
}
function librarySync(cwd,identify=githubRepo,verify=githubCheck) {
  const abs=x=>path.resolve(cwd,x);
  const git=(...args)=>run(cwd,'git',args).toString().trim();
  check(fs.realpathSync(git('rev-parse','--show-toplevel'))===fs.realpathSync(cwd),
    '请使用独立 Git 克隆，不能在另一个项目的子目录中绑定。');
  const dir=git('rev-parse','--absolute-git-dir');
  const binding=path.join(dir,'prompt-library.json');
  const branch=git('branch','--show-current');
  check(branch,'当前没有活动分支。');
  const ref='refs/heads/'+branch;
  const fetchRepo=()=>identify(git('remote','get-url','--all','origin'));
  const saved=()=>fs.existsSync(binding)?JSON.parse(fs.readFileSync(binding,'utf8')):null;
  function verifyWrite(repo,visibility) {
    check(typeof repo==='string' && ['private','public'].includes(visibility),'须明确指定 OWNER/REPO 和 --private 或 --public。');
    repo=repo.toLowerCase();
    check(fetchRepo()===repo && identify(git('remote','get-url','--push','--all','origin'))===repo,
      'origin 的读取或写入目标与授权不符。');
    const identity=verify(cwd,repo,visibility,branch);
    return {repo,branch,visibility,...identity};
  }
  function bind(repo,flag) {
    check(flag==='--private'||flag==='--public','用 --private 或 --public 明确授权范围。');
    const b=verifyWrite(repo,flag.slice(2));
    fs.writeFileSync(binding,JSON.stringify(b)+'\n',{mode:0o600});
    return {bound:b.repo,branch,visibility:b.visibility};
  }
  function authorized() {
    const b=saved();
    check(b,'此电脑未授权推送。先绑定自己的 GitHub 仓库。');
    const actual=verifyWrite(b.repo,b.visibility);
    check(b.branch===actual.branch && b.ownerId===actual.ownerId && b.repositoryId===actual.repositoryId,
      '用户、仓库或分支发生变化。请重新核对授权。');
    return actual;
  }
  function validateSnapshot(target){
    const bytes=p=>run(cwd,'git',['show',target+':'+p]);
    const entries=JSON.parse(bytes(index));
    check(Array.isArray(entries),'远端目录格式异常。');
    const paths=new Set(git('ls-tree','-rz','--name-only',target,'--','原始收藏','.library/资料').split('\0'));
    for(const e of entries){
      check(e.source && typeof e.title==='string' && Array.isArray(e.triggers),'远端条目格式异常。');
      for(const f of [e.source,e.attachment,e.linkFile].filter(Boolean)){
        check(paths.has(f) && !f.includes('\\') && !f.split('/').includes('..'),'远端来源缺失或路径异常。');
      }
      check(createHash('sha256').update(bytes(e.source)).digest('hex')===e.sha256,'远端原文校验失败。');
    }
  }
  function remoteHead(b){
    // 个人库在绑定时已验证 GitHub CLI。只读克隆仍可完全不安装 gh。
    if(b?.login){
      const name=branch.split('/').map(encodeURIComponent).join('/');
      return run(cwd,'gh',['api','--hostname','github.com','repos/'+b.repo+'/git/ref/heads/'+name,'--jq','.object.sha']).toString().trim();
    }
    return git('ls-remote','--exit-code','--refs','origin',ref).split(/\s+/)[0];
  }
  function pull() {
    const b=saved(),repo=fetchRepo();
    check(!b || (b.repo===repo && b.branch===branch),'当前 origin 或分支与本机绑定不一致。');
    check(!git('status','--porcelain','--untracked-files=no'),'检测到未提交改动，保留现状，未同步。');
    check(!git('ls-files','--',page),'离线 HTML 不能被 Git 跟踪。');
    const head=git('rev-parse','HEAD');
    const target=remoteHead(b);
    check(/^[a-f0-9]{40}$/.test(target),'远端版本号无效。');
    if(target===head){
      const stamp=abs('.library/.local/index.sha256');
      const digest=createHash('sha256').update(fs.readFileSync(abs(index))).digest('hex');
      if(!fs.existsSync(abs(page))||!fs.existsSync(abs('.library/.local/context.txt'))||
        !fs.existsSync(stamp)||fs.readFileSync(stamp,'utf8')!==digest)
        run(cwd,process.execPath,['.library/tools/library.cjs','build']);
      return {repo,branch,revision:head,changed:false};
    }
    // 不重复下载已取回、需要人工审阅的版本。
    let present=false;
    try{git('cat-file','-e',target+'^{commit}');present=true;}catch{}
    if(!present)git('fetch','--no-tags','--no-recurse-submodules','origin',ref);
    check(git('merge-base',head,target)===head,'有尚未推送的本地提交或双方已分叉。请先核对，未强推或覆盖。');
    check(!git('ls-tree','--name-only',target,'--',page),'远端不能跟踪本地生成的 HTML。');
    const paths=git('diff','--name-only','--no-renames','-z',head,target).split('\0').filter(Boolean);
    check(paths.every(p=>p===index||/^原始收藏\/[^/\\]+\.(?:md|jpe?g|png|gif|webp)$/i.test(p)),
      '上游包含索引和原文之外的改动。请先核对变更，确认后再手动快进。');
    const tree=git('ls-tree','-rz',target,'--',index,'原始收藏').split('\0').filter(Boolean);
    check(tree.every(row=>row.startsWith('100644 blob ')),'远端资料含非常规文件，未自动合并。');
    validateSnapshot(target);
    check(git('rev-parse','HEAD')===head && !git('status','--porcelain','--untracked-files=no'),
      '检查期间出现其他修改，保留本地文件。');
    git('merge','--ff-only','--no-overwrite-ignore',target);
    run(cwd,process.execPath,['.library/tools/library.cjs','build']);
    return {repo,branch,revision:target,changed:true};
  }
  function add(payload) {
    check(saved(),'未绑定自己的 GitHub 仓库，不会推送到模板作者的仓库。');
    check(payload.check?.yes?.trim() && payload.check?.no?.trim(),'请为新提示词设置 check.yes 和 check.no。');
    const {revision}=pull();
    const account=authorized();
    const metadata=JSON.stringify(payload);
    check(!/(?:-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\bgh[pousr]_[\w]{25,}|github_pat_[\w]{30,}|\bsk-(?:proj-)?[\w-]{24,}|\bAKIA[A-Z0-9]{16}\b|https?:\/\/[^\s/"@]+:[^\s/"@]*@|[?&](?:access_token|api_key|signature|x-amz-signature)=)/i.test(metadata),
      '发现疑似密钥或带凭证的地址，未推送，请先检查材料。');
    if (account.login) {
      const mailbox=account.ownerId+'+'+account.login+'@users.noreply.github.com';
      for(const role of ['GIT_AUTHOR_IDENT','GIT_COMMITTER_IDENT']){
        check(git('var',role).toLowerCase().startsWith((account.login+' <'+mailbox+'> ').toLowerCase()),
          '请先在此克隆中设置 Git 用户名和 GitHub 的 ID+用户名@users.noreply.github.com 邮箱，避免公开私人信息。');
      }
    }
    if(payload.attachment) {
      check(/^原始收藏\/[^/\\]+\.(png|jpe?g|gif|webp)$/i.test(payload.attachment) &&
        fs.lstatSync(abs(payload.attachment)).isFile(), '附件必须为原始收藏下的普通图片。');
    }
    const result=JSON.parse(run(cwd,process.execPath,['.library/tools/library.cjs','add'],JSON.stringify(payload)));
    if(result.duplicate)return result;
    const {id,source,sha256}=result;
    const item=JSON.parse(fs.readFileSync(abs(index),'utf8')).find(e=>e.id===id);
    check(source==='原始收藏/item-'+sha256.slice(0,16)+'.md' && item?.sha256===sha256 &&
      item.source===source && item.attachment===payload.attachment &&
      createHash('sha256').update(payload.body).digest('hex')===sha256 &&
      fs.readFileSync(abs(source),'utf8')===payload.body,'原文回读不一致，内容留在本地。');
    const files=[index,source,...(item.attachment?[item.attachment]:[])];
    check(files.every(f=>fs.lstatSync(abs(f)).isFile()),'同步范围包含非普通文件，停止提交。');
    check(!git('diff','--cached','--name-only') && git('rev-parse','HEAD')===revision,
      '收录期间出现其他提交或暂存内容，保留本地文件。');
    git('add','--',...files);
    git('commit','--only','-m','Add prompt '+id,'--',...files);
    const sha=git('rev-parse','HEAD');
    const changed=git('diff','--name-only','-z',revision,sha).split('\0').filter(Boolean);
    check(git('rev-parse',sha+'^')===revision && changed.every(f=>files.includes(f)),
      '出现额外提交或其他文件，未推送。');
    check(run(cwd,'git',['show',sha+':'+source]).equals(Buffer.from(payload.body)),
      'Git 改动了原文换行，请检查 .gitattributes。保留本地提交，未推送。');
    for(const file of files)check(run(cwd,'git',['show',sha+':'+file]).equals(fs.readFileSync(abs(file))),
      'Git 中的索引或附件与本地不一致，未推送。');
    try {
      git('-c','remote.origin.mirror=false','push','--no-follow-tags','origin',sha+':'+ref);
      check(remoteHead(account)===sha,'推送后的远端版本尚未确认。');
    } catch (err) {
      throw Error('未确认推送成功。原文和提交 '+sha+' 已保留，切勿重新入库或强推。'+err.message);
    }
    return {...result,commit:sha,pushed:true};
  }
  const exclusive=fn=>(...args)=>{
    const lock=path.join(dir,'prompt-library-sync.lock');
    try{fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});}
    catch(e){
      if(e.code!=='EEXIST')throw e;
      const stat=fs.statSync(lock);
      if(Date.now()-stat.mtimeMs<600000)throw Error('库正在同步或收录中，请稍后重试。');
      fs.unlinkSync(lock);
      fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});
    }
    try{return fn(...args);}finally{fs.unlinkSync(lock);}
  };
  function once(day){
    // 两个新对话同时启动时，获得写锁后再次核对日期。
    if(record(cwd)?.day===day)return {state:'cached'};
    try{
      const result=pull();
      const state=result.changed?'updated':'current';
      mark(cwd,day,state,result.revision);
      return {state,...result};
    }catch(e){
      // 无网、分叉或上游有代码改动时不在每次提问上重试。用户仍可显式 pull。
      mark(cwd,day,'offline-or-review');
      throw e;
    }
  }
  function remember(fn){
    return exclusive((...args)=>{
      const result=fn(...args);
      // 写入或手动同步已经核对远端，当天免重复检查。记账失败不改变推送结果。
      try{mark(cwd,localDay(),'current',result.commit||result.revision||git('rev-parse','HEAD'));}catch{}
      return result;
    });
  }
  return {bind:exclusive(bind),pull:remember(pull),add:remember(add),once:exclusive(once)};
}
function main(){
  const cwd=path.resolve(__dirname,'../..');
  const [action,a,b]=process.argv.slice(2);
  if(action==='daily'){
    try{daily(cwd);}
    catch(e){console.error('今天未能确认更新，继续使用本机版本。'+e.message);}
    const context=path.join(cwd,'.library/.local/context.txt');
    if(!fs.existsSync(context))run(cwd,process.execPath,['.library/tools/library.cjs','build']);
    process.stdout.write(fs.readFileSync(context));
    return;
  }
  if(action==='status'){console.log(JSON.stringify(record(cwd)));return;}
  const sync=librarySync(cwd);
  let result;
  if(action==='bind')result=sync.bind(a,b);
  else if(action==='pull')result=sync.pull();
  else if(action==='add'){
    const input=JSON.parse(fs.readFileSync(a||0,'utf8'));
    if(b)input.body=fs.readFileSync(b,'utf8');
    result=sync.add(input);
  } else throw Error('用法：daily、status、bind OWNER/REPO --private 或 --public、pull、add [元数据.json] [原文文件]');
  console.log(JSON.stringify(result));
}
if(require.main===module){
  try{main();}catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={librarySync,githubRepo,localDay,daily,record};
