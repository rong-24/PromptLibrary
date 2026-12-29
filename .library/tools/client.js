const $=s=>document.querySelector(s), entries=library.entries;
function make(tag,text){
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  return element;
}
function button(title,run){
  const b=make('button',title);b.onclick=run;return b;
}
function select(entry){
  $('h2').textContent=entry.title;
  const aside=$('aside'),article=$('article');
  aside.replaceChildren();article.replaceChildren();
  for(const el of $('nav').children)el.setAttribute('aria-pressed',el.dataset.id===entry.id);
  if(entry.attachment){
    const b=button('看原图',()=>{
      if(article.querySelector('img'))return select(entry);
      const img=make('img');img.src=entry.attachment;img.alt=entry.title+'原图';
      article.replaceChildren(img);b.textContent='看文字';
    });
    aside.append(b);
  }
  if(entry.link&&/^https?:\/\//i.test(entry.link)){
    const a=make('a','看来源');a.href=entry.link;a.target='_blank';a.rel='noopener noreferrer';aside.append(a);
  }
  const copy=button('复制原文',async()=>{
    try{await navigator.clipboard.writeText(entry.body)}
    catch{
      const field=make('textarea');field.value=entry.body;document.body.append(field);field.select();
      let ok=false;try{ok=document.execCommand('copy')}catch{}
      if(!ok){field.rows=8;field.style.width='100%';article.prepend(field);field.select();copy.textContent='请手动复制';return}
      field.remove();
    }
    copy.textContent='已复制';setTimeout(()=>copy.textContent='复制原文',1400);
  });
  aside.append(copy);
  if(entry.id==='paper'){
    for(const line of entry.body.split('\n')){
      if(line.startsWith('## ')){
        const h=make('h3');h.append(make('span',line[3]),line.slice(4).replace(/^[\uFE0F\u20E3 ]+/,''));article.append(h);
      }else if(line.startsWith('# '))article.append(make('small',line.slice(2)));
      else if(line)article.append(make('p',line));
    }
  }else{
    if(entry.id==='figure')article.append(make('small','AgentFigureGallery 官方技能原文'));
    article.append(make('pre',entry.body));
  }
}
function refresh(){
  const q=$('#q').value.trim().toLocaleLowerCase();
  const hits=matchPrompts(q,entries).map(h=>entries.find(e=>e.id===h.id));
  const list=hits.length?hits:entries.filter(e=>[e.title,e.body,e.link,...e.triggers].join(' ').toLocaleLowerCase().includes(q));
  $('#result').hidden=!q;
  $('#result').textContent=hits.length?'预计采用 · '+hits.map(e=>e.title).join('、'):(list.length?'仅找到相关原文':'未找到匹配的提示词');
  $('nav').replaceChildren();
  $('nav').style.display=list.length>1?'flex':'none';
  $('main').style.marginTop=list.length===1?'20px':'';
  for(const entry of list){
    const tab=button(entry.title,()=>select(entry));tab.dataset.id=entry.id;$('nav').append(tab);
  }
  $('main').style.display=list.length?'':'none';
  if(list.length)select(list[0]);
}
$('#q').oninput=refresh;
refresh();

