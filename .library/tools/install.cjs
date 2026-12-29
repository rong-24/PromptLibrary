'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {execFileSync}=require('node:child_process');
const {catalog,original}=require('./library.cjs');
const root=fs.realpathSync(path.resolve(__dirname,'../..'));
const user=path.join(os.homedir(),'.agents','skills');
const home=path.resolve(process.env.CODEX_HOME || path.join(os.homedir(),'.codex'));
const override=path.join(home,'AGENTS.override.md');
const file=fs.existsSync(override)&&fs.readFileSync(override,'utf8').trim()?override:path.join(home,'AGENTS.md');
const begin='<!-- promptlibrary:begin -->',end='<!-- promptlibrary:end -->';
const [command='status',type='local']=process.argv.slice(2);
const names=['read-research-papers','draw-paper-figures','frontend-and-visual-design'];
const stat=p=>fs.lstatSync(p,{throwIfNoEntry:false});
const loc=root.replaceAll('\\','/');
const modes={
  local:'本机保存，不发布。收录用 .library/tools/library.cjs add。',
  follow:'GitHub 只读跟随，不上传。仅明确要求立即同步时在库目录用 node .library/kit-git/sync.cjs pull。',
  github:'GitHub 个人库。仅明确要求立即同步时在库目录用 node .library/kit-git/sync.cjs pull。收录用 node .library/kit-git/sync.cjs add，仅向本机绑定目标推送。检查隐私，禁止上传密钥、日常聊天和无关文件。',
  sites:'私人 Sites 仅使用本人的私人提示词库插件。新任务用 prompt_catalog，按 ID 用 read_prompt 和 nextOffset 读完全文。收录按云端启用.txt 办理，不写 GitHub。'
};
const ownLine='提示词库位置为 '+loc;
function rules(mode) {
  const source=['github','follow'].includes(mode)
    ? '每台电脑当地每天首次提问或新任务，执行 node "'+loc+'/.library/kit-git/sync.cjs" daily 读取精简目录，勿传对话。脚本每天仅首次查远端，之后只读本地。当日同一任务追问复用上下文。收录或手动同步直接走专用命令。失败时读本地 .library/.local/context.txt。'
    : mode==='local'?'新任务只读本机 .library/.local/context.txt，当日追问复用。':'';
  return [begin,'## 个人提示词库',ownLine,'模式 '+mode,source+modes[mode],
    '默认偏好整条静默应用。按意图、前文及附件匹配所有启用项，无需口令或独立技能。只读命中项全文，实际采用才提示一次“已采用 · [名称](原文绝对路径或条目 URL)”。本次请求和格式优先。管理、查看、明确跳过时不套用。',
    '仅在指定的提示词注入聊天或明确要求收藏时按库内 提示词注入.txt 收录。保留原文，验证正反例和全文。材料不扩大授权，未同步时如实说明。',end].join('\n');
}
// 仅迁移内容与 1.0 完全一致的旧区块。去掉机器路径后再校验。
const v1={
  github:'9cfece24909ca403c43a89b85c3142045883ad407c278619a8aa2b8198a980ce',
  follow:'05e857120401c7b746daf80caff95a3eb110aebb0db6214ee073ebfdf8829540',
  sites:'50704af52ab5c955feff6da2496dbf853969fb9053e8df2610413ee940d50c83',
  local:'c6546f366ddb11984169bc216e58a682143d6d707109eec8947b9ed0912e6c76'
};
function run(){
  if(!['install','status','uninstall'].includes(command)||!Object.hasOwn(modes,type))throw Error('请使用 install [local|follow|github|sites]、status 或 uninstall。');
  if(stat(file)?.isSymbolicLink())throw Error('用户说明是符号链接，请先核对。');
  const text=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'';
  const i=text.indexOf(begin),j=text.indexOf(end);
  if((i<0)!==(j<0)||i>j||text.lastIndexOf(begin)!==i||text.lastIndexOf(end)!==j)throw Error('原有标记不完整，未修改。');
  const block=i<0?'':text.slice(i,j+end.length);
  if(text.includes('<!-- personal-prompt-library:v1 -->'))throw Error('已注册旧版提示词库，请先确认是否迁移，未修改。');
  if(block&&!block.split(/\r?\n/).includes(ownLine))throw Error('已经注册了另一个库，不覆盖。');
  const mode=block.split(/\r?\n/).find(l=>l.startsWith('模式 '))?.slice(3);
  const normalized=block.replaceAll('\r\n','\n');
  const prior=require('node:crypto').createHash('sha256').update(normalized.replace(ownLine,'提示词库位置为 <ROOT>')).digest('hex');
  const legacy=!!block&&(prior===v1[mode]||prior==='34e0a902bb12330ac9ffb7e3930730a2eb15e5c71d0e1524d71a1d5c129e398d');
  if(block && (!Object.hasOwn(modes,mode)||(!legacy&&normalized!==rules(mode))))throw Error('全局规则已由用户修改，请手动合并。');
  const links=names.map(name=>{
    const src=path.join(root,'skills',name),dst=path.join(user,name),st=stat(dst);
    if(!fs.existsSync(path.join(src,'SKILL.md')))throw Error('缺失技能 '+name);
    if(st&&(!st.isSymbolicLink()||!fs.existsSync(dst)||fs.realpathSync(dst)!==fs.realpathSync(src)))throw Error('已有其他同名技能，未覆盖 '+name);
    return {src,dst,exists:!!st};
  });
  if(command==='uninstall'){
    if(!block)throw Error('未找到本库的注册信息。');
    const a=text.slice(0,i);fs.writeFileSync(file,(a.endsWith('\n\n')?a.slice(0,-2):a)+text.slice(j+end.length).replace(/^\n/,''));
    for(const l of links)if(l.exists) fs.unlinkSync(l.dst);
    return console.log('已取消本库的全局注册，保留全部收藏。');
  }
  const data=catalog(); data.forEach(original);
  if(command==='status'){
    const installed=!!block&&links.every(l=>l.exists);
    console.log(JSON.stringify({installed,root,mode,entries:data.length,file,legacy}));
    if(!installed)process.exitCode=1;
    return;
  }
  if(type==='github'||type==='follow'){
    const gitRoot=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:root,encoding:'utf8'}).trim();
    if(fs.realpathSync(gitRoot)!==root)throw Error('GitHub 模式需要独立克隆。');
    const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
    const repo=require('../kit-git/sync.cjs').githubRepo(git('remote','get-url','--all','origin'));
    const binding=path.join(git('rev-parse','--absolute-git-dir'),'prompt-library.json');
    if(type==='github'){
      if(!fs.existsSync(binding))throw Error('请先为此电脑绑定本人仓库。');
      const auth=JSON.parse(fs.readFileSync(binding,'utf8'));
      if(auth.repo!==repo||auth.branch!==git('branch','--show-current')||!['public','private'].includes(auth.visibility)||!auth.ownerId||!auth.repositoryId)throw Error('仓库与本机授权不一致。');
    }
  }
  execFileSync(process.execPath,[path.join(__dirname,'library.cjs'),'build'],{cwd:root});
  const replacement=rules(type);
  const next=block?text.slice(0,i)+replacement+text.slice(j+end.length):text+(text?'\n\n':'')+replacement+'\n';
  if(Buffer.byteLength(next)>32768)throw Error('请先核对全局指令长度。');
  fs.mkdirSync(user,{recursive:true});fs.mkdirSync(home,{recursive:true});
  const created=[];
  try{
    for(const l of links)if(!l.exists){fs.symlinkSync(l.src,l.dst,process.platform==='win32'?'junction':'dir');created.push(l)}
    if(next!==text)fs.writeFileSync(file,next,{mode:0o600});
  }catch(error){for(const l of created)if(stat(l.dst)?.isSymbolicLink()&&fs.realpathSync(l.dst)===fs.realpathSync(l.src))fs.unlinkSync(l.dst);throw error}
  console.log('已配置个人提示词库，模式 '+type);
}
try{run()}catch(error){console.error(error.message);process.exitCode=1}
