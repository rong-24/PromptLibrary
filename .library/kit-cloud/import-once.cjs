'use strict';
// This function is embedded only in the first private deployment. Its free variables
// are defined by worker.mjs. A missing or already claimed owner is never bypassed.
module.exports = async function importOnce(bucket,viewer,secret,base64) {
  if (!secret || !viewer) fail('需要完成临时导入配置并以本人身份登录。');
  const binary=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));
  const payload=binary(base64);
  const key=await crypto.subtle.importKey('raw',binary(secret),{name:'AES-GCM'},false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:payload.subarray(0,12)},key,payload.subarray(12));
  const {items,files}=JSON.parse(new TextDecoder().decode(plain));
  const identity=await hash(viewer);
  await bucket.put(OWNER,identity,{onlyIf:{etagDoesNotMatch:'*'}});
  if (!await isOwner(bucket,viewer)) fail('站点所有者不匹配。');
  if (await bucket.head(LIB)) return;
  for (const file of files) {
    const bytes=binary(file.base64);
    const type=file.key.endsWith('.image')?imageType(bytes):'text/plain; charset=utf-8';
    if (!type||await hash(bytes)!==file.sha256) fail('附件校验失败，已停止。');
    const name='original/'+file.key;
    await bucket.put(name,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:type}});
    const stored=await bucket.get(name);
    if (!stored||await hash(await stored.arrayBuffer())!==file.sha256) fail('附件回读校验失败。');
  }
  for (const item of items) if (await hash(item.body)!==item.sha256) fail('原文校验失败。');
  const snapshot=JSON.stringify(items);
  await bucket.put(LIB,snapshot,{onlyIf:{etagDoesNotMatch:'*'}});
  const saved=await bucket.get(LIB);
  if (!saved||await saved.text()!==snapshot) fail('目录回读失败，未覆盖其他内容。');
};
